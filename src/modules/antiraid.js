/**
 * @file antiraid.js
 * @description Moteur de sécurité avancée : Anti-Raid 24/7, Anti-Nuke, Anti-Bot, Anti-Phishing, Anti-Spam, Auto-Modération et Logs Complets.
 */

const {
    EmbedBuilder,
    PermissionsBitField,
    AuditLogEvent,
    ChannelType
} = require('discord.js');
const { getConfig, updateConfig } = require('./guildConfig');
const lockdownStore = require('./lockdownStore');
const warnStore = require('./warnStore');

// Mémoires de suivi en temps réel
const recentJoins = new Map();          // guildId -> Array of timestamps
const messageTrackers = new Map();      // `${guildId}-${userId}` -> Array of { time, content }
const spamCooldowns = new Map();        // `${guildId}-${userId}` -> timestamp
const nukeTrackers = new Map();         // `${guildId}-${userId}` -> { channels: [], roles: [], bans: [] }

/**
 * Envoie un embed de sécurité dans le salon de logs configuré
 */
async function sendSecurityLog(guild, embed, client) {
    try {
        if (!guild) return;
        const config = getConfig(guild.id);
        const logId = config.logChannel || process.env.LOG_CHANNEL_ID;
        if (!logId) return;

        const channel = guild.channels.cache.get(logId) || (await client.channels.fetch(logId).catch(() => null));
        if (channel && channel.isTextBased()) {
            await channel.send({ embeds: [embed] }).catch(() => { });
        }
    } catch (err) {
        console.error("Erreur sendSecurityLog:", err.message);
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
 * Modération Automatique : Enregistre un avertissement automatique et applique la sanction
 */
async function applyAutoModSanction(member, reason, client) {
    try {
        if (!member || isStaff(member)) return;

        const guildId = member.guild.id;
        const warns = warnStore.addWarn(guildId, member.id, `[Auto-Mod] ${reason}`, "Système Automatique");
        const count = warns.length;

        const config = getConfig(guildId);
        const isStrict = config.warnTiers === 'strict';

        let sanctionApplied = "Avertissement enregistré";

        // Paliers progressifs
        if (isStrict) {
            if (count >= 5 && member.bannable) {
                await member.ban({ reason: `[Auto-Mod] 5 infractions atteintes (${reason})` }).catch(() => { });
                sanctionApplied = "Bannissement automatique (5 infractions)";
            } else if (count >= 3 && member.moderatable) {
                await member.timeout(60 * 60 * 1000, `[Auto-Mod] 3 infractions (${reason})`).catch(() => { });
                sanctionApplied = "Sourdine 1h (3 infractions)";
            } else if (count >= 2 && member.moderatable) {
                await member.timeout(10 * 60 * 1000, `[Auto-Mod] 2 infractions (${reason})`).catch(() => { });
                sanctionApplied = "Sourdine 10m (2 infractions)";
            }
        } else {
            if (count >= 7 && member.kickable) {
                await member.kick(`[Auto-Mod] 7 infractions atteintes (${reason})`).catch(() => { });
                sanctionApplied = "Expulsion automatique (7 infractions)";
            } else if (count >= 5 && member.moderatable) {
                await member.timeout(60 * 60 * 1000, `[Auto-Mod] 5 infractions (${reason})`).catch(() => { });
                sanctionApplied = "Sourdine 1h (5 infractions)";
            } else if (count >= 3 && member.moderatable) {
                await member.timeout(10 * 60 * 1000, `[Auto-Mod] 3 infractions (${reason})`).catch(() => { });
                sanctionApplied = "Sourdine 10m (3 infractions)";
            }
        }

        const logEmbed = new EmbedBuilder()
            .setColor(0xe67e22)
            .setTitle("🛡️ Auto-Modération : Sanction appliquée")
            .setDescription(`Le membre **${member.user.tag}** a commis une infraction automatique.`)
            .addFields(
                { name: "👤 Cible", value: `${member.user.tag} (\`${member.id}\`)`, inline: true },
                { name: "⚠️ Infractions", value: `Total: **${count} warns**`, inline: true },
                { name: "⚖️ Mesure", value: sanctionApplied, inline: true },
                { name: "📝 Motif", value: reason, inline: false }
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
            r.id !== member.guild.id && (
                r.permissions.has(PermissionsBitField.Flags.Administrator) ||
                r.permissions.has(PermissionsBitField.Flags.ManageGuild) ||
                r.permissions.has(PermissionsBitField.Flags.ManageChannels) ||
                r.permissions.has(PermissionsBitField.Flags.ManageRoles) ||
                r.permissions.has(PermissionsBitField.Flags.BanMembers) ||
                r.permissions.has(PermissionsBitField.Flags.KickMembers)
            )
        );

        for (const role of dangerousRoles.values()) {
            await member.roles.remove(role, `🚨 ANTI-NUKE : Révocation d'urgence (${reason})`).catch(() => { });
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

    try {
        await new Promise(r => setTimeout(r, 1000));

        const auditLogs = await guild.fetchAuditLogs({
            type: AuditLogEvent.BotAdd,
            limit: 1
        }).catch(() => null);

        const entry = auditLogs?.entries?.first();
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
                await member.kick("🚨 Anti-Bot : Ajout de bot non autorisé").catch(() => { });
            }

            const alertEmbed = new EmbedBuilder()
                .setColor(0xe74c3c)
                .setTitle("🚨 ALERTE SÉCURITÉ : BOT NON AUTORISÉ EXPULSÉ")
                .setDescription(`Un bot a été invité sans consentement administrateur et a été expulsé immédiatement.`)
                .addFields(
                    { name: "🤖 Bot exclu", value: `${member.user.tag} (\`${member.id}\`)`, inline: true },
                    { name: "👤 Ajouté par", value: executor ? `${executor.tag} (\`${executor.id}\`)` : "Inconnu", inline: true }
                )
                .setThumbnail(member.user.displayAvatarURL())
                .setTimestamp()
                .setFooter({ text: "Protection • Système Anti-Bot", iconURL: client.user.displayAvatarURL() });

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
 */
async function handleMemberJoin(member, client) {
    const guild = member.guild;
    const guildId = guild.id;
    const now = Date.now();
    const config = getConfig(guildId);
    const night = isNightModeActive(config);

    // 1. Vérification Anti-Bot
    if (member.user.bot) {
        const kicked = await handleBotAdd(member, client);
        if (kicked) return;
    }

    // 2. Vérification âge minimum du compte
    const minAgeDays = night ? Math.max(config.minAccountAgeDays || 0, 3) : (config.minAccountAgeDays || 0);
    const accountAgeMs = now - member.user.createdTimestamp;
    const requiredAgeMs = minAgeDays * 24 * 60 * 60 * 1000;

    if (minAgeDays > 0 && accountAgeMs < requiredAgeMs) {
        const action = config.minAgeAction || 'quarantine';
        const ageHours = Math.floor(accountAgeMs / (1000 * 60 * 60));

        if (action === 'kick' && member.kickable) {
            await member.kick(`⏳ Compte trop jeune (${ageHours}h / requis: ${minAgeDays}j)`).catch(() => { });
        } else if (member.moderatable) {
            await member.timeout(24 * 60 * 60 * 1000, `⏳ Compte trop récent (${ageHours}h / requis: ${minAgeDays}j)`).catch(() => { });
        }

        const ageEmbed = new EmbedBuilder()
            .setColor(0xf39c12)
            .setTitle(night ? "🌙 Mode Nuit : Compte récent intercepté" : "⏳ Sécurité : Compte récent intercepté")
            .setDescription(`Le membre **${member.user.tag}** possède un compte trop récent pour les critères du serveur.`)
            .addFields(
                { name: "👤 Membre", value: `${member.user.tag} (\`${member.id}\`)`, inline: true },
                { name: "📅 Création", value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
                { name: "🛡️ Mesure", value: action === 'kick' ? 'Expulsion immédiate' : 'Mise en sourdine 24h', inline: true }
            )
            .setTimestamp();

        await sendSecurityLog(guild, ageEmbed, client);
    }

    // 3. Détection de Raid Mass-Join
    if (config.antiRaid === false) return;

    let joins = recentJoins.get(guildId) || [];
    joins.push(now);
    joins = joins.filter(t => now - t < 15000); // 15 secondes glissantes
    recentJoins.set(guildId, joins);

    // Si Mode Nuit actif, seuil plus strict (divisé par 2)
    const baseThreshold = config.raidThreshold || 6;
    const raidThreshold = night ? Math.max(Math.floor(baseThreshold / 2), 2) : baseThreshold;

    if (joins.length >= raidThreshold) {
        let actionTaken = "Surveillance renforcée";
        const raidAction = config.raidAction || 'timeout';

        if (raidAction === 'lockdown') {
            const store = lockdownStore.load();
            if (!store[guildId]) {
                store[guildId] = {};
                for (const ch of guild.channels.cache.values()) {
                    if (ch.type === ChannelType.GuildText) {
                        await ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: false }).catch(() => { });
                    }
                }
                lockdownStore.save(store);
                actionTaken = "🔒 Confinement d'urgence automatique activé";
            }
        } else if (raidAction === 'timeout' && member.moderatable) {
            await member.timeout(60 * 60 * 1000, "🚨 Anti-Raid : Vague d'arrivées massives").catch(() => { });
            actionTaken = "Timeout 1h des arrivants suspects";
        } else if (raidAction === 'kick' && member.kickable) {
            await member.kick("🚨 Anti-Raid : Expulsion préventive pendant raid").catch(() => { });
            actionTaken = "Expulsion préventive";
        }

        const raidEmbed = new EmbedBuilder()
            .setColor(0xe74c3c)
            .setTitle(night ? "🌙🚨 RAID NOCTURNE DÉTECTÉ !" : "🚨 ALERTE ANTI-RAID EN COURS !")
            .setDescription(`**${joins.length} arrivées** détectées en moins de 15 secondes sur le serveur.`)
            .addFields(
                { name: "👤 Dernier membre", value: `${member.user.tag} (\`${member.id}\`)`, inline: true },
                { name: "📅 Création compte", value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
                { name: "🛡️ Mesure prise", value: actionTaken, inline: true }
            )
            .setThumbnail(member.user.displayAvatarURL())
            .setTimestamp()
            .setFooter({ text: "Protection 24/7 • Système Anti-Raid" });

        await sendSecurityLog(guild, raidEmbed, client);
    }
}

/**
 * 3. ANTI-SPAM, ANTI-PUB, ANTI-PHISHING, ANTI-CAPS & AUTO-MODÉRATION
 */
async function handleMessageSecurity(message, client) {
    if (!message.guild || message.author.bot) return;

    const member = message.member;
    if (!member) return;

    const guildId = message.guild.id;
    const userId = message.author.id;
    const key = `${guildId}-${userId}`;
    const now = Date.now();
    const config = getConfig(guildId);
    const content = (message.content || "").trim();

    // ==========================================
    // 🛡️ 1. PROTECTION ANTI-TOKEN LEAK
    // ==========================================
    const tokenRegex = /([a-zA-Z0-9_-]{24,28}\.[a-zA-Z0-9_-]{6}\.[a-zA-Z0-9_-]{27,38})/g;
    if (tokenRegex.test(content)) {
        await message.delete().catch(() => { });

        await message.author.send({
            content: `⚠️ **ALERTE SÉCURITÉ :** Tu as publié un jeton (token) Discord confidentiel sur **${message.guild.name}**.\n` +
                `Ton message a été immédiatement supprimé pour protéger ton compte. Régénère ce jeton au plus vite !`
        }).catch(() => { });

        const tokenEmbed = new EmbedBuilder()
            .setColor(0xe74c3c)
            .setTitle("🛡️ Protection : Jeton Discord intercepté")
            .setDescription(`Un jeton d'accès confidentiel a été supprimé instantanément.`)
            .addFields(
                { name: "👤 Auteur", value: `${message.author.tag} (\`${message.author.id}\`)`, inline: true },
                { name: "📍 Salon", value: `<#${message.channel.id}>`, inline: true }
            )
            .setTimestamp();

        await sendSecurityLog(message.guild, tokenEmbed, client);
        return;
    }

    // ==========================================
    // 🍯 0. POT DE MIEL CUSTOM (HONEYPOT TRAP)
    // ==========================================
    if (config.honeypotChannel && message.channel.id === config.honeypotChannel) {
        if (!isStaff(member)) {
            await message.delete().catch(() => { });
            const action = config.honeypotAction || 'ban';
            let sanctionName = "Bannissement Immédiat";

            try {
                if (action === 'kick' && member.kickable) {
                    await member.kick('[ShieldGuard Honeypot] Pris au piège dans le salon pot de miel').catch(() => { });
                    sanctionName = "Expulsion Immédiate";
                } else if (action === 'timeout' && member.moderatable) {
                    await member.timeout(7 * 24 * 60 * 60 * 1000, '[ShieldGuard Honeypot] Pris au piège dans le salon pot de miel').catch(() => { });
                    sanctionName = "Sourdine 7 jours";
                } else if (member.bannable) {
                    await member.ban({ reason: '[ShieldGuard Honeypot] Pris au piège dans le salon pot de miel (Trap Triggered)' }).catch(() => { });
                    sanctionName = "Bannissement Définitif";
                }
            } catch (err) {
                console.error("Erreur honeypot sanction:", err.message);
            }

            const honeypotAlert = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle("🍯 ALERTE SÉCURITÉ : Piège Pot de Miel Déclenché !")
                .setDescription(
                    `Un raider/selfbot a envoyé un message dans le salon piège <#${config.honeypotChannel}>.\n` +
                    `Le compte a été neutralisé sur-le-champ.`
                )
                .addFields(
                    { name: "👤 Utilisateur / User", value: `${message.author.tag} (\`${message.author.id}\`)`, inline: true },
                    { name: "⚖️ Sanction Appliquée", value: `\`${sanctionName}\``, inline: true },
                    { name: "📅 Création du Compte", value: `<t:${Math.floor(message.author.createdTimestamp / 1000)}:R>`, inline: true },
                    { name: "💬 Message Intercepté", value: `\`\`\`${message.content.slice(0, 500) || '[Aucun texte]'}\`\`\``, inline: false }
                )
                .setThumbnail(message.author.displayAvatarURL({ dynamic: true }))
                .setFooter({ text: "ShieldGuard Honeypot Engine • Sécurité Maximale 24/7", iconURL: client.user.displayAvatarURL() })
                .setTimestamp();

            await sendSecurityLog(message.guild, honeypotAlert, client);

            if (config.staffAlerts !== false) {
                const alertMsg = await message.channel.send({
                    content: `🍯 **ALERTE PIÈGE :** ${message.author} a déclenché le pot de miel et a été sanctionné (\`${sanctionName}\`).`
                }).catch(() => null);
                if (alertMsg) setTimeout(() => alertMsg.delete().catch(() => { }), 6000);
            }
            return;
        }
    }

    if (isStaff(member)) return;

    // ==========================================
    // 🎣 2. ANTI-PHISHING, SCAMS & LIENS SUSPECTS
    // ==========================================
    const scamRegex = /(discorcl|dlscord|discoord|discort|discord-app|discord-nitro|free-nitro|nitro-gift|discord-drop|discord-claim|discord-gifts|steamcommunty|steamcommnunity|steam-nitro|grabify|iplogger|2no\.co|yip\.su|leak\.sx|bit\.ly|tinyurl\.com|cutt\.ly|is\.gd|shorturl\.at)/i;
    if (scamRegex.test(content)) {
        await message.delete().catch(() => { });
        await applyAutoModSanction(member, "Diffusion de lien frauduleux / phishing", client);

        const warnMsg = await message.channel.send({
            content: `🚨 ${message.author}, les liens malveillants, réducteurs d'URL ou suspects sont strictement interdits.`
        }).catch(() => null);
        if (warnMsg) setTimeout(() => warnMsg.delete().catch(() => { }), 5000);
        return;
    }

    // ==========================================
    // 🧬 2.5 ANTI-ZALGO & TEXTE GLITCHÉ
    // ==========================================
    const zalgoRegex = /[\u0300-\u036f\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]{4,}/g;
    if (zalgoRegex.test(content)) {
        await message.delete().catch(() => { });
        const warnAlert = await message.channel.send({
            content: `⚠️ ${message.author}, le texte glitché (Zalgo) est interdit sur le serveur.`
        }).catch(() => null);
        if (warnAlert) setTimeout(() => warnAlert.delete().catch(() => { }), 4000);
        return;
    }

    // ==========================================
    // 📢 3. ANTI-PUB & INVITATIONS DÉGUISÉES
    // ==========================================
    const inviteRegex = /(discord\.(gg|io|me|li)|discordapp\.com\/invite|discord\.com\/invite|dsc\.gg|inv\.wtf|invite\.gg)\/[a-zA-Z0-9]+/i;
    const hasInvite = inviteRegex.test(content);

    if (hasInvite && config.antiLink !== false) {
        await message.delete().catch(() => { });
        await applyAutoModSanction(member, "Publicité / Invitation non autorisée", client);

        const warnMsg = await message.channel.send({
            content: `⚠️ ${message.author}, les invitations ne sont pas autorisées ici.`
        }).catch(() => null);
        if (warnMsg) setTimeout(() => warnMsg.delete().catch(() => { }), 5000);
        return;
    }

    // ==========================================
    // 🔔 4. ANTI-MASS MENTIONS
    // ==========================================
    const mentionCount = message.mentions.users.size + message.mentions.roles.size;
    const hasEveryone = content.includes('@everyone') || content.includes('@here');

    if (mentionCount >= 5 || (hasEveryone && !member.permissions.has(PermissionsBitField.Flags.MentionEveryone))) {
        await message.delete().catch(() => { });
        await applyAutoModSanction(member, "Mentions massives abusives", client);

        const alert = await message.channel.send({
            content: `🚨 ${message.author} a été sanctionné pour mention massive.`
        }).catch(() => null);
        if (alert) setTimeout(() => alert.delete().catch(() => { }), 5000);
        return;
    }

    // ==========================================
    // 🔠 5. ANTI-CAPS LOCK FLOOD
    // ==========================================
    if (content.length >= 15) {
        const lettersOnly = content.replace(/[^a-zA-Z]/g, '');
        if (lettersOnly.length >= 10) {
            const upper = lettersOnly.replace(/[^A-Z]/g, '').length;
            const ratio = upper / lettersOnly.length;
            if (ratio >= 0.75) {
                await message.delete().catch(() => { });
                const warnAlert = await message.channel.send({
                    content: `⚠️ ${message.author}, évite d'écrire en MAJUSCULES abusives.`
                }).catch(() => null);
                if (warnAlert) setTimeout(() => warnAlert.delete().catch(() => { }), 4000);
                return;
            }
        }
    }

    // ==========================================
    // 💬 6. ANTI-SPAM & FLOOD ADAPTATIF
    // ==========================================
    if (config.antiSpam === false) return;

    if (spamCooldowns.has(key) && (now - spamCooldowns.get(key) < 15000)) {
        return;
    }

    if (!messageTrackers.has(key)) {
        messageTrackers.set(key, []);
    }

    const tracker = messageTrackers.get(key);
    if (!content) return;

    tracker.push({ time: now, content });
    const recentMessages = tracker.filter(m => now - m.time < 7000);
    messageTrackers.set(key, recentMessages);

    let score = recentMessages.length;
    const sameMessages = recentMessages.filter(m => m.content === content).length;
    score += (sameMessages - 1) * 2;

    if (score >= 6) {
        await applyAutoModSanction(member, `Spam / Flood rapide (Score: ${score})`, client);

        const warnAlert = await message.channel.send({
            content: `⏳ ${message.author}, ralentis ! Tu as été sanctionné pour spam.`
        }).catch(() => null);
        if (warnAlert) setTimeout(() => warnAlert.delete().catch(() => { }), 5000);

        messageTrackers.delete(key);
        spamCooldowns.set(key, now);
    }

    if (messageTrackers.size > 5000) {
        messageTrackers.clear();
    }
}

/**
 * 4. ANTI-NUKE : SUPPRESSION MASSIVE DE SALONS
 */
async function handleChannelDelete(channel, client) {
    const guild = channel.guild;
    if (!guild) return;

    const config = getConfig(guild.id);
    if (config.antiNuke === false) return;

    try {
        await new Promise(r => setTimeout(r, 800));

        const auditLogs = await guild.fetchAuditLogs({
            type: AuditLogEvent.ChannelDelete,
            limit: 1
        }).catch(() => null);

        const entry = auditLogs?.entries?.first();
        if (!entry || !entry.executor) return;

        const executor = entry.executor;
        if (executor.id === guild.ownerId || executor.id === client.user.id) return;

        const key = `${guild.id}-${executor.id}`;
        const now = Date.now();

        let track = nukeTrackers.get(key) || { channels: [], roles: [], bans: [] };
        track.channels.push(now);
        track.channels = track.channels.filter(t => now - t < 10000);
        nukeTrackers.set(key, track);

        if (track.channels.length >= 2) {
            const member = await guild.members.fetch(executor.id).catch(() => null);
            if (member) {
                await neutralizeAttacker(member, "Suppression massive de salons", client);
            }

            const alertEmbed = new EmbedBuilder()
                .setColor(0x990000)
                .setTitle("🚨 ALERTE ANTI-NUKE : SUPPRESSION DE SALONS BLOQUÉE")
                .setDescription(`L'utilisateur **${executor.tag}** a supprimé **${track.channels.length} salons** en moins de 10 secondes.\nSes permissions ont été immédiatement révoquées et le compte a été neutralisé.`)
                .addFields(
                    { name: "👤 Responsable", value: `${executor.tag} (\`${executor.id}\`)`, inline: true },
                    { name: "📁 Dernier salon", value: `${channel.name} (\`${channel.id}\`)`, inline: true }
                )
                .setTimestamp()
                .setFooter({ text: "Protection 24/7 • Système Anti-Nuke" });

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

    try {
        await new Promise(r => setTimeout(r, 800));

        const auditLogs = await guild.fetchAuditLogs({
            type: AuditLogEvent.RoleDelete,
            limit: 1
        }).catch(() => null);

        const entry = auditLogs?.entries?.first();
        if (!entry || !entry.executor) return;

        const executor = entry.executor;
        if (executor.id === guild.ownerId || executor.id === client.user.id) return;

        const key = `${guild.id}-${executor.id}`;
        const now = Date.now();

        let track = nukeTrackers.get(key) || { channels: [], roles: [], bans: [] };
        track.roles.push(now);
        track.roles = track.roles.filter(t => now - t < 10000);
        nukeTrackers.set(key, track);

        if (track.roles.length >= 2) {
            const member = await guild.members.fetch(executor.id).catch(() => null);
            if (member) {
                await neutralizeAttacker(member, "Suppression massive de rôles", client);
            }

            const alertEmbed = new EmbedBuilder()
                .setColor(0x990000)
                .setTitle("🚨 ALERTE ANTI-NUKE : SUPPRESSION DE RÔLES BLOQUÉE")
                .setDescription(`L'utilisateur **${executor.tag}** a supprimé **${track.roles.length} rôles** en moins de 10 secondes.\nSes permissions ont été révoquées et le compte a été neutralisé.`)
                .addFields(
                    { name: "👤 Responsable", value: `${executor.tag} (\`${executor.id}\`)`, inline: true },
                    { name: "🏷️ Dernier rôle", value: `${role.name} (\`${role.id}\`)`, inline: true }
                )
                .setTimestamp()
                .setFooter({ text: "Protection 24/7 • Système Anti-Nuke" });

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

    try {
        await new Promise(r => setTimeout(r, 800));

        const auditLogs = await guild.fetchAuditLogs({
            type: AuditLogEvent.MemberBanAdd,
            limit: 1
        }).catch(() => null);

        const entry = auditLogs?.entries?.first();
        if (!entry || !entry.executor) return;

        const executor = entry.executor;
        if (executor.id === guild.ownerId || executor.id === client.user.id) return;

        const key = `${guild.id}-${executor.id}`;
        const now = Date.now();

        let track = nukeTrackers.get(key) || { channels: [], roles: [], bans: [] };
        track.bans.push(now);
        track.bans = track.bans.filter(t => now - t < 10000);
        nukeTrackers.set(key, track);

        if (track.bans.length >= 3) {
            const member = await guild.members.fetch(executor.id).catch(() => null);
            if (member) {
                await neutralizeAttacker(member, "Bannissements massifs suspects", client);
            }

            const alertEmbed = new EmbedBuilder()
                .setColor(0x990000)
                .setTitle("🚨 ALERTE ANTI-NUKE : BANNISSEMENTS MASSIFS BLOQUÉS")
                .setDescription(`Le modérateur **${executor.tag}** a banni **${track.bans.length} membres** en moins de 10 secondes.\nSes droits ont été révoqués par précaution.`)
                .addFields(
                    { name: "👤 Modérateur", value: `${executor.tag} (\`${executor.id}\`)`, inline: true },
                    { name: "🎯 Dernière cible", value: `${ban.user.tag} (\`${ban.user.id}\`)`, inline: true }
                )
                .setTimestamp()
                .setFooter({ text: "Protection 24/7 • Système Anti-Nuke" });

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
    if (!message.guild || message.author?.bot) return;

    const mentions = message.mentions?.users;
    if (!mentions || mentions.size === 0) return;

    const age = Date.now() - message.createdTimestamp;
    if (age > 90000) return;

    const targets = mentions.filter(u => u.id !== message.author.id);
    if (targets.size === 0) return;

    const ghostEmbed = new EmbedBuilder()
        .setColor(0xe67e22)
        .setTitle("👻 Détection Anti-Ghostping")
        .setDescription(`Un message contenant des mentions a été supprimé rapidement.`)
        .addFields(
            { name: "👤 Auteur", value: `${message.author.tag} (\`${message.author.id}\`)`, inline: true },
            { name: "📍 Salon", value: `<#${message.channel.id}>`, inline: true },
            { name: "🎯 Cibles", value: targets.map(u => `${u.tag}`).join(', ').substring(0, 500), inline: false },
            { name: "📝 Contenu", value: (message.content || "*Message vide ou média*").substring(0, 1024), inline: false }
        )
        .setTimestamp();

    await sendSecurityLog(message.guild, ghostEmbed, client);
}

/**
 * 8. LOGS COMPLETS : MODIFICATIONS DE MESSAGES
 */
async function handleMessageUpdate(oldMsg, newMsg, client) {
    if (!newMsg.guild || newMsg.author?.bot) return;
    if (oldMsg.content === newMsg.content) return;

    // Rescanner le message modifié par mesure de sécurité
    await handleMessageSecurity(newMsg, client);

    const editEmbed = new EmbedBuilder()
        .setColor(0x3498db)
        .setTitle("✏️ Message Modifié")
        .addFields(
            { name: "👤 Auteur", value: `${newMsg.author.tag} (\`${newMsg.author.id}\`)`, inline: true },
            { name: "📍 Salon", value: `<#${newMsg.channel.id}>`, inline: true },
            { name: "🔴 Avant", value: (oldMsg.content || "*Inconnu*").substring(0, 1000), inline: false },
            { name: "🟢 Après", value: (newMsg.content || "*Vide*").substring(0, 1000), inline: false }
        )
        .setTimestamp();

    await sendSecurityLog(newMsg.guild, editEmbed, client);
}

/**
 * 9. CALCULATE SECURITY SCORE & DEFENSE POSTURE (0 - 100)
 */
function calculateSecurityScore(guild) {
    if (!guild) return { score: 0, grade: 'F', color: 0xED4245, checks: [] };
    const config = getConfig(guild.id) || {};
    const checks = [];
    let score = 0;

    // 1. Anti-Raid 24/7 (20 pts)
    const antiraidActive = config.antiRaid !== false;
    checks.push({
        id: 'antiraid',
        titleFr: 'Bouclier Anti-Raid 24/7',
        titleEn: 'Anti-Raid Shield 24/7',
        points: antiraidActive ? 20 : 0,
        max: 20,
        active: antiraidActive,
        detailFr: antiraidActive ? `Seuil : ${config.raidThreshold || 6} arrivées / 15s` : 'Désactivé',
        detailEn: antiraidActive ? `Threshold: ${config.raidThreshold || 6} joins / 15s` : 'Disabled'
    });
    if (antiraidActive) score += 20;

    // 2. Pot de Miel / Honeypot (20 pts)
    const hpActive = Boolean(config.honeypotChannel && guild.channels.cache.has(config.honeypotChannel));
    checks.push({
        id: 'honeypot',
        titleFr: 'Piège Pot de Miel (Honeypot)',
        titleEn: 'Honeypot Trap Channel',
        points: hpActive ? 20 : 0,
        max: 20,
        active: hpActive,
        detailFr: hpActive ? `<#${config.honeypotChannel}> (${config.honeypotAction || 'ban'})` : 'Non configuré (/honeypot)',
        detailEn: hpActive ? `<#${config.honeypotChannel}> (${config.honeypotAction || 'ban'})` : 'Not configured (/honeypot)'
    });
    if (hpActive) score += 20;

    // 3. Captcha / Verification Engine (15 pts)
    let vActive = false;
    try {
        const vConfig = require('./verificationEngine');
        const fs = require('fs');
        const p = require('path').join(process.cwd(), 'data', 'verification_config.json');
        if (fs.existsSync(p)) {
            const vData = JSON.parse(fs.readFileSync(p, 'utf8') || '{}');
            const c = vData[guild.id];
            if (c?.enabled !== false && (c?.roleId || config.verifiedRole)) vActive = true;
        } else if (config.verifiedRole) {
            vActive = true;
        }
    } catch { }
    checks.push({
        id: 'captcha',
        titleFr: 'Vérification Captcha à l\'arrivée',
        titleEn: 'Entry Captcha Verification',
        points: vActive ? 15 : 0,
        max: 15,
        active: vActive,
        detailFr: vActive ? 'Vérification obligatoire active' : 'Désactivé (/setting)',
        detailEn: vActive ? 'Mandatory verification active' : 'Disabled (/setting)'
    });
    if (vActive) score += 15;

    // 4. Audit & Security Log Channel (15 pts)
    const logActive = Boolean(config.logChannel && guild.channels.cache.has(config.logChannel));
    checks.push({
        id: 'logs',
        titleFr: 'Registre de Logs & Audit de Sécurité',
        titleEn: 'Security & Audit Logs Channel',
        points: logActive ? 15 : 0,
        max: 15,
        active: logActive,
        detailFr: logActive ? `<#${config.logChannel}>` : 'Non configuré (/setting)',
        detailEn: logActive ? `<#${config.logChannel}>` : 'Not configured (/setting)'
    });
    if (logActive) score += 15;

    // 5. Anti-Bot Rogue & Nuke (10 pts)
    const antibotActive = config.antiBot !== false;
    checks.push({
        id: 'antibot',
        titleFr: 'Anti-Bot Non Invité & Anti-Nuke',
        titleEn: 'Anti-Rogue Bot & Anti-Nuke',
        points: antibotActive ? 10 : 0,
        max: 10,
        active: antibotActive,
        detailFr: antibotActive ? 'Verrouillé (Expulsion auto)' : 'Désactivé',
        detailEn: antibotActive ? 'Locked (Auto-kick rogue bots)' : 'Disabled'
    });
    if (antibotActive) score += 10;

    // 6. Anti-Phishing & Anti-Scam Links (10 pts)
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

    // 7. Mode Nuit Vigilance 24/7 (10 pts)
    const nightActive = Boolean(config.nightMode);
    checks.push({
        id: 'nightmode',
        titleFr: 'Mode Nuit Vigilance 24/7',
        titleEn: 'Night Mode 24/7 Watchdog',
        points: nightActive ? 10 : 0,
        max: 10,
        active: nightActive,
        detailFr: nightActive ? (config.nightMode === 'auto' ? 'Automatique (23h-07h)' : 'Actif 24/7') : 'Désactivé (/setting)',
        detailEn: nightActive ? (config.nightMode === 'auto' ? 'Automatic (11 PM - 7 AM)' : 'Always active') : 'Disabled (/setting)'
    });
    if (nightActive) score += 10;

    let grade = 'F';
    let color = 0xED4245;
    if (score >= 90) { grade = 'S'; color = 0x2ecc71; }
    else if (score >= 75) { grade = 'A'; color = 0x2ecc71; }
    else if (score >= 55) { grade = 'B'; color = 0xf1c40f; }
    else if (score >= 35) { grade = 'C'; color = 0xe67e22; }

    return { score, grade, color, checks };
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
    applyAutoModSanction,
    sendSecurityLog,
    neutralizeAttacker,
    isStaff,
    isNightModeActive,
    calculateSecurityScore
};
