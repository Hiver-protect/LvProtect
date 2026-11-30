/**
 * @file antiraid.js
 * @description Moteur de sécurité avancée en temps réel : Anti-Raid, Anti-Nuke, Anti-Bot, Anti-Phishing, Anti-Spam et Anti-Token.
 */

const { 
    EmbedBuilder, 
    PermissionsBitField, 
    AuditLogEvent,
    ChannelType 
} = require('discord.js');
const { getConfig, updateConfig } = require('./guildConfig');
const lockdownStore = require('./lockdownStore');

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
            await channel.send({ embeds: [embed] }).catch(() => {});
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
 * Révoque immédiatement les permissions à risque d'un membre attaquant (Anti-Nuke)
 */
async function neutralizeAttacker(member, reason, client) {
    try {
        if (!member || member.id === member.guild.ownerId || member.id === client.user.id) return false;

        // 1. Mise en sourdine d'urgence si possible (28 jours max)
        if (member.moderatable) {
            await member.timeout(28 * 24 * 60 * 60 * 1000, `🚨 ANTI-NUKE : ${reason}`).catch(() => {});
        }

        // 2. Retrait des rôles ayant des permissions d'administration / gestion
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
            await member.roles.remove(role, `🚨 ANTI-NUKE : Révocation d'urgence (${reason})`).catch(() => {});
        }

        return true;
    } catch (err) {
        console.error("Erreur neutralizeAttacker:", err.message);
        return false;
    }
}

/**
 * 1. ANTI-BOT ROGUE : Détection et blocage de l'ajout non-autorisé de bots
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
                await member.kick("🚨 Anti-Bot : Ajout de bot non autorisé").catch(() => {});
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
 * 2. ANTI-RAID MASS-JOIN EN TEMPS RÉEL
 */
async function handleMemberJoin(member, client) {
    const guild = member.guild;
    const guildId = guild.id;
    const now = Date.now();
    const config = getConfig(guildId);

    // 1. Vérification Anti-Bot
    if (member.user.bot) {
        const kicked = await handleBotAdd(member, client);
        if (kicked) return;
    }

    // 2. Vérification âge minimum du compte
    const minAgeDays = config.minAccountAgeDays || 0;
    const accountAgeMs = now - member.user.createdTimestamp;
    const requiredAgeMs = minAgeDays * 24 * 60 * 60 * 1000;

    if (minAgeDays > 0 && accountAgeMs < requiredAgeMs) {
        const action = config.minAgeAction || 'quarantine';
        const ageHours = Math.floor(accountAgeMs / (1000 * 60 * 60));

        if (action === 'kick' && member.kickable) {
            await member.kick(`⏳ Compte trop jeune (${ageHours}h / requis: ${minAgeDays}j)`).catch(() => {});
        } else if (member.moderatable) {
            await member.timeout(24 * 60 * 60 * 1000, `⏳ Compte trop récent (${ageHours}h / requis: ${minAgeDays}j)`).catch(() => {});
        }

        const ageEmbed = new EmbedBuilder()
            .setColor(0xf39c12)
            .setTitle("⏳ Sécurité : Compte récent intercepté")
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

    const raidThreshold = config.raidThreshold || 6;
    if (joins.length >= raidThreshold) {
        let actionTaken = "Surveillance renforcée";
        const raidAction = config.raidAction || 'timeout';

        // Action de protection immédiate
        if (raidAction === 'lockdown') {
            // Auto-confinement d'urgence
            const store = lockdownStore.load();
            if (!store[guildId]) {
                store[guildId] = {};
                for (const ch of guild.channels.cache.values()) {
                    if (ch.type === ChannelType.GuildText) {
                        await ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: false }).catch(() => {});
                    }
                }
                lockdownStore.save(store);
                actionTaken = "🔒 Confinement d'urgence automatique activé";
            }
        } else if (raidAction === 'timeout' && member.moderatable) {
            await member.timeout(60 * 60 * 1000, "🚨 Anti-Raid : Vague d'arrivées massives").catch(() => {});
            actionTaken = "Timeout 1h des arrivants suspects";
        } else if (raidAction === 'kick' && member.kickable) {
            await member.kick("🚨 Anti-Raid : Expulsion préventive pendant raid").catch(() => {});
            actionTaken = "Expulsion préventive";
        }

        const raidEmbed = new EmbedBuilder()
            .setColor(0xe74c3c)
            .setTitle("🚨 ALERTE ANTI-RAID EN COURS !")
            .setDescription(`**${joins.length} arrivées** détectées en moins de 15 secondes sur le serveur.`)
            .addFields(
                { name: "👤 Dernier membre", value: `${member.user.tag} (\`${member.id}\`)`, inline: true },
                { name: "📅 Création compte", value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
                { name: "🛡️ Mesure prise", value: actionTaken, inline: true }
            )
            .setThumbnail(member.user.displayAvatarURL())
            .setTimestamp()
            .setFooter({ text: "Protection • Système Anti-Raid" });

        await sendSecurityLog(guild, raidEmbed, client);
    }
}

