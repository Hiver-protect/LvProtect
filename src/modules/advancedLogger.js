/**
 * @file advancedLogger.js
 * @description Système de logs multi-catégories avancé (Messages, Membres, Vocal, Modération, Serveur, Sécurité) — 100% bilingue FR/EN.
 */

const { EmbedBuilder, AuditLogEvent, ChannelType } = require('discord.js');
const { getConfig } = require('./guildConfig');
const { getLanguage } = require('./i18n');

const LOG_CATEGORIES = ['messages', 'members', 'voice', 'moderation', 'server', 'security'];
const recentLogsStore = new Map(); // guildId -> [{ category, title, detail, color, at }]

function recordRecentLog(guildId, category, embed) {
    if (!guildId) return;
    const list = recentLogsStore.get(guildId) || [];
    const data = embed?.data || {};
    const firstField = Array.isArray(data.fields) && data.fields[0] ? `${data.fields[0].name}: ${data.fields[0].value}` : '';
    const detail = String(data.description || firstField || '').replace(/\n+/g, ' ').slice(0, 180);
    list.unshift({
        category,
        title: String(data.title || category).slice(0, 90),
        detail,
        color: data.color ? `#${data.color.toString(16).padStart(6, '0')}` : '#ED4245',
        at: Date.now()
    });
    if (list.length > 40) list.length = 40;
    recentLogsStore.set(guildId, list);
}

function getRecentLogs(guildId, limit = 30) {
    return (recentLogsStore.get(guildId) || []).slice(0, limit);
}

const CHANNEL_TYPE_LABELS = {
    [ChannelType.GuildText]: 'Texte / Text',
    [ChannelType.GuildVoice]: 'Vocal / Voice',
    [ChannelType.GuildCategory]: 'Catégorie / Category',
    [ChannelType.GuildAnnouncement]: 'Annonces / Announcement',
    [ChannelType.GuildStageVoice]: 'Conférence / Stage',
    [ChannelType.GuildForum]: 'Forum'
};

/**
 * Résout le salon de logs cible pour une catégorie donnée (avec fallback vers config.logChannel)
 */
async function resolveLogChannel(guild, category, client) {
    if (!guild) return null;
    const config = getConfig(guild.id) || {};
    const disabled = config.logsDisabled || {};
    if (disabled[category] === true) return null;

    const perCat = { ...(config.advancedLogs || {}), ...(config.logsChannels || {}) };
    const channelId = perCat[category] || config.logChannel || process.env.LOG_CHANNEL_ID;
    if (channelId) {
        const channel = guild.channels.cache.get(channelId) || await client?.channels.fetch(channelId).catch(() => null);
        if (channel && channel.isTextBased()) return channel;
    }

    // Fallback automatique vers un salon de logs existant (#logs, #logs-test, #shieldguard-logs, #security-logs, #mod-logs)
    const fallback = guild.channels.cache.find(c =>
        c.isTextBased?.() &&
        /^(logs|logs-test|shieldguard-logs|security-logs|mod-logs|audit-logs)$/i.test(c.name)
    ) || guild.channels.cache.find(c => c.isTextBased?.() && /^logs[-_]?/i.test(c.name));
    return fallback || null;
}

/**
 * Envoie un embed dans la catégorie appropriée
 */
async function sendCategoryLog(guild, category, embed, client, files = null) {
    try {
        recordRecentLog(guild?.id, category, embed);
        const channel = await resolveLogChannel(guild, category, client);
        if (!channel) return false;
        const payload = { embeds: [embed] };
        if (files && files.length) payload.files = files;
        await channel.send(payload).catch(() => {});
        return true;
    } catch {
        return false;
    }
}

/**
 * Recherche l'auteur récent dans les Audit Logs
 */
async function fetchExecutor(guild, type, targetId = null) {
    try {
        const logs = await guild.fetchAuditLogs({ type, limit: 5 }).catch(() => null);
        if (!logs?.entries?.size) return null;
        const now = Date.now();
        const entry = logs.entries.find(e =>
            (!targetId || e.target?.id === targetId) &&
            (now - e.createdTimestamp) < 12000
        );
        return entry?.executor || null;
    } catch {
        return null;
    }
}

