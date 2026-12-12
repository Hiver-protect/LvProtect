/**
 * @file antiraid.js
 * @description Moteur de sécurité avancée 100% bilingue (FR/EN) : Anti-Raid 24/7, Anti-Nuke vérifié par Audit Log, Anti-Bot, Anti-Phishing, Anti-Spam, Honeypot, Auto-Modération et Logs Complets.
 */

const {
    EmbedBuilder,
    PermissionsBitField,
    AuditLogEvent
} = require('discord.js');
const { getConfig } = require('./guildConfig');
const { getLanguage } = require('./i18n');
const lockdownStore = require('./lockdownStore');
const warnStore = require('./warnStore');
const quarantineManager = require('./quarantineManager');
const subManager = require('./subscriptionManager');
const aiModeration = require('./aiModeration');
const globalBanlist = require('./globalBanlist');
const cyberSecurity = require('./cyberSecurity');

// Mémoires de suivi en temps réel
const recentJoins = new Map();          // guildId -> Array of timestamps
const raidAlertCooldowns = new Map();   // guildId -> timestamp (anti-spam d'alertes raid)
const messageTrackers = new Map();      // `${guildId}-${userId}` -> Array of { time, content }
const spamCooldowns = new Map();        // `${guildId}-${userId}` -> timestamp
const nukeTrackers = new Map();         // `${guildId}-${userId}` -> { channels: [], roles: [], bans: [] }
const compromisedTrackers = new Map();  // `${guildId}-${userId}` -> [{ channelId, time, imgCount, hasLink }]
const threadTrackers = new Map();       // `${guildId}-${userId}` -> [{ threadId, time }]
const voiceHopTrackers = new Map();     // `${guildId}-${userId}` -> [timestamps]
const stickerTrackers = new Map();      // `${guildId}-${userId}` -> [timestamps]
const activeRaidUntil = new Map();      // guildId -> timestamp (bouclier actif 3 min après une vague)
const channelRaidTrackers = new Map();  // channelId -> [{ userId, msgId, fp, hasPing, time }]
const raidTelemetry = new Map();        // guildId -> { wavesBlocked, raidersNeutralized, chatRaidsBlocked, cloneWavesBlocked, recent: [] }

function recordRaidMetric(guildId, field, inc = 1, detail = '') {
    if (!guildId) return;
    if (!raidTelemetry.has(guildId)) {
        raidTelemetry.set(guildId, { wavesBlocked: 0, raidersNeutralized: 0, chatRaidsBlocked: 0, cloneWavesBlocked: 0, recent: [] });
    }
    const st = raidTelemetry.get(guildId);
    if (typeof st[field] === 'number') st[field] += inc;
    if (detail) {
        st.recent.unshift({ type: field, detail: String(detail).slice(0, 140), ts: Date.now() });
        if (st.recent.length > 25) st.recent.length = 25;
    }
}

function getAntiRaidTelemetry(guildId) {
    const now = Date.now();
    const st = raidTelemetry.get(guildId) || { wavesBlocked: 0, raidersNeutralized: 0, chatRaidsBlocked: 0, cloneWavesBlocked: 0, recent: [] };
    const until = activeRaidUntil.get(guildId) || 0;
    return {
        raidActive: until > now,
        remainingSeconds: until > now ? Math.ceil((until - now) / 1000) : 0,
        wavesBlocked: st.wavesBlocked,
        raidersNeutralized: st.raidersNeutralized,
        chatRaidsBlocked: st.chatRaidsBlocked,
        cloneWavesBlocked: st.cloneWavesBlocked,
        recent: st.recent.slice(0, 10)
    };
}

const HOMOGLYPH_MAP = {
    'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'і': 'i', 'х': 'x', 'у': 'y',
    'к': 'k', 'м': 'm', 'т': 't', 'н': 'h', 'в': 'b', 'ѕ': 's', 'ј': 'j', 'ԁ': 'd',
    'А': 'A', 'Е': 'E', 'О': 'O', 'Р': 'P', 'С': 'C', 'І': 'I', 'Х': 'X', 'У': 'Y',
    'α': 'a', 'ο': 'o', 'ε': 'e', 'ι': 'i', 'ρ': 'p', 'ϲ': 'c', 'ν': 'v'
};

/**
 * Désobfusque un texte (supprime caractères invisibles zero-width, RTL override, homoglyphes cyrilliques/grecs & NFKC)
 */
function deobfuscateText(raw) {
    return String(raw || '')
        .normalize('NFKC')
        .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD]/g, '')
        .replace(/[аеорсіхукмтнвѕјԁАЕОРСІХУαοειρϲν]/g, ch => HOMOGLYPH_MAP[ch] || ch);
}

/**
 * Détecte le spoofing de liens Markdown : [https://discord.com](https://evil-scam.ru)
 */
function hasSpoofedMarkdownLink(raw) {
    const matches = [...String(raw || '').matchAll(/\[([^\]]{4,120})\]\((https?:\/\/[^)\s]+)\)/gi)];
    for (const m of matches) {
        const label = m[1].trim().toLowerCase();
        const target = m[2].trim().toLowerCase();
        const labelDomain = label.match(/(?:https?:\/\/)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)/i)?.[1];
        const targetDomain = target.match(/https?:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)/i)?.[1];
        if (labelDomain && targetDomain && labelDomain !== targetDomain && !targetDomain.endsWith('.' + labelDomain)) {
            return { labelDomain, targetDomain };
        }
    }
    return null;
}

function isAntiNukeWhitelisted(guild, executorId, client, config) {
    if (!executorId) return false;
    if (executorId === guild.ownerId || executorId === client.user.id) return true;
    const wl = Array.isArray(config?.protectWhitelist) ? config.protectWhitelist : [];
    return wl.includes(executorId);
}

// Nettoyage périodique anti-fuite mémoire (toutes les 10 minutes)
const memoryPruner = setInterval(() => {
    const now = Date.now();
    for (const [k, arr] of recentJoins.entries()) {
        const fresh = arr.filter(t => now - (t.time || t) < 60000);
        if (fresh.length === 0) recentJoins.delete(k);
        else recentJoins.set(k, fresh);
    }
    for (const [k, ts] of raidAlertCooldowns.entries()) {
        if (now - ts > 120000) raidAlertCooldowns.delete(k);
    }
    for (const [k, arr] of messageTrackers.entries()) {
        const fresh = arr.filter(m => now - m.time < 30000);
        if (fresh.length === 0) messageTrackers.delete(k);
        else messageTrackers.set(k, fresh);
    }
    for (const [k, ts] of spamCooldowns.entries()) {
        if (now - ts > 60000) spamCooldowns.delete(k);
    }
    for (const [k, arr] of compromisedTrackers.entries()) {
        const fresh = arr.filter(e => now - e.time < 30000);
        if (fresh.length === 0) compromisedTrackers.delete(k);
        else compromisedTrackers.set(k, fresh);
    }
    for (const [k, arr] of threadTrackers.entries()) {
        const fresh = arr.filter(e => now - e.time < 30000);
        if (fresh.length === 0) threadTrackers.delete(k);
        else threadTrackers.set(k, fresh);
    }
    for (const [k, arr] of voiceHopTrackers.entries()) {
        const fresh = arr.filter(t => now - t < 20000);
        if (fresh.length === 0) voiceHopTrackers.delete(k);
        else voiceHopTrackers.set(k, fresh);
    }
    for (const [k, arr] of stickerTrackers.entries()) {
        const fresh = arr.filter(t => now - t < 15000);
        if (fresh.length === 0) stickerTrackers.delete(k);
        else stickerTrackers.set(k, fresh);
    }
    for (const [k, until] of activeRaidUntil.entries()) {
        if (now > until) activeRaidUntil.delete(k);
    }
    for (const [k, arr] of channelRaidTrackers.entries()) {
        const fresh = arr.filter(e => now - e.time < 15000);
        if (fresh.length === 0) channelRaidTrackers.delete(k);
        else channelRaidTrackers.set(k, fresh);
    }
    for (const [k, track] of nukeTrackers.entries()) {
        track.channels = track.channels.filter(t => now - t < 30000);
        track.roles = track.roles.filter(t => now - t < 30000);
        track.bans = track.bans.filter(t => now - t < 30000);
        if (!track.channels.length && !track.roles.length && !track.bans.length) {
            nukeTrackers.delete(k);
        }
    }
}, 10 * 60 * 1000);
if (typeof memoryPruner.unref === 'function') memoryPruner.unref();

/**
 * Envoie un embed de sécurité dans le salon de logs configuré
 */
async function sendSecurityLog(guild, embed, client) {
    try {
        if (!guild) return;
        const { sendCategoryLog } = require('./advancedLogger');
        await sendCategoryLog(guild, 'security', embed, client);
        // Relais automatique vers le système Notifications Avancées Temps Réel (si activé)
        try {
            const { sendNotification } = require('./notificationDispatcher');
            const title = typeof embed === 'string' ? embed : (embed?.data?.title || 'Alerte Sécurité');
            const desc = typeof embed === 'string' ? '' : (embed?.data?.description || '');
            const notifType = /nuke|suppression|détruit/i.test(title) ? 'nuke' : 'raid';
            await sendNotification(guild, notifType, { title, description: desc.slice(0, 800) });
        } catch {}
    } catch (err) {
        console.error("Erreur sendSecurityLog:", err.message);
    }
}

/**
 * Récupère de manière fiable l'entrée d'Audit Log correspondant exactement à la cible récente (< 15s)
 */
async function findRecentAuditEntry(guild, type, targetId) {
    try {
        const auditLogs = await guild.fetchAuditLogs({ type, limit: 5 }).catch(() => null);
        if (!auditLogs?.entries?.size) return null;
        const now = Date.now();
        return auditLogs.entries.find(e =>
            e.target?.id === targetId &&
            (now - e.createdTimestamp) < 15000
        ) || null;
    } catch {
        return null;
    }
}

/**
 * Vérifie si un membre est considéré comme membre du staff (immunisé)
 */
function isStaff(member) {
    if (!member || !member.permissions) return false;
    return member.permissions.has(PermissionsBitField.Flags.Administrator) ||
        member.permissions.has(PermissionsBitField.Flags.ManageGuild) ||
        member.permissions.has(PermissionsBitField.Flags.ModerateMembers) ||
        member.id === member.guild.ownerId;
}

/**
 * Vérifie si le mode nuit (Night Mode 24/7) est actif
 */
function isNightModeActive(config) {
    if (config.nightMode === true) return true;
    if (config.nightMode === 'auto') {
        const hour = new Date().getHours();
        return (hour >= 23 || hour < 7);
    }
    return false;
}

/**
 * Calcule et applique les paliers d'escalade disciplinaire (partagé entre Auto-Mod et /moderation warn)
 */
async function applyWarnEscalation(member, count, reason) {
    const guildId = member.guild.id;
    const config = getConfig(guildId);
    const isEn = getLanguage(guildId) === 'en';
    const isStrict = config.warnTiers === 'strict';

    if (isStrict) {
        if (count >= 5 && member.bannable) {
            await member.ban({ reason: `[ShieldGuard] 5 warns (${reason})` }).catch(() => { });
            return isEn ? "Automatic Ban (5 warns)" : "Bannissement automatique (5 infractions)";
        }
        if (count >= 3 && member.moderatable) {
            await member.timeout(60 * 60 * 1000, `[ShieldGuard] 3 warns (${reason})`).catch(() => { });
            return isEn ? "1h Timeout (3 warns)" : "Sourdine 1h (3 infractions)";
        }
        if (count >= 2 && member.moderatable) {
            await member.timeout(10 * 60 * 1000, `[ShieldGuard] 2 warns (${reason})`).catch(() => { });
            return isEn ? "10m Timeout (2 warns)" : "Sourdine 10m (2 infractions)";
        }
    } else {
        if (count >= 7 && member.kickable) {
            await member.kick(`[ShieldGuard] 7 warns (${reason})`).catch(() => { });
            return isEn ? "Automatic Kick (7 warns)" : "Expulsion automatique (7 infractions)";
        }
        if (count >= 5 && member.moderatable) {
            await member.timeout(60 * 60 * 1000, `[ShieldGuard] 5 warns (${reason})`).catch(() => { });
            return isEn ? "1h Timeout (5 warns)" : "Sourdine 1h (5 infractions)";
        }
        if (count >= 3 && member.moderatable) {
            await member.timeout(10 * 60 * 1000, `[ShieldGuard] 3 warns (${reason})`).catch(() => { });
            return isEn ? "10m Timeout (3 warns)" : "Sourdine 10m (3 infractions)";
        }
    }

    return isEn ? "Warning recorded" : "Avertissement enregistré";
}

/**
 * Modération Automatique : Enregistre un avertissement automatique et applique la sanction
 */
async function applyAutoModSanction(member, reason, client) {
    try {
        if (!member || isStaff(member)) return;

        const guildId = member.guild.id;
        const isEn = getLanguage(guildId) === 'en';
        const warns = warnStore.addWarn(
            guildId,
            member.id,
            `[Auto-Mod] ${reason}`,
            isEn ? "Automated System" : "Système Automatique"
        );
        const count = warns.length;
        const sanctionApplied = await applyWarnEscalation(member, count, reason);

        const logEmbed = new EmbedBuilder()
            .setColor(0xe67e22)
            .setTitle(isEn ? "🛡️ Auto-Moderation: Sanction Applied" : "🛡️ Auto-Modération : Sanction appliquée")
            .setDescription(
                isEn
                    ? `Member **${member.user.tag}** triggered an automated moderation rule.`
                    : `Le membre **${member.user.tag}** a commis une infraction automatique.`
            )
            .addFields(
                { name: isEn ? "👤 Target" : "👤 Cible", value: `${member.user.tag} (\`${member.id}\`)`, inline: true },
                { name: isEn ? "⚠️ Infractions" : "⚠️ Infractions", value: `Total: **${count} warn(s)**`, inline: true },
                { name: isEn ? "⚖️ Action" : "⚖️ Mesure", value: sanctionApplied, inline: true },
                { name: isEn ? "📝 Reason" : "📝 Motif", value: reason, inline: false }
            )
            .setTimestamp();

        await sendSecurityLog(member.guild, logEmbed, client);

    } catch (e) {
        console.error("Erreur applyAutoModSanction:", e.message);
    }
}

