/**
 * @file globalBanlist.js
 * @description Global Banlist Inter-Serveurs v7.0 (VIP Elite) :
 * - Liste noire partagée des raiders, selfbots, nukers & arnaqueurs bloqués automatiquement dès leur arrivée
 * - Niveaux de gravité, catégories, compteur d'interceptions et scanner de membres en temps réel
 */

const fs = require('fs');
const path = require('path');
const { atomicWriteJson } = require('./guildConfig');

const STORAGE_PATH = path.join(process.cwd(), 'data', 'global_banlist.json');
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
        console.error('❌ Erreur sauvegarde global_banlist.json:', e.message);
    }
}

function isGloballyBanned(userId) {
    const all = loadAll();
    return all[String(userId)] || null;
}

function addGlobalBan(userId, reason = 'Raider / Selfbot détecté', addedBy = 'ShieldGuard VIP', opts = {}) {
    const uid = String(userId || '').trim();
    if (!/^\d{17,20}$/.test(uid)) throw new Error('ID utilisateur Discord invalide.');
    const all = loadAll();
    const prev = all[uid] || {};
    const validCategories = ['raider', 'scammer', 'selfbot', 'nuker', 'doxxer', 'compromised'];
    const validSeverities = ['low', 'medium', 'high', 'critical'];
    const category = validCategories.includes(opts.category) ? opts.category : (prev.category || 'raider');
    const severity = validSeverities.includes(opts.severity) ? opts.severity : (prev.severity || 'high');

    all[uid] = {
        userId: uid,
        reason: String(reason || 'Raider / Selfbot').slice(0, 220),
        category,
        severity,
        addedBy: String(addedBy || 'Admin').slice(0, 60),
        addedAt: prev.addedAt || Date.now(),
        updatedAt: Date.now(),
        blockedCount: Number(prev.blockedCount || 0),
        lastBlockedAt: prev.lastBlockedAt || null
    };
    saveAll(all);
    return all[uid];
}

function recordGlobalBlock(userId) {
    const uid = String(userId || '').trim();
    const all = loadAll();
    if (!all[uid]) return null;
    all[uid].blockedCount = Number(all[uid].blockedCount || 0) + 1;
    all[uid].lastBlockedAt = Date.now();
    saveAll(all);
    return all[uid];
}

function removeGlobalBan(userId) {
    const uid = String(userId || '').trim();
    const all = loadAll();
    if (!all[uid]) return false;
    delete all[uid];
    saveAll(all);
    return true;
}

function listGlobalBans(limit = 50) {
    const all = loadAll();
    return Object.values(all)
        .sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
        .slice(0, limit);
}

function getGlobalStats() {
    const entries = Object.values(loadAll());
    const categories = {};
    let totalBlocked = 0;
    for (const e of entries) {
        const cat = e.category || 'raider';
        categories[cat] = (categories[cat] || 0) + 1;
        totalBlocked += Number(e.blockedCount || 0);
    }
    return {
        totalEntries: entries.length,
        totalBlocked,
        categories
    };
}

/**
 * Scanne tous les membres d'un serveur VIP contre la Global Banlist + détecte les comptes ultra-récents (< 3 jours)
 */
async function scanGuildMembers(guild) {
    const all = loadAll();
    try {
        await guild.members.fetch({ time: 8000 }).catch(() => {});
    } catch {}
    const now = Date.now();
    const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
    const bannedMatches = [];
    const suspiciousAccounts = [];

    for (const member of guild.members.cache.values()) {
        if (member.user?.bot) continue;
        const banRec = all[member.id];
        if (banRec) {
            bannedMatches.push({
                userId: member.id,
                tag: member.user?.tag || member.user?.username || member.id,
                reason: banRec.reason,
                severity: banRec.severity || 'high',
                category: banRec.category || 'raider'
            });
        } else if (member.user?.createdTimestamp && (now - member.user.createdTimestamp) < threeDaysMs) {
            suspiciousAccounts.push({
                userId: member.id,
                tag: member.user?.tag || member.user?.username || member.id,
                createdAt: member.user.createdTimestamp,
                hasAvatar: Boolean(member.user.avatar)
            });
        }
    }

    return {
        scannedCount: guild.members.cache.size,
        bannedMatches,
        suspiciousAccounts
    };
}

module.exports = {
    isGloballyBanned,
    addGlobalBan,
    recordGlobalBlock,
    removeGlobalBan,
    listGlobalBans,
    getGlobalStats,
    scanGuildMembers
};
