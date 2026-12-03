/**
 * @file economyManager.js
 * @description Moteur persistant d'Économie, Banque, Daily/Work, Boutique de Rôles personnalisable et Classement Richesse.
 */

const fs = require('fs');
const path = require('path');
const { PermissionFlagsBits } = require('discord.js');
const { getConfig, updateConfig, atomicWriteJson } = require('./guildConfig');

const STORAGE_PATH = path.join(process.cwd(), 'data', 'economy.json');
let cache = null;
const msgCoinCooldowns = new Map();

const DANGEROUS_PERMISSIONS = [
    PermissionFlagsBits.Administrator,
    PermissionFlagsBits.ManageGuild,
    PermissionFlagsBits.ManageRoles,
    PermissionFlagsBits.ManageChannels,
    PermissionFlagsBits.ManageWebhooks,
    PermissionFlagsBits.BanMembers,
    PermissionFlagsBits.KickMembers,
    PermissionFlagsBits.ModerateMembers,
    PermissionFlagsBits.ManageMessages,
    PermissionFlagsBits.MentionEveryone
];

const DEFAULT_ECO_CONFIG = {
    enabled: true,
    currencyName: 'ShieldCoins',
    currencySymbol: '🪙',
    dailyAmount: 250,
    dailyStreakBonus: 50,
    workMin: 60,
    workMax: 180,
    workCooldownMin: 30,
    msgCoinsMin: 3,
    msgCoinsMax: 10,
    voiceCoinsPerMin: 5,
    shop: []
};

const WORK_JOBS_FR = [
    'Développeur Discord',
    'Modérateur ShieldGuard',
    'Streamer Twitch',
    'Architecte Serveur',
    'Chasseur de Bugs',
    'DJ Radio 24/7',
    'Designer d\'Embeds',
    'Analyste Anti-Raid'
];

const WORK_JOBS_EN = [
    'Discord Developer',
    'ShieldGuard Moderator',
    'Twitch Streamer',
    'Server Architect',
    'Bug Hunter',
    '24/7 Radio DJ',
    'Embed Designer',
    'Anti-Raid Analyst'
];

const pruner = setInterval(() => {
    const now = Date.now();
    for (const [k, ts] of msgCoinCooldowns.entries()) {
        if (now - ts > 120000) msgCoinCooldowns.delete(k);
    }
}, 10 * 60 * 1000);
if (typeof pruner.unref === 'function') pruner.unref();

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
        console.error('❌ Erreur save economy:', e.message);
    }
}

function getEcoConfig(guildId) {
    const cfg = getConfig(guildId) || {};
    const eco = cfg.economy && typeof cfg.economy === 'object' ? cfg.economy : {};
    return {
        ...DEFAULT_ECO_CONFIG,
        ...eco,
        shop: Array.isArray(eco.shop) ? eco.shop : []
    };
}

function updateEcoConfig(guildId, patch) {
    const current = getEcoConfig(guildId);
    const clamp = (v, min, max, fallback) => {
        const n = Number(v);
        if (!Number.isFinite(n)) return fallback;
        return Math.max(min, Math.min(max, Math.round(n)));
    };
    const next = {
        enabled: typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled,
        currencyName: typeof patch.currencyName === 'string' && patch.currencyName.trim()
            ? patch.currencyName.trim().slice(0, 24)
            : current.currencyName,
        currencySymbol: typeof patch.currencySymbol === 'string' && patch.currencySymbol.trim()
            ? patch.currencySymbol.trim().slice(0, 6)
            : current.currencySymbol,
        dailyAmount: clamp(patch.dailyAmount, 10, 100000, current.dailyAmount),
        dailyStreakBonus: clamp(patch.dailyStreakBonus, 0, 25000, current.dailyStreakBonus),
        workMin: clamp(patch.workMin, 1, 50000, current.workMin),
        workMax: clamp(patch.workMax, 1, 100000, current.workMax),
        workCooldownMin: clamp(patch.workCooldownMin, 1, 1440, current.workCooldownMin),
        msgCoinsMin: clamp(patch.msgCoinsMin, 0, 500, current.msgCoinsMin),
        msgCoinsMax: clamp(patch.msgCoinsMax, 0, 1000, current.msgCoinsMax),
        voiceCoinsPerMin: clamp(patch.voiceCoinsPerMin, 0, 500, current.voiceCoinsPerMin),
        shop: Array.isArray(patch.shop) ? patch.shop : current.shop
    };
    if (next.workMax < next.workMin) next.workMax = next.workMin;
    if (next.msgCoinsMax < next.msgCoinsMin) next.msgCoinsMax = next.msgCoinsMin;
    updateConfig(guildId, 'economy', next);
    return next;
}