/**
 * Révoque immédiatement les permissions à risque d'un assaillant (Anti-Nuke)
 */
async function neutralizeAttacker(member, reason, client) {
    try {
        if (!member || member.id === member.guild.ownerId || member.id === client.user.id) return false;

        if (member.moderatable) {
            await member.timeout(28 * 24 * 60 * 60 * 1000, `🚨 ANTI-NUKE : ${reason}`).catch(() => { });
        }

        const dangerousRoles = member.roles.cache.filter(r =>
            r.id !== member.guild.id && !r.managed && (
                r.permissions.has(PermissionsBitField.Flags.Administrator) ||
                r.permissions.has(PermissionsBitField.Flags.ManageGuild) ||
                r.permissions.has(PermissionsBitField.Flags.ManageChannels) ||
                r.permissions.has(PermissionsBitField.Flags.ManageRoles) ||
                r.permissions.has(PermissionsBitField.Flags.BanMembers) ||
                r.permissions.has(PermissionsBitField.Flags.KickMembers) ||
                r.permissions.has(PermissionsBitField.Flags.ManageWebhooks) ||
                r.permissions.has(PermissionsBitField.Flags.ModerateMembers) ||
                r.permissions.has(PermissionsBitField.Flags.MentionEveryone) ||
                r.permissions.has(PermissionsBitField.Flags.ManageThreads)
            )
        );

        for (const role of dangerousRoles.values()) {
            await member.roles.remove(role, `🚨 ANTI-NUKE : Révocation d'urgence (${reason})`).catch(() => { });
        }

        const gConf = getConfig(member.guild.id) || {};
        if (gConf.antiNukeAction === 'ban' && member.bannable) {
            await member.ban({ reason: `🚨 ANTI-NUKE : ${reason}` }).catch(() => { });
        } else if (gConf.antiNukeAction === 'kick' && member.kickable) {
            await member.kick(`🚨 ANTI-NUKE : ${reason}`).catch(() => { });
        }

        return true;
    } catch (err) {
        console.error("Erreur neutralizeAttacker:", err.message);
        return false;
    }
}

/**
 * 1. ANTI-BOT ROGUE
 */
async function handleBotAdd(member, client) {
    if (!member.user.bot) return false;
    const guild = member.guild;
    const config = getConfig(guild.id);
    if (config.antiBot === false) return false;
    const isEn = getLanguage(guild.id) === 'en';

    try {
        await new Promise(r => setTimeout(r, 1000));

        const entry = await findRecentAuditEntry(guild, AuditLogEvent.BotAdd, member.id);
        const executor = entry?.executor;

        let authorized = false;
        if (executor) {
            if (executor.id === guild.ownerId) {
                authorized = true;
            } else {
                const execMember = await guild.members.fetch(executor.id).catch(() => null);
                if (execMember && execMember.permissions.has(PermissionsBitField.Flags.Administrator)) {
                    authorized = true;
                }
            }
        }

        if (!authorized) {
            if (member.kickable) {
                await member.kick("🚨 Anti-Bot: Unauthorized bot addition").catch(() => { });
            }

            const alertEmbed = new EmbedBuilder()
                .setColor(0xe74c3c)
                .setTitle(isEn ? "🚨 SECURITY ALERT: UNAUTHORIZED BOT KICKED" : "🚨 ALERTE SÉCURITÉ : BOT NON AUTORISÉ EXPULSÉ")
                .setDescription(
                    isEn
                        ? "A bot was added without Administrator authorization and was immediately kicked."
                        : "Un bot a été invité sans consentement administrateur et a été expulsé immédiatement."
                )
                .addFields(
                    { name: isEn ? "🤖 Kicked Bot" : "🤖 Bot exclu", value: `${member.user.tag} (\`${member.id}\`)`, inline: true },
                    { name: isEn ? "👤 Added By" : "👤 Ajouté par", value: executor ? `${executor.tag} (\`${executor.id}\`)` : (isEn ? "Unknown" : "Inconnu"), inline: true }
                )
                .setThumbnail(member.user.displayAvatarURL())
                .setTimestamp()
                .setFooter({ text: "ShieldGuard • Anti-Bot Defense", iconURL: client.user.displayAvatarURL() });

            await sendSecurityLog(guild, alertEmbed, client);
            return true;
        }
    } catch (e) {
        console.error("Erreur handleBotAdd:", e.message);
    }
    return false;
}

/**
 * 2. ANTI-RAID MASS-JOIN & PROTECTION 24/7
 * Retourne { blocked: boolean } pour indiquer si le membre a été expulsé/banni.
 */
