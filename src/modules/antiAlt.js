/**
 * @file antiAlt.js
 * @description Moteur Anti-Alt Pro (Détection Double Compte & Ban Evasion) pour ShieldGuard v10.0.
 * Analyse multi-signaux : âge du compte, avatar par défaut, empreinte d'avatar identique,
 * similarité de pseudo (Levenshtein & racine), correspondance avec les bannis (Ban Evasion),
 * clusters de création simultanée et rafales d'invitations.
 */

const fs = require('fs');
const path = require('path');
const {
    PermissionsBitField,
    ButtonBuilder,
    ButtonStyle,
    ActionRowBuilder,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SeparatorSpacingSize,
    SectionBuilder,
    ThumbnailBuilder,
    MessageFlags
} = require('discord.js');
const { getConfig, setConfig, atomicWriteJson } = require('./guildConfig');

const ALT_HISTORY_PATH = path.join(process.cwd(), 'data', 'alt_history.json');
let historyCache = null;

// Fenêtre glissante en mémoire des arrivées récentes (30 min) par serveur
const recentJoins = new Map();

const DEFAULT_ANTIALT = {
    enabled: true,
    minAccountAgeDays: 7,
    alertThreshold: 55,
    action: 'log', // 'log' | 'quarantine' | 'kick' | 'ban'
    quarantineRoleId: null,
    checkAvatar: true,
    checkSimilarName: true,
    checkBannedMatch: true,
    checkJoinCluster: true,
    dmUser: true,
    whitelist: []
};

function getAntiAltConfig(guildId) {
    const cfg = getConfig(guildId) || {};
    const raw = (cfg.antiAlt && typeof cfg.antiAlt === 'object') ? cfg.antiAlt : {};
    return {
        ...DEFAULT_ANTIALT,
        ...raw,
        minAccountAgeDays: Math.max(0, Math.min(365, Number(raw.minAccountAgeDays ?? DEFAULT_ANTIALT.minAccountAgeDays) || 7)),
        alertThreshold: Math.max(20, Math.min(95, Number(raw.alertThreshold ?? DEFAULT_ANTIALT.alertThreshold) || 55)),
        action: ['log', 'quarantine', 'kick', 'ban'].includes(raw.action) ? raw.action : DEFAULT_ANTIALT.action,
        whitelist: Array.isArray(raw.whitelist) ? raw.whitelist : []
    };
}

function updateAntiAltConfig(guildId, patch) {
    const cfg = getConfig(guildId) || {};
    const current = getAntiAltConfig(guildId);
    const merged = { ...current, ...(patch || {}) };
    cfg.antiAlt = merged;
    setConfig(guildId, cfg);
    return getAntiAltConfig(guildId);
}

function loadHistory() {
    if (historyCache) return historyCache;
    try {
        if (!fs.existsSync(ALT_HISTORY_PATH)) {
            historyCache = {};
            return historyCache;
        }
        historyCache = JSON.parse(fs.readFileSync(ALT_HISTORY_PATH, 'utf8') || '{}');
    } catch {
        historyCache = {};
    }
    return historyCache;
}

function saveHistory() {
    try {
        atomicWriteJson(ALT_HISTORY_PATH, historyCache || {});
    } catch (e) {
        console.warn('[ANTI-ALT] Erreur sauvegarde alt_history.json:', e.message);
    }
}

function getGuildHistory(guildId) {
    const all = loadHistory();
    if (!all[guildId] || typeof all[guildId] !== 'object') {
        all[guildId] = { banned: [], detections: [] };
    }
    if (!Array.isArray(all[guildId].banned)) all[guildId].banned = [];
    if (!Array.isArray(all[guildId].detections)) all[guildId].detections = [];
    return all[guildId];
}

function recordBan(guildId, user, reason = '') {
    if (!guildId || !user || !user.id) return;
    const gh = getGuildHistory(guildId);
    gh.banned = gh.banned.filter(b => b.id !== user.id);
    gh.banned.unshift({
        id: user.id,
        username: user.username || '',
        globalName: user.globalName || '',
        avatarHash: user.avatar || null,
        createdAt: user.createdTimestamp || 0,
        bannedAt: Date.now(),
        reason: String(reason || '').slice(0, 120)
    });
    if (gh.banned.length > 300) gh.banned = gh.banned.slice(0, 300);
    saveHistory();
}

