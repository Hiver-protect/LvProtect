/**
 * @file welcomeConfig.js
 * @description Configuration des messages de bienvenue et départs avec cache mémoire et écritures atomiques.
 */

const fs = require('fs');
const path = require('path');
const { atomicWriteJson } = require('./guildConfig');

const dataDir = path.join(process.cwd(), 'data');
const file = path.join(dataDir, 'welcome.json');

let cache = null;

function load() {
    if (cache !== null) return cache;
    try {
        if (!fs.existsSync(file)) {
            atomicWriteJson(file, {});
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
        cache = data;
        atomicWriteJson(file, data);
    } catch (e) {
        console.error("❌ Erreur save welcomeConfig:", e.message);
    }
}

function get(guildId) {
    if (!guildId) return {};
    const data = load();
    return {
        channelId: null,
        message: 'Bienvenue {user} sur **{server}** !',
        enabled: true,
        cardEnabled: true,
        cardTitle: 'BIENVENUE',
        cardSubtitle: 'Membre #{count}',
        cardBackgroundUrl: '',
        cardTheme: 'aurora',
        cardAccent: '#FFFFFF',
        cardTitleColor: '#FFFFFF',
        cardStyle: 'classic',
        cardOverlay: 42,
        leaveChannelId: null,
        leaveMessage: 'Au revoir **{username}**, bonne continuation !',
        leaveEnabled: true,
        leaveCardEnabled: true,
        leaveCardTitle: 'AU REVOIR',
        leaveCardSubtitle: '{server}',
        leaveCardBackgroundUrl: '',
        leaveCardTheme: 'crimson',
        leaveCardAccent: '#ED4245',
        ...(data[guildId] || {})
    };
}

function set(guildId, config) {
    const data = load();
    data[guildId] = { ...(data[guildId] || {}), ...config };
    save(data);
    return data[guildId];
}

function update(guildId, key, value) {
    const data = load();
    if (!data[guildId]) data[guildId] = {};
    data[guildId][key] = value;
    save(data);
    return data[guildId];
}

module.exports = { get, set, update };