async function handleMemberJoin(member, client) {
    const guild = member.guild;
    const guildId = guild.id;
    const now = Date.now();
    const config = getConfig(guildId);
    const isEn = getLanguage(guildId) === 'en';
    const night = isNightModeActive(config);

    // 0. Global Banlist Inter-Serveurs (VIP Elite)
    if (!member.user.bot && config.globalBanlistEnabled && subManager.hasFeature(guildId, 'global_banlist')) {
        const gban = globalBanlist.isGloballyBanned(member.id);
        if (gban) {
            globalBanlist.recordGlobalBlock(member.id);
            if (member.bannable) {
                await member.ban({ reason: `[ShieldGuard Global Banlist] ${gban.reason}` }).catch(() => {});
            } else if (member.kickable) {
                await member.kick(`[ShieldGuard Global Banlist] ${gban.reason}`).catch(() => {});
            }
            const gbEmbed = new EmbedBuilder()
                .setColor(0x990000)
                .setTitle(isEn ? '👑 GLOBAL BANLIST: Known Raider Blocked!' : '👑 GLOBAL BANLIST : Raider Connu Bloqué !')
                .setDescription(isEn
                    ? `**${member.user.tag}** (\`${member.id}\`) was automatically intercepted on join via ShieldGuard VIP Global Banlist.`
                    : `**${member.user.tag}** (\`${member.id}\`) a été automatiquement intercepté à son arrivée via la Global Banlist VIP ShieldGuard.`)
                .addFields(
                    { name: isEn ? '📌 Reason' : '📌 Motif', value: gban.reason || 'Global Banlist', inline: false },
                    { name: '🏷️ Catégorie', value: `\`${gban.category || 'raider'}\``, inline: true },
                    { name: '⚠️ Gravité', value: `\`${(gban.severity || 'high').toUpperCase()}\``, inline: true }
                )
                .setTimestamp();
            await sendSecurityLog(guild, gbEmbed, client);
            return { blocked: true };
        }
    }

    // 0B. Anti-Raid IA Prédictif (VIP Elite — Score de risque 0-100 sur nouveaux comptes suspects)
    if (!member.user.bot && config.predictiveAntiRaid && subManager.hasFeature(guildId, 'global_banlist')) {
        let risk = 0;
        const reasons = [];
        const ageHours = (now - member.user.createdTimestamp) / (1000 * 60 * 60);
        if (ageHours < 6) { risk += 45; reasons.push(isEn ? 'Account < 6h' : 'Compte < 6h'); }
        else if (ageHours < 48) { risk += 25; reasons.push(isEn ? 'Account < 48h' : 'Compte < 48h'); }
        if (!member.user.avatar) { risk += 25; reasons.push(isEn ? 'Default avatar' : 'Avatar par défaut'); }
        if (/\d{4,}$/.test(member.user.username) || /^[a-z]{2,4}\d{5,}$/i.test(member.user.username)) {
            risk += 20;
            reasons.push(isEn ? 'Bot-like username' : 'Pseudo généré auto');
        }
        const recentCount = (recentJoins.get(guildId) || []).filter(t => now - (t.time || t) < 15000).length;
        if (recentCount >= 3) { risk += 20; reasons.push(isEn ? 'Join burst' : 'Pic d\'arrivées'); }

        if (risk >= 70) {
            let measure = isEn ? '1h Timeout' : 'Timeout 1h';
            if (config.quarantineRole) {
                await quarantineManager.quarantineMember(guild, member, 'ShieldGuard Predictive AI', `Risk ${risk}/100: ${reasons.join(', ')}`).catch(() => {});
                measure = isEn ? 'Auto Quarantine' : 'Quarantaine Auto';
            } else if (member.moderatable) {
                await member.timeout(60 * 60 * 1000, `[ShieldGuard Predictive AI] Risk ${risk}/100`).catch(() => {});
            }
            const predEmbed = new EmbedBuilder()
                .setColor(0xF59E0B)
                .setTitle(isEn ? `🧠 PREDICTIVE ANTI-RAID: High-Risk Alt (${risk}/100)` : `🧠 ANTI-RAID IA PRÉDICTIF : Compte à Risque (${risk}/100)`)
                .setDescription(`**${member.user.tag}** (\`${member.id}\`) — ${reasons.join(' • ')}`)
                .addFields({ name: isEn ? '🛡️ Action' : '🛡️ Mesure', value: measure, inline: true })
                .setTimestamp();
            await sendSecurityLog(guild, predEmbed, client);
        }
    }

    // 1. Vérification Anti-Bot
    if (member.user.bot) {
        const kicked = await handleBotAdd(member, client);
        if (kicked) return { blocked: true };
    }

    // 2. Vérification âge minimum du compte
    const minAgeDays = night ? Math.max(config.minAccountAgeDays || 0, 3) : (config.minAccountAgeDays || 0);
    const accountAgeMs = now - member.user.createdTimestamp;
    const requiredAgeMs = minAgeDays * 24 * 60 * 60 * 1000;

    if (!member.user.bot && minAgeDays > 0 && accountAgeMs < requiredAgeMs) {
        const action = config.minAgeAction || 'quarantine';
        const ageHours = Math.floor(accountAgeMs / (1000 * 60 * 60));
        let kicked = false;
        let appliedLabel = isEn ? '24h Timeout' : 'Mise en sourdine 24h';

        if (action === 'kick' && member.kickable) {
            await member.kick(`⏳ Account too young (${ageHours}h / required: ${minAgeDays}d)`).catch(() => { });
            kicked = true;
            appliedLabel = isEn ? 'Immediate Kick' : 'Expulsion immédiate';
        } else if (action === 'quarantine' && config.quarantineRole) {
            try {
                await quarantineManager.quarantineMember(guild, member, 'ShieldGuard Auto-Security', `Account too young (${ageHours}h / required: ${minAgeDays}d)`);
                appliedLabel = isEn ? 'Automatic Quarantine' : 'Quarantaine automatique';
            } catch {
                if (member.moderatable) {
                    await member.timeout(24 * 60 * 60 * 1000, `⏳ Account too young (${ageHours}h / required: ${minAgeDays}d)`).catch(() => { });
                }
            }
        } else if (member.moderatable) {
            await member.timeout(24 * 60 * 60 * 1000, `⏳ Account too young (${ageHours}h / required: ${minAgeDays}d)`).catch(() => { });
        }

        const ageEmbed = new EmbedBuilder()
            .setColor(0xf39c12)
            .setTitle(
                night
                    ? (isEn ? "🌙 Night Mode: Young Account Intercepted" : "🌙 Mode Nuit : Compte récent intercepté")
                    : (isEn ? "⏳ Security: Young Account Intercepted" : "⏳ Sécurité : Compte récent intercepté")
            )
            .setDescription(
                isEn
                    ? `Member **${member.user.tag}** has an account younger than the server minimum (${minAgeDays} days).`
                    : `Le membre **${member.user.tag}** possède un compte trop récent pour les critères du serveur (${minAgeDays} jours).`
            )
            .addFields(
                { name: isEn ? "👤 Member" : "👤 Membre", value: `${member.user.tag} (\`${member.id}\`)`, inline: true },
                { name: isEn ? "📅 Created" : "📅 Création", value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
                { name: isEn ? "🛡️ Action" : "🛡️ Mesure", value: appliedLabel, inline: true }
            )
            .setTimestamp();

        await sendSecurityLog(guild, ageEmbed, client);
        if (kicked) return { blocked: true };
    }

    // 3. Détection de Raid Mass-Join, Clones Botnet & Bouclier Post-Vague Actif
    if (config.antiRaid === false) return { blocked: false };

    // 3a. Filtre Anti-Pseudo Scam / Raid à l'arrivée
    const rawName = `${member.user.username || ''} ${member.displayName || ''}`;
    if (!member.user.bot && /(?:discord\.gg\/|discord\.com\/invite\/|free[\s._-]*nitro|nitro[\s._-]*gratuit|raid[\s._-]*by)/i.test(rawName)) {
        if (member.manageable) {
            await member.setNickname('Membre Vérifié', '[ShieldGuard Anti-Raid] Pseudo publicitaire/raid nettoyé').catch(() => {});
        }
        if (config.quarantineRole) {
            await quarantineManager.quarantineMember(guild, member, 'ShieldGuard Anti-Raid', 'Pseudo publicitaire/raid suspect').catch(() => {});
        } else if (member.moderatable) {
            await member.timeout(30 * 60 * 1000, '[ShieldGuard Anti-Raid] Pseudo publicitaire/raid suspect').catch(() => {});
        }
        recordRaidMetric(guildId, 'raidersNeutralized', 1, `Pseudo raid: ${member.user.tag}`);
    }

    // 3b. Bouclier Raid Actif (3 min post-vague) : neutralise instantanément les retardataires suspects
    const raidWindowActive = (activeRaidUntil.get(guildId) || 0) > now;
    if (!member.user.bot && raidWindowActive) {
        const isSuspiciousStraggler = (now - member.user.createdTimestamp) < 7 * 24 * 60 * 60 * 1000 || !member.user.avatar;
        if (isSuspiciousStraggler) {
            const raidAction = config.raidAction || 'timeout';
            if (raidAction === 'ban' && member.bannable) {
                await member.ban({ deleteMessageSeconds: 3600, reason: '🚨 Anti-Raid: Compte suspect pendant un raid actif' }).catch(() => {});
                recordRaidMetric(guildId, 'raidersNeutralized', 1, `Straggler ban: ${member.user.tag}`);
                return { blocked: true };
            }
            if (raidAction === 'kick' && member.kickable) {
                await member.kick('🚨 Anti-Raid: Compte suspect pendant un raid actif').catch(() => {});
                recordRaidMetric(guildId, 'raidersNeutralized', 1, `Straggler kick: ${member.user.tag}`);
                return { blocked: true };
            }
            if (config.quarantineRole) {
                await quarantineManager.quarantineMember(guild, member, 'ShieldGuard Anti-Raid Shield', 'Compte suspect pendant un raid actif').catch(() => {});
            } else if (member.moderatable) {
                await member.timeout(60 * 60 * 1000, '🚨 Anti-Raid: Bouclier actif post-vague').catch(() => {});
            }
            recordRaidMetric(guildId, 'raidersNeutralized', 1, `Straggler shield: ${member.user.tag}`);
        }
    }

    const namePrefix = String(member.user.username || '')
        .toLowerCase()
        .replace(/[^a-z]/g, '')
        .slice(0, 5);
    let joins = recentJoins.get(guildId) || [];
    joins.push({
        time: now,
        memberId: member.id,
        prefix: namePrefix.length >= 4 ? namePrefix : null,
        noAvatar: !member.user.avatar,
        young48h: (now - member.user.createdTimestamp) < 48 * 60 * 60 * 1000
    });
    joins = joins.filter(t => now - (t.time || t) < 30000); // 30 secondes pour détection clones/botnet
    recentJoins.set(guildId, joins);

    const joins15s = joins.filter(t => now - (t.time || t) < 15000);
    const baseThreshold = config.raidThreshold || 6;
    const raidThreshold = night ? Math.max(Math.floor(baseThreshold / 2), 2) : baseThreshold;

    // Détection Vague de Clones (3+ comptes avec même préfixe en 30s) ou Botnet No-Avatar (4+ jeunes comptes sans avatar en 30s)
    const samePrefixJoins = namePrefix.length >= 4
        ? joins.filter(j => j.prefix === namePrefix)
        : [];
    const youngNoAvatarJoins = joins.filter(j => j.noAvatar && j.young48h);

    const isMassJoin = joins15s.length >= raidThreshold;
    const isCloneWave = samePrefixJoins.length >= 3;
    const isBotnetWave = youngNoAvatarJoins.length >= 4;

    if (isMassJoin || isCloneWave || isBotnetWave) {
        activeRaidUntil.set(guildId, now + 3 * 60 * 1000); // Active le bouclier 3 min
        const waveTriggerLabel = isCloneWave && !isMassJoin
            ? (isEn ? `Clone Botnet Wave (${samePrefixJoins.length} matching "${namePrefix}*")` : `Vague de Clones Botnet (${samePrefixJoins.length} pseudos "${namePrefix}*")`)
            : isBotnetWave && !isMassJoin
                ? (isEn ? `Fresh No-Avatar Botnet (${youngNoAvatarJoins.length} accounts < 48h)` : `Botnet Comptes Neufs Sans Avatar (${youngNoAvatarJoins.length} comptes < 48h)`)
                : (isEn ? `Mass Join Wave (${joins15s.length} joins / 15s)` : `Vague d'Arrivées Massives (${joins15s.length} arrivées / 15s)`);

        recordRaidMetric(guildId, 'wavesBlocked', 1, waveTriggerLabel);
        if (isCloneWave || isBotnetWave) recordRaidMetric(guildId, 'cloneWavesBlocked', 1);

        let actionTaken = isEn ? "Heightened surveillance" : "Surveillance renforcée";
        let blocked = false;
        const raidAction = config.raidAction || 'timeout';

        // Pause native Discord des invitations ET des DMs (15 min) pour stopper net raids & DM-scams
        if (typeof guild.setIncidentActions === 'function') {
            guild.setIncidentActions({
                invitesDisabledUntil: new Date(now + 15 * 60 * 1000),
                dmsDisabledUntil: new Date(now + 15 * 60 * 1000)
            }).catch(() => {});
        }

        const neutralizeRaider = async (targetMember) => {
            if (!targetMember || targetMember.user?.bot || isStaff(targetMember)) return;
            recordRaidMetric(guildId, 'raidersNeutralized', 1);
            if (raidAction === 'ban' && targetMember.bannable) {
                await targetMember.ban({ deleteMessageSeconds: 3600, reason: `🚨 Anti-Raid: ${waveTriggerLabel}` }).catch(() => {});
            } else if (raidAction === 'quarantine' && config.quarantineRole) {
                await quarantineManager.quarantineMember(guild, targetMember, 'ShieldGuard Anti-Raid', waveTriggerLabel).catch(() => {});
            } else if (raidAction === 'timeout' && targetMember.moderatable) {
                await targetMember.timeout(60 * 60 * 1000, `🚨 Anti-Raid: ${waveTriggerLabel}`).catch(() => {});
            } else if (raidAction === 'kick' && targetMember.kickable) {
                await targetMember.kick(`🚨 Anti-Raid: ${waveTriggerLabel}`).catch(() => {});
            }
        };

        if (raidAction === 'lockdown') {
            if (!lockdownStore.isLocked(guildId)) {
                const res = await lockdownStore.lockGuild(guild);
                actionTaken = res.alreadyLocked
                    ? (isEn ? "🔒 Lockdown + Invites/DMs Paused (15m)" : "🔒 Confinement + Invites/MPs en pause (15m)")
                    : (isEn ? `🔒 Emergency Lockdown (${res.count} channels) + Invites/DMs Paused` : `🔒 Confinement d'urgence (${res.count} salons) + Invites/MPs en pause`);
            } else {
                actionTaken = isEn ? "🔒 Lockdown already active" : "🔒 Confinement déjà actif";
            }
        } else {
            // Balayage rétroactif de toute la vague de raiders détectée
            const targetWave = isCloneWave && !isMassJoin ? samePrefixJoins : (isBotnetWave && !isMassJoin ? youngNoAvatarJoins : joins15s);
            const waveIds = [...new Set(targetWave.map(j => j.memberId).filter(Boolean))];
            for (const uid of waveIds) {
                const m = uid === member.id ? member : (guild.members.cache.get(uid) || await guild.members.fetch(uid).catch(() => null));
                if (m) await neutralizeRaider(m);
            }
            if (raidAction === 'ban') {
                actionTaken = isEn ? `🔨 Retroactive Wave Ban (${waveIds.length}) + Invites/DMs Paused` : `🔨 Bannissement vague (${waveIds.length}) + Invites/MPs en pause`;
                blocked = true;
            } else if (raidAction === 'quarantine' && config.quarantineRole) {
                actionTaken = isEn ? `☣️ Wave Quarantine (${waveIds.length}) + Invites/DMs Paused` : `☣️ Quarantaine vague (${waveIds.length}) + Invites/MPs en pause`;
            } else if (raidAction === 'timeout') {
                actionTaken = isEn ? `⏳ 1h Wave Timeout (${waveIds.length}) + Invites/DMs Paused` : `⏳ Timeout 1h vague (${waveIds.length}) + Invites/MPs en pause`;
            } else if (raidAction === 'kick') {
                actionTaken = isEn ? `👢 Wave Kick (${waveIds.length}) + Invites/DMs Paused` : `👢 Expulsion vague (${waveIds.length}) + Invites/MPs en pause`;
                blocked = true;
            }
        }

        const lastAlert = raidAlertCooldowns.get(guildId) || 0;
        if (now - lastAlert >= 30000) {
            raidAlertCooldowns.set(guildId, now);
            const raidEmbed = new EmbedBuilder()
                .setColor(0xe74c3c)
                .setTitle(
                    night
                        ? (isEn ? "🌙🚨 NIGHT RAID DETECTED!" : "🌙🚨 RAID NOCTURNE DÉTECTÉ !")
                        : (isEn ? "🚨 ANTI-RAID PRO ALERT IN PROGRESS!" : "🚨 ALERTE ANTI-RAID PRO EN COURS !")
                )
                .setDescription(
                    isEn
                        ? `**${waveTriggerLabel}**\n🛡️ Active Post-Wave Shield engaged for **3 minutes** + Invites & DMs paused (**15m**).`
                        : `**${waveTriggerLabel}**\n🛡️ Bouclier Post-Vague activé (**3 minutes**) + Invitations & MPs en pause (**15m**).`
                )
                .addFields(
                    { name: isEn ? "👤 Latest Member" : "👤 Dernier membre", value: `${member.user.tag} (\`${member.id}\`)`, inline: true },
                    { name: isEn ? "📅 Account Created" : "📅 Création compte", value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
                    { name: isEn ? "🛡️ Action Taken" : "🛡️ Mesure prise", value: actionTaken, inline: true }
                )
                .setThumbnail(member.user.displayAvatarURL())
                .setTimestamp()
                .setFooter({ text: "ShieldGuard v10.0 • Anti-Raid Pro Engine" });

            await sendSecurityLog(guild, raidEmbed, client);
        }
        return { blocked };
    }

    return { blocked: false };
}

/**
 * 3. ANTI-SPAM, ANTI-PUB, ANTI-PHISHING, ANTI-CAPS & AUTO-MODÉRATION
 */
const webhookSpamMap = new Map();
const webhookDupMap = new Map();
const autoModNoticeCooldown = new Map();

async function sendAutoModNotice(channel, text) {
    if (!channel?.send) return;
    const now = Date.now();
    const last = autoModNoticeCooldown.get(channel.id) || 0;
    if (now - last < 4000) return;
    autoModNoticeCooldown.set(channel.id, now);
    try {
        const { ContainerBuilder, TextDisplayBuilder, MessageFlags } = require('discord.js');
        const box = new ContainerBuilder()
            .setAccentColor(0xEF4444)
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(`${text}\n-# 🛡️ ShieldGuard v10.0 • Protection Temps Réel`)
            );
        const msg = await channel.send({ components: [box], flags: MessageFlags.IsComponentsV2 }).catch(() => null);
        if (msg) setTimeout(() => msg.delete().catch(() => { }), 6000);
    } catch {
        const msg = await channel.send({ content: text }).catch(() => null);
        if (msg) setTimeout(() => msg.delete().catch(() => { }), 6000);
    }
}

/**
 * 🧹 Purge rapide en bloc de tous les messages récents d'un raider, bot ou webhook dans le salon
 */
async function purgeRecentMessagesByAuthor(channel, authorId, webhookId = null) {
    if (!channel?.messages?.fetch || !channel?.bulkDelete) return 0;
    try {
        const recent = await channel.messages.fetch({ limit: 50 }).catch(() => null);
        if (!recent?.size) return 0;
        const cutoff = Date.now() - 5 * 60 * 1000;
        const targets = recent.filter(m =>
            m.createdTimestamp >= cutoff &&
            (webhookId ? m.webhookId === webhookId : m.author?.id === authorId)
        );
        if (!targets.size) return 0;
        const deleted = await channel.bulkDelete(targets, true).catch(() => null);
        return deleted?.size || 0;
    } catch {
        return 0;
    }
}

/**
 * 🛡️ Analyse complète d'un message (Anti-Token, Anti-Webhook, Honeypot, Anti-Pub, BadWords, Anti-Spam, Anti-Mass-Mention)
 */
async function handleMessageSecurity(message, client) {
    if (!message.guild) return false;

    const guildId = message.guild.id;
    const now = Date.now();
    const config = getConfig(guildId);
    const isEn = getLanguage(guildId) === 'en';
    const content = (message.content || "").trim();
    const tokenRegex = /(mfa\.[a-zA-Z0-9_-]{84}|[a-zA-Z0-9_-]{24,28}\.[a-zA-Z0-9_-]{6}\.[a-zA-Z0-9_-]{27,40})/g;

    // ==========================================
    // 🪝 0. PROTECTION WEBHOOKS TEMPS RÉEL (Anti-Spam, Anti-Token, Anti-Everyone, Anti-Invite)
    // ==========================================
    if (message.webhookId) {
        if (client?.user && message.author?.id === client.user.id) return false;

        // 0a. Anti-Token Leak via Webhook
        if (tokenRegex.test(content)) {
            await message.delete().catch(() => { });
            const tokenEmbed = new EmbedBuilder()
                .setColor(0xe74c3c)
                .setTitle(isEn ? "🛡️ Protection: Discord Token via Webhook" : "🛡️ Protection : Jeton Discord intercepté (Webhook)")
                .setDescription(isEn ? "A Discord token posted by a webhook was deleted immediately." : "Un jeton Discord publié par un webhook a été supprimé instantanément.")
                .addFields(
                    { name: "🪝 Webhook", value: `${message.author?.username || 'Webhook'} (\`${message.webhookId}\`)`, inline: true },
                    { name: isEn ? "📍 Channel" : "📍 Salon", value: `<#${message.channel.id}>`, inline: true }
                )
                .setTimestamp();
            await sendSecurityLog(message.guild, tokenEmbed, client);
            return true;
        }

        // 0b. Anti-Webhook Spam / Raid (5+ messages en 5s -> suppression + révocation du webhook)
        if (config.antiSpam !== false || config.antiWebhook !== false) {
            const whKey = `${guildId}-wh-${message.webhookId}`;
            const whTimestamps = (webhookSpamMap.get(whKey) || []).filter(t => now - t < 6000);
            whTimestamps.push(now);
            webhookSpamMap.set(whKey, whTimestamps);

            // Anti-Duplicate Webhook (2 messages identiques en 15s)
            const prevDup = webhookDupMap.get(whKey);
            let dupCount = 1;
            if (prevDup && prevDup.content === content && (now - prevDup.ts) < 15000) {
                dupCount = prevDup.count + 1;
            }
            webhookDupMap.set(whKey, { content, count: dupCount, ts: now });
            const isDuplicate = dupCount >= 2;

            const hasMassPing = /@(everyone|here)/i.test(content);
            const hasInvite = /(discord\.gg|discord\.com\/invite|discordapp\.com\/invite)\/[a-zA-Z0-9-]+/i.test(content);
            const hasScam = /(discord-gift|nitro-?free|steam-?gift|free-?nitro|discord\.gift|dlscord|discorcl)/i.test(content);
            const hasZalgo = config.antiZalgo !== false && /[\u0300-\u036F\u0483-\u0489\u1DC0-\u1DFF\u20D0-\u20FF\uFE20-\uFE2F]{3,}/.test(content);
            const hasManyNewlines = (content.match(/\n/g) || []).length >= 10;
            const hasManySpoilers = (content.match(/\|\|[\s\S]*?\|\|/g) || []).length >= 5;
            const normalizedBypass = content.toLowerCase().replace(/[?\-_.*~\u200B-\u200D\uFEFF\s]+/g, '');
            const hasRaidText = /(RAID BY|VERIFICATION ANTI-RAID)/i.test(content) || /(motinterdit|raidby|verificationantiraid)/i.test(normalizedBypass);
            const hasLink = config.antiLink === true && /https?:\/\/[^\s]+/i.test(content);
            const emojiMatches = content.match(/(\p{Emoji_Presentation}|\p{Extended_Pictographic}|<a?:[a-zA-Z0-9_]+:\d+>)/gu) || [];
            const isMassEmoji = config.antiMassEmoji !== false && emojiMatches.length >= (config.maxEmojis || 8);
            const letters = content.replace(/[^a-zA-ZÀ-ÿ]/g, '');
            const upperCount = (letters.match(/[A-ZÀ-ÖØ-Þ]/g) || []).length;
            const isCaps = config.antiCaps !== false && letters.length >= 15 && (upperCount / letters.length) >= 0.7;
            const isLongMsg = config.antiLongMessage !== false && content.length >= (config.maxMessageLength || 800);

            if (whTimestamps.length >= 3 || (config.antiWebhook !== false && (isDuplicate || hasMassPing || hasInvite || hasScam || hasZalgo || hasManyNewlines || hasManySpoilers || hasRaidText || hasLink || isMassEmoji || isCaps || isLongMsg))) {
                await message.delete().catch(() => { });
                const purgedCount = await purgeRecentMessagesByAuthor(message.channel, null, message.webhookId);
                let deletedHook = false;
                if ((whTimestamps.length >= 3 || isDuplicate || hasMassPing || hasScam || hasRaidText) && config.antiWebhook !== false && message.channel?.fetchWebhooks) {
                    const hooks = await message.channel.fetchWebhooks().catch(() => null);
                    const targetHook = hooks?.get(message.webhookId);
                    if (targetHook) {
                        await targetHook.delete('ShieldGuard Anti-Webhook Raid/Scam/MassPing').then(() => { deletedHook = true; }).catch(() => { });
                    }
                    webhookSpamMap.delete(whKey);
                }
                const reasonLabel = whTimestamps.length >= 3 ? 'Spam/Raid' : isDuplicate ? 'Duplicate (x2)' : hasMassPing ? '@everyone/@here' : hasInvite ? 'Anti-Invite' : hasScam ? 'Anti-Scam' : hasZalgo ? 'Anti-Zalgo' : hasManyNewlines ? 'Newline Flood' : hasManySpoilers ? 'Spoiler Flood' : hasRaidText ? 'Anti-Raid' : hasLink ? 'Anti-Link' : isMassEmoji ? 'Emoji Flood' : isCaps ? 'Anti-Caps' : 'Long Message';
                const whLogKey = `${guildId}-whlog-${message.webhookId}`;
                if (now - (spamCooldowns.get(whLogKey) || 0) >= 15000) {
                    spamCooldowns.set(whLogKey, now);
                    const excerpt = content ? `\`\`\`${content.replace(/`/g, "'").slice(0, 140)}\`\`\`` : '`—`';
                    const whEmbed = new EmbedBuilder()
                        .setColor(0xEF4444)
                        .setTitle(isEn ? `🪝 Anti-Webhook Raid Blocked` : `🪝 Raid Webhook Bloqué`)
                        .addFields(
                            { name: '🪝 Webhook', value: `${message.author?.username || 'Webhook'} (\`${message.webhookId}\`)`, inline: true },
                            { name: isEn ? '📍 Channel' : '📍 Salon', value: `<#${message.channel.id}>`, inline: true },
                            { name: isEn ? '⚠️ Trigger' : '⚠️ Détection', value: `\`${reasonLabel}\``, inline: true },
                            { name: isEn ? '🧹 Messages Purged' : '🧹 Messages Purgés', value: `\`${purgedCount + 1}\``, inline: true },
                            { name: isEn ? '🛡️ Sanction' : '🛡️ Action', value: deletedHook ? (isEn ? '🗑️ Webhook deleted' : '🗑️ Webhook supprimé') : (isEn ? '🧹 Messages wiped' : '🧹 Messages effacés'), inline: true },
                            { name: isEn ? '📝 Blocked Excerpt' : '📝 Extrait bloqué', value: excerpt, inline: false }
                        )
                        .setFooter({ text: 'ShieldGuard v10.0 • Rapport Anti-Raid' })
                        .setTimestamp();
                    await sendSecurityLog(message.guild, whEmbed, client);
                }
                await sendAutoModNotice(
                    message.channel,
                    isEn
                        ? `🛡️ **ShieldGuard AutoMod** — Webhook blocked (**${reasonLabel}**).`
                        : `🛡️ **ShieldGuard AutoMod** — Webhook bloqué (**${reasonLabel}**).`
                );
                return true;
            }
        }
        return false;
    }

    if (!message.author) return false;

    // ==========================================
    // 🤖 0c. PROTECTION BOTS EXTERNES MALVEILLANTS (Raid, Spam, Pub, Mass-Ping, Caps)
    // ==========================================
    if (message.author.bot) {
        if (client?.user && message.author.id === client.user.id) return false;
        if (isAntiNukeWhitelisted(message.guild, message.author.id, client, config)) return false;

        if (tokenRegex.test(content)) {
            await message.delete().catch(() => {});
            return true;
        }

        const botKey = `${guildId}-bot-${message.author.id}`;
        const botTs = (webhookSpamMap.get(botKey) || []).filter(t => now - t < 6000);
        botTs.push(now);
        webhookSpamMap.set(botKey, botTs);

        const prevBotDup = webhookDupMap.get(botKey);
        let botDupCount = 1;
        if (prevBotDup && prevBotDup.content === content && (now - prevBotDup.ts) < 15000) {
            botDupCount = prevBotDup.count + 1;
        }
        webhookDupMap.set(botKey, { content, count: botDupCount, ts: now });

        const botMassPing = /@(everyone|here)/i.test(content);
        const botInvite = /(discord\.gg|discord\.com\/invite|discordapp\.com\/invite)\/[a-zA-Z0-9-]+/i.test(content);
        const botScam = /(discord-gift|nitro-?free|steam-?gift|free-?nitro|discord\.gift|dlscord|discorcl)/i.test(content);
        const botNorm = content.toLowerCase().replace(/[?\-_.*~\u200B-\u200D\uFEFF\s]+/g, '');
        const botRaidText = /(RAID BY|VERIFICATION ANTI-RAID)/i.test(content) || /(motinterdit|raidby|verificationantiraid)/i.test(botNorm);
        const botLetters = content.replace(/[^a-zA-ZÀ-ÿ]/g, '');
        const botUpper = (botLetters.match(/[A-ZÀ-ÖØ-Þ]/g) || []).length;
        const botCaps = config.antiCaps !== false && botLetters.length >= 15 && (botUpper / botLetters.length) >= 0.7;
        const botEmojiMatches = content.match(/(\p{Emoji_Presentation}|\p{Extended_Pictographic}|<a?:[a-zA-Z0-9_]+:\d+>)/gu) || [];
        const botMassEmoji = config.antiMassEmoji !== false && botEmojiMatches.length >= (config.maxEmojis || 8);
        const botLongMsg = config.antiLongMessage !== false && content.length >= (config.maxMessageLength || 800);
        const botZalgo = config.antiZalgo !== false && /[\u0300-\u036F\u0483-\u0489\u1DC0-\u1DFF\u20D0-\u20FF\uFE20-\uFE2F]{3,}/.test(content);
        const botNewlines = (content.match(/\n/g) || []).length >= 10;

        if (botTs.length >= 3 || botDupCount >= 2 || botMassPing || botInvite || botScam || botRaidText || botCaps || botMassEmoji || botLongMsg || botZalgo || botNewlines) {
            await message.delete().catch(() => {});
            const purgedCount = await purgeRecentMessagesByAuthor(message.channel, message.author.id, null);
            const reasonLabel = botTs.length >= 3 ? 'Bot Flood/Raid' : botRaidText ? 'Raid Text' : botMassPing ? '@everyone/@here' : botScam ? 'Scam/Phishing' : botInvite ? 'Anti-Invite' : botDupCount >= 2 ? 'Duplicate Spam' : botMassEmoji ? 'Emoji Flood' : botLongMsg ? 'Long Message' : botZalgo ? 'Anti-Zalgo' : botNewlines ? 'Newline Flood' : 'Anti-Caps';
            let kickedBot = false;
            if ((botTs.length >= 3 || botDupCount >= 2 || botMassPing || botScam || botRaidText || botMassEmoji || botLongMsg) && message.member?.kickable && config.antiRaid !== false) {
                await message.member.kick(`ShieldGuard Anti-Raid: Malicious bot (${reasonLabel})`).then(() => { kickedBot = true; }).catch(() => {});
                webhookSpamMap.delete(botKey);
            }
            const botLogKey = `${guildId}-botlog-${message.author.id}`;
            if (now - (spamCooldowns.get(botLogKey) || 0) >= 15000) {
                spamCooldowns.set(botLogKey, now);
                const excerpt = content ? `\`\`\`${content.replace(/`/g, "'").slice(0, 140)}\`\`\`` : '`—`';
                const botEmbed = new EmbedBuilder()
                    .setColor(0xEF4444)
                    .setTitle(isEn ? `🤖 Malicious Bot Raid Blocked` : `🤖 Raid Bot Externe Bloqué`)
                    .addFields(
                        { name: '🤖 Bot', value: `**${message.author.tag}** (\`${message.author.id}\`)`, inline: true },
                        { name: isEn ? '📍 Channel' : '📍 Salon', value: `<#${message.channel.id}>`, inline: true },
                        { name: isEn ? '⚠️ Trigger' : '⚠️ Détection', value: `\`${reasonLabel}\``, inline: true },
                        { name: isEn ? '🧹 Messages Purged' : '🧹 Messages Purgés', value: `\`${purgedCount + 1}\``, inline: true },
                        { name: isEn ? '🛡️ Sanction' : '🛡️ Action', value: kickedBot ? (isEn ? '👢 Bot Kicked' : '👢 Bot Expulsé') : (isEn ? '🧹 Messages Wiped' : '🧹 Messages Effacés'), inline: true },
                        { name: isEn ? '📝 Blocked Excerpt' : '📝 Extrait bloqué', value: excerpt, inline: false }
                    )
                    .setFooter({ text: 'ShieldGuard v10.0 • Rapport Anti-Raid' })
                    .setTimestamp();
                await sendSecurityLog(message.guild, botEmbed, client);
            }
            await sendAutoModNotice(
                message.channel,
                isEn
                    ? `🛡️ **ShieldGuard Anti-Raid** — Rogue bot **${message.author.username}** blocked (**${reasonLabel}**).`
                    : `🛡️ **ShieldGuard Anti-Raid** — Bot externe **${message.author.username}** bloqué (**${reasonLabel}**).`
            );
            return true;
        }
        return false;
    }

    const member = message.member;
    if (!member) return false;

    const userId = message.author.id;
    const key = `${guildId}-${userId}`;

    // ==========================================
    // 🛡️ 1. PROTECTION ANTI-TOKEN LEAK (même pour le staff !)
    // ==========================================
    if (tokenRegex.test(content)) {
        await message.delete().catch(() => { });

        await message.author.send({
            content: isEn
                ? `⚠️ **SECURITY ALERT:** You posted a confidential Discord token in **${message.guild.name}**.\nYour message was immediately deleted to protect your account. Reset your token immediately!`
                : `⚠️ **ALERTE SÉCURITÉ :** Tu as publié un jeton (token) Discord confidentiel sur **${message.guild.name}**.\nTon message a été immédiatement supprimé pour protéger ton compte. Régénère ce jeton au plus vite !`
        }).catch(() => { });

        const tokenEmbed = new EmbedBuilder()
            .setColor(0xe74c3c)
            .setTitle(isEn ? "🛡️ Protection: Discord Token Intercepted" : "🛡️ Protection : Jeton Discord intercepté")
            .setDescription(
                isEn
                    ? "A confidential Discord token was detected and deleted immediately."
                    : "Un jeton d'accès confidentiel a été supprimé instantanément."
            )
            .addFields(
                { name: isEn ? "👤 Author" : "👤 Auteur", value: `${message.author.tag} (\`${message.author.id}\`)`, inline: true },
                { name: isEn ? "📍 Channel" : "📍 Salon", value: `<#${message.channel.id}>`, inline: true }
            )
            .setTimestamp();

        await sendSecurityLog(message.guild, tokenEmbed, client);
        return true;
    }

    // ==========================================
    // 🔐 1.5 MOTEUR CYBERSÉCURITÉ AVANCÉ (DLP Secrets, Anti-Malware, IP-Logger, Punycode, OAuth2)
    // ==========================================
    try {
        const cyberRes = cyberSecurity.scanMessage(message, { isStaff: isStaff(member) });
        if (cyberRes?.threat) {
            await message.delete().catch(() => {});
            cyberSecurity.recordCyberEvent(guildId, cyberRes.type, cyberRes.severity, message.author.id, cyberRes.detail);

            const reasonText = isEn ? cyberRes.labelEn : cyberRes.labelFr;
            let actionApplied = isEn ? '🗑️ Message deleted' : '🗑️ Message supprimé';

            if (cyberRes.isDlp) {
                await message.author.send({
                    content: isEn
                        ? `🔐 **CYBERSECURITY DLP ALERT:** You posted a sensitive secret (**${cyberRes.detail}**) in **${message.guild.name}**. Your message was instantly deleted — rotate/revoke this credential immediately!`
                        : `🔐 **ALERTE CYBERSÉCURITÉ DLP :** Tu as publié un secret sensible (**${cyberRes.detail}**) sur **${message.guild.name}**. Ton message a été supprimé instantanément — révoque et régénère cette clé au plus vite !`
                }).catch(() => {});
                actionApplied = isEn ? '🗑️ Deleted + Private DLP Warning' : '🗑️ Supprimé + Alerte MP DLP';
            } else if (cyberRes.action === 'delete_quarantine' && member?.moderatable) {
                const qOk = await quarantineManager.quarantineMember(member, `[ShieldGuard Cyber] ${reasonText}`, client).then(() => true).catch(() => false);
                if (qOk) {
                    actionApplied = isEn ? '🔒 Quarantined (Malware/Stealer)' : '🔒 Mis en Quarantaine (Malware/Stealer)';
                } else {
                    await member.timeout(30 * 60 * 1000, `[ShieldGuard Cyber] ${reasonText}`).catch(() => {});
                    actionApplied = isEn ? '⏱️ Timeout 30m' : '⏱️ Exclu temporairement 30m';
                }
            } else if (cyberRes.action === 'delete_timeout' && member?.moderatable) {
                await member.timeout(15 * 60 * 1000, `[ShieldGuard Cyber] ${reasonText}`).catch(() => {});
                actionApplied = isEn ? '⏱️ Timeout 15m' : '⏱️ Exclu temporairement 15m';
            } else if (cyberRes.action === 'delete_warn') {
                warnStore.addWarn(guildId, message.author.id, client.user.id, `[Cyber] ${reasonText}`);
                actionApplied = isEn ? '⚠️ Deleted + Warning' : '⚠️ Supprimé + Avertissement';
            }

            const cyberEmbed = new EmbedBuilder()
                .setColor(cyberRes.severity === 'critical' ? 0xEF4444 : 0xF59E0B)
                .setTitle(isEn ? '🔐 ShieldGuard CyberDefense • Threat Neutralized' : '🔐 ShieldGuard CyberDéfense • Menace Neutralisée')
                .setDescription(`**${reasonText}**`)
                .addFields(
                    { name: isEn ? '👤 Author' : '👤 Auteur', value: `${message.author.tag} (\`${message.author.id}\`)`, inline: true },
                    { name: isEn ? '📍 Channel' : '📍 Salon', value: `<#${message.channel.id}>`, inline: true },
                    { name: isEn ? '⚡ Severity' : '⚡ Gravité', value: `\`${String(cyberRes.severity || 'high').toUpperCase()}\``, inline: true },
                    { name: isEn ? '🛡️ Action' : '🛡️ Action', value: actionApplied, inline: true },
                    { name: isEn ? '🔎 Signature' : '🔎 Signature', value: `\`${cyberRes.type}\``, inline: true }
                )
                .setFooter({ text: 'ShieldGuard v10.0 • Moteur Cybersécurité & DLP' })
                .setTimestamp();

            await sendSecurityLog(message.guild, cyberEmbed, client);
            if (!cyberRes.isDlp) {
                await sendAutoModNotice(
                    message.channel,
                    isEn
                        ? `🔐 **ShieldGuard CyberDefense** — <@${message.author.id}>: **${reasonText}**.`
                        : `🔐 **ShieldGuard CyberDéfense** — <@${message.author.id}> : **${reasonText}**.`
                );
            }
            return true;
        }
    } catch (cyErr) {
        console.error('[CYBER] Erreur scanMessage:', cyErr.message);
    }

    // ==========================================
    // 🍯 2. POT DE MIEL CUSTOM (HONEYPOT TRAP)
    // ==========================================
    if (config.honeypotChannel && message.channel.id === config.honeypotChannel) {
        if (!isStaff(member)) {
            await message.delete().catch(() => { });
            const action = config.honeypotAction || 'ban';
            let sanctionName = isEn ? "Permanent Ban" : "Bannissement Définitif";

            try {
                if (action === 'kick' && member.kickable) {
                    await member.kick('[ShieldGuard Honeypot] Triggered honeypot trap channel').catch(() => { });
                    sanctionName = isEn ? "Immediate Kick" : "Expulsion Immédiate";
                } else if (action === 'timeout' && member.moderatable) {
                    await member.timeout(7 * 24 * 60 * 60 * 1000, '[ShieldGuard Honeypot] Triggered honeypot trap channel').catch(() => { });
                    sanctionName = isEn ? "7-Day Timeout" : "Sourdine 7 jours";
                } else if (member.bannable) {
                    await member.ban({ deleteMessageSeconds: 3600, reason: '[ShieldGuard Honeypot] Triggered honeypot trap channel' }).catch(() => { });
                    sanctionName = isEn ? "Permanent Ban" : "Bannissement Définitif";
                }
            } catch (err) {
                console.error("Erreur honeypot sanction:", err.message);
            }

            const honeypotAlert = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(isEn ? "🍯 SECURITY ALERT: Honeypot Trap Triggered!" : "🍯 ALERTE SÉCURITÉ : Piège Pot de Miel Déclenché !")
                .setDescription(
                    isEn
                        ? `A raider/selfbot posted a message in the trap channel <#${config.honeypotChannel}>.\nThe account was neutralized immediately.`
                        : `Un raider/selfbot a envoyé un message dans le salon piège <#${config.honeypotChannel}>.\nLe compte a été neutralisé sur-le-champ.`
                )
                .addFields(
                    { name: isEn ? "👤 User" : "👤 Utilisateur", value: `${message.author.tag} (\`${message.author.id}\`)`, inline: true },
                    { name: isEn ? "⚖️ Sanction Applied" : "⚖️ Sanction Appliquée", value: `\`${sanctionName}\``, inline: true },
                    { name: isEn ? "📅 Account Created" : "📅 Création du Compte", value: `<t:${Math.floor(message.author.createdTimestamp / 1000)}:R>`, inline: true },
                    { name: isEn ? "💬 Intercepted Message" : "💬 Message Intercepté", value: `\`\`\`${message.content.slice(0, 500) || (isEn ? '[No text]' : '[Aucun texte]')}\`\`\``, inline: false }
                )
                .setThumbnail(message.author.displayAvatarURL({ dynamic: true }))
                .setFooter({ text: "ShieldGuard Honeypot Engine • 24/7 Security", iconURL: client.user.displayAvatarURL() })
                .setTimestamp();

            await sendSecurityLog(message.guild, honeypotAlert, client);

            if (config.staffAlerts !== false) {
                const alertMsg = await message.channel.send({
                    content: isEn
                        ? `🍯 **TRAP TRIGGERED:** ${message.author} triggered the honeypot and was sanctioned (\`${sanctionName}\`).`
                        : `🍯 **ALERTE PIÈGE :** ${message.author} a déclenché le pot de miel et a été sanctionné (\`${sanctionName}\`).`
                }).catch(() => null);
                if (alertMsg) setTimeout(() => alertMsg.delete().catch(() => { }), 6000);
            }
            return true;
        }
    }

    if (isStaff(member)) return false;

    // Vérification des exceptions Auto-Mod (salons / rôles autorisés)
    const bypassChannels = Array.isArray(config.automodBypassChannels) ? config.automodBypassChannels : [];
    const bypassRoles = Array.isArray(config.automodBypassRoles) ? config.automodBypassRoles : [];
    const isBypassed = bypassChannels.includes(message.channel.id) ||
        bypassRoles.some(rId => member.roles?.cache?.has(rId));

    // ==========================================
    // 🤬 2.5 FILTRE MOTS INTERDITS (CUSTOM BAD WORDS)
    // ==========================================
    const badWords = Array.isArray(config.badWords) ? config.badWords : [];
    if (!isBypassed && badWords.length > 0 && content) {
        const normalized = content
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/@/g, 'a');

        const matchedWord = badWords.find(w => {
            const cleanW = String(w).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
            if (!cleanW) return false;
            const escaped = cleanW.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(normalized);
        });

        if (matchedWord) {
            await message.delete().catch(() => { });
            await applyAutoModSanction(
                member,
                isEn ? `Banned word detected (\`${matchedWord}\`)` : `Mot interdit détecté (\`${matchedWord}\`)`,
                client
            );
            const warnMsg = await message.channel.send({
                content: isEn
                    ? `🚫 ${message.author}, watch your language! Prohibited words are automatically filtered.`
                    : `🚫 ${message.author}, surveille ton langage ! Les mots interdits sont automatiquement filtrés.`
            }).catch(() => null);
            if (warnMsg) setTimeout(() => warnMsg.delete().catch(() => { }), 5000);
            return true;
        }
    }

    if (isBypassed) return false;

    // ==========================================
    // 🧱 2.75 ANTI-NEWLINE FLOOD, ANTI-SPOILER FLOOD & ANTI-LONG MESSAGE (Membres)
    // ==========================================
    if (config.antiSpam !== false) {
        const memNewlines = (content.match(/\n/g) || []).length >= 10;
        const memSpoilers = (content.match(/\|\|[\s\S]*?\|\|/g) || []).length >= 5;
        const memLong = config.antiLongMessage !== false && content.length >= (config.maxMessageLength || 800);
        if (memNewlines || memSpoilers || memLong) {
            await message.delete().catch(() => { });
            const reason = memNewlines ? (isEn ? 'Newline Flood' : 'Flood de sauts de ligne') : memSpoilers ? (isEn ? 'Spoiler Flood' : 'Flood de spoilers') : (isEn ? 'Long Message' : 'Message trop long');
            await sendAutoModNotice(message.channel, isEn ? `🛡️ **ShieldGuard AutoMod** — ${message.author}, message blocked (**${reason}**).` : `🛡️ **ShieldGuard AutoMod** — ${message.author}, message bloqué (**${reason}**).`);
            return true;
        }
    }

    // ==========================================
    // 🧠 2.8 AUTO-MODÉRATION IA TEMPS RÉEL (PREMIUM / VIP)
    // ==========================================
    if (config.aiModEnabled && content && subManager.hasFeature(guildId, 'ai_mod')) {
        const aiRes = await aiModeration.analyzeMessage(content, config.aiModSensitivity || 'medium');
        if (aiRes.flagged) {
            await message.delete().catch(() => {});
            const esc = aiModeration.recordViolation(guildId, member.id, aiRes.category, aiRes.score);
            const aiAction = config.aiModAction || 'timeout';
            let appliedSanction = 'Suppression';
            if ((aiAction === 'quarantine' || esc.recommendedAction === 'quarantine') && config.quarantineRole) {
                await quarantineManager.quarantineMember(message.guild, member, 'ShieldGuard AI-Mod', `${aiRes.category} (${Math.round(aiRes.score * 100)}%)`).catch(() => {});
                appliedSanction = 'Quarantaine';
            } else if (esc.recommendedAction === 'timeout_1h' && member.moderatable) {
                await member.timeout(60 * 60 * 1000, `[ShieldGuard AI-Mod Escalation #${esc.count}] ${aiRes.category}`).catch(() => {});
                appliedSanction = 'Timeout 1h (Escalade IA)';
            } else if ((aiAction === 'timeout' || esc.recommendedAction === 'timeout_10m') && member.moderatable) {
                await member.timeout(15 * 60 * 1000, `[ShieldGuard AI-Mod] ${aiRes.category}`).catch(() => {});
                appliedSanction = 'Timeout 15m';
            }
            await applyAutoModSanction(
                member,
                isEn ? `AI Moderation: ${aiRes.category} (${Math.round(aiRes.score * 100)}%) • ${appliedSanction}` : `Auto-Mod IA : ${aiRes.category} (${Math.round(aiRes.score * 100)}%) • ${appliedSanction}`,
                client
            );
            const aiWarn = await message.channel.send({
                content: isEn
                    ? `🧠 ${message.author}, your message was intercepted by **ShieldGuard AI Moderation** (\`${aiRes.category}\` • **${appliedSanction}**).`
                    : `🧠 ${message.author}, ton message a été intercepté par l'**Auto-Modération IA ShieldGuard** (\`${aiRes.category}\` • **${appliedSanction}**).`
            }).catch(() => null);
            if (aiWarn) setTimeout(() => aiWarn.delete().catch(() => {}), 5000);
            return true;
        }
    }

    // ==========================================
    // 🛡️ 2B. ANTI-INVITATIONS DISCORD, ANTI-ZALGO & ANTI-MASS-EMOJI
    // ==========================================
    if (config.antiInvite && /(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord\.com\/invite|discordapp\.com\/invite)\/[a-zA-Z0-9-]+/i.test(content)) {
        await message.delete().catch(() => {});
        await applyAutoModSanction(member, isEn ? 'Unauthorized Discord invite link' : 'Publicité / Invitation Discord non autorisée', client);
        const invWarn = await message.channel.send({
            content: isEn ? `🚫 ${message.author}, Discord server invites are not allowed here.` : `🚫 ${message.author}, les invitations Discord sont interdites ici.`
        }).catch(() => null);
        if (invWarn) setTimeout(() => invWarn.delete().catch(() => {}), 5000);
        return true;
    }

    if (config.antiZalgo && /[\u0300-\u036f\u0483-\u0489\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]{5,}/.test(content)) {
        await message.delete().catch(() => {});
        await applyAutoModSanction(member, isEn ? 'Zalgo / crash unicode text' : 'Texte Zalgo / Unicode anti-lag bloqué', client);
        const zalWarn = await message.channel.send({
            content: isEn ? `🛡️ ${message.author}, laggy Zalgo/Unicode characters are blocked.` : `🛡️ ${message.author}, les caractères Zalgo/Unicode sont bloqués.`
        }).catch(() => null);
        if (zalWarn) setTimeout(() => zalWarn.delete().catch(() => {}), 5000);
        return true;
    }

    if (config.antiMassEmoji) {
        const emojiMatches = content.match(/(?:<a?:\w+:\d+>|\p{Extended_Pictographic})/gu) || [];
        if (emojiMatches.length >= 12) {
            await message.delete().catch(() => {});
            await applyAutoModSanction(member, isEn ? `Mass emoji spam (${emojiMatches.length})` : `Spam massif d'émojis (${emojiMatches.length})`, client);
            const emWarn = await message.channel.send({
                content: isEn ? `🛑 ${message.author}, too many emojis in a single message.` : `🛑 ${message.author}, trop d'émojis dans un seul message.`
            }).catch(() => null);
            if (emWarn) setTimeout(() => emWarn.delete().catch(() => {}), 5000);
            return true;
        }
    }

    // ==========================================
    // 🎣 3. ANTI-PHISHING, SCAMS NITRO/CRYPTO, MALWARE, TOKEN LEAK, SPOOFED LINKS & COMPTES PIRATÉS
    // ==========================================
    const cleanContent = deobfuscateText(content);

    // 3.0 Protection Anti-Fuite de Token Discord (supprime instantanément tout token exposé)
    const tokenLeakRegex = /\b([MN][A-Za-z\d]{23,28}\.[\w-]{6}\.[\w-]{27,40}|mfa\.[\w-]{80,})\b/;
    if (tokenLeakRegex.test(cleanContent)) {
        await message.delete().catch(() => {});
        await message.author.send(
            isEn
                ? `🚨 **URGENT (${guild.name})** — You just posted a Discord Token in public chat! ShieldGuard deleted it immediately. Change your Discord password right now to invalidate that token.`
                : `🚨 **URGENT (${guild.name})** — Un **Token Discord** vient d'être posté dans votre message ! ShieldGuard l'a supprimé instantanément. Changez votre mot de passe Discord immédiatement pour révoquer ce token.`
        ).catch(() => {});
        await sendAutoModNotice(
            message.channel,
            isEn
                ? `🔐 **ShieldGuard Anti-Token-Leak** — Exposed Discord token from **${message.author.username}** deleted immediately for account safety.`
                : `🔐 **ShieldGuard Anti-Token-Leak** — Token Discord exposé par **${message.author.username}** supprimé instantanément par sécurité.`
        );
        return true;
    }

    // 3.0b Protection Anti-Sticker Flood (>= 3 stickers en < 8s)
    if (config.antiSpam !== false && message.stickers?.size > 0) {
        const sKey = `${guild.id}-${message.author.id}`;
        const nowSt = Date.now();
        const sArr = (stickerTrackers.get(sKey) || []).filter(t => nowSt - t < 8000);
        sArr.push(nowSt);
        stickerTrackers.set(sKey, sArr);
        if (sArr.length >= 3) {
            stickerTrackers.delete(sKey);
            await message.delete().catch(() => {});
            await purgeRecentMessagesByAuthor(message.channel, message.author.id).catch(() => {});
            await applyAutoModSanction(member, isEn ? "Sticker flood spam" : "Spam massif de stickers", client);
            await sendAutoModNotice(message.channel, isEn ? `🛑 **ShieldGuard Anti-Spam** — Sticker flood from **${message.author.username}** blocked.` : `🛑 **ShieldGuard Anti-Spam** — Spam de stickers de **${message.author.username}** bloqué.`);
            return true;
        }
    }

    // 3.0c Protection Liens Markdown Masqués / Spoofing ([https://discord.com](https://scam.ru))
    const spoofed = hasSpoofedMarkdownLink(cleanContent);
    if (config.antiLink !== false && spoofed) {
        await message.delete().catch(() => {});
        await purgeRecentMessagesByAuthor(message.channel, message.author.id).catch(() => {});
        if (member?.moderatable) {
            await member.timeout(60 * 60 * 1000, `[ShieldGuard Anti-Phishing] Lien Markdown masqué (${spoofed.labelDomain} -> ${spoofed.targetDomain})`).catch(() => {});
        }
        await applyAutoModSanction(member, isEn ? `Spoofed phishing link (${spoofed.labelDomain} -> ${spoofed.targetDomain})` : `Lien phishing masqué (${spoofed.labelDomain} → ${spoofed.targetDomain})`, client);
        await sendAutoModNotice(
            message.channel,
            isEn
                ? `🚨 **ShieldGuard Anti-Phishing** — Disguised link from **${message.author.username}** (\`${spoofed.labelDomain}\` → \`${spoofed.targetDomain}\`) blocked.`
                : `🚨 **ShieldGuard Anti-Phishing** — Lien déguisé de **${message.author.username}** (\`${spoofed.labelDomain}\` → \`${spoofed.targetDomain}\`) bloqué et compte isolé.`
        );
        return true;
    }

    const scamDomainRegex = /(disccord|discorcl|dlscord|disc0rd|discoord|discort|dicsord|discord-app|discord-nitro|discord-gift|discord-drop|discord-claim|discord-gifts|discord\.ru|disccord\.ru|free-nitro|nitro-free|nitro-gift|gift-nitro|steamcommunty|steamcommnunity|steamcornmunity|steancommunity|steamcommunity-|steam-nitro|steam-gift|mrbeast-?crypto|grabify|iplogger|2no\.co|yip\.su|leak\.sx|bit\.ly|tinyurl\.com|cutt\.ly|is\.gd|shorturl\.at)/i;
    const scamTextRegex = /((?:free|3\s*months?)\s*(?:of\s*)?(?:discord\s*)?nitro.{0,45}(?:steam|gift|claim|click|offer|welcome))|((?:mrbeast|elon\s*musk|casino|crypto|usdt|btc).{0,45}(?:bonus|promo\s*code|withdraw|withdrawal\s*success|\$2[,.]?500|\$1[,.]?000))|((?:@everyone|@here).{0,45}(?:nitro|steam\s*store|free\s*gift|crypto|withdraw|\$50|50\$))|((?:test|try)\s*my\s*(?:new\s*)?game.{0,45}(?:password|pass\s*:|\.zip|\.rar|\.exe))/i;
    const dangerousFileRegex = /\.(exe|scr|bat|cmd|vbs|msi|ps1|hta|lnk|jar|com|pif|dll|apk)$/i;

    const attachmentsList = [...(message.attachments?.values?.() || [])];
    const hasDangerousFile = attachmentsList.some(a => dangerousFileRegex.test(a.name || ''));
    const hasScamContent = scamDomainRegex.test(cleanContent) || scamTextRegex.test(cleanContent);

    // 3a. Blocage immédiat des fichiers malveillants (Stealers / RATs / .exe / .scr)
    if (hasDangerousFile && config.antiLink !== false) {
        await message.delete().catch(() => {});
        await applyAutoModSanction(
            member,
            isEn ? "Malicious executable file blocked (Stealer/RAT)" : "Fichier exécutable malveillant bloqué (Stealer/RAT)",
            client
        );
        await sendAutoModNotice(
            message.channel,
            isEn
                ? `🛡️ **ShieldGuard Anti-Malware** — Executable attachment from **${message.author.username}** blocked and deleted.`
                : `🛡️ **ShieldGuard Anti-Malware** — Fichier exécutable potentiellement malveillant envoyé par **${message.author.username}** supprimé.`
        );
        return true;
    }

    // 3b. Détection Comptes Piratés : Scam Crypto 4-Images Multi-Salons (même SANS texte) ou Spam Liens Multi-Salons
    const imgCount = attachmentsList.filter(a => /\.(png|jpe?g|webp|gif)$/i.test(a.name || '') || /^image\//i.test(a.contentType || '')).length;
    const hasAnyUrl = /https?:\/\/\S+/i.test(content);
    if (config.antiRaid !== false && (imgCount >= 3 || hasAnyUrl || hasScamContent)) {
        const cKey = `${guild.id}-${message.author.id}`;
        const nowTs = Date.now();
        const prev = (compromisedTrackers.get(cKey) || []).filter(e => nowTs - e.time < 25000);
        prev.push({ channelId: message.channel.id, time: nowTs, imgCount, hasLink: hasAnyUrl || hasScamContent });
        compromisedTrackers.set(cKey, prev);

        const uniqueChannels = new Set(prev.map(e => e.channelId));
        const multiImgBurst = prev.filter(e => e.imgCount >= 3);
        const multiImgChannels = new Set(multiImgBurst.map(e => e.channelId));
        const isCompromisedCrypto4Img = multiImgChannels.size >= 2 || multiImgBurst.length >= 2;
        const isCrossChannelLinkSpam = uniqueChannels.size >= 3 && prev.filter(e => e.hasLink).length >= 3;

        if (isCompromisedCrypto4Img || isCrossChannelLinkSpam) {
            compromisedTrackers.delete(cKey);
            await message.delete().catch(() => {});
            // Purge rétroactive dans TOUS les salons touchés par le compte piraté
            for (const chId of uniqueChannels) {
                const targetCh = guild.channels.cache.get(chId);
                if (targetCh && targetCh.isTextBased?.()) {
                    await purgeRecentMessagesByAuthor(targetCh, message.author.id).catch(() => {});
                }
            }
            const reasonTxt = isCompromisedCrypto4Img
                ? (isEn ? "Compromised account detected (Multi-channel 4-image Crypto/Casino scam)" : "Compte piraté détecté (Scam Crypto/Casino multi-images sur plusieurs salons)")
                : (isEn ? "Compromised account detected (Cross-channel phishing/link spam)" : "Compte piraté détecté (Spam de liens/phishing multi-salons)");

            if (member?.moderatable) {
                await member.timeout(24 * 60 * 60 * 1000, `[ShieldGuard Anti-Scam] ${reasonTxt}`).catch(() => {});
            }
            await message.author.send(
                isEn
                    ? `🛡️ **${guild.name}** — Your account was temporarily muted (24h) because it sent a suspicious multi-channel scam burst. Please change your Discord password and enable 2FA immediately.`
                    : `🛡️ **${guild.name}** — Votre compte a été mis en quarantaine (Timeout 24h) car il a diffusé un spam/scam sur plusieurs salons (compte probablement piraté). Changez votre mot de passe Discord et activez la double authentification (2FA) immédiatement.`
            ).catch(() => {});
            await sendSecurityLog(
                guild,
                client,
                isEn ? "🚨 Compromised Account Neutralized" : "🚨 Compte Piraté Neutralisé (Anti-Scam)",
                `${message.author} (\`${message.author.id}\`) — **${reasonTxt}**\n• **Salons nettoyés :** \`${uniqueChannels.size}\`\n• **Sanction :** Quarantaine Timeout 24h + purge complète des messages.`,
                0xED4245
            );
            await sendAutoModNotice(
                message.channel,
                isEn
                    ? `🚨 **ShieldGuard Anti-Scam** — Compromised account **${message.author.username}** neutralized (${uniqueChannels.size} channels cleaned, 24h quarantine).`
                    : `🚨 **ShieldGuard Anti-Scam** — Compte piraté **${message.author.username}** neutralisé (${uniqueChannels.size} salons nettoyés, quarantaine 24h).`
            );
            return true;
        }
    }

    // 3c. Phishing Nitro / Steam / Crypto Casino détecté directement sur le message
    if (config.antiLink !== false && hasScamContent) {
        await message.delete().catch(() => { });
        await purgeRecentMessagesByAuthor(message.channel, message.author.id).catch(() => {});
        if (member?.moderatable) {
            await member.timeout(60 * 60 * 1000, '[ShieldGuard Anti-Phishing] Lien ou message scam Nitro/Steam/Crypto').catch(() => {});
        }
        await applyAutoModSanction(
            member,
            isEn ? "Phishing / Nitro-Steam-Crypto scam detected" : "Phishing / Arnaque Nitro, Steam ou Crypto détectée",
            client
        );
        await sendAutoModNotice(
            message.channel,
            isEn
                ? `🚨 **ShieldGuard Anti-Phishing** — Scam message from **${message.author.username}** deleted and account quarantined.`
                : `🚨 **ShieldGuard Anti-Phishing** — Arnaque (Nitro/Steam/Crypto) de **${message.author.username}** supprimée et compte isolé.`
        );
        return true;
    }

    // ==========================================
    // 🧬 4. ANTI-ZALGO & TEXTE GLITCHÉ
    // ==========================================
    const zalgoRegex = /[\u0300-\u036f\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]{4,}/g;
    if (config.antiSpam !== false && zalgoRegex.test(content)) {
        await message.delete().catch(() => { });
        const warnAlert = await message.channel.send({
            content: isEn
                ? `⚠️ ${message.author}, glitched (Zalgo) text is not allowed on this server.`
                : `⚠️ ${message.author}, le texte glitché (Zalgo) est interdit sur le serveur.`
        }).catch(() => null);
        if (warnAlert) setTimeout(() => warnAlert.delete().catch(() => { }), 4000);
        return true;
    }

    // ==========================================
    // 📢 5. ANTI-PUB & INVITATIONS DÉGUISÉES
    // ==========================================
    const inviteRegex = /(discord\.(gg|io|me|li)|discordapp\.com\/invite|discord\.com\/invite|dsc\.gg|inv\.wtf|invite\.gg)\/[a-zA-Z0-9]+/i;
    if (config.antiLink !== false && inviteRegex.test(cleanContent)) {
        await message.delete().catch(() => { });
        await applyAutoModSanction(
            member,
            isEn ? "Unauthorized server invite / advertising" : "Publicité / Invitation non autorisée",
            client
        );

        const warnMsg = await message.channel.send({
            content: isEn
                ? `⚠️ ${message.author}, Discord server invites are not permitted here.`
                : `⚠️ ${message.author}, les invitations ne sont pas autorisées ici.`
        }).catch(() => null);
        if (warnMsg) setTimeout(() => warnMsg.delete().catch(() => { }), 5000);
        return true;
    }

    // ==========================================
    // 🔔 6. ANTI-MASS MENTIONS
    // ==========================================
    const mentionCount = message.mentions.users.size + message.mentions.roles.size;
    const hasEveryone = content.includes('@everyone') || content.includes('@here');

    if (config.antiMention !== false && (mentionCount >= 5 || (hasEveryone && !member.permissions.has(PermissionsBitField.Flags.MentionEveryone)))) {
        await message.delete().catch(() => { });
        await applyAutoModSanction(
            member,
            isEn ? "Abusive mass mentions" : "Mentions massives abusives",
            client
        );

        const alert = await message.channel.send({
            content: isEn
                ? `🚨 ${message.author} was sanctioned for abusive mass mentions.`
                : `🚨 ${message.author} a été sanctionné pour mention massive.`
        }).catch(() => null);
        if (alert) setTimeout(() => alert.delete().catch(() => { }), 5000);
        return true;
    }

    // ==========================================
    // 🔠 7. ANTI-CAPS LOCK FLOOD
    // ==========================================
    if (config.antiSpam !== false && content.length >= 15) {
        const lettersOnly = content.replace(/[^a-zA-Z]/g, '');
        if (lettersOnly.length >= 10) {
            const upper = lettersOnly.replace(/[^A-Z]/g, '').length;
            const ratio = upper / lettersOnly.length;
            if (ratio >= 0.75) {
                await message.delete().catch(() => { });
                const warnAlert = await message.channel.send({
                    content: isEn
                        ? `⚠️ ${message.author}, please avoid excessive CAPS LOCK.`
                        : `⚠️ ${message.author}, évite d'écrire en MAJUSCULES abusives.`
                }).catch(() => null);
                if (warnAlert) setTimeout(() => warnAlert.delete().catch(() => { }), 4000);
                return true;
            }
        }
    }

    // ==========================================
    // 🚨 7.5 ANTI-RAID CHAT COORDONNÉ (Botnet Multi-Comptes : 3+ comptes même message en 8s ou 4+ mass-pings en 10s)
    // ==========================================
    if (config.antiRaid !== false && content.length >= 5) {
        const chId = message.channel.id;
        const fp = deobfuscateText(content).toLowerCase().replace(/\s+/g, ' ').slice(0, 90);
        const hasPing = /@(everyone|here)|<@&\d+>/i.test(content) || (message.mentions?.users?.size || 0) >= 3;
        const chArr = (channelRaidTrackers.get(chId) || []).filter(e => now - e.time < 10000);
        chArr.push({ userId: message.author.id, msgId: message.id, fp, hasPing, time: now });
        channelRaidTrackers.set(chId, chArr);

        const sameFpEntries = chArr.filter(e => e.fp === fp && (now - e.time) < 8000);
        const distinctSameUsers = [...new Set(sameFpEntries.map(e => e.userId))];
        const pingEntries = chArr.filter(e => e.hasPing);
        const distinctPingUsers = [...new Set(pingEntries.map(e => e.userId))];

        if (distinctSameUsers.length >= 3 || distinctPingUsers.length >= 4) {
            const raidEntries = distinctSameUsers.length >= 3 ? sameFpEntries : pingEntries;
            const raiderIds = [...new Set(raidEntries.map(e => e.userId))];
            const msgIds = [...new Set(raidEntries.map(e => e.msgId).filter(Boolean))];
            channelRaidTrackers.delete(chId);
            activeRaidUntil.set(guildId, now + 3 * 60 * 1000);
            recordRaidMetric(guildId, 'chatRaidsBlocked', 1, `${raiderIds.length} raiders in #${message.channel.name}`);

            // 1. Purge instantanée en bloc de tous les messages du raid
            if (msgIds.length > 0 && typeof message.channel.bulkDelete === 'function') {
                await message.channel.bulkDelete(msgIds, true).catch(() => {});
            } else {
                await message.delete().catch(() => {});
            }

            // 2. Slowmode d'urgence temporaire (15s pendant 2 min) sur le salon attaqué
            if (typeof message.channel.setRateLimitPerUser === 'function') {
                const prevSlow = message.channel.rateLimitPerUser || 0;
                if (prevSlow < 15) {
                    await message.channel.setRateLimitPerUser(15, '[ShieldGuard Anti-Raid] Slowmode d\'urgence anti-raid chat').catch(() => {});
                    const restoreTimer = setTimeout(() => {
                        message.channel.setRateLimitPerUser(prevSlow, '[ShieldGuard Anti-Raid] Fin du slowmode d\'urgence').catch(() => {});
                    }, 2 * 60 * 1000);
                    if (typeof restoreTimer.unref === 'function') restoreTimer.unref();
                }
            }

            // 3. Pause native des invitations et MPs (15 min)
            if (typeof message.guild.setIncidentActions === 'function') {
                message.guild.setIncidentActions({
                    invitesDisabledUntil: new Date(now + 15 * 60 * 1000),
                    dmsDisabledUntil: new Date(now + 15 * 60 * 1000)
                }).catch(() => {});
            }

            // 4. Neutralisation simultanée de tous les raiders impliqués
            for (const rid of raiderIds) {
                const rm = message.guild.members.cache.get(rid) || await message.guild.members.fetch(rid).catch(() => null);
                if (!rm || rm.user?.bot || isStaff(rm)) continue;
                recordRaidMetric(guildId, 'raidersNeutralized', 1);
                if (config.quarantineRole) {
                    await quarantineManager.quarantineMember(message.guild, rm, 'ShieldGuard Anti-Raid Chat', 'Raid coordonné multi-comptes').catch(() => {});
                } else if (rm.moderatable) {
                    await rm.timeout(60 * 60 * 1000, '🚨 ShieldGuard: Raid coordonné multi-comptes').catch(() => {});
                }
            }

            const chatRaidEmbed = new EmbedBuilder()
                .setColor(0xEF4444)
                .setTitle(isEn ? '🚨 COORDINATED CHAT RAID NEUTRALIZED!' : '🚨 RAID CHAT COORDONNÉ NEUTRALISÉ !')
                .setDescription(isEn
                    ? `**${raiderIds.length} distinct accounts** launched a synchronized spam/ping raid in <#${chId}>.`
                    : `**${raiderIds.length} comptes distincts** ont lancé un raid synchronisé dans <#${chId}>.`)
                .addFields(
                    { name: isEn ? '🧹 Messages Purged' : '🧹 Messages Purgés', value: `\`${msgIds.length}\``, inline: true },
                    { name: isEn ? '🛡️ Raiders Neutralized' : '🛡️ Raiders Neutralisés', value: `\`${raiderIds.length}\``, inline: true },
                    { name: isEn ? '⏱️ Emergency Defense' : '⏱️ Défense d\'Urgence', value: isEn ? 'Slowmode 15s (2m) + Invites/DMs Paused (15m)' : 'Slowmode 15s (2m) + Invites/MPs en pause (15m)', inline: false }
                )
                .setFooter({ text: 'ShieldGuard v10.0 • Coordinated Raid Defense' })
                .setTimestamp();
            await sendSecurityLog(message.guild, chatRaidEmbed, client);
            await sendAutoModNotice(
                message.channel,
                isEn
                    ? `🚨 **ShieldGuard Anti-Raid** — Synchronized raid by **${raiderIds.length} accounts** neutralized (slowmode 15s active).`
                    : `🚨 **ShieldGuard Anti-Raid** — Raid synchronisé de **${raiderIds.length} comptes** neutralisé (slowmode 15s activé).`
            );
            return true;
        }
    }

    // ==========================================
    // 💬 8. ANTI-SPAM & FLOOD ADAPTATIF
    // ==========================================
    if (config.antiSpam === false) return false;

    if (spamCooldowns.has(key) && (now - spamCooldowns.get(key) < 15000)) {
        await message.delete().catch(() => { });
        return true;
    }

    if (!messageTrackers.has(key)) {
        messageTrackers.set(key, []);
    }

    const tracker = messageTrackers.get(key);
    if (!content) return false;

    tracker.push({ time: now, content });
    const recentMessages = tracker.filter(m => now - m.time < 7000);
    messageTrackers.set(key, recentMessages);

    let score = recentMessages.length;
    const sameMessages = recentMessages.filter(m => m.content === content).length;
    score += (sameMessages - 1) * 2;

    if (score >= 6) {
        await message.delete().catch(() => { });
        const purgedCount = await purgeRecentMessagesByAuthor(message.channel, message.author.id, null);
        await applyAutoModSanction(
            member,
            isEn ? `Rapid Spam / Flood (Score: ${score}, ${purgedCount + 1} msgs purged)` : `Spam / Flood rapide (Score: ${score}, ${purgedCount + 1} msgs purgés)`,
            client
        );

        await sendAutoModNotice(
            message.channel,
            isEn
                ? `⏳ ${message.author} sanctioned for spam (**${purgedCount + 1} messages purged**).`
                : `⏳ ${message.author} sanctionné pour spam (**${purgedCount + 1} messages purgés**).`
        );

        messageTrackers.delete(key);
        spamCooldowns.set(key, now);
        return true;
    }
    return false;
}