// ==========================================
// 💬 1. LOGS MESSAGES
// ==========================================
async function logMessageDelete(message, client) {
    if (!message?.guild || message.author?.bot) return;
    if (!message.content && !message.attachments?.size) return;

    const isEn = getLanguage(message.guild.id) === 'en';
    const attachments = message.attachments?.size
        ? Array.from(message.attachments.values()).map(a => `[${a.name}](${a.url})`).join('\n').slice(0, 500)
        : null;

    const embed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle(isEn ? '🗑️ Message Deleted' : '🗑️ Message Supprimé')
        .addFields(
            { name: isEn ? '👤 Author' : '👤 Auteur', value: message.author ? `${message.author.tag} (\`${message.author.id}\`)` : 'Unknown', inline: true },
            { name: isEn ? '📍 Channel' : '📍 Salon', value: `<#${message.channel.id}>`, inline: true },
            { name: isEn ? '💬 Content' : '💬 Contenu', value: (message.content || (isEn ? '*[Media / Embed]*' : '*[Média / Embed]*')).slice(0, 1024), inline: false }
        )
        .setFooter({ text: `ShieldGuard Logs • ID: ${message.id}` })
        .setTimestamp();

    if (attachments) {
        embed.addFields({ name: isEn ? '📎 Attachments' : '📎 Pièces jointes', value: attachments, inline: false });
    }
    if (message.author) embed.setThumbnail(message.author.displayAvatarURL({ dynamic: true }));

    await sendCategoryLog(message.guild, 'messages', embed, client);
}

async function logMessageBulkDelete(messages, channel, client) {
    if (!channel?.guild) return;
    const isEn = getLanguage(channel.guild.id) === 'en';
    const executor = await fetchExecutor(channel.guild, AuditLogEvent.MessageBulkDelete);

    const embed = new EmbedBuilder()
        .setColor(0xc0392b)
        .setTitle(isEn ? '🧹 Bulk Message Delete' : '🧹 Suppression Massive de Messages')
        .setDescription(
            isEn
                ? `**${messages.size} messages** were bulk-deleted in <#${channel.id}>.`
                : `**${messages.size} messages** ont été supprimés en masse dans <#${channel.id}>.`
        )
        .addFields(
            { name: isEn ? '📍 Channel' : '📍 Salon', value: `<#${channel.id}> (\`${channel.id}\`)`, inline: true },
            { name: isEn ? '👮 Executor' : '👮 Modérateur', value: executor ? `${executor.tag} (\`${executor.id}\`)` : (isEn ? 'Unknown / Bot' : 'Inconnu / Bot'), inline: true }
        )
        .setFooter({ text: 'ShieldGuard Advanced Logs • Messages' })
        .setTimestamp();

    await sendCategoryLog(channel.guild, 'messages', embed, client);
}

// ==========================================
// 👥 2. LOGS MEMBRES
// ==========================================
async function logMemberJoin(member, client, inviteInfo = null) {
    if (!member?.guild) return;
    const isEn = getLanguage(member.guild.id) === 'en';
    const ageDays = Math.floor((Date.now() - member.user.createdTimestamp) / (1000 * 60 * 60 * 24));
    const badge = ageDays < 1
        ? (isEn ? '🔴 < 24h (High Risk)' : '🔴 < 24h (Risque élevé)')
        : (ageDays < 7 ? (isEn ? '🟡 < 7 days' : '🟡 < 7 jours') : (isEn ? '🟢 Verified Age' : '🟢 Compte ancien'));

    const fields = [
        { name: isEn ? '👤 User' : '👤 Utilisateur', value: `${member.user.tag} (\`${member.id}\`)`, inline: true },
        { name: isEn ? '🤖 Bot?' : '🤖 Bot ?', value: member.user.bot ? '✅ Yes' : '❌ No', inline: true },
        { name: isEn ? '🛡️ Account Age' : '🛡️ Âge du Compte', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R> • ${badge}`, inline: false },
        { name: isEn ? '📊 Member Count' : '📊 Total Membres', value: `\`${member.guild.memberCount}\``, inline: true }
    ];

    if (inviteInfo?.inviterId) {
        const fakeTag = inviteInfo.isFake ? (isEn ? ' *(⚠️ Alt / < 3d)*' : ' *(⚠️ Compte récent)*') : '';
        fields.push({
            name: isEn ? '📨 Invited By' : '📨 Invité par',
            value: `<@${inviteInfo.inviterId}> (\`${inviteInfo.code}\`)${fakeTag}`,
            inline: true
        });
    }

    const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle(isEn ? '📥 Member Joined' : '📥 Arrivée d\'un Membre')
        .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
        .addFields(fields)
        .setFooter({ text: 'ShieldGuard Advanced Logs • Members' })
        .setTimestamp();

    await sendCategoryLog(member.guild, 'members', embed, client);
}