function ensureWallet(all, guildId, userId) {
    if (!all[guildId]) all[guildId] = {};
    if (!all[guildId][userId]) {
        all[guildId][userId] = {
            balance: 0,
            bank: 0,
            dailyStreak: 0,
            lastDaily: 0,
            lastWork: 0,
            totalEarned: 0,
            inventory: []
        };
    }
    return all[guildId][userId];
}

function getWallet(guildId, userId) {
    const all = loadAll();
    const w = all[guildId]?.[userId];
    return w ? { ...w } : {
        balance: 0,
        bank: 0,
        dailyStreak: 0,
        lastDaily: 0,
        lastWork: 0,
        totalEarned: 0,
        inventory: []
    };
}

function addCoins(guildId, userId, amount) {
    const amt = Math.max(0, Math.round(Number(amount) || 0));
    if (!amt) return getWallet(guildId, userId);
    const all = loadAll();
    const w = ensureWallet(all, guildId, userId);
    w.balance = (w.balance || 0) + amt;
    w.totalEarned = (w.totalEarned || 0) + amt;
    saveAll(all);
    return { ...w };
}

function removeCoins(guildId, userId, amount) {
    const amt = Math.max(0, Math.round(Number(amount) || 0));
    const all = loadAll();
    const w = ensureWallet(all, guildId, userId);
    w.balance = Math.max(0, (w.balance || 0) - amt);
    saveAll(all);
    return { ...w };
}

function setCoins(guildId, userId, amount) {
    const amt = Math.max(0, Math.round(Number(amount) || 0));
    const all = loadAll();
    const w = ensureWallet(all, guildId, userId);
    w.balance = amt;
    saveAll(all);
    return { ...w };
}

function deposit(guildId, userId, amount) {
    const all = loadAll();
    const w = ensureWallet(all, guildId, userId);
    const amt = amount === 'all' ? (w.balance || 0) : Math.max(0, Math.round(Number(amount) || 0));
    if (amt <= 0 || amt > (w.balance || 0)) return { ok: false, error: 'insufficient' };
    w.balance -= amt;
    w.bank = (w.bank || 0) + amt;
    saveAll(all);
    return { ok: true, amount: amt, wallet: { ...w } };
}

function withdraw(guildId, userId, amount) {
    const all = loadAll();
    const w = ensureWallet(all, guildId, userId);
    const amt = amount === 'all' ? (w.bank || 0) : Math.max(0, Math.round(Number(amount) || 0));
    if (amt <= 0 || amt > (w.bank || 0)) return { ok: false, error: 'insufficient' };
    w.bank -= amt;
    w.balance = (w.balance || 0) + amt;
    saveAll(all);
    return { ok: true, amount: amt, wallet: { ...w } };
}

function transferCoins(guildId, fromId, toId, amount) {
    const amt = Math.max(0, Math.round(Number(amount) || 0));
    if (!amt || fromId === toId) return { ok: false, error: 'invalid' };
    const all = loadAll();
    const fromW = ensureWallet(all, guildId, fromId);
    if ((fromW.balance || 0) < amt) return { ok: false, error: 'insufficient' };
    const toW = ensureWallet(all, guildId, toId);
    fromW.balance -= amt;
    toW.balance = (toW.balance || 0) + amt;
    toW.totalEarned = (toW.totalEarned || 0) + amt;
    saveAll(all);
    return { ok: true, amount: amt, from: { ...fromW }, to: { ...toW } };
}