function normalizeHandle(str) {
    return String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]/g, '');
}

function stripTrailingNoise(normStr) {
    return normStr
        .replace(/(alt|double|backup|secours|v2|v3|bis|new|real|off|officiel|tv|yt|gg)+$/g, '')
        .replace(/\d+$/g, '');
}

function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    const curr = new Array(b.length + 1);
    for (let i = 1; i <= a.length; i++) {
        curr[0] = i;
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
        }
        for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
    }
    return prev[b.length];
}

function nameSimilarity(aRaw, bRaw) {
    const a = normalizeHandle(aRaw);
    const b = normalizeHandle(bRaw);
    if (a.length < 3 || b.length < 3) return 0;
    if (a === b) return 1;
    const ra = stripTrailingNoise(a);
    const rb = stripTrailingNoise(b);
    if (ra.length >= 4 && ra === rb) return 0.92;
    const maxLen = Math.max(a.length, b.length);
    const dist = levenshtein(a, b);
    return 1 - (dist / maxLen);
}

const SUSPICIOUS_NAME_RE = /\b(alt|double|backup|secours|throwaway|temp|burner|raid|nuke|fake)\b|([a-z]{2,}\d{4,})$/i;

function buildRiskBar(score) {
    const filled = Math.max(0, Math.min(10, Math.round(score / 10)));
    return `${'█'.repeat(filled)}${'░'.repeat(10 - filled)} **${score}/100**`;
}

/**
 * Analyse multi-signaux d'un membre (retourne score 0-100, raisons et correspondances).
 */