async function logMemberLeave(member, client) {
    if (!member?.guild) return;
    const isEn = getLanguage(member.guild.id) === 'en';
    const roles = member.roles?.cache
        ? member.roles.cache.filter(r => r.id !== member.guild.id).map(r => `${r}`).slice(0, 12).join(' ')
        : '';

    const embed = new EmbedBuilder()
        .setColor(0xe67e22)
        .setTitle(isEn ? '📤 Member Left' : '📤 Départ d\'un Membre')
        .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
        .addFields(
            { name: isEn ? '👤 User' : '👤 Utilisateur', value: `${member.user.tag} (\`${member.id}\`)`, inline: true },
            { name: isEn ? '📥 Joined' : '📥 Avait rejoint', value: member.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : 'N/A', inline: true },
            { name: isEn ? '🏷️ Roles' : '🏷️ Rôles', value: roles || (isEn ? '*None*' : '*Aucun*'), inline: false }
        )
        .setFooter({ text: 'ShieldGuard Advanced Logs • Members' })
        .setTimestamp();

    await sendCategoryLog(member.guild, 'members', embed, client);
}

async function logMemberUpdate(oldMember, newMember, client) {
    if (!newMember?.guild) return;
    const isEn = getLanguage(newMember.guild.id) === 'en';
    const changes = [];

    // 1. Changement de pseudo
    if (oldMember.nickname !== newMember.nickname) {
        changes.push({
            name: isEn ? '✏️ Nickname Changed' : '✏️ Changement de Pseudo',
            value: `**${isEn ? 'Before' : 'Avant'} :** \`${oldMember.nickname || oldMember.user.username}\`\n**${isEn ? 'After' : 'Après'} :** \`${newMember.nickname || newMember.user.username}\``,
            inline: false
        });
    }

    // 2. Ajout / Retrait de rôles
    const oldRoles = oldMember.roles?.cache;
    const newRoles = newMember.roles?.cache;
    if (oldRoles && newRoles) {
        const added = newRoles.filter(r => !oldRoles.has(r.id));
        const removed = oldRoles.filter(r => !newRoles.has(r.id));
        if (added.size > 0) {
            changes.push({
                name: isEn ? '➕ Role(s) Added' : '➕ Rôle(s) Ajouté(s)',
                value: added.map(r => `${r}`).join(', ').slice(0, 1000),
                inline: true
            });
        }
        if (removed.size > 0) {
            changes.push({
                name: isEn ? '➖ Role(s) Removed' : '➖ Rôle(s) Retiré(s)',
                value: removed.map(r => `${r}`).join(', ').slice(0, 1000),
                inline: true
            });
        }
    }

    // 3. Boost serveur
    if (!oldMember.premiumSince && newMember.premiumSince) {
        changes.push({
            name: '💎 Server Boost',
            value: isEn ? 'Started boosting the server! 🎉' : 'Vient de booster le serveur ! 🎉',
            inline: false
        });
    }

    // 4. Timeout appliqué / levé
    if (oldMember.communicationDisabledUntilTimestamp !== newMember.communicationDisabledUntilTimestamp) {
        const active = newMember.communicationDisabledUntilTimestamp && newMember.communicationDisabledUntilTimestamp > Date.now();
        changes.push({
            name: active ? (isEn ? '🔇 Timeout Applied' : '🔇 Sourdine Appliquée') : (isEn ? '🔊 Timeout Removed' : '🔊 Sourdine Levée'),
            value: active
                ? `<t:${Math.floor(newMember.communicationDisabledUntilTimestamp / 1000)}:R>`
                : (isEn ? 'Member can speak again' : 'Le membre peut à nouveau parler'),
            inline: false
        });
    }

    if (changes.length === 0) return;

    const embed = new EmbedBuilder()
        .setColor(0x3498db)
        .setTitle(isEn ? '👤 Member Updated' : '👤 Profil Membre Modifié')
        .setThumbnail(newMember.user.displayAvatarURL({ dynamic: true }))
        .setDescription(`**${newMember.user.tag}** (\`${newMember.id}\`)`)
        .addFields(changes)
        .setFooter({ text: 'ShieldGuard Advanced Logs • Members' })
        .setTimestamp();

    await sendCategoryLog(newMember.guild, 'members', embed, client);
}