function claimDaily(guildId, userId) {
    const cfg = getEcoConfig(guildId);
    const all = loadAll();
    const w = ensureWallet(all, guildId, userId);
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const elapsed = now - (w.lastDaily || 0);
    if (w.lastDaily && elapsed < dayMs) {
        return { ok: false, remainingMs: dayMs - elapsed };
    }
    // Si réclamé dans les 48h, la série continue, sinon retour à 1
    const streak = (w.lastDaily && elapsed < dayMs * 2) ? (w.dailyStreak || 0) + 1 : 1;
    const streakBonus = Math.min(streak - 1, 14) * cfg.dailyStreakBonus;
    const total = cfg.dailyAmount + streakBonus;

    w.dailyStreak = streak;
    w.lastDaily = now;
    w.balance = (w.balance || 0) + total;
    w.totalEarned = (w.totalEarned || 0) + total;
    saveAll(all);
    return { ok: true, base: cfg.dailyAmount, streakBonus, total, streak, wallet: { ...w } };
}

function doWork(guildId, userId, isEn = false) {
    const cfg = getEcoConfig(guildId);
    const all = loadAll();
    const w = ensureWallet(all, guildId, userId);
    const now = Date.now();
    const cdMs = cfg.workCooldownMin * 60 * 1000;
    const elapsed = now - (w.lastWork || 0);
    if (w.lastWork && elapsed < cdMs) {
        return { ok: false, remainingMs: cdMs - elapsed };
    }
    const min = Math.min(cfg.workMin, cfg.workMax);
    const max = Math.max(cfg.workMin, cfg.workMax);
    const earned = Math.floor(Math.random() * (max - min + 1)) + min;
    const jobs = isEn ? WORK_JOBS_EN : WORK_JOBS_FR;
    const job = jobs[Math.floor(Math.random() * jobs.length)];

    w.lastWork = now;
    w.balance = (w.balance || 0) + earned;
    w.totalEarned = (w.totalEarned || 0) + earned;
    saveAll(all);
    return { ok: true, earned, job, wallet: { ...w } };
}

function handleMessageCoins(message) {
    if (!message?.guild || message.author?.bot) return;
    const guildId = message.guild.id;
    const cfg = getEcoConfig(guildId);
    if (!cfg.enabled || cfg.msgCoinsMax <= 0) return;

    const key = `${guildId}-${message.author.id}`;
    const now = Date.now();
    const last = msgCoinCooldowns.get(key) || 0;
    if (now - last < 60000) return;
    msgCoinCooldowns.set(key, now);

    const min = Math.min(cfg.msgCoinsMin, cfg.msgCoinsMax);
    const max = Math.max(cfg.msgCoinsMin, cfg.msgCoinsMax);
    const earned = Math.floor(Math.random() * (max - min + 1)) + min;
    if (earned > 0) addCoins(guildId, message.author.id, earned);
}

// ==========================================
// 🛒 BOUTIQUE CUSTOM DE RÔLES & ITEMS
// ==========================================
function getShop(guildId) {
    return getEcoConfig(guildId).shop || [];
}