function analyzeMember(member, inviteInfo = null, opts = {}) {
    const guild = member.guild;
    const user = member.user;
    const cfg = getAntiAltConfig(guild.id);
    const now = Date.now();

    if (user.bot) return { score: 0, reasons: [], matches: [], whitelisted: true };
    if (cfg.whitelist.includes(user.id)) return { score: 0, reasons: [], matches: [], whitelisted: true };

    let score = 0;
    const reasons = [];
    const matches = [];

    // 1. Âge du compte
    const ageMs = now - user.createdTimestamp;
    const ageDays = ageMs / (24 * 60 * 60 * 1000);
    if (ageDays < 1) {
        score += 45;
        reasons.push(`🕒 Compte créé il y a **${Math.max(1, Math.round(ageMs / 3600000))}h** (< 24h) (+45)`);
    } else if (ageDays < 3) {
        score += 35;
        reasons.push(`🕒 Compte très récent : **${ageDays.toFixed(1)} jours** (< 3j) (+35)`);
    } else if (cfg.minAccountAgeDays > 0 && ageDays < cfg.minAccountAgeDays) {
        score += 25;
        reasons.push(`🕒 Compte récent : **${Math.floor(ageDays)} jours** (min requis : ${cfg.minAccountAgeDays}j) (+25)`);
    }

    // 2. Avatar par défaut
    if (cfg.checkAvatar && !user.avatar) {
        score += 15;
        reasons.push('👤 Avatar par défaut Discord (aucune photo de profil) (+15)');
    }

    // 3. Motif de pseudo suspect
    const handleComposite = `${user.username} ${user.globalName || ''}`.trim();
    if (SUSPICIOUS_NAME_RE.test(user.username) || SUSPICIOUS_NAME_RE.test(handleComposite)) {
        score += 15;
        reasons.push('🏷️ Motif de pseudo typique d\'un compte secondaire/alt (+15)');
    }

    // 4. Correspondance Ban Evasion (historique local + cache des bans du serveur)
    if (cfg.checkBannedMatch) {
        const gh = getGuildHistory(guild.id);
        const banPool = new Map();
        for (const b of gh.banned) banPool.set(b.id, b);
        for (const b of guild.bans.cache.values()) {
            if (!banPool.has(b.user.id)) {
                banPool.set(b.user.id, {
                    id: b.user.id,
                    username: b.user.username,
                    globalName: b.user.globalName || '',
                    avatarHash: b.user.avatar || null
                });
            }
        }
        let banHit = null;
        for (const b of banPool.values()) {
            if (b.id === user.id) continue;
            if (user.avatar && b.avatarHash && user.avatar === b.avatarHash) {
                banHit = { ...b, why: 'Avatar identique', pts: 55 };
                break;
            }
            const sim = Math.max(
                nameSimilarity(user.username, b.username),
                b.globalName ? nameSimilarity(user.username, b.globalName) : 0,
                user.globalName ? nameSimilarity(user.globalName, b.username) : 0
            );
            if (sim >= 0.78) {
                banHit = { ...b, why: `Pseudo similaire (${Math.round(sim * 100)}%)`, pts: 50 };
                break;
            }
        }
        if (banHit) {
            score += banHit.pts;
            reasons.push(`🚨 **Ban Evasion suspecté** : ${banHit.why} avec le banni \`${banHit.username}\` (\`${banHit.id}\`) (+${banHit.pts})`);
            matches.push({ type: 'ban_evasion', id: banHit.id, username: banHit.username, why: banHit.why });
        }
    }

    // 5. Correspondance Double Compte avec un membre déjà présent sur le serveur
    if (cfg.checkSimilarName) {
        let memberHit = null;
        for (const other of guild.members.cache.values()) {
            if (other.id === user.id || other.user.bot) continue;
            if (user.avatar && other.user.avatar && user.avatar === other.user.avatar) {
                memberHit = { id: other.id, username: other.user.username, why: 'Avatar identique', pts: 45 };
                break;
            }
            const sim = Math.max(
                nameSimilarity(user.username, other.user.username),
                other.user.globalName ? nameSimilarity(user.username, other.user.globalName) : 0,
                user.globalName ? nameSimilarity(user.globalName, other.user.username) : 0
            );
            if (sim >= 0.80) {
                memberHit = { id: other.id, username: other.user.username, why: `Pseudo similaire (${Math.round(sim * 100)}%)`, pts: 40 };
                break;
            }
        }
        if (memberHit) {
            score += memberHit.pts;
            reasons.push(`🪞 **Double compte probable** : ${memberHit.why} avec <@${memberHit.id}> (\`${memberHit.username}\`) (+${memberHit.pts})`);
            matches.push({ type: 'member_match', id: memberHit.id, username: memberHit.username, why: memberHit.why });
        }
    }

    // 6. Cluster de création / rafale d'invitations (uniquement lors d'une arrivée temps réel)
    if (cfg.checkJoinCluster && !opts.isManualScan) {
        const list = (recentJoins.get(guild.id) || []).filter(j => now - j.joinedAt < 30 * 60 * 1000 && j.id !== user.id);
        const sameCreationWindow = list.find(j => Math.abs(j.createdAt - user.createdTimestamp) < 24 * 60 * 60 * 1000 && ageDays < 30);
        if (sameCreationWindow) {
            score += 30;
            reasons.push(`🧬 **Cluster de création** : créé à < 24h d'écart avec <@${sameCreationWindow.id}> arrivé récemment (+30)`);
            matches.push({ type: 'creation_cluster', id: sameCreationWindow.id, username: sameCreationWindow.username, why: 'Création simultanée' });
        }
        const inviterId = inviteInfo?.inviter?.id || null;
        if (inviterId && ageDays < 7) {
            const sameInviterYoung = list.filter(j => j.inviterId === inviterId && (now - j.createdAt) < 7 * 24 * 60 * 60 * 1000);
            if (sameInviterYoung.length >= 1) {
                score += 25;
                reasons.push(`📨 **Rafale d'alts** : <@${inviterId}> a invité ${sameInviterYoung.length + 1} comptes récents en < 30 min (+25)`);
            }
        }
        list.push({
            id: user.id,
            username: user.username,
            avatarHash: user.avatar || null,
            createdAt: user.createdTimestamp,
            joinedAt: now,
            inviterId
        });
        recentJoins.set(guild.id, list.slice(-50));
    }

    score = Math.min(100, score);
    const level = score >= 80 ? 'CRITIQUE' : (score >= 55 ? 'ÉLEVÉ' : (score >= 30 ? 'MODÉRÉ' : 'FAIBLE'));
    return { score, level, ageDays, reasons, matches, whitelisted: false };
}