/**
 * 3. ANTI-PHISHING, ANTI-TOKEN, ANTI-PUB, ANTI-SPAM & MASS MENTIONS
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
    // 🛡️ 1. PROTECTION ANTI-TOKEN LEAK (Tous membres)
    // ==========================================
    // Format des tokens Discord Bot
    const tokenRegex = /([a-zA-Z0-9_-]{24,28}\.[a-zA-Z0-9_-]{6}\.[a-zA-Z0-9_-]{27,38})/g;
    if (tokenRegex.test(content)) {
        await message.delete().catch(() => {});

        // Avertissement privé à l'utilisateur
        await message.author.send({
            content: `⚠️ **ALERTE SÉCURITÉ :** Tu as publié un jeton (token) Discord confidentiel sur **${message.guild.name}**.\n` +
                     `Ton message a été immédiatement supprimé pour protéger ton compte ou ton application. Régénère ce jeton au plus vite sur le portail développeur !`
        }).catch(() => {});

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

    // Le personnel administrateur est immunisé pour les filtres suivants
    if (isStaff(member)) return;

    // ==========================================
    // 🎣 2. ANTI-PHISHING & SCAM (Fake Nitro / Steam / Grabbers)
    // ==========================================
    const scamRegex = /(discorcl|dlscord|discoord|discort|discord-app|discord-nitro|free-nitro|steamcommunty|steamcommnunity|steam-nitro|grabify|iplogger|2no\.co|yip\.su|leak\.sx)/i;
    if (scamRegex.test(content)) {
        await message.delete().catch(() => {});

        if (member.moderatable) {
            await member.timeout(10 * 60 * 1000, "🚨 Anti-Phishing : Lien malveillant détecté").catch(() => {});
        }

        const warnMsg = await message.channel.send({
            content: `🚨 ${message.author}, les liens malveillants ou frauduleux sont strictement interdits.`
        }).catch(() => null);
        if (warnMsg) setTimeout(() => warnMsg.delete().catch(() => {}), 5000);

        const scamEmbed = new EmbedBuilder()
            .setColor(0xe74c3c)
            .setTitle("🚨 Alerte Phishing : Lien malveillant supprimé")
            .setDescription(`Un lien suspect ou frauduleux a été intercepté.`)
            .addFields(
                { name: "👤 Auteur", value: `${message.author.tag} (\`${message.author.id}\`)`, inline: true },
                { name: "📍 Salon", value: `<#${message.channel.id}>`, inline: true }
            )
            .setTimestamp();

        await sendSecurityLog(message.guild, scamEmbed, client);
        return;
    }

    // ==========================================
    // 📢 3. ANTI-PUB (Invitations Discord)
    // ==========================================
    const inviteRegex = /(discord\.(gg|io|me|li)|discordapp\.com\/invite|discord\.com\/invite)\/[a-zA-Z0-9]+/i;
    const hasInvite = inviteRegex.test(content);

    if (hasInvite && config.antiLink !== false) {
        await message.delete().catch(() => {});

        const warnMsg = await message.channel.send({
            content: `⚠️ ${message.author}, les invitations Discord ne sont pas autorisées ici.`
        }).catch(() => null);
        if (warnMsg) setTimeout(() => warnMsg.delete().catch(() => {}), 5000);

        const logEmbed = new EmbedBuilder()
            .setColor(0xf39c12)
            .setTitle("🛡️ Anti-Pub : Invitation supprimée")
            .addFields(
                { name: "👤 Auteur", value: `${message.author.tag} (\`${message.author.id}\`)`, inline: true },
                { name: "📍 Salon", value: `<#${message.channel.id}>`, inline: true }
            )
            .setTimestamp();

        await sendSecurityLog(message.guild, logEmbed, client);
        return;
    }

    // ==========================================
    // 🔔 4. ANTI-MASS MENTIONS
    // ==========================================
    const mentionCount = message.mentions.users.size + message.mentions.roles.size;
    const hasEveryone = content.includes('@everyone') || content.includes('@here');

    if (mentionCount >= 5 || (hasEveryone && !member.permissions.has(PermissionsBitField.Flags.MentionEveryone))) {
        await message.delete().catch(() => {});

        if (member.moderatable) {
            await member.timeout(10 * 60 * 1000, "🚨 Anti-Mass Mention").catch(() => {});
        }

        const alert = await message.channel.send({
            content: `🚨 ${message.author} a été mis en sourdine pour mention massive.`
        }).catch(() => null);
        if (alert) setTimeout(() => alert.delete().catch(() => {}), 5000);

        const logEmbed = new EmbedBuilder()
            .setColor(0xe74c3c)
            .setTitle("🚨 Anti-Mass Mention Déclenché")
            .addFields(
                { name: "👤 Auteur", value: `${message.author.tag} (\`${message.author.id}\`)`, inline: true },
                { name: "📍 Salon", value: `<#${message.channel.id}>`, inline: true },
                { name: "⚠️ Mentions", value: `${mentionCount}`, inline: true }
            )
            .setTimestamp();

        await sendSecurityLog(message.guild, logEmbed, client);
        return;
    }

    // ==========================================
    // 💬 5. ANTI-SPAM & FLOOD ADAPTATIF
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
        if (member.moderatable) {
            await member.timeout(2 * 60 * 1000, "Anti-Spam : Envoi excessif").catch(() => {});
        }

        const warnAlert = await message.channel.send({
            content: `⏳ ${message.author}, ralentis ! Tu as été temporairement mis en sourdine pour spam.`
        }).catch(() => null);
        if (warnAlert) setTimeout(() => warnAlert.delete().catch(() => {}), 5000);

        const logEmbed = new EmbedBuilder()
            .setColor(0xe67e22)
            .setTitle("⚠️ Anti-Spam Activé")
            .addFields(
                { name: "👤 Utilisateur", value: `${message.author.tag} (\`${message.author.id}\`)`, inline: true },
                { name: "📍 Salon", value: `<#${message.channel.id}>`, inline: true },
                { name: "📊 Score de flood", value: `${score}`, inline: true }
            )
            .setTimestamp();

        await sendSecurityLog(message.guild, logEmbed, client);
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
        track.channels = track.channels.filter(t => now - t < 10000); // 10 secondes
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
                .setFooter({ text: "Protection • Système Anti-Nuke" });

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
        track.roles = track.roles.filter(t => now - t < 10000); // 10 secondes
        nukeTrackers.set(key, track);

        if (track.roles.length >= 2) {
            const member = await guild.members.fetch(executor.id).catch(() => null);
            if (member) {
                await neutralizeAttacker(member, "Suppression massive de rôles", client);
            }

            const alertEmbed = new EmbedBuilder()
                .setColor(0x990000)
                .setTitle("🚨 ALERTE ANTI-NUKE : SUPPRESSION DE RÔLES BLOQUÉE")
                .setDescription(`L'utilisateur **${executor.tag}** a supprimé **${track.roles.length} rôles** en moins de 10 secondes.\nSes permissions ont été immédiatement révoquées et le compte a été neutralisé.`)
                .addFields(
                    { name: "👤 Responsable", value: `${executor.tag} (\`${executor.id}\`)`, inline: true },
                    { name: "🏷️ Dernier rôle", value: `${role.name} (\`${role.id}\`)`, inline: true }
                )
                .setTimestamp()
                .setFooter({ text: "Protection • Système Anti-Nuke" });

            await sendSecurityLog(guild, alertEmbed, client);
        }
    } catch (err) {
        console.error("Erreur handleRoleDelete:", err.message);
    }
}

/**
 * 6. ANTI-NUKE : BANNISSEMENTS MASSIFS (MASS-BAN)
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
        track.bans = track.bans.filter(t => now - t < 10000); // 10 secondes
        nukeTrackers.set(key, track);

        if (track.bans.length >= 3) {
            const member = await guild.members.fetch(executor.id).catch(() => null);
            if (member) {
                await neutralizeAttacker(member, "Bannissements massifs suspects", client);
            }

            const alertEmbed = new EmbedBuilder()
                .setColor(0x990000)
                .setTitle("🚨 ALERTE ANTI-NUKE : BANNISSEMENTS MASSIFS BLOQUÉS")
                .setDescription(`Le modérateur **${executor.tag}** a banni **${track.bans.length} membres** en moins de 10 secondes.\nSes droits de modération ont été révoqués par précaution.`)
                .addFields(
                    { name: "👤 Modérateur", value: `${executor.tag} (\`${executor.id}\`)`, inline: true },
                    { name: "🎯 Dernière cible", value: `${ban.user.tag} (\`${ban.user.id}\`)`, inline: true }
                )
                .setTimestamp()
                .setFooter({ text: "Protection • Système Anti-Nuke" });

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

    // Seulement si le message a été envoyé il y a moins de 90 secondes
    const age = Date.now() - message.createdTimestamp;
    if (age > 90000) return;

    // Ignorer si l'auteur s'est mentionné lui-même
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

module.exports = {
    handleBotAdd,
    handleMemberJoin,
    handleMessageSecurity,
    handleChannelDelete,
    handleRoleDelete,
    handleGuildBanAdd,
    handleMessageDelete,
    sendSecurityLog,
    neutralizeAttacker,
    isStaff
};