function addShopItem(guildId, item) {
    const cfg = getEcoConfig(guildId);
    const shop = [...cfg.shop];
    if (shop.length >= 25) return { ok: false, error: 'La boutique est limitée à 25 articles max.' };
    const clean = {
        id: `item_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name: String(item.name || 'Article').trim().slice(0, 48),
        emoji: String(item.emoji || '🎁').trim().slice(0, 8) || '🎁',
        description: String(item.description || '').trim().slice(0, 140),
        price: Math.max(1, Math.min(10000000, Math.round(Number(item.price) || 100))),
        roleId: item.roleId ? String(item.roleId) : null,
        stock: item.stock === undefined || item.stock === null || item.stock === '' ? -1 : Math.max(-1, Math.round(Number(item.stock)))
    };
    shop.push(clean);
    updateEcoConfig(guildId, { shop });
    return { ok: true, item: clean, shop };
}

function removeShopItem(guildId, itemId) {
    const cfg = getEcoConfig(guildId);
    const next = cfg.shop.filter(i => i.id !== itemId && i.name.toLowerCase() !== String(itemId || '').toLowerCase());
    if (next.length === cfg.shop.length) return { ok: false, error: 'Article introuvable.' };
    updateEcoConfig(guildId, { shop: next });
    return { ok: true, shop: next };
}

async function buyShopItem(guild, member, itemQuery) {
    const cfg = getEcoConfig(guild.id);
    const shop = [...cfg.shop];
    const q = String(itemQuery || '').trim().toLowerCase();
    const idx = shop.findIndex(i => i.id.toLowerCase() === q || i.name.toLowerCase() === q);
    if (idx === -1) return { ok: false, error: 'not_found' };

    const item = shop[idx];
    if (item.stock === 0) return { ok: false, error: 'out_of_stock', item };

    const all = loadAll();
    const w = ensureWallet(all, guild.id, member.id);
    if ((w.balance || 0) < item.price) return { ok: false, error: 'insufficient', item, balance: w.balance || 0 };

    let roleToGrant = null;
    if (item.roleId) {
        const role = guild.roles.cache.get(item.roleId);
        if (!role) return { ok: false, error: 'role_missing', item };
        if (role.managed || role.permissions.any(DANGEROUS_PERMISSIONS)) {
            return { ok: false, error: 'role_dangerous', item };
        }
        const me = guild.members.me;
        if (!me || role.position >= me.roles.highest.position) {
            return { ok: false, error: 'role_hierarchy', item };
        }
        if (member.roles.cache.has(role.id)) {
            return { ok: false, error: 'already_owned', item };
        }
        roleToGrant = role;
    }

    // Déduction atomique AVANT l'appel réseau Discord (anti race-condition / double-achat)
    w.balance -= item.price;
    if (!Array.isArray(w.inventory)) w.inventory = [];
    w.inventory.push({ id: item.id, name: item.name, emoji: item.emoji, boughtAt: Date.now() });
    if (w.inventory.length > 50) w.inventory = w.inventory.slice(-50);
    saveAll(all);

    const hadLimitedStock = item.stock > 0;
    if (hadLimitedStock) {
        shop[idx] = { ...item, stock: item.stock - 1 };
        updateEcoConfig(guild.id, { shop });
    }

    let grantedRole = null;
    if (roleToGrant) {
        try {
            await member.roles.add(roleToGrant, `[ShieldGuard Shop] Achat: ${item.name}`);
            grantedRole = roleToGrant;
        } catch (err) {
            // Remboursement automatique si l'attribution du rôle échoue
            w.balance += item.price;
            w.inventory.pop();
            saveAll(all);
            if (hadLimitedStock) {
                shop[idx] = { ...item, stock: item.stock };
                updateEcoConfig(guild.id, { shop });
            }
            return { ok: false, error: 'role_grant_failed', item };
        }
    }

    return { ok: true, item, grantedRole, wallet: { ...w } };
}

function getEconomyLeaderboard(guildId, limit = 10) {
    const all = loadAll();
    const gData = all[guildId] || {};
    return Object.entries(gData)
        .map(([userId, data]) => ({
            userId,
            balance: data.balance || 0,
            bank: data.bank || 0,
            netWorth: (data.balance || 0) + (data.bank || 0),
            dailyStreak: data.dailyStreak || 0,
            totalEarned: data.totalEarned || 0
        }))
        .filter(e => e.netWorth > 0)
        .sort((a, b) => b.netWorth - a.netWorth)
        .slice(0, limit);
}

module.exports = {
    DEFAULT_ECO_CONFIG,
    getEcoConfig,
    updateEcoConfig,
    getWallet,
    addCoins,
    removeCoins,
    setCoins,
    deposit,
    withdraw,
    transferCoins,
    claimDaily,
    doWork,
    handleMessageCoins,
    getShop,
    addShopItem,
    removeShopItem,
    buyShopItem,
    getEconomyLeaderboard
};
