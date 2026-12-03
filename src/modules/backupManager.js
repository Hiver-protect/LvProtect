/**
 * @file backupManager.js
 * @description Moteur complet de sauvegarde (snapshot) et restauration de serveur Discord (rôles, catégories, salons et permissions).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ChannelType, OverwriteType } = require('discord.js');
const { atomicWriteJson } = require('./guildConfig');

const BACKUPS_ROOT = path.join(process.cwd(), 'data', 'backups');
const MAX_BACKUPS_PER_GUILD = 15;

function getGuildBackupDir(guildId) {
    const safeId = String(guildId).replace(/[^0-9]/g, '');
    const dir = path.join(BACKUPS_ROOT, safeId);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    return dir;
}

function getBackupFilePath(guildId, backupId) {
    const safeBackupId = String(backupId).replace(/[^a-zA-Z0-9_-]/g, '');
    return path.join(getGuildBackupDir(guildId), `${safeBackupId}.json`);
}

/**
 * Sérialise les permissionOverwrites d'un salon par nom de rôle pour permettre une restauration fidèle
 */
function serializeOverwrites(channel, guild) {
    const result = [];
    if (!channel.permissionOverwrites?.cache) return result;

    for (const ow of channel.permissionOverwrites.cache.values()) {
        if (ow.type === OverwriteType.Role) {
            if (ow.id === guild.roles.everyone.id) {
                result.push({
                    targetType: 'everyone',
                    allow: ow.allow.bitfield.toString(),
                    deny: ow.deny.bitfield.toString()
                });
            } else {
                const role = guild.roles.cache.get(ow.id);
                if (role && !role.managed) {
                    result.push({
                        targetType: 'role',
                        roleName: role.name,
                        allow: ow.allow.bitfield.toString(),
                        deny: ow.deny.bitfield.toString()
                    });
                }
            }
        }
    }
    return result;
}

/**
 * Reconstruit les permissionOverwrites à partir de la map roleName -> roleId
 */
function deserializeOverwrites(serialized, guild, roleMap) {
    const out = [];
    if (!Array.isArray(serialized)) return out;

    for (const ow of serialized) {
        if (ow.targetType === 'everyone') {
            out.push({
                id: guild.roles.everyone.id,
                allow: BigInt(ow.allow || '0'),
                deny: BigInt(ow.deny || '0')
            });
        } else if (ow.targetType === 'role' && ow.roleName) {
            const roleId = roleMap.get(ow.roleName);
            if (roleId) {
                out.push({
                    id: roleId,
                    allow: BigInt(ow.allow || '0'),
                    deny: BigInt(ow.deny || '0')
                });
            }
        }
    }
    return out;
}

/**
 * Crée une sauvegarde complète du serveur
 */