/**
 * 4. ANTI-NUKE : SUPPRESSION MASSIVE DE SALONS
 */
async function handleChannelDelete(channel, client) {
    const guild = channel.guild;
    if (!guild) return;

    const config = getConfig(guild.id);
    if (config.antiNuke === false) return;
    const isEn = getLanguage(guild.id) === 'en';

    try {
        await new Promise(r => setTimeout(r, 800));

        const entry = await findRecentAuditEntry(guild, AuditLogEvent.ChannelDelete, channel.id);
        if (!entry || !entry.executor) return;

        const executor = entry.executor;
        if (isAntiNukeWhitelisted(guild, executor.id, client, config)) return;

        const key = `${guild.id}-${executor.id}`;
        const now = Date.now();

        let track = nukeTrackers.get(key) || { channels: [], roles: [], bans: [] };
        track.channels.push(now);
        track.channels = track.channels.filter(t => now - t < 10000);
        nukeTrackers.set(key, track);

        if (track.channels.length >= 2) {
            const member = await guild.members.fetch(executor.id).catch(() => null);
            if (member) {
                await neutralizeAttacker(member, "Mass channel deletion", client);
            }

            const alertEmbed = new EmbedBuilder()
                .setColor(0x990000)
                .setTitle(isEn ? "🚨 ANTI-NUKE ALERT: CHANNEL DELETION BLOCKED" : "🚨 ALERTE ANTI-NUKE : SUPPRESSION DE SALONS BLOQUÉE")
                .setDescription(
                    isEn
                        ? `User **${executor.tag}** deleted **${track.channels.length} channels** in under 10 seconds.\nDangerous roles were immediately revoked and the account was neutralized.`
                        : `L'utilisateur **${executor.tag}** a supprimé **${track.channels.length} salons** en moins de 10 secondes.\nSes permissions ont été immédiatement révoquées et le compte a été neutralisé.`
                )
                .addFields(
                    { name: isEn ? "👤 Executor" : "👤 Responsable", value: `${executor.tag} (\`${executor.id}\`)`, inline: true },
                    { name: isEn ? "📁 Latest Channel" : "📁 Dernier salon", value: `${channel.name} (\`${channel.id}\`)`, inline: true }
                )
                .setTimestamp()
                .setFooter({ text: "ShieldGuard 24/7 • Anti-Nuke System" });

            await sendSecurityLog(guild, alertEmbed, client);
        }
    } catch (err) {
        console.error("Erreur handleChannelDelete:", err.message);
    }
}

