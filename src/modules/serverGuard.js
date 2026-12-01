/**
 * @file serverGuard.js
 * @description Protection temps réel des salons, catégories, rôles, webhooks et paramètres serveur avec rollback automatique et whitelist.
 */

const { EmbedBuilder, AuditLogEvent, PermissionsBitField, ChannelType } = require('discord.js');
const { getConfig, updateConfig } = require('./guildConfig');
const { getLanguage } = require('./i18n');
const { neutralizeAttacker } = require('./antiraid');
const { sendCategoryLog } = require('./advancedLogger');

// Anti-boucle infinie lorsque le bot lui-même restaure un salon / rôle / serveur
const botGuardIds = new Set();
const channelCreateTracker = new Map(); // `${guildId}-${userId}` -> timestamps[]

function markBotAction(id) {
    botGuardIds.add(id);
    setTimeout(() => botGuardIds.delete(id), 5000);
}

/**
 * Vérifie si un utilisateur est autorisé à modifier des ressources protégées (Owner, Bot ou Whitelist)
 */
function isWhitelisted(guild, userId, client) {
    if (!guild || !userId) return false;
    if (userId === guild.ownerId || userId === client?.user?.id) return true;
    const config = getConfig(guild.id) || {};
    const wl = Array.isArray(config.protectWhitelist) ? config.protectWhitelist : [];
    return wl.includes(userId);
}

/**
 * Vérifie si un salon (ou sa catégorie parente) est protégé
 */
function isChannelProtected(guild, channel) {
    if (!guild || !channel) return false;
    const config = getConfig(guild.id) || {};
    const protChans = Array.isArray(config.protectedChannels) ? config.protectedChannels : [];
    const protCats = Array.isArray(config.protectedCategories) ? config.protectedCategories : [];

    if (protChans.includes(channel.id)) return true;
    if (channel.type === ChannelType.GuildCategory && protCats.includes(channel.id)) return true;
    if (channel.parentId && protCats.includes(channel.parentId)) return true;
    return false;
}

