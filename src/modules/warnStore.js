const fs = require('fs');
const path = require('path');

const warnsPath = path.join(process.cwd(), 'data', 'warns.json');

function loadWarns() {
    try {
        if (!fs.existsSync(warnsPath)) {
            const dir = path.dirname(warnsPath);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(warnsPath, '{}', 'utf8');
            return {};
        }
        return JSON.parse(fs.readFileSync(warnsPath, 'utf8') || '{}');
    } catch {
        return {};
    }
}

function saveWarns(data) {
    try {
        const dir = path.dirname(warnsPath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(warnsPath, JSON.stringify(data, null, 2), 'utf8');
    } catch (e) {
        console.error("Erreur saveWarns:", e);
    }
}

function getWarns(guildId, userId) {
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