/**
 * 5. ANTI-NUKE : SUPPRESSION MASSIVE DE RÔLES
 */
async function handleRoleDelete(role, client) {
    const guild = role.guild;
    if (!guild) return;

    const config = getConfig(guild.id);
    if (config.antiNuke === false) return;
    const isEn = getLanguage(guild.id) === 'en';

    try {
        await new Promise(r => setTimeout(r, 800));

        const entry = await findRecentAuditEntry(guild, AuditLogEvent.RoleDelete, role.id);
        if (!entry || !entry.executor) return;

        const executor = entry.executor;
        if (isAntiNukeWhitelisted(guild, executor.id, client, config)) return;

        const key = `${guild.id}-${executor.id}`;
        const now = Date.now();

        let track = nukeTrackers.get(key) || { channels: [], roles: [], bans: [] };
        track.roles.push(now);
        track.roles = track.roles.filter(t => now - t < 10000);
        nukeTrackers.set(key, track);

        if (track.roles.length >= 2) {
            const member = await guild.members.fetch(executor.id).catch(() => null);
            if (member) {
                await neutralizeAttacker(member, "Mass role deletion", client);
            }

            const alertEmbed = new EmbedBuilder()
                .setColor(0x990000)
                .setTitle(isEn ? "🚨 ANTI-NUKE ALERT: ROLE DELETION BLOCKED" : "🚨 ALERTE ANTI-NUKE : SUPPRESSION DE RÔLES BLOQUÉE")
                .setDescription(
                    isEn
                        ? `User **${executor.tag}** deleted **${track.roles.length} roles** in under 10 seconds.\nPermissions were revoked and the account was neutralized.`
                        : `L'utilisateur **${executor.tag}** a supprimé **${track.roles.length} rôles** en moins de 10 secondes.\nSes permissions ont été révoquées et le compte a été neutralisé.`
                )
                .addFields(
                    { name: isEn ? "👤 Executor" : "👤 Responsable", value: `${executor.tag} (\`${executor.id}\`)`, inline: true },
                    { name: isEn ? "🏷️ Latest Role" : "🏷️ Dernier rôle", value: `${role.name} (\`${role.id}\`)`, inline: true }
                )
                .setTimestamp()
                .setFooter({ text: "ShieldGuard 24/7 • Anti-Nuke System" });

            await sendSecurityLog(guild, alertEmbed, client);
        }
    } catch (err) {
        console.error("Erreur handleRoleDelete:", err.message);
    }
}

