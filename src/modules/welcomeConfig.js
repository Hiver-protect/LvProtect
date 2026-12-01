const fs = require('fs');
const path = require('path');

const dataDir = path.join(process.cwd(), 'data');
const file = path.join(dataDir, 'welcome.json');

function ensureDir() {
    if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
    }
}

function load() {
    try {
        ensureDir();
        if (!fs.existsSync(file)) {
            fs.writeFileSync(file, '{}', 'utf-8');
            return {};
        }
        return JSON.parse(fs.readFileSync(file, 'utf-8') || '{}');
    } catch {
        return {};
    }
}

function save(data) {
    try {
        ensureDir();
        fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
    } catch (e) {
        console.error("Erreur save welcomeConfig:", e);
    }
}

function get(guildId) {
    const data = load();
    return data[guildId] || {
        channelId: null,
        message: null,
        enabled: true,
        leaveChannelId: null,
        leaveMessage: null,
        leaveEnabled: true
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