// ==========================================
// 🔊 3. LOGS VOCAUX
// ==========================================
async function logVoiceState(oldState, newState, client) {
    const guild = newState.guild || oldState.guild;
    if (!guild) return;
    const member = newState.member || oldState.member;
    if (!member || member.user.bot) return;

    const isEn = getLanguage(guild.id) === 'en';
    const oldChan = oldState.channel;
    const newChan = newState.channel;

    let embed = null;

    if (!oldChan && newChan) {
        embed = new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle(isEn ? '🔊 Voice Channel Joined' : '🔊 Connexion Vocale')
            .setDescription(
                isEn
                    ? `**${member.user.tag}** joined <#${newChan.id}> (\`${newChan.name}\`).`
                    : `**${member.user.tag}** a rejoint <#${newChan.id}> (\`${newChan.name}\`).`
            );
    } else if (oldChan && !newChan) {
        embed = new EmbedBuilder()
            .setColor(0xe74c3c)
            .setTitle(isEn ? '🔇 Voice Channel Left' : '🔇 Déconnexion Vocale')
            .setDescription(
                isEn
                    ? `**${member.user.tag}** left <#${oldChan.id}> (\`${oldChan.name}\`).`
                    : `**${member.user.tag}** a quitté <#${oldChan.id}> (\`${oldChan.name}\`).`
            );
    } else if (oldChan && newChan && oldChan.id !== newChan.id) {
        embed = new EmbedBuilder()
            .setColor(0x3498db)
            .setTitle(isEn ? '🔀 Voice Channel Switched' : '🔀 Changement de Salon Vocal')
            .addFields(
                { name: isEn ? '👤 Member' : '👤 Membre', value: `${member.user.tag} (\`${member.id}\`)`, inline: false },
                { name: isEn ? '📤 From' : '📤 De', value: `<#${oldChan.id}>`, inline: true },
                { name: isEn ? '📥 To' : '📥 Vers', value: `<#${newChan.id}>`, inline: true }
            );
    } else if (oldState.serverMute !== newState.serverMute || oldState.serverDeaf !== newState.serverDeaf) {
        const status = [];
        if (oldState.serverMute !== newState.serverMute) {
            status.push(newState.serverMute ? (isEn ? '🔇 Server Muted' : '🔇 Mute Serveur') : (isEn ? '🔊 Server Unmuted' : '🔊 Démute Serveur'));
        }
        if (oldState.serverDeaf !== newState.serverDeaf) {
            status.push(newState.serverDeaf ? (isEn ? '🔇 Server Deafened' : '🔇 Sourdine Casque Serveur') : (isEn ? '🎧 Server Undeafened' : '🎧 Casque Rétabli'));
        }
        embed = new EmbedBuilder()
            .setColor(0xf39c12)
            .setTitle(isEn ? '🎛️ Voice Moderation State' : '🎛️ Modération Vocale')
            .setDescription(`**${member.user.tag}** • ${status.join(' | ')} (<#${newChan?.id}>)`);
    }

    if (!embed) return;
    embed
        .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
        .setFooter({ text: 'ShieldGuard Advanced Logs • Voice' })
        .setTimestamp();

    await sendCategoryLog(guild, 'voice', embed, client);
}

// ==========================================
// 🏰 4. LOGS SERVEUR (Salons, Rôles, Invitations, Serveur, Webhooks)
// ==========================================
async function logChannelCreate(channel, client) {
    if (!channel?.guild) return;
    const isEn = getLanguage(channel.guild.id) === 'en';
    const executor = await fetchExecutor(channel.guild, AuditLogEvent.ChannelCreate, channel.id);

    const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle(isEn ? '📁 Channel Created' : '📁 Salon Créé')
        .addFields(
            { name: isEn ? '📍 Channel' : '📍 Salon', value: `<#${channel.id}> (\`${channel.name}\`)`, inline: true },
            { name: '📦 Type', value: CHANNEL_TYPE_LABELS[channel.type] || String(channel.type), inline: true },
            { name: isEn ? '👮 Created By' : '👮 Créé par', value: executor ? `${executor.tag} (\`${executor.id}\`)` : 'N/A', inline: true }
        )
        .setFooter({ text: `ShieldGuard Advanced Logs • ID: ${channel.id}` })
        .setTimestamp();

    await sendCategoryLog(channel.guild, 'server', embed, client);
}

