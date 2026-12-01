/**
 * @file lockdownStore.js
 * @description Gestion persistante et sécurisée du confinement (Lockdown) avec sauvegarde et restauration fidèle des permissions par salon.
 */

const fs = require('fs');
const path = require('path');
const { ChannelType, PermissionsBitField } = require('discord.js');
const { atomicWriteJson } = require('./guildConfig');

const dataDir = path.join(process.cwd(), 'data');
const file = path.join(dataDir, 'lockdown.json');

let cache = null;

function ensureDir() {
    if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
    }
}

function load() {
    if (cache !== null) return cache;
    try {
        ensureDir();
        if (!fs.existsSync(file)) {
            cache = {};
            return cache;
        }
        cache = JSON.parse(fs.readFileSync(file, 'utf-8') || '{}');
        return cache;
    } catch {
        cache = {};
        return cache;
    }
}

function save(data) {
    try {
        ensureDir();
        cache = data;
        atomicWriteJson(file, data);
    } catch (e) {
        console.error("❌ Erreur save lockdownStore:", e.message);
    }
}

/**
 * Verrouille tous les salons textuels d'un serveur tout en mémorisant les permissions @everyone d'origine.
 */
async function lockGuild(guild) {
    const data = load();
    if (data[guild.id]) {
        return { alreadyLocked: true, count: 0 };
    }

    const everyoneId = guild.roles.everyone.id;
    const savedOverwrites = {};
    let count = 0;

    for (const ch of guild.channels.cache.values()) {
        if (ch.type !== ChannelType.GuildText) continue;

        const existing = ch.permissionOverwrites.cache.get(everyoneId);
        const prevSend = existing?.allow.has(PermissionsBitField.Flags.SendMessages)
            ? true
            : (existing?.deny.has(PermissionsBitField.Flags.SendMessages) ? false : null);
        const prevReact = existing?.allow.has(PermissionsBitField.Flags.AddReactions)
            ? true
            : (existing?.deny.has(PermissionsBitField.Flags.AddReactions) ? false : null);

        savedOverwrites[ch.id] = {
            send: prevSend,
            react: prevReact
        };

        const edited = await ch.permissionOverwrites.edit(
            guild.roles.everyone,
            { SendMessages: false, AddReactions: false }
        ).then(() => true).catch(() => false);

        if (edited) count++;
    }

    data[guild.id] = {
        lockedAt: Date.now(),
        channels: savedOverwrites
    };
    save(data);

    return { alreadyLocked: false, count };
}

/**
 * Déverrouille les salons et restaure exactement les permissions d'origine (les salons lecture seule restent protégés).
 */
async function unlockGuild(guild) {
    const data = load();
    const record = data[guild.id];
    if (!record) {
        return { wasLocked: false, count: 0 };
    }

    const savedChannels = record.channels || {};
    let count = 0;

    for (const ch of guild.channels.cache.values()) {
        if (ch.type !== ChannelType.GuildText) continue;

        const prev = savedChannels[ch.id];
        const restoreSend = prev !== undefined ? prev.send : null;
        const restoreReact = prev !== undefined ? prev.react : null;

        const edited = await ch.permissionOverwrites.edit(
            guild.roles.everyone,
            { SendMessages: restoreSend, AddReactions: restoreReact }
        ).then(() => true).catch(() => false);

        if (edited) count++;
    }

    delete data[guild.id];
    save(data);

    return { wasLocked: true, count };
}

function isLocked(guildId) {
    const data = load();
    return Boolean(data[guildId]);
}

module.exports = {
    load,
    save,
    lockGuild,
    unlockGuild,
    isLocked
};
