/**
 * @file warnStore.js
 * @description Stockage persistant des avertissements (warns) avec cache mémoire et écritures atomiques.
 */

const fs = require('fs');
const path = require('path');
const { atomicWriteJson } = require('./guildConfig');

const warnsPath = path.join(process.cwd(), 'data', 'warns.json');

let warnsCache = null;

function loadWarns() {
    if (warnsCache !== null) return warnsCache;
    try {
        if (!fs.existsSync(warnsPath)) {
            atomicWriteJson(warnsPath, {});
            warnsCache = {};
            return warnsCache;
        }
        warnsCache = JSON.parse(fs.readFileSync(warnsPath, 'utf8') || '{}');
        return warnsCache;
    } catch {
        warnsCache = {};
        return warnsCache;
    }
}

function saveWarns(data) {
    try {
        warnsCache = data;
        atomicWriteJson(warnsPath, data);
    } catch (e) {
        console.error("❌ Erreur saveWarns:", e.message);
    }
}

function getWarns(guildId, userId) {
    if (!guildId || !userId) return [];
    const data = loadWarns();
    return (data[guildId] && data[guildId][userId]) ? data[guildId][userId] : [];
}

function addWarn(guildId, userId, reason, moderatorTag = "Système Automatique") {
    const data = loadWarns();
    if (!data[guildId]) data[guildId] = {};
    if (!data[guildId][userId]) data[guildId][userId] = [];

    const newWarn = {
        id: (data[guildId][userId].length + 1).toString(),
        reason: reason || "Infraction aux règles",
        moderator: moderatorTag,
        date: new Date().toISOString()
    };

    data[guildId][userId].push(newWarn);
    saveWarns(data);
    return data[guildId][userId];
}

function clearWarns(guildId, userId) {
    const data = loadWarns();
    if (data[guildId] && data[guildId][userId]) {
        delete data[guildId][userId];
        saveWarns(data);
        return true;
    }
    return false;
}

module.exports = {
    loadWarns,
    saveWarns,
    getWarns,
    addWarn,
    clearWarns
};
