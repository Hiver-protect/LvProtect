/**
 * @file quarantineManager.js
 * @description Système de Quarantaine haute sécurité : isole un membre suspect en sauvegardant tous ses rôles pour les restaurer fidèlement à la libération.
 */

const fs = require('fs');
const path = require('path');
const { ChannelType, PermissionsBitField } = require('discord.js');
const { getConfig, updateConfig, atomicWriteJson } = require('./guildConfig');

const STORAGE_PATH = path.join(process.cwd(), 'data', 'quarantine.json');
let cache = null;

function loadAll() {
    if (cache !== null) return cache;
    try {
        if (!fs.existsSync(STORAGE_PATH)) {
            atomicWriteJson(STORAGE_PATH, {});
            cache = {};
            return cache;
        }
        cache = JSON.parse(fs.readFileSync(STORAGE_PATH, 'utf8') || '{}');
        return cache;
    } catch {
        cache = {};
        return cache;
    }
}

function saveAll(data) {
    try {
        cache = data;
        atomicWriteJson(STORAGE_PATH, data);
    } catch (e) {
        console.error('❌ Erreur save quarantine:', e.message);
    }
}

async function setupQuarantine(guild, client) {
    const config = getConfig(guild.id) || {};
    let qRole = config.quarantineRole ? guild.roles.cache.get(config.quarantineRole) : null;

    if (!qRole) {
        qRole = await guild.roles.create({
            name: '🔒 Quarantaine',
            color: 0x2c2f33,
            permissions: [],
            reason: '[ShieldGuard Quarantine] Création du rôle d\'isolement'
        });
    }

    let qChannel = config.quarantineChannel ? guild.channels.cache.get(config.quarantineChannel) : null;
    if (!qChannel) {
        qChannel = await guild.channels.create({
            name: '🔒・quarantaine',
            type: ChannelType.GuildText,
            topic: '⚠️ Zone d\'isolement temporaire ShieldGuard. Patientez jusqu\'à la vérification par le staff.',
            permissionOverwrites: [
                { id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] },
                { id: qRole.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ReadMessageHistory] },
                { id: client.user.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ManageChannels] }
            ],
            reason: '[ShieldGuard Quarantine] Création du salon d\'isolement'
        });
    }

    // Masque tous les autres salons au rôle Quarantaine
    let channelsUpdated = 0;
    for (const ch of guild.channels.cache.values()) {
        if (ch.id === qChannel.id || ch.type === ChannelType.GuildCategory) continue;
        if (!ch.permissionOverwrites || typeof ch.permissionOverwrites.edit !== 'function') continue;
        const ok = await ch.permissionOverwrites.edit(qRole, {
            ViewChannel: false,
            SendMessages: false,
            Connect: false
        }).then(() => true).catch(() => false);
        if (ok) channelsUpdated++;
    }

    updateConfig(guild.id, 'quarantineRole', qRole.id);
    updateConfig(guild.id, 'quarantineChannel', qChannel.id);

    return { role: qRole, channel: qChannel, channelsUpdated };
}

async function quarantineMember(guild, member, moderatorTag, reason) {
    const config = getConfig(guild.id) || {};
    const qRole = config.quarantineRole ? guild.roles.cache.get(config.quarantineRole) : null;
    if (!qRole) throw new Error('Quarantine not configured (/quarantine setup).');

    const botHighest = guild.members.me?.roles?.highest?.position || 0;
    const removableRoles = member.roles.cache
        .filter(r => r.id !== guild.id && !r.managed && r.id !== qRole.id && r.position < botHighest)
        .map(r => r.id);

    const all = loadAll();
    if (!all[guild.id]) all[guild.id] = {};
    const existing = all[guild.id][member.id];
    // Ne jamais écraser les rôles d'origine si le membre est déjà en quarantaine
    const savedRoles = (existing && Array.isArray(existing.savedRoles) && existing.savedRoles.length > 0)
        ? Array.from(new Set([...existing.savedRoles, ...removableRoles]))
        : removableRoles;

    all[guild.id][member.id] = {
        userId: member.id,
        userTag: member.user.tag,
        savedRoles,
        reason,
        moderator: moderatorTag,
        since: existing?.since || Date.now()
    };
    saveAll(all);

    const auditReason = `[ShieldGuard Quarantine] Par ${moderatorTag}: ${reason}`;
    if (removableRoles.length > 0) {
        await member.roles.remove(removableRoles, auditReason).catch(async () => {
            for (const rId of removableRoles) {
                await member.roles.remove(rId, auditReason).catch(() => {});
            }
        });
    }
    if (!member.roles.cache.has(qRole.id)) {
        await member.roles.add(qRole, auditReason);
    }

    return { savedRoles, qRole, qChannelId: config.quarantineChannel };
}

async function releaseMember(guild, member, moderatorTag) {
    const config = getConfig(guild.id) || {};
    const qRole = config.quarantineRole ? guild.roles.cache.get(config.quarantineRole) : null;
    const all = loadAll();
    const record = all[guild.id]?.[member.id];

    if (qRole && member.roles.cache.has(qRole.id)) {
        await member.roles.remove(qRole, `[ShieldGuard Quarantine] Libéré par ${moderatorTag}`).catch(() => {});
    }

    let restoredCount = 0;
    if (record && Array.isArray(record.savedRoles)) {
        const botHighest = guild.members.me?.roles?.highest?.position || 0;
        const validRoles = record.savedRoles.filter(rId => {
            const role = guild.roles.cache.get(rId);
            return Boolean(role && !role.managed && role.position < botHighest);
        });
        const auditReason = `[ShieldGuard Quarantine] Restauration rôles par ${moderatorTag}`;
        if (validRoles.length > 0) {
            const batchOk = await member.roles.add(validRoles, auditReason).then(() => true).catch(() => false);
            if (batchOk) {
                restoredCount = validRoles.length;
            } else {
                for (const rId of validRoles) {
                    const ok = await member.roles.add(rId, auditReason).then(() => true).catch(() => false);
                    if (ok) restoredCount++;
                }
            }
        }
        delete all[guild.id][member.id];
        saveAll(all);
    }

    return { hadRecord: Boolean(record), restoredCount };
}

function listQuarantined(guildId) {
    const all = loadAll();
    return Object.values(all[guildId] || {}).sort((a, b) => b.since - a.since);
}

module.exports = {
    setupQuarantine,
    quarantineMember,
    releaseMember,
    listQuarantined
};
