/**
 * @file globalBanlist.js
 * @description Global Banlist Inter-Serveurs (VIP Elite) : liste noire partagée des raiders, selfbots & arnaqueurs bloqués automatiquement dès leur arrivée.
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

function addGlobalBan(userId, reason = 'Raider / Selfbot détecté', addedBy = 'ShieldGuard VIP') {
    const uid = String(userId || '').trim();
    if (!/^\d{17,20}$/.test(uid)) throw new Error('ID utilisateur Discord invalide.');
    const all = loadAll();
    all[uid] = {
        userId: uid,
        reason: String(reason || 'Raider / Selfbot').slice(0, 220),
        addedBy: String(addedBy || 'Admin').slice(0, 60),
        addedAt: Date.now()
    };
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

module.exports = {
    isGloballyBanned,
    addGlobalBan,
    removeGlobalBan,
    listGlobalBans
};