async function logChannelDelete(channel, client) {
    if (!channel?.guild) return;
    const isEn = getLanguage(channel.guild.id) === 'en';
    const executor = await fetchExecutor(channel.guild, AuditLogEvent.ChannelDelete, channel.id);

    const embed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle(isEn ? '🗑️ Channel Deleted' : '🗑️ Salon Supprimé')
        .addFields(
            { name: isEn ? '📍 Name' : '📍 Nom', value: `\`${channel.name}\` (\`${channel.id}\`)`, inline: true },
            { name: '📦 Type', value: CHANNEL_TYPE_LABELS[channel.type] || String(channel.type), inline: true },
            { name: isEn ? '👮 Deleted By' : '👮 Supprimé par', value: executor ? `${executor.tag} (\`${executor.id}\`)` : 'N/A', inline: true }
        )
        .setFooter({ text: 'ShieldGuard Advanced Logs • Server' })
        .setTimestamp();

    await sendCategoryLog(channel.guild, 'server', embed, client);
}

async function logChannelUpdate(oldChannel, newChannel, client) {
    if (!newChannel?.guild) return;
    const isEn = getLanguage(newChannel.guild.id) === 'en';
    const diffs = [];

    if (oldChannel.name !== newChannel.name) {
        diffs.push(`• **${isEn ? 'Name' : 'Nom'} :** \`${oldChannel.name}\` → \`${newChannel.name}\``);
    }
    if (oldChannel.topic !== newChannel.topic) {
        diffs.push(`• **${isEn ? 'Topic' : 'Sujet'} :** \`${(oldChannel.topic || 'None').slice(0, 80)}\` → \`${(newChannel.topic || 'None').slice(0, 80)}\``);
    }
    if (oldChannel.parentId !== newChannel.parentId) {
        diffs.push(`• **${isEn ? 'Category' : 'Catégorie'} :** ${oldChannel.parent?.name || 'None'} → ${newChannel.parent?.name || 'None'}`);
    }
    if (oldChannel.nsfw !== newChannel.nsfw) {
        diffs.push(`• **NSFW :** \`${oldChannel.nsfw}\` → \`${newChannel.nsfw}\``);
    }
    if (oldChannel.rateLimitPerUser !== newChannel.rateLimitPerUser) {
        diffs.push(`• **Slowmode :** \`${oldChannel.rateLimitPerUser || 0}s\` → \`${newChannel.rateLimitPerUser || 0}s\``);
    }

    if (diffs.length === 0) return;

    const executor = await fetchExecutor(newChannel.guild, AuditLogEvent.ChannelUpdate, newChannel.id);
    const embed = new EmbedBuilder()
        .setColor(0x3498db)
        .setTitle(isEn ? '⚙️ Channel Updated' : '⚙️ Salon Modifié')
        .setDescription(`<#${newChannel.id}> (\`${newChannel.name}\`)\n\n${diffs.join('\n')}`)
        .addFields({ name: isEn ? '👮 Updated By' : '👮 Modifié par', value: executor ? `${executor.tag} (\`${executor.id}\`)` : 'N/A', inline: true })
        .setFooter({ text: 'ShieldGuard Advanced Logs • Server' })
        .setTimestamp();

    await sendCategoryLog(newChannel.guild, 'server', embed, client);
}

async function logRoleCreate(role, client) {
    if (!role?.guild) return;
    const isEn = getLanguage(role.guild.id) === 'en';
    const executor = await fetchExecutor(role.guild, AuditLogEvent.RoleCreate, role.id);

    const embed = new EmbedBuilder()
        .setColor(role.color || 0x2ecc71)
        .setTitle(isEn ? '🏷️ Role Created' : '🏷️ Rôle Créé')
        .addFields(
            { name: isEn ? '🏷️ Role' : '🏷️ Rôle', value: `${role} (\`${role.name}\`)`, inline: true },
            { name: isEn ? '👮 Created By' : '👮 Créé par', value: executor ? `${executor.tag} (\`${executor.id}\`)` : 'N/A', inline: true }
        )
        .setFooter({ text: `ShieldGuard Advanced Logs • ID: ${role.id}` })
        .setTimestamp();

    await sendCategoryLog(role.guild, 'server', embed, client);
}