async function createBackup(guild, authorTag, customName = null) {
    const existing = listBackups(guild.id);
    if (existing.length >= MAX_BACKUPS_PER_GUILD) {
        throw new Error(`Limite atteinte (${MAX_BACKUPS_PER_GUILD} sauvegardes max). Supprimez une ancienne sauvegarde avec /backup delete.`);
    }

    const backupId = `BK-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    // 1. Rôles (hors @everyone et rôles d'intégrations/bots)
    const roles = guild.roles.cache
        .filter(r => r.id !== guild.id && !r.managed)
        .sort((a, b) => b.position - a.position)
        .map(r => ({
            name: r.name,
            color: r.color,
            hoist: r.hoist,
            mentionable: r.mentionable,
            permissions: r.permissions.bitfield.toString(),
            position: r.position
        }));

    // 2. Catégories
    const categories = guild.channels.cache
        .filter(c => c.type === ChannelType.GuildCategory)
        .sort((a, b) => a.rawPosition - b.rawPosition)
        .map(c => ({
            name: c.name,
            position: c.rawPosition,
            overwrites: serializeOverwrites(c, guild)
        }));

    // 3. Salons (Texte, Vocal, Annonces, Forum, Stage)
    const supportedTypes = new Set([
        ChannelType.GuildText,
        ChannelType.GuildVoice,
        ChannelType.GuildAnnouncement,
        ChannelType.GuildStageVoice,
        ChannelType.GuildForum
    ]);

    const channels = guild.channels.cache
        .filter(c => supportedTypes.has(c.type))
        .sort((a, b) => a.rawPosition - b.rawPosition)
        .map(c => ({
            name: c.name,
            type: c.type,
            parentName: c.parent ? c.parent.name : null,
            position: c.rawPosition,
            topic: c.topic || null,
            nsfw: Boolean(c.nsfw),
            rateLimitPerUser: c.rateLimitPerUser || 0,
            bitrate: c.bitrate || null,
            userLimit: c.userLimit || 0,
            overwrites: serializeOverwrites(c, guild)
        }));

    const snapshot = {
        id: backupId,
        name: customName || `Snapshot ${new Date().toLocaleDateString('fr-FR')}`,
        guildId: guild.id,
        guildName: guild.name,
        createdBy: authorTag,
        createdAt: new Date().toISOString(),
        server: {
            name: guild.name,
            verificationLevel: guild.verificationLevel,
            explicitContentFilter: guild.explicitContentFilter,
            defaultMessageNotifications: guild.defaultMessageNotifications
        },
        roles,
        categories,
        channels
    };

    const filePath = getBackupFilePath(guild.id, backupId);
    atomicWriteJson(filePath, snapshot);

    return snapshot;
}

/**
 * Liste toutes les sauvegardes d'un serveur
 */
function listBackups(guildId) {
    const dir = getGuildBackupDir(guildId);
    try {
        const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
        const list = [];
        for (const f of files) {
            try {
                const raw = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
                if (raw && raw.id) list.push(raw);
            } catch {}
        }
        return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    } catch {
        return [];
    }
}

/**
 * Récupère une sauvegarde par son ID
 */
function getBackup(guildId, backupId) {
    const filePath = getBackupFilePath(guildId, backupId);
    if (!fs.existsSync(filePath)) return null;
    try {
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch {
        return null;
    }
}

/**
 * Supprime une sauvegarde par son ID
 */
function deleteBackup(guildId, backupId) {
    const filePath = getBackupFilePath(guildId, backupId);
    if (!fs.existsSync(filePath)) return false;
    try {
        fs.unlinkSync(filePath);
        return true;
    } catch {
        return false;
    }
}

/**
 * Restaure une sauvegarde sur le serveur
 */
async function restoreBackup(guild, backupId, clearBefore = false) {
    const backup = getBackup(guild.id, backupId);
    if (!backup) throw new Error('Sauvegarde introuvable / Backup not found.');

    const stats = { rolesCreated: 0, categoriesCreated: 0, channelsCreated: 0, errors: 0 };
    const botHighest = guild.members.me?.roles?.highest?.position || 0;

    // 1. Nettoyage optionnel (Owner uniquement)
    if (clearBefore) {
        for (const ch of guild.channels.cache.values()) {
            await ch.delete('[ShieldGuard Backup] Nettoyage avant restauration').catch(() => {});
        }
        for (const role of guild.roles.cache.values()) {
            if (role.id !== guild.id && !role.managed && role.position < botHighest) {
                await role.delete('[ShieldGuard Backup] Nettoyage avant restauration').catch(() => {});
            }
        }
        // Restaure nom du serveur
        if (backup.server?.name && backup.server.name !== guild.name) {
            await guild.setName(backup.server.name, '[ShieldGuard Backup] Restauration nom serveur').catch(() => {});
        }
    }

    // 2. Restauration des rôles (de bas en haut ou en préservant les existants)
    const roleMap = new Map();
    for (const existingRole of guild.roles.cache.values()) {
        roleMap.set(existingRole.name, existingRole.id);
    }

    for (const rData of backup.roles || []) {
        if (!clearBefore && roleMap.has(rData.name)) continue;
        try {
            const createdRole = await guild.roles.create({
                name: rData.name,
                color: rData.color || 0,
                hoist: Boolean(rData.hoist),
                mentionable: Boolean(rData.mentionable),
                permissions: BigInt(rData.permissions || '0'),
                reason: `[ShieldGuard Backup] Restauration ${backup.id}`
            });
            roleMap.set(createdRole.name, createdRole.id);
            stats.rolesCreated++;
        } catch {
            stats.errors++;
        }
    }

    // 3. Restauration des catégories
    const categoryMap = new Map();
    for (const ch of guild.channels.cache.values()) {
        if (ch.type === ChannelType.GuildCategory) {
            categoryMap.set(ch.name, ch.id);
        }
    }

    for (const catData of backup.categories || []) {
        if (!clearBefore && categoryMap.has(catData.name)) continue;
        try {
            const createdCat = await guild.channels.create({
                name: catData.name,
                type: ChannelType.GuildCategory,
                permissionOverwrites: deserializeOverwrites(catData.overwrites, guild, roleMap),
                reason: `[ShieldGuard Backup] Restauration ${backup.id}`
            });
            categoryMap.set(createdCat.name, createdCat.id);
            stats.categoriesCreated++;
        } catch {
            stats.errors++;
        }
    }

    // 4. Restauration des salons
    const existingChanKeys = new Set(
        guild.channels.cache.map(c => `${c.type}:${c.parent?.name || ''}:${c.name}`)
    );

    for (const chData of backup.channels || []) {
        const key = `${chData.type}:${chData.parentName || ''}:${chData.name}`;
        if (!clearBefore && existingChanKeys.has(key)) continue;

        try {
            const opts = {
                name: chData.name,
                type: chData.type,
                permissionOverwrites: deserializeOverwrites(chData.overwrites, guild, roleMap),
                reason: `[ShieldGuard Backup] Restauration ${backup.id}`
            };
            if (chData.parentName && categoryMap.has(chData.parentName)) {
                opts.parent = categoryMap.get(chData.parentName);
            }
            if (chData.topic && (chData.type === ChannelType.GuildText || chData.type === ChannelType.GuildAnnouncement)) {
                opts.topic = chData.topic;
            }
            if (typeof chData.nsfw === 'boolean') opts.nsfw = chData.nsfw;
            if (chData.rateLimitPerUser) opts.rateLimitPerUser = chData.rateLimitPerUser;
            if (chData.type === ChannelType.GuildVoice) {
                if (chData.userLimit) opts.userLimit = chData.userLimit;
                if (chData.bitrate) opts.bitrate = Math.min(chData.bitrate, 96000);
            }

            await guild.channels.create(opts);
            stats.channelsCreated++;
        } catch {
            stats.errors++;
        }
    }

    return { backup, stats };
}

const lastAutoBackupAt = new Map();
let autoBackupTimer = null;

function startAutoBackupWatcher(client) {
    if (autoBackupTimer) clearInterval(autoBackupTimer);
    const { getConfig } = require('./guildConfig');
    const subManager = require('./subscriptionManager');

    autoBackupTimer = setInterval(async () => {
        const now = Date.now();
        for (const guild of client.guilds.cache.values()) {
            try {
                const cfg = getConfig(guild.id) || {};
                if (!cfg.autoBackupEnabled) continue;
                const sub = subManager.getGuildSubscription(guild.id);
                if (!sub.plan.autoBackupMinHours || sub.plan.autoBackupMinHours <= 0) continue;

                const reqHours = Math.max(sub.plan.autoBackupMinHours, Number(cfg.autoBackupHours) || sub.plan.autoBackupMinHours);
                const intervalMs = reqHours * 60 * 60 * 1000;
                const last = lastAutoBackupAt.get(guild.id) || 0;
                if (now - last < intervalMs) continue;

                lastAutoBackupAt.set(guild.id, now);
                await createBackup(guild, `AutoCloud (${sub.plan.name})`, `Auto-Backup ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`);
            } catch { /* silent */ }
        }
    }, 15 * 60 * 1000);

    if (client?._intervals) client._intervals.add(autoBackupTimer);
    if (typeof autoBackupTimer.unref === 'function') autoBackupTimer.unref();
}

async function restoreBackupSelective(guild, backupId, { restoreRoles = true, restoreChannels = true } = {}) {
    const backup = getBackup(guild.id, backupId);
    if (!backup) throw new Error('Sauvegarde introuvable / Backup not found.');
    const stats = { rolesCreated: 0, categoriesCreated: 0, channelsCreated: 0, errors: 0 };
    const roleMap = new Map();
    for (const r of guild.roles.cache.values()) roleMap.set(r.name, r.id);

    if (restoreRoles) {
        for (const rData of backup.roles || []) {
            if (roleMap.has(rData.name)) continue;
            try {
                const created = await guild.roles.create({
                    name: rData.name,
                    color: rData.color || 0,
                    hoist: Boolean(rData.hoist),
                    mentionable: Boolean(rData.mentionable),
                    permissions: BigInt(rData.permissions || '0'),
                    reason: `[ShieldGuard VIP Selective Restore] ${backup.id}`
                });
                roleMap.set(created.name, created.id);
                stats.rolesCreated++;
            } catch { stats.errors++; }
        }
    }

    if (restoreChannels) {
        const categoryMap = new Map();
        for (const ch of guild.channels.cache.values()) {
            if (ch.type === ChannelType.GuildCategory) categoryMap.set(ch.name, ch.id);
        }
        for (const catData of backup.categories || []) {
            if (categoryMap.has(catData.name)) continue;
            try {
                const createdCat = await guild.channels.create({
                    name: catData.name,
                    type: ChannelType.GuildCategory,
                    permissionOverwrites: deserializeOverwrites(catData.overwrites, guild, roleMap),
                    reason: `[ShieldGuard VIP Selective Restore] ${backup.id}`
                });
                categoryMap.set(createdCat.name, createdCat.id);
                stats.categoriesCreated++;
            } catch { stats.errors++; }
        }
        const existingKeys = new Set(guild.channels.cache.map(c => `${c.type}:${c.parent?.name || ''}:${c.name}`));
        for (const chData of backup.channels || []) {
            const key = `${chData.type}:${chData.parentName || ''}:${chData.name}`;
            if (existingKeys.has(key)) continue;
            try {
                const opts = {
                    name: chData.name,
                    type: chData.type,
                    permissionOverwrites: deserializeOverwrites(chData.overwrites, guild, roleMap),
                    reason: `[ShieldGuard VIP Selective Restore] ${backup.id}`
                };
                if (chData.parentName && categoryMap.has(chData.parentName)) opts.parent = categoryMap.get(chData.parentName);
                await guild.channels.create(opts);
                stats.channelsCreated++;
            } catch { stats.errors++; }
        }
    }
    return { backup, stats };
}

module.exports = {
    createBackup,
    listBackups,
    getBackup,
    deleteBackup,
    restoreBackup,
    restoreBackupSelective,
    startAutoBackupWatcher,
    MAX_BACKUPS_PER_GUILD
};