function resolveAlertChannel(guild) {
    const cfg = getConfig(guild.id) || {};
    const ids = [
        cfg.advancedLogs?.security,
        cfg.logsChannels?.security,
        cfg.advancedLogs?.members,
        cfg.logsChannels?.members,
        cfg.logChannel,
        cfg.modLogChannel
    ].filter(Boolean);
    for (const id of ids) {
        const ch = guild.channels.cache.get(id);
        if (ch && ch.isTextBased()) return ch;
    }
    return null;
}

function buildAlertPayload(member, analysis, actionTakenLabel, inviteInfo = null) {
    const user = member.user;
    const isCritical = analysis.score >= 80;
    const accentColor = isCritical ? 0xED4245 : (analysis.score >= 55 ? 0xF59E0B : 0x38BDF8);
    const badge = isCritical ? '🔴 RISQUE CRITIQUE' : (analysis.score >= 55 ? '🟠 RISQUE ÉLEVÉ' : '🟡 SUSPECT');
    const createdTs = Math.floor(user.createdTimestamp / 1000);
    const inviterLine = inviteInfo?.inviter ? `> 📨 **Invité par :** <@${inviteInfo.inviter.id}> (\`${inviteInfo.code || '?'}\`)` : '';

    const container = new ContainerBuilder()
        .setAccentColor(accentColor)
        .addSectionComponents(
            new SectionBuilder()
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `### 🕵️ Détection Double Compte / Anti-Alt — ${badge}\n` +
                        `**Membre :** <@${user.id}> (\`${user.username}\` • \`${user.id}\`)\n` +
                        `**Score de risque :** ${buildRiskBar(analysis.score)}`
                    )
                )
                .setThumbnailAccessory(
                    new ThumbnailBuilder({
                        media: { url: user.displayAvatarURL({ extension: 'png', size: 256 }) }
                    })
                )
        )
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `> 📅 **Création du compte :** <t:${createdTs}:F> (<t:${createdTs}:R>)\n` +
                `> ⚡ **Action automatique :** **${actionTakenLabel}**\n` +
                (inviterLine ? `${inviterLine}\n` : '') +
                `\n**🔍 Signaux détectés (${analysis.reasons.length}) :**\n` +
                analysis.reasons.map(r => `• ${r}`).join('\n')
            )
        )
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
        .addActionRowComponents(
            new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`alt_action:ban:${user.id}`).setLabel('Bannir').setEmoji('🔨').setStyle(ButtonStyle.Danger),
                new ButtonBuilder().setCustomId(`alt_action:kick:${user.id}`).setLabel('Expulser').setEmoji('👢').setStyle(ButtonStyle.Secondary),
                new ButtonBuilder().setCustomId(`alt_action:quarantine:${user.id}`).setLabel('Quarantaine').setEmoji('🔒').setStyle(ButtonStyle.Primary),
                new ButtonBuilder().setCustomId(`alt_action:whitelist:${user.id}`).setLabel('Légitime').setEmoji('✅').setStyle(ButtonStyle.Success)
            )
        )
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(`-# 🛡️ ShieldGuard Anti-Alt Pro v10.0 • ${member.guild.name}`)
        );

    return {
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] }
    };
}

/**
 * Point d'entrée appelé automatiquement dans guildMemberAdd.
 */