async function logRoleDelete(role, client) {
    if (!role?.guild) return;
    const isEn = getLanguage(role.guild.id) === 'en';
    const executor = await fetchExecutor(role.guild, AuditLogEvent.RoleDelete, role.id);

    const embed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle(isEn ? '🗑️ Role Deleted' : '🗑️ Rôle Supprimé')
        .addFields(
            { name: isEn ? '🏷️ Name' : '🏷️ Nom', value: `\`${role.name}\` (\`${role.id}\`)`, inline: true },
            { name: isEn ? '👮 Deleted By' : '👮 Supprimé par', value: executor ? `${executor.tag} (\`${executor.id}\`)` : 'N/A', inline: true }
        )
        .setFooter({ text: 'ShieldGuard Advanced Logs • Server' })
        .setTimestamp();

    await sendCategoryLog(role.guild, 'server', embed, client);
}

async function logRoleUpdate(oldRole, newRole, client) {
    if (!newRole?.guild) return;
    const isEn = getLanguage(newRole.guild.id) === 'en';
    const diffs = [];

    if (oldRole.name !== newRole.name) diffs.push(`• **${isEn ? 'Name' : 'Nom'} :** \`${oldRole.name}\` → \`${newRole.name}\``);
    if (oldRole.hexColor !== newRole.hexColor) diffs.push(`• **${isEn ? 'Color' : 'Couleur'} :** \`${oldRole.hexColor}\` → \`${newRole.hexColor}\``);
    if (oldRole.permissions.bitfield !== newRole.permissions.bitfield) {
        const added = newRole.permissions.toArray().filter(p => !oldRole.permissions.has(p));
        const removed = oldRole.permissions.toArray().filter(p => !newRole.permissions.has(p));
        if (added.length) diffs.push(`• **➕ Perms :** \`${added.slice(0, 8).join(', ')}\``);
        if (removed.length) diffs.push(`• **➖ Perms :** \`${removed.slice(0, 8).join(', ')}\``);
    }

    if (!diffs.length) return;
    const executor = await fetchExecutor(newRole.guild, AuditLogEvent.RoleUpdate, newRole.id);

    const embed = new EmbedBuilder()
        .setColor(newRole.color || 0x3498db)
        .setTitle(isEn ? '🏷️ Role Updated' : '🏷️ Rôle Modifié')
        .setDescription(`${newRole} (\`${newRole.id}\`)\n\n${diffs.join('\n')}`)
        .addFields({ name: isEn ? '👮 Updated By' : '👮 Modifié par', value: executor ? `${executor.tag} (\`${executor.id}\`)` : 'N/A', inline: true })
        .setFooter({ text: 'ShieldGuard Advanced Logs • Server' })
        .setTimestamp();

    await sendCategoryLog(newRole.guild, 'server', embed, client);
}

async function logGuildUpdate(oldGuild, newGuild, client) {
    if (!newGuild) return;
    const isEn = getLanguage(newGuild.id) === 'en';
    const diffs = [];

    if (oldGuild.name !== newGuild.name) diffs.push(`• **${isEn ? 'Server Name' : 'Nom du Serveur'} :** \`${oldGuild.name}\` → \`${newGuild.name}\``);
    if (oldGuild.verificationLevel !== newGuild.verificationLevel) diffs.push(`• **${isEn ? 'Verification Level' : 'Niveau Vérification'} :** \`${oldGuild.verificationLevel}\` → \`${newGuild.verificationLevel}\``);
    if (oldGuild.vanityURLCode !== newGuild.vanityURLCode) diffs.push(`• **Vanity URL :** \`${oldGuild.vanityURLCode || 'None'}\` → \`${newGuild.vanityURLCode || 'None'}\``);
    if (oldGuild.icon !== newGuild.icon) diffs.push(`• **${isEn ? 'Server Icon' : 'Icône du Serveur'} :** ${isEn ? 'Updated' : 'Modifiée'}`);

    if (!diffs.length) return;
    const executor = await fetchExecutor(newGuild, AuditLogEvent.GuildUpdate, newGuild.id);

    const embed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle(isEn ? '🏰 Server Settings Updated' : '🏰 Paramètres du Serveur Modifiés')
        .setDescription(diffs.join('\n'))
        .addFields({ name: isEn ? '👮 Modified By' : '👮 Modifié par', value: executor ? `${executor.tag} (\`${executor.id}\`)` : 'N/A', inline: true })
        .setThumbnail(newGuild.iconURL({ dynamic: true }))
        .setFooter({ text: 'ShieldGuard Advanced Logs • Server' })
        .setTimestamp();

    await sendCategoryLog(newGuild, 'server', embed, client);
}

