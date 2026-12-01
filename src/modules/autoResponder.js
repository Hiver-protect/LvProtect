/**
 * @file autoResponder.js
 * @description Système d'auto-répondeur personnalisé par mots-clés (exact ou contient) avec variables dynamiques et anti-spam 5s.
 */

const fs = require('fs');
const path = require('path');
const { atomicWriteJson } = require('./guildConfig');

const STORAGE_PATH = path.join(process.cwd(), 'data', 'autoresponder.json');
let cache = null;
const channelCooldowns = new Map();

const arPruner = setInterval(() => {
    const now = Date.now();
    for (const [k, ts] of channelCooldowns.entries()) {
        if (now - ts > 60000) channelCooldowns.delete(k);
    }
}, 10 * 60 * 1000);
if (typeof arPruner.unref === 'function') arPruner.unref();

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
        console.error('❌ Erreur save autoresponder:', e.message);
    }
}

function listTriggers(guildId) {
    const all = loadAll();
    return Array.isArray(all[guildId]) ? all[guildId] : [];
}

function addTrigger(guildId, trigger, response, mode = 'exact') {
    const all = loadAll();
    if (!Array.isArray(all[guildId])) all[guildId] = [];
    const cleanTrig = trigger.trim().toLowerCase();

    const existingIdx = all[guildId].findIndex(t => t.trigger === cleanTrig);
    if (existingIdx !== -1) {
        all[guildId][existingIdx] = { trigger: cleanTrig, response, mode };
    } else {
        if (all[guildId].length >= 50) {
            throw new Error('Limite de 50 auto-réponses par serveur atteinte / Max 50 triggers per server.');
        }
        all[guildId].push({ trigger: cleanTrig, response, mode });
    }
    saveAll(all);
    return { trigger: cleanTrig, response, mode };
}

function removeTrigger(guildId, trigger) {
    const all = loadAll();
    if (!Array.isArray(all[guildId])) return false;
    const cleanTrig = trigger.trim().toLowerCase();
    const before = all[guildId].length;
    all[guildId] = all[guildId].filter(t => t.trigger !== cleanTrig);
    if (all[guildId].length === before) return false;
    saveAll(all);
    return true;
}

function clearTriggers(guildId) {
    const all = loadAll();
    all[guildId] = [];
    saveAll(all);
}

async function handleMessage(message) {
    if (!message?.guild || message.author?.bot || !message.content) return;

    const triggers = listTriggers(message.guild.id);
    if (!triggers.length) return;

    const now = Date.now();
    const last = channelCooldowns.get(message.channel.id) || 0;
    if (now - last < 5000) return;

    const lower = message.content.trim().toLowerCase();
    const matched = triggers.find(t => {
        if (t.mode === 'contains') return lower.includes(t.trigger);
        return lower === t.trigger;
    });

    if (!matched) return;
    channelCooldowns.set(message.channel.id, now);

    const rendered = matched.response
        .replace(/\\n/g, '\n')
        .replace(/{user}/g, `<@${message.author.id}>`)
        .replace(/{username}/g, message.author.username)
        .replace(/{server}/g, message.guild.name)
        .replace(/{count}/g, String(message.guild.memberCount));

    await message.reply({
        content: rendered.slice(0, 1950),
        allowedMentions: { repliedUser: false, users: [message.author.id] }
    }).catch(() => {});
}

module.exports = {
    listTriggers,
    addTrigger,
    removeTrigger,
    clearTriggers,
    handleMessage
};