/**
 * 6. ANTI-NUKE : BANNISSEMENTS MASSIFS
 */
async function handleGuildBanAdd(ban, client) {
    const guild = ban.guild;
    if (!guild) return;

    const config = getConfig(guild.id);
    if (config.antiNuke === false) return;
    const isEn = getLanguage(guild.id) === 'en';

    try {
        await new Promise(r => setTimeout(r, 800));

        const entry = await findRecentAuditEntry(guild, AuditLogEvent.MemberBanAdd, ban.user.id);
        if (!entry || !entry.executor) return;

        const executor = entry.executor;
        if (isAntiNukeWhitelisted(guild, executor.id, client, config)) return;

        const key = `${guild.id}-${executor.id}`;
        const now = Date.now();

        let track = nukeTrackers.get(key) || { channels: [], roles: [], bans: [] };
        track.bans.push(now);
        track.bans = track.bans.filter(t => now - t < 10000);
        nukeTrackers.set(key, track);

        if (track.bans.length >= 3) {
            const member = await guild.members.fetch(executor.id).catch(() => null);
            if (member) {
                await neutralizeAttacker(member, "Suspicious mass bans", client);
            }

            const alertEmbed = new EmbedBuilder()
                .setColor(0x990000)
                .setTitle(isEn ? "🚨 ANTI-NUKE ALERT: MASS BANS BLOCKED" : "🚨 ALERTE ANTI-NUKE : BANNISSEMENTS MASSIFS BLOQUÉS")
                .setDescription(
                    isEn
                        ? `Moderator **${executor.tag}** banned **${track.bans.length} members** in under 10 seconds.\nPrivileges were revoked as a safety measure.`
                        : `Le modérateur **${executor.tag}** a banni **${track.bans.length} membres** en moins de 10 secondes.\nSes droits ont été révoqués par précaution.`
                )
                .addFields(
                    { name: isEn ? "👤 Moderator" : "👤 Modérateur", value: `${executor.tag} (\`${executor.id}\`)`, inline: true },
                    { name: isEn ? "🎯 Latest Target" : "🎯 Dernière cible", value: `${ban.user.tag} (\`${ban.user.id}\`)`, inline: true }
                )
                .setTimestamp()
                .setFooter({ text: "ShieldGuard 24/7 • Anti-Nuke System" });

            await sendSecurityLog(guild, alertEmbed, client);
        }
    } catch (err) {
        console.error("Erreur handleGuildBanAdd:", err.message);
    }
}