async function inspectMemberJoin(member, client, inviteInfo = null) {
    try {
        const cfg = getAntiAltConfig(member.guild.id);
        if (!cfg.enabled || member.user.bot) return { blocked: false, score: 0 };

        const analysis = analyzeMember(member, inviteInfo);
        if (analysis.whitelisted || analysis.score < cfg.alertThreshold) {
            return { blocked: false, score: analysis.score };
        }

        // Enregistre la détection pour les stats & dashboard
        const gh = getGuildHistory(member.guild.id);
        gh.detections.unshift({
            userId: member.id,
            username: member.user.username,
            score: analysis.score,
            level: analysis.level,
            action: cfg.action,
            reasons: analysis.reasons.slice(0, 4),
            at: Date.now()
        });
        if (gh.detections.length > 50) gh.detections = gh.detections.slice(0, 50);
        saveHistory();

        let actionTakenLabel = 'Alerte envoyée au staff (Surveillance)';
        let blocked = false;
        const me = member.guild.members.me;

        if (cfg.action === 'ban' && me?.permissions.has(PermissionsBitField.Flags.BanMembers) && member.bannable) {
            if (cfg.dmUser) {
                await member.send(`🛡️ **${member.guild.name}** — Votre compte a été bloqué par le système **ShieldGuard Anti-Alt** (score de risque ${analysis.score}/100).`).catch(() => {});
            }
            await member.ban({ reason: `[ShieldGuard Anti-Alt] Score ${analysis.score}/100` }).catch(() => {});
            actionTakenLabel = '🔨 Banni automatiquement';
            blocked = true;
        } else if (cfg.action === 'kick' && me?.permissions.has(PermissionsBitField.Flags.KickMembers) && member.kickable) {
            if (cfg.dmUser) {
                await member.send(`🛡️ **${member.guild.name}** — Vous avez été expulsé par **ShieldGuard Anti-Alt** (compte trop récent ou double compte suspecté : ${analysis.score}/100).`).catch(() => {});
            }
            await member.kick(`[ShieldGuard Anti-Alt] Score ${analysis.score}/100`).catch(() => {});
            actionTakenLabel = '👢 Expulsé automatiquement';
            blocked = true;
        } else if (cfg.action === 'quarantine') {
            let applied = false;
            if (cfg.quarantineRoleId) {
                const qRole = member.guild.roles.cache.get(cfg.quarantineRoleId);
                if (qRole && me && me.roles.highest.position > qRole.position && !qRole.managed) {
                    await member.roles.add(qRole, '[ShieldGuard Anti-Alt] Quarantaine automatique').catch(() => {});
                    actionTakenLabel = `🔒 Mis en quarantaine (<@&${qRole.id}>)`;
                    applied = true;
                }
            }
            if (!applied && me?.permissions.has(PermissionsBitField.Flags.ModerateMembers) && member.moderatable) {
                await member.timeout(24 * 60 * 60 * 1000, `[ShieldGuard Anti-Alt] Quarantaine 24h (score ${analysis.score}/100)`).catch(() => {});
                actionTakenLabel = '⏳ Quarantaine automatique (Timeout 24h)';
            }
        }

        const alertCh = resolveAlertChannel(member.guild);
        if (alertCh) {
            await alertCh.send(buildAlertPayload(member, analysis, actionTakenLabel, inviteInfo)).catch(() => {});
        }

        return { blocked, score: analysis.score, analysis };
    } catch (err) {
        console.error('[ANTI-ALT] Erreur inspectMemberJoin:', err.message);
        return { blocked: false, score: 0 };
    }
}

/**
 * Gestionnaire des boutons rapides sur les alertes Anti-Alt.
 */