async function getRecentAuditExecutor(guild, type, targetId = null) {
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

/**
 * 1. PROTECTION CONTRE LA SUPPRESSION D'UN SALON OU D'UNE CATÉGORIE PROTÉGÉE
 */
async function guardChannelDelete(channel, client) {
    const guild = channel?.guild;
    if (!guild || botGuardIds.has(channel.id)) return;
    if (!isChannelProtected(guild, channel)) return;

    await new Promise(r => setTimeout(r, 700));
    const executor = await getRecentAuditExecutor(guild, AuditLogEvent.ChannelDelete, channel.id);
    if (executor && isWhitelisted(guild, executor.id, client)) return;

    const isEn = getLanguage(guild.id) === 'en';
    const config = getConfig(guild.id) || {};

    // Neutralisation de l'attaquant si identifié
    if (executor) {
        const member = await guild.members.fetch(executor.id).catch(() => null);
        if (member) {
            await neutralizeAttacker(member, `Protected channel/category deleted: ${channel.name}`, client);
        }
    }

    // Recréation immédiate à l'identique
    try {
        const overwrites = channel.permissionOverwrites?.cache?.map(o => ({
            id: o.id,
            type: o.type,
            allow: o.allow.bitfield,
            deny: o.deny.bitfield
        })) || [];

        const createOptions = {
            name: channel.name,
            type: channel.type,
            position: channel.rawPosition,
            permissionOverwrites: overwrites,
            reason: '[ShieldGuard ServerGuard] Auto-restauration salon/catégorie protégé(e)'
        };

        if (channel.parentId && channel.type !== ChannelType.GuildCategory) {
            const parentExists = guild.channels.cache.get(channel.parentId);
            if (parentExists) createOptions.parent = channel.parentId;
        }
        if (channel.topic) createOptions.topic = channel.topic;
        if (typeof channel.nsfw === 'boolean') createOptions.nsfw = channel.nsfw;
        if (typeof channel.rateLimitPerUser === 'number') createOptions.rateLimitPerUser = channel.rateLimitPerUser;
        if (typeof channel.bitrate === 'number') createOptions.bitrate = channel.bitrate;
        if (typeof channel.userLimit === 'number') createOptions.userLimit = channel.userLimit;

        const restored = await guild.channels.create(createOptions);
        markBotAction(restored.id);

        // Met à jour la liste de protection avec le nouvel ID restauré
        if (Array.isArray(config.protectedChannels) && config.protectedChannels.includes(channel.id)) {
            const updated = config.protectedChannels.map(id => id === channel.id ? restored.id : id);
            updateConfig(guild.id, 'protectedChannels', updated);
        }
        if (Array.isArray(config.protectedCategories) && config.protectedCategories.includes(channel.id)) {
            const updated = config.protectedCategories.map(id => id === channel.id ? restored.id : id);
            updateConfig(guild.id, 'protectedCategories', updated);
        }

        const alertEmbed = new EmbedBuilder()
            .setColor(0xED4245)
            .setTitle(isEn ? '🛡️ SERVER GUARD: Protected Channel Restored!' : '🛡️ PROTECTION SERVEUR : Salon Protégé Restauré !')
            .setDescription(
                isEn
                    ? `An unauthorized deletion of protected channel **\`${channel.name}\`** was blocked and automatically recreated as <#${restored.id}>.`
                    : `Une suppression non autorisée du salon protégé **\`${channel.name}\`** a été bloquée et recréée automatiquement (<#${restored.id}>).`
            )
            .addFields(
                { name: isEn ? '👤 Attacker' : '👤 Responsable', value: executor ? `${executor.tag} (\`${executor.id}\`)` : (isEn ? 'Unknown' : 'Inconnu'), inline: true },
                { name: isEn ? '♻️ Restored' : '♻️ Restauré', value: `<#${restored.id}>`, inline: true }
            )
            .setFooter({ text: 'ShieldGuard ServerGuard • Auto-Recovery' })
            .setTimestamp();

        await sendCategoryLog(guild, 'security', alertEmbed, client);
    } catch (err) {
        console.error('❌ Erreur guardChannelDelete restauration:', err.message);
    }
}

/**
 * 2. PROTECTION CONTRE LA MODIFICATION NON AUTORISÉE D'UN SALON / CATÉGORIE PROTÉGÉE
 */
async function guardChannelUpdate(oldChannel, newChannel, client) {
    const guild = newChannel?.guild;
    if (!guild || botGuardIds.has(newChannel.id)) return;
    if (!isChannelProtected(guild, newChannel) && !isChannelProtected(guild, oldChannel)) return;

    const changedName = oldChannel.name !== newChannel.name;
    const changedTopic = oldChannel.topic !== newChannel.topic;
    const changedNsfw = oldChannel.nsfw !== newChannel.nsfw;
    const changedParent = oldChannel.parentId !== newChannel.parentId;
    const changedSlowmode = oldChannel.rateLimitPerUser !== newChannel.rateLimitPerUser;

    if (!changedName && !changedTopic && !changedNsfw && !changedParent && !changedSlowmode) return;

    await new Promise(r => setTimeout(r, 600));
    const executor = await getRecentAuditExecutor(guild, AuditLogEvent.ChannelUpdate, newChannel.id);
    if (executor && isWhitelisted(guild, executor.id, client)) return;

    const isEn = getLanguage(guild.id) === 'en';
    markBotAction(newChannel.id);

    try {
        const revertPayload = {};
        if (changedName) revertPayload.name = oldChannel.name;
        if (changedTopic && 'topic' in newChannel) revertPayload.topic = oldChannel.topic || null;
        if (changedNsfw && 'nsfw' in newChannel) revertPayload.nsfw = oldChannel.nsfw;
        if (changedSlowmode && 'rateLimitPerUser' in newChannel) revertPayload.rateLimitPerUser = oldChannel.rateLimitPerUser || 0;
        if (changedParent && newChannel.type !== ChannelType.GuildCategory) revertPayload.parent = oldChannel.parentId || null;

        await newChannel.edit(revertPayload, '[ShieldGuard ServerGuard] Rollback modification non autorisée');

        const alertEmbed = new EmbedBuilder()
            .setColor(0xe67e22)
            .setTitle(isEn ? '🛡️ SERVER GUARD: Channel Change Reverted' : '🛡️ PROTECTION SALON : Modification Annulée')
            .setDescription(
                isEn
                    ? `Unauthorized edits on protected channel <#${newChannel.id}> were automatically rolled back.`
                    : `Des modifications non autorisées sur le salon protégé <#${newChannel.id}> ont été automatiquement annulées.`
            )
            .addFields(
                { name: isEn ? '👤 User' : '👤 Auteur', value: executor ? `${executor.tag} (\`${executor.id}\`)` : (isEn ? 'Unknown' : 'Inconnu'), inline: true },
                { name: isEn ? '📍 Channel' : '📍 Salon', value: `<#${newChannel.id}> (\`${oldChannel.name}\`)`, inline: true }
            )
            .setFooter({ text: 'ShieldGuard ServerGuard • Rollback' })
            .setTimestamp();

        await sendCategoryLog(guild, 'security', alertEmbed, client);
    } catch (err) {
        console.error('❌ Erreur guardChannelUpdate rollback:', err.message);
    }
}

/**
 * 3. ANTI-SPAM CRÉATION DE SALONS (ANTI-NUKE CHANNEL FLOOD)
 */
async function guardChannelCreate(channel, client) {
    const guild = channel?.guild;
    if (!guild || botGuardIds.has(channel.id)) return;

    const config = getConfig(guild.id) || {};
    if (!config.protectServer && config.antiNuke === false) return;

    await new Promise(r => setTimeout(r, 700));
    const executor = await getRecentAuditExecutor(guild, AuditLogEvent.ChannelCreate, channel.id);
    if (!executor || isWhitelisted(guild, executor.id, client)) return;

    const key = `${guild.id}-${executor.id}`;
    const now = Date.now();
    let list = channelCreateTracker.get(key) || [];
    list.push({ time: now, id: channel.id });
    list = list.filter(x => now - x.time < 10000);
    channelCreateTracker.set(key, list);

    if (list.length >= 3) {
        const isEn = getLanguage(guild.id) === 'en';
        const member = await guild.members.fetch(executor.id).catch(() => null);
        if (member) {
            await neutralizeAttacker(member, 'Mass channel creation spam (Anti-Nuke)', client);
        }

        // Supprime les salons de spam créés
        for (const item of list) {
            const ch = guild.channels.cache.get(item.id);
            if (ch) {
                markBotAction(ch.id);
                await ch.delete('[ShieldGuard Anti-Nuke] Suppression salon spam').catch(() => {});
            }
        }
        channelCreateTracker.delete(key);

        const alertEmbed = new EmbedBuilder()
            .setColor(0x990000)
            .setTitle(isEn ? '🚨 ANTI-NUKE: Mass Channel Creation Blocked' : '🚨 ANTI-NUKE : Création Massive de Salons Bloquée')
            .setDescription(
                isEn
                    ? `**${executor.tag}** created **${list.length} channels** in under 10s. Spam channels were purged and attacker privileges were revoked.`
                    : `**${executor.tag}** a créé **${list.length} salons** en moins de 10s. Les salons spam ont été supprimés et l'attaquant neutralisé.`
            )
            .setTimestamp();

        await sendCategoryLog(guild, 'security', alertEmbed, client);
    }
}

/**
 * 4. PROTECTION ANTI-ESCALADE DE PERMISSIONS SUR LES RÔLES
 */
async function guardRoleUpdate(oldRole, newRole, client) {
    const guild = newRole?.guild;
    if (!guild || botGuardIds.has(newRole.id)) return;

    const config = getConfig(guild.id) || {};
    if (!config.protectServer) return;

    const dangerousFlags = [
        PermissionsBitField.Flags.Administrator,
        PermissionsBitField.Flags.ManageGuild,
        PermissionsBitField.Flags.ManageRoles,
        PermissionsBitField.Flags.ManageChannels,
        PermissionsBitField.Flags.BanMembers,
        PermissionsBitField.Flags.ManageWebhooks
    ];

    const escalated = dangerousFlags.some(flag => !oldRole.permissions.has(flag) && newRole.permissions.has(flag));
    if (!escalated) return;

    await new Promise(r => setTimeout(r, 700));
    const executor = await getRecentAuditExecutor(guild, AuditLogEvent.RoleUpdate, newRole.id);
    if (executor && isWhitelisted(guild, executor.id, client)) return;

    const isEn = getLanguage(guild.id) === 'en';
    markBotAction(newRole.id);

    try {
        await newRole.setPermissions(oldRole.permissions, '[ShieldGuard ServerGuard] Anti-escalade de permissions');
        if (executor) {
            const member = await guild.members.fetch(executor.id).catch(() => null);
            if (member) {
                await neutralizeAttacker(member, `Unauthorized dangerous permissions added to role ${newRole.name}`, client);
            }
        }

        const alertEmbed = new EmbedBuilder()
            .setColor(0x990000)
            .setTitle(isEn ? '🚨 SERVER GUARD: Permission Escalation Blocked' : '🚨 PROTECTION SERVEUR : Escalade de Permissions Bloquée')
            .setDescription(
                isEn
                    ? `Unauthorized dangerous permissions granted to role **${newRole.name}** were immediately reverted.`
                    : `Des permissions critiques ajoutées sans autorisation au rôle **${newRole.name}** ont été immédiatement annulées.`
            )
            .addFields(
                { name: isEn ? '👤 Executor' : '👤 Responsable', value: executor ? `${executor.tag} (\`${executor.id}\`)` : (isEn ? 'Unknown' : 'Inconnu'), inline: true },
                { name: isEn ? '🏷️ Role' : '🏷️ Rôle', value: `${newRole} (\`${newRole.id}\`)`, inline: true }
            )
            .setTimestamp();

        await sendCategoryLog(guild, 'security', alertEmbed, client);
    } catch (err) {
        console.error('❌ Erreur guardRoleUpdate:', err.message);
    }
}

/**
 * 5. PROTECTION DES PARAMÈTRES DU SERVEUR (Nom, Niveau de Vérification)
 */
async function guardGuildUpdate(oldGuild, newGuild, client) {
    if (!newGuild || botGuardIds.has(newGuild.id)) return;
    const config = getConfig(newGuild.id) || {};
    if (!config.protectServer) return;

    const nameChanged = oldGuild.name !== newGuild.name;
    const verifChanged = oldGuild.verificationLevel !== newGuild.verificationLevel;
    if (!nameChanged && !verifChanged) return;

    await new Promise(r => setTimeout(r, 700));
    const executor = await getRecentAuditExecutor(newGuild, AuditLogEvent.GuildUpdate, newGuild.id);
    if (executor && isWhitelisted(newGuild, executor.id, client)) return;

    const isEn = getLanguage(newGuild.id) === 'en';
    markBotAction(newGuild.id);

    try {
        const revert = {};
        if (nameChanged) revert.name = oldGuild.name;
        if (verifChanged) revert.verificationLevel = oldGuild.verificationLevel;
        await newGuild.edit(revert, '[ShieldGuard ServerGuard] Rollback modification serveur non autorisée');

        if (executor) {
            const member = await newGuild.members.fetch(executor.id).catch(() => null);
            if (member) {
                await neutralizeAttacker(member, 'Unauthorized server settings modification', client);
            }
        }

        const alertEmbed = new EmbedBuilder()
            .setColor(0x990000)
            .setTitle(isEn ? '🚨 SERVER GUARD: Server Settings Reverted!' : '🚨 PROTECTION SERVEUR : Paramètres Restaurés !')
            .setDescription(
                isEn
                    ? `An unauthorized modification of server settings (\`${oldGuild.name}\`) was automatically reverted and the attacker was neutralized.`
                    : `Une modification non autorisée des paramètres du serveur (\`${oldGuild.name}\`) a été automatiquement annulée et l'attaquant neutralisé.`
            )
            .addFields(
                { name: isEn ? '👤 Attacker' : '👤 Responsable', value: executor ? `${executor.tag} (\`${executor.id}\`)` : (isEn ? 'Unknown' : 'Inconnu'), inline: true }
            )
            .setTimestamp();

        await sendCategoryLog(newGuild, 'security', alertEmbed, client);
    } catch (err) {
        console.error('❌ Erreur guardGuildUpdate:', err.message);
    }
}

/**
 * 6. PROTECTION ANTI-WEBHOOK NUKE
 */
async function guardWebhooksUpdate(channel, client) {
    const guild = channel?.guild;
    if (!guild) return;
    const config = getConfig(guild.id) || {};
    if (!config.protectServer) return;

    await new Promise(r => setTimeout(r, 700));
    const executor = await getRecentAuditExecutor(guild, AuditLogEvent.WebhookCreate);
    if (!executor || isWhitelisted(guild, executor.id, client)) return;

    const isEn = getLanguage(guild.id) === 'en';
    try {
        const webhooks = await channel.fetchWebhooks().catch(() => null);
        if (webhooks) {
            for (const wh of webhooks.values()) {
                if (wh.owner?.id === executor.id) {
                    await wh.delete('[ShieldGuard ServerGuard] Webhook non autorisé').catch(() => {});
                }
            }
        }

        const member = await guild.members.fetch(executor.id).catch(() => null);
        if (member) {
            await neutralizeAttacker(member, 'Unauthorized webhook creation', client);
        }

        const alertEmbed = new EmbedBuilder()
            .setColor(0xED4245)
            .setTitle(isEn ? '🚨 SERVER GUARD: Unauthorized Webhook Purged' : '🚨 PROTECTION SERVEUR : Webhook Non Autorisé Supprimé')
            .setDescription(
                isEn
                    ? `An unauthorized webhook created in <#${channel.id}> by **${executor.tag}** was instantly deleted.`
                    : `Un webhook non autorisé créé dans <#${channel.id}> par **${executor.tag}** a été immédiatement supprimé.`
            )
            .setTimestamp();

        await sendCategoryLog(guild, 'security', alertEmbed, client);
    } catch (err) {
        console.error('❌ Erreur guardWebhooksUpdate:', err.message);
    }
}

module.exports = {
    isWhitelisted,
    isChannelProtected,
    guardChannelDelete,
    guardChannelUpdate,
    guardChannelCreate,
    guardRoleUpdate,
    guardGuildUpdate,
    guardWebhooksUpdate
};