/**
 * 7. ANTI-GHOSTPING : DÉTECTION DES MENTIONS SUPPRIMÉES
 */
async function handleMessageDelete(message, client) {
    if (!message.guild || !message.author || message.author.bot) return;

    const mentions = message.mentions?.users;
    if (!mentions || mentions.size === 0) return;

    const age = Date.now() - message.createdTimestamp;
    if (age > 90000) return;

    const targets = mentions.filter(u => u.id !== message.author.id);
    if (targets.size === 0) return;

    const isEn = getLanguage(message.guild.id) === 'en';
    const ghostEmbed = new EmbedBuilder()
        .setColor(0xe67e22)
        .setTitle(isEn ? "👻 Anti-Ghostping Detection" : "👻 Détection Anti-Ghostping")
        .setDescription(
            isEn
                ? "A message containing mentions was quickly deleted."
                : "Un message contenant des mentions a été supprimé rapidement."
        )
        .addFields(
            { name: isEn ? "👤 Author" : "👤 Auteur", value: `${message.author.tag} (\`${message.author.id}\`)`, inline: true },
            { name: isEn ? "📍 Channel" : "📍 Salon", value: `<#${message.channel.id}>`, inline: true },
            { name: isEn ? "🎯 Targets" : "🎯 Cibles", value: targets.map(u => `${u.tag}`).join(', ').substring(0, 500), inline: false },
            { name: isEn ? "📝 Content" : "📝 Contenu", value: (message.content || (isEn ? "*Empty or media message*" : "*Message vide ou média*")).substring(0, 1024), inline: false }
        )
        .setTimestamp();

    await sendSecurityLog(message.guild, ghostEmbed, client);
}