async function logGuildBanRemove(ban, client) {
    if (!ban?.guild) return;
    const isEn = getLanguage(ban.guild.id) === 'en';
    const executor = await fetchExecutor(ban.guild, AuditLogEvent.MemberBanRemove, ban.user.id);

    const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle(isEn ? '🔓 Member Unbanned' : '🔓 Membre Débanni')
        .addFields(
            { name: isEn ? '👤 User' : '👤 Utilisateur', value: `${ban.user.tag} (\`${ban.user.id}\`)`, inline: true },
            { name: isEn ? '👮 Unbanned By' : '👮 Débanni par', value: executor ? `${executor.tag} (\`${executor.id}\`)` : 'N/A', inline: true }
        )
        .setThumbnail(ban.user.displayAvatarURL({ dynamic: true }))
        .setFooter({ text: 'ShieldGuard Advanced Logs • Moderation' })
        .setTimestamp();

    await sendCategoryLog(ban.guild, 'moderation', embed, client);
}

async function logInviteCreate(invite, client) {
    if (!invite?.guild) return;
    const isEn = getLanguage(invite.guild.id) === 'en';

    const embed = new EmbedBuilder()
        .setColor(0x5865F2)
        .setTitle(isEn ? '🔗 Invite Created' : '🔗 Invitation Créée')
        .addFields(
            { name: 'Code', value: `\`discord.gg/${invite.code}\``, inline: true },
            { name: isEn ? '👤 Creator' : '👤 Créateur', value: invite.inviter ? `${invite.inviter.tag} (\`${invite.inviter.id}\`)` : 'N/A', inline: true },
            { name: isEn ? '📍 Channel' : '📍 Salon', value: invite.channel ? `<#${invite.channel.id}>` : 'N/A', inline: true },
            { name: isEn ? '🔢 Max Uses' : '🔢 Utilisations max', value: invite.maxUses ? `\`${invite.maxUses}\`` : (isEn ? 'Unlimited' : 'Illimité'), inline: true }
        )
        .setFooter({ text: 'ShieldGuard Advanced Logs • Server' })
        .setTimestamp();

    await sendCategoryLog(invite.guild, 'server', embed, client);
}

async function logInviteDelete(invite, client) {
    if (!invite?.guild) return;
    const isEn = getLanguage(invite.guild.id) === 'en';

    const embed = new EmbedBuilder()
        .setColor(0xe67e22)
        .setTitle(isEn ? '🔗 Invite Deleted' : '🔗 Invitation Supprimée')
        .addFields(
            { name: 'Code', value: `\`discord.gg/${invite.code}\``, inline: true },
            { name: isEn ? '📍 Channel' : '📍 Salon', value: invite.channel ? `<#${invite.channel.id}>` : 'N/A', inline: true }
        )
        .setFooter({ text: 'ShieldGuard Advanced Logs • Server' })
        .setTimestamp();

    await sendCategoryLog(invite.guild, 'server', embed, client);
}

module.exports = {
    LOG_CATEGORIES,
    getRecentLogs,
    resolveLogChannel,
    sendCategoryLog,
    fetchExecutor,
    logMessageDelete,
    logMessageBulkDelete,
    logMemberJoin,
    logMemberLeave,
    logMemberUpdate,
    logVoiceState,
    logChannelCreate,
    logChannelDelete,
    logChannelUpdate,
    logRoleCreate,
    logRoleDelete,
    logRoleUpdate,
    logGuildUpdate,
    logGuildBanRemove,
    logInviteCreate,
    logInviteDelete
};