async function handleAltButton(interaction) {
    const [, action, targetId] = interaction.customId.split(':');
    const guild = interaction.guild;
    if (!guild || !targetId) return;

    const perms = interaction.member?.permissions;
    if (!perms?.has(PermissionsBitField.Flags.KickMembers) && !perms?.has(PermissionsBitField.Flags.BanMembers) && !perms?.has(PermissionsBitField.Flags.ModerateMembers)) {
        return interaction.reply({ content: '❌ Permissions de modération insuffisantes.', flags: 64 }).catch(() => {});
    }

    const member = await guild.members.fetch(targetId).catch(() => null);

    if (action === 'whitelist') {
        const cfg = getAntiAltConfig(guild.id);
        if (!cfg.whitelist.includes(targetId)) {
            cfg.whitelist.push(targetId);
            updateAntiAltConfig(guild.id, { whitelist: cfg.whitelist });
        }
        if (member) {
            if (cfg.quarantineRoleId && member.roles.cache.has(cfg.quarantineRoleId)) {
                await member.roles.remove(cfg.quarantineRoleId, `[ShieldGuard Anti-Alt] Validé par ${interaction.user.tag}`).catch(() => {});
            }
            if (member.communicationDisabledUntilTimestamp) {
                await member.timeout(null, `[ShieldGuard Anti-Alt] Validé par ${interaction.user.tag}`).catch(() => {});
            }
        }
        return interaction.reply({ content: `✅ <@${targetId}> a été marqué comme **légitime** (whitelist Anti-Alt) par <@${interaction.user.id}>.`, flags: 64 }).catch(() => {});
    }

    if (action === 'ban') {
        if (!perms.has(PermissionsBitField.Flags.BanMembers)) {
            return interaction.reply({ content: '❌ Permission **Bannir des membres** requise.', flags: 64 }).catch(() => {});
        }
        await guild.members.ban(targetId, { reason: `[ShieldGuard Anti-Alt] Banni par ${interaction.user.tag}` }).catch(e => {
            throw new Error(`Impossible de bannir : ${e.message}`);
        });
        return interaction.reply({ content: `🔨 <@${targetId}> a été **banni** par <@${interaction.user.id}>.`, flags: 64 }).catch(() => {});
    }

    if (action === 'kick') {
        if (!member) return interaction.reply({ content: 'ℹ️ Ce membre n\'est plus sur le serveur.', flags: 64 }).catch(() => {});
        await member.kick(`[ShieldGuard Anti-Alt] Expulsé par ${interaction.user.tag}`).catch(e => {
            throw new Error(`Impossible d'expulser : ${e.message}`);
        });
        return interaction.reply({ content: `👢 <@${targetId}> a été **expulsé** par <@${interaction.user.id}>.`, flags: 64 }).catch(() => {});
    }

    if (action === 'quarantine') {
        if (!member) return interaction.reply({ content: 'ℹ️ Ce membre n\'est plus sur le serveur.', flags: 64 }).catch(() => {});
        const cfg = getAntiAltConfig(guild.id);
        if (cfg.quarantineRoleId) {
            const qRole = guild.roles.cache.get(cfg.quarantineRoleId);
            if (qRole) {
                await member.roles.add(qRole, `[ShieldGuard Anti-Alt] Quarantaine par ${interaction.user.tag}`).catch(() => {});
                return interaction.reply({ content: `🔒 <@${targetId}> a reçu le rôle de quarantaine <@&${qRole.id}>.`, flags: 64 }).catch(() => {});
            }
        }
        await member.timeout(24 * 60 * 60 * 1000, `[ShieldGuard Anti-Alt] Quarantaine 24h par ${interaction.user.tag}`).catch(() => {});
        return interaction.reply({ content: `⏳ <@${targetId}> a été placé en **quarantaine (Timeout 24h)** par <@${interaction.user.id}>.`, flags: 64 }).catch(() => {});
    }
}

/**
 * Scanne l'ensemble des membres du serveur pour détecter les doubles comptes actifs.
 */
async function scanGuild(guild) {
    try { await guild.members.fetch({ time: 8000 }).catch(() => {}); } catch {}
    const suspects = [];
    for (const member of guild.members.cache.values()) {
        if (member.user.bot) continue;
        const res = analyzeMember(member, null, { isManualScan: true });
        if (!res.whitelisted && res.score >= 35) {
            suspects.push({ member, ...res });
        }
    }
    suspects.sort((a, b) => b.score - a.score);
    return suspects;
}

function getGuildAltStats(guildId) {
    const gh = getGuildHistory(guildId);
    return {
        bannedFingerprints: gh.banned.length,
        recentDetections: gh.detections.slice(0, 15)
    };
}

module.exports = {
    DEFAULT_ANTIALT,
    getAntiAltConfig,
    updateAntiAltConfig,
    recordBan,
    analyzeMember,
    inspectMemberJoin,
    handleAltButton,
    scanGuild,
    getGuildAltStats,
    buildRiskBar
};