/**
 * 8. LOGS COMPLETS : MODIFICATIONS DE MESSAGES
 */
async function handleMessageUpdate(oldMsg, newMsg, client) {
    if (!newMsg.guild || !newMsg.author || newMsg.author.bot) return;
    if (oldMsg.content === newMsg.content) return;

    // Rescanner le message modifié par mesure de sécurité
    await handleMessageSecurity(newMsg, client);

    const isEn = getLanguage(newMsg.guild.id) === 'en';
    const editEmbed = new EmbedBuilder()
        .setColor(0x3498db)
        .setTitle(isEn ? "✏️ Message Edited" : "✏️ Message Modifié")
        .addFields(
            { name: isEn ? "👤 Author" : "👤 Auteur", value: `${newMsg.author.tag} (\`${newMsg.author.id}\`)`, inline: true },
            { name: isEn ? "📍 Channel" : "📍 Salon", value: `<#${newMsg.channel.id}>`, inline: true },
            { name: isEn ? "🔴 Before" : "🔴 Avant", value: (oldMsg.content || (isEn ? "*Unknown*" : "*Inconnu*")).substring(0, 1000), inline: false },
            { name: isEn ? "🟢 After" : "🟢 Après", value: (newMsg.content || (isEn ? "*Empty*" : "*Vide*")).substring(0, 1000), inline: false }
        )
        .setTimestamp();

    const { sendCategoryLog } = require('./advancedLogger');
    await sendCategoryLog(newMsg.guild, 'messages', editEmbed, client);
}

/**
 * 9. CALCULATE SECURITY SCORE & DEFENSE POSTURE (0 - 100)
 */
function calculateSecurityScore(guild) {
    if (!guild) return { score: 0, grade: 'F', color: 0xED4245, checks: [] };
    const config = getConfig(guild.id) || {};
    const checks = [];
    let score = 0;

    // 1. Anti-Raid 24/7 (15 pts)
    const antiraidActive = config.antiRaid !== false;
    checks.push({
        id: 'antiraid',
        titleFr: 'Bouclier Anti-Raid 24/7',
        titleEn: 'Anti-Raid Shield 24/7',
        points: antiraidActive ? 15 : 0,
        max: 15,
        active: antiraidActive,
        detailFr: antiraidActive ? `Seuil : ${config.raidThreshold || 6} arrivées / 15s (${config.raidAction || 'timeout'})` : 'Désactivé',
        detailEn: antiraidActive ? `Threshold: ${config.raidThreshold || 6} joins / 15s (${config.raidAction || 'timeout'})` : 'Disabled'
    });
    if (antiraidActive) score += 15;

    // 2. ServerGuard — Protection Serveur, Catégories & Salons (15 pts)
    const protChans = Array.isArray(config.protectedChannels) ? config.protectedChannels.length : 0;
    const protCats = Array.isArray(config.protectedCategories) ? config.protectedCategories.length : 0;
    const guardActive = Boolean(config.protectServer || protChans > 0 || protCats > 0);
    checks.push({
        id: 'serverguard',
        titleFr: 'Protection Serveur, Catégories & Salons (/protect)',
        titleEn: 'Server, Category & Channel Guard (/protect)',
        points: guardActive ? 15 : 0,
        max: 15,
        active: guardActive,
        detailFr: guardActive ? `Serveur: ${config.protectServer ? 'ON' : 'OFF'} • ${protCats} cat • ${protChans} salons` : 'Non configuré (/protect)',
        detailEn: guardActive ? `Server: ${config.protectServer ? 'ON' : 'OFF'} • ${protCats} cat • ${protChans} channels` : 'Not configured (/protect)'
    });
    if (guardActive) score += 15;

    // 3. Pot de Miel / Honeypot (15 pts)
    const hpActive = Boolean(config.honeypotChannel && guild.channels.cache.has(config.honeypotChannel));
    checks.push({
        id: 'honeypot',
        titleFr: 'Piège Pot de Miel (Honeypot)',
        titleEn: 'Honeypot Trap Channel',
        points: hpActive ? 15 : 0,
        max: 15,
        active: hpActive,
        detailFr: hpActive ? `<#${config.honeypotChannel}> (${config.honeypotAction || 'ban'})` : 'Non configuré (/honeypot)',
        detailEn: hpActive ? `<#${config.honeypotChannel}> (${config.honeypotAction || 'ban'})` : 'Not configured (/honeypot)'
    });
    if (hpActive) score += 15;

    // 4. Captcha / Verification Engine (15 pts)
    let vActive = false;
    try {
        const vEngine = require('./verificationEngine');
        const vConf = vEngine.getConfigSync(guild.id);
        vActive = Boolean(vConf.enabled && vConf.roleId && guild.roles.cache.has(vConf.roleId));
    } catch { }
    checks.push({
        id: 'captcha',
        titleFr: 'Vérification Captcha Visuel à l\'arrivée',
        titleEn: 'Visual Entry Captcha Verification',
        points: vActive ? 15 : 0,
        max: 15,
        active: vActive,
        detailFr: vActive ? 'Vérification visuelle PNG active' : 'Désactivé (/setting)',
        detailEn: vActive ? 'Visual PNG captcha active' : 'Disabled (/setting)'
    });
    if (vActive) score += 15;

    // 5. Audit & Security Log Channel (15 pts)
    const hasCatLogs = Object.values(config.logsChannels || {}).some(id => guild.channels.cache.has(id));
    const logActive = Boolean((config.logChannel && guild.channels.cache.has(config.logChannel)) || hasCatLogs);
    checks.push({
        id: 'logs',
        titleFr: 'Logs Avancés & Audit de Sécurité (/logs)',
        titleEn: 'Advanced Multi-Category Logs (/logs)',
        points: logActive ? 15 : 0,
        max: 15,
        active: logActive,
        detailFr: logActive ? (hasCatLogs ? 'Multi-catégories actif' : `<#${config.logChannel}>`) : 'Non configuré (/logs auto-setup)',
        detailEn: logActive ? (hasCatLogs ? 'Multi-category active' : `<#${config.logChannel}>`) : 'Not configured (/logs auto-setup)'
    });
    if (logActive) score += 15;

    // 6. Anti-Bot Rogue & Nuke (10 pts)
    const antibotActive = config.antiBot !== false && config.antiNuke !== false;
    checks.push({
        id: 'antibot',
        titleFr: 'Anti-Bot Non Invité & Anti-Nuke',
        titleEn: 'Anti-Rogue Bot & Anti-Nuke',
        points: antibotActive ? 10 : 0,
        max: 10,
        active: antibotActive,
        detailFr: antibotActive ? 'Verrouillé (Expulsion auto + Anti-Nuke)' : 'Désactivé',
        detailEn: antibotActive ? 'Locked (Auto-kick + Anti-Nuke)' : 'Disabled'
    });
    if (antibotActive) score += 10;

    // 7. Anti-Phishing & Anti-Scam Links (10 pts)
    const antilinkActive = config.antiLink !== false;
    checks.push({
        id: 'antilink',
        titleFr: 'Filtre Phishing & Scams Nitro/Token',
        titleEn: 'Anti-Phishing & Token/Nitro Scams',
        points: antilinkActive ? 10 : 0,
        max: 10,
        active: antilinkActive,
        detailFr: antilinkActive ? 'Filtrage strict 24/7' : 'Désactivé',
        detailEn: antilinkActive ? 'Strict 24/7 link filtering' : 'Disabled'
    });
    if (antilinkActive) score += 10;

    // 8. Mode Nuit Vigilance 24/7 (5 pts)
    const nightActive = Boolean(config.nightMode);
    checks.push({
        id: 'nightmode',
        titleFr: 'Mode Nuit Vigilance 24/7',
        titleEn: 'Night Mode 24/7 Watchdog',
        points: nightActive ? 5 : 0,
        max: 5,
        active: nightActive,
        detailFr: nightActive ? (config.nightMode === 'auto' ? 'Automatique (23h-07h)' : 'Actif 24/7') : 'Désactivé (/setting)',
        detailEn: nightActive ? (config.nightMode === 'auto' ? 'Automatic (11 PM - 7 AM)' : 'Always active') : 'Disabled (/setting)'
    });
    if (nightActive) score += 5;

    let grade = 'F';
    let color = 0xED4245;
    if (score >= 90) { grade = 'S'; color = 0x2ecc71; }
    else if (score >= 75) { grade = 'A'; color = 0x2ecc71; }
    else if (score >= 55) { grade = 'B'; color = 0xf1c40f; }
    else if (score >= 35) { grade = 'C'; color = 0xe67e22; }

    return { score, grade, color, checks };
}

/**
 * 7. ANTI-THREAD / FORUM RAID (bloque le spam de création de fils/forums en rafale)
 */
async function handleThreadCreate(thread, client) {
    try {
        const guild = thread?.guild;
        if (!guild || !thread.ownerId || thread.ownerId === client.user?.id) return;
        const config = getConfig(guild.id) || {};
        if (config.antiRaid === false) return;

        const member = guild.members.cache.get(thread.ownerId) || await guild.members.fetch(thread.ownerId).catch(() => null);
        if (!member || isStaff(member, config)) return;

        const key = `${guild.id}-${thread.ownerId}`;
        const now = Date.now();
        const arr = (threadTrackers.get(key) || []).filter(e => now - e.time < 15000);
        arr.push({ threadId: thread.id, time: now });
        threadTrackers.set(key, arr);

        if (arr.length >= 3) {
            threadTrackers.delete(key);
            for (const entry of arr) {
                const th = guild.channels.cache.get(entry.threadId) || await guild.channels.fetch(entry.threadId).catch(() => null);
                if (th) await th.delete('[ShieldGuard Anti-Thread-Raid] Spam de fils bloqué').catch(() => {});
            }
            if (member.moderatable) {
                await member.timeout(24 * 60 * 60 * 1000, '[ShieldGuard Anti-Thread-Raid] Création massive de fils/threads').catch(() => {});
            }
            const embed = new EmbedBuilder()
                .setColor(0xEF4444)
                .setTitle('🧵 Anti-Thread Raid Déclenché')
                .setDescription(`${member} (\`${member.id}\`) a créé **${arr.length} fils en < 15s**.\n• **Action :** Tous les fils supprimés + Quarantaine Timeout 24h.`)
                .setTimestamp();
            await sendSecurityLog(guild, embed, client);
        }
    } catch (e) {
        console.error('[ANTI-THREAD] Erreur:', e.message);
    }
}

/**
 * 8. ANTI-VOICE-HOP RAID (bloque les allers-retours vocaux en rafale)
 */
async function handleVoiceHopRaid(oldState, newState, client) {
    try {
        const guild = newState?.guild || oldState?.guild;
        const member = newState?.member || oldState?.member;
        if (!guild || !member || member.user?.bot) return;
        if (oldState.channelId === newState.channelId) return;
        const config = getConfig(guild.id) || {};
        if (config.antiRaid === false || isStaff(member, config)) return;

        const key = `${guild.id}-${member.id}`;
        const now = Date.now();
        const arr = (voiceHopTrackers.get(key) || []).filter(t => now - t < 10000);
        arr.push(now);
        voiceHopTrackers.set(key, arr);

        if (arr.length >= 6) {
            voiceHopTrackers.delete(key);
            if (member.voice?.channelId) {
                await member.voice.disconnect('[ShieldGuard Anti-Voice-Raid] Spam vocal détecté').catch(() => {});
            }
            if (member.moderatable) {
                await member.timeout(10 * 60 * 1000, '[ShieldGuard Anti-Voice-Raid] Spam connexions/déconnexions vocales').catch(() => {});
            }
            const embed = new EmbedBuilder()
                .setColor(0xF59E0B)
                .setTitle('🔊 Anti-Voice-Hop Raid Bloqué')
                .setDescription(`${member} (\`${member.id}\`) a effectué **6+ changements vocaux en < 10s**.\n• **Action :** Déconnecté du vocal + Timeout 10 min.`)
                .setTimestamp();
            await sendSecurityLog(guild, embed, client);
        }
    } catch (e) {
        console.error('[ANTI-VOICE-HOP] Erreur:', e.message);
    }
}

module.exports = {
    handleBotAdd,
    handleMemberJoin,
    handleMessageSecurity,
    handleChannelDelete,
    handleRoleDelete,
    handleGuildBanAdd,
    handleMessageDelete,
    handleMessageUpdate,
    handleThreadCreate,
    handleVoiceHopRaid,
    deobfuscateText,
    applyAutoModSanction,
    applyWarnEscalation,
    sendSecurityLog,
    neutralizeAttacker,
    isStaff,
    isNightModeActive,
    calculateSecurityScore,
    getAntiRaidTelemetry
};
