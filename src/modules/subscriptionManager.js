/**
 * @file subscriptionManager.js
 * @description Système complet d'abonnements ShieldGuard (Starter / Premium / VIP Elite), clés de licence, expiration automatique & vérifications de droits.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { atomicWriteJson } = require('./guildConfig');

const STORAGE_PATH = path.join(process.cwd(), 'data', 'subscriptions.json');

const PLANS = {
    starter: {
        id: 'starter',
        name: 'Starter',
        badge: '🛡️ Starter',
        priceMonthly: 0,
        priceYearly: 0,
        maxServers: 1,
        maxCustomPlaylists: 15,
        autoBackupMinHours: 0,
        features: []
    },
    premium: {
        id: 'premium',
        name: 'Premium',
        badge: '⚡ Premium',
        priceMonthly: 4.99,
        priceYearly: 49.99,
        maxServers: 3,
        maxCustomPlaylists: 999,
        autoBackupMinHours: 6,
        features: ['ai_mod', 'audio_dsp', 'auto_backup_6h', 'html_transcripts', 'gif_cards', 'unlimited_playlists']
    },
    vip: {
        id: 'vip',
        name: 'VIP Elite',
        badge: '👑 VIP Elite',
        priceMonthly: 9.99,
        priceYearly: 99.99,
        maxServers: 10,
        maxCustomPlaylists: 999,
        autoBackupMinHours: 1,
        features: [
            'ai_mod', 'audio_dsp', 'auto_backup_6h', 'auto_backup_1h',
            'html_transcripts', 'gif_cards', 'unlimited_playlists',
            'custom_branding', 'global_banlist', 'private_api', 'priority_support'
        ]
    }
};

let cache = null;

function loadStore() {
    if (cache !== null) return cache;
    try {
        if (!fs.existsSync(STORAGE_PATH)) {
            const init = { guilds: {}, keys: {} };
            atomicWriteJson(STORAGE_PATH, init);
            cache = init;
            return cache;
        }
        const parsed = JSON.parse(fs.readFileSync(STORAGE_PATH, 'utf8') || '{}');
        cache = {
            guilds: parsed.guilds && typeof parsed.guilds === 'object' ? parsed.guilds : {},
            keys: parsed.keys && typeof parsed.keys === 'object' ? parsed.keys : {}
        };
        return cache;
    } catch {
        cache = { guilds: {}, keys: {} };
        return cache;
    }
}

function saveStore(data) {
    try {
        cache = data;
        atomicWriteJson(STORAGE_PATH, data);
    } catch (e) {
        console.error('❌ Erreur sauvegarde subscriptions.json:', e.message);
    }
}

const DEFAULT_OWNER_IDS = ['741434579570655332'];

function isBotOwner(userId) {
    if (!userId) return false;
    const raw = process.env.OWNER_IDS || process.env.BOT_OWNER_ID || process.env.OWNER_ID || '';
    const ids = new Set([
        ...DEFAULT_OWNER_IDS,
        ...raw.split(',').map(s => s.trim()).filter(Boolean)
    ]);
    return ids.has(String(userId));
}

function getGuildSubscription(guildId) {
    if (!guildId) return { tier: 'starter', plan: PLANS.starter, active: true, expiresAt: null, source: 'default' };
    const store = loadStore();
    const rec = store.guilds[guildId];
    if (!rec || !PLANS[rec.tier] || rec.tier === 'starter') {
        return { tier: 'starter', plan: PLANS.starter, active: true, expiresAt: null, source: 'default' };
    }
    if (rec.expiresAt && Date.now() > rec.expiresAt) {
        // Expiré automatiquement
        delete store.guilds[guildId];
        saveStore(store);
        return { tier: 'starter', plan: PLANS.starter, active: true, expiresAt: null, expired: true, source: 'expired' };
    }
    return {
        tier: rec.tier,
        plan: PLANS[rec.tier],
        active: true,
        expiresAt: rec.expiresAt || null,
        activatedAt: rec.activatedAt || null,
        activatedBy: rec.activatedBy || null,
        source: rec.source || 'license'
    };
}

function hasFeature(guildId, featureName) {
    const sub = getGuildSubscription(guildId);
    return sub.plan.features.includes(featureName);
}

function setGuildPlan(guildId, tier, durationDays = 30, meta = {}) {
    if (!guildId || !PLANS[tier]) throw new Error('Plan invalide (starter, premium ou vip).');
    const store = loadStore();
    if (tier === 'starter') {
        delete store.guilds[guildId];
        saveStore(store);
        return getGuildSubscription(guildId);
    }
    const now = Date.now();
    const expiresAt = durationDays > 0 ? now + durationDays * 24 * 60 * 60 * 1000 : null;
    store.guilds[guildId] = {
        tier,
        activatedAt: now,
        expiresAt,
        activatedBy: meta.activatedBy || 'Admin',
        source: meta.source || 'manual',
        keyUsed: meta.keyUsed || null
    };
    saveStore(store);
    return getGuildSubscription(guildId);
}

function generateLicenseKey(tier = 'premium', durationDays = 30, createdBy = 'Owner') {
    if (!['premium', 'vip'].includes(tier)) throw new Error('Tier invalide (premium ou vip).');
    const prefix = tier === 'vip' ? 'SG-VIP' : 'SG-PREM';
    const part1 = crypto.randomBytes(2).toString('hex').toUpperCase();
    const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
    const part3 = crypto.randomBytes(2).toString('hex').toUpperCase();
    const key = `${prefix}-${part1}-${part2}-${part3}`;

    const store = loadStore();
    store.keys[key] = {
        key,
        tier,
        durationDays: Math.max(0, Math.round(Number(durationDays) || 0)),
        createdBy,
        createdAt: Date.now(),
        redeemedByGuild: null,
        redeemedAt: null
    };
    saveStore(store);
    return store.keys[key];
}

function registerExternalLicenseKey(rawKey, tier = 'premium', durationDays = 30, createdBy = 'Founder') {
    const cleanKey = String(rawKey || '').trim().toUpperCase();
    if (!cleanKey || !['premium', 'vip'].includes(tier)) throw new Error('Clé ou tier invalide.');
    const store = loadStore();
    if (!store.keys[cleanKey]) {
        store.keys[cleanKey] = {
            key: cleanKey,
            tier,
            durationDays: Math.max(0, Math.round(Number(durationDays) || 0)),
            createdBy,
            createdAt: Date.now(),
            redeemedByGuild: null,
            redeemedAt: null
        };
        saveStore(store);
    }
    return store.keys[cleanKey];
}

function redeemLicenseKey(guildId, rawKey, actor = 'Admin') {
    const cleanKey = String(rawKey || '').trim().toUpperCase();
    const store = loadStore();
    const entry = store.keys[cleanKey];
    if (!entry) return { ok: false, error: 'Clé de licence introuvable ou invalide.' };
    if (entry.redeemedByGuild) return { ok: false, error: 'Cette clé de licence a déjà été utilisée.' };

    entry.redeemedByGuild = guildId;
    entry.redeemedAt = Date.now();
    entry.redeemedByUser = actor;
    saveStore(store);

    const sub = setGuildPlan(guildId, entry.tier, entry.durationDays, {
        activatedBy: actor,
        source: 'license',
        keyUsed: cleanKey
    });
    return { ok: true, subscription: sub, key: entry };
}

function listLicenseKeys(limit = 30) {
    const store = loadStore();
    return Object.values(store.keys)
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
        .slice(0, limit);
}

function getAllActiveSubscriptions() {
    const store = loadStore();
    const now = Date.now();
    const active = [];
    for (const [guildId, rec] of Object.entries(store.guilds)) {
        if (!rec.expiresAt || rec.expiresAt > now) {
            active.push({ guildId, ...rec });
        }
    }
    return active;
}

module.exports = {
    PLANS,
    isBotOwner,
    getGuildSubscription,
    hasFeature,
    setGuildPlan,
    generateLicenseKey,
    registerExternalLicenseKey,
    redeemLicenseKey,
    listLicenseKeys,
    getAllActiveSubscriptions
};
