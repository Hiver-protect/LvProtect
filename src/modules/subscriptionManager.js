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
            const init = { guilds: {}, users: {}, keys: {} };
            atomicWriteJson(STORAGE_PATH, init);
            cache = init;
            return cache;
        }
        const parsed = JSON.parse(fs.readFileSync(STORAGE_PATH, 'utf8') || '{}');
        cache = {
            guilds: parsed.guilds && typeof parsed.guilds === 'object' ? parsed.guilds : {},
            users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
            keys: parsed.keys && typeof parsed.keys === 'object' ? parsed.keys : {}
        };
        return cache;
    } catch {
        cache = { guilds: {}, users: {}, keys: {} };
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

const FOUNDER_USER_ID = '741434579570655332';
const LIFETIME_FEATURES = ['lifetime_founder_badge', 'zero_watermark', 'beta_early_access', 'unlimited_cloud_backups', 'vip_founder_support'];

function isBotOwner(userId) {
    if (!userId) return false;
    return String(userId).trim() === FOUNDER_USER_ID;
}

function getAllActiveUserSubscriptions() {
    const store = loadStore();
    const out = {};
    const now = Date.now();
    // Fondateur / Owner du bot : VIP Elite À Vie permanent (999 serveurs)
    out[FOUNDER_USER_ID] = {
        tier: 'vip',
        isLifetime: true,
        isFounder: true,
        maxServers: 999,
        assignedGuilds: Array.isArray(store.users?.[FOUNDER_USER_ID]?.assignedGuilds) ? store.users[FOUNDER_USER_ID].assignedGuilds : [],
        expiresAt: null,
        activatedAt: store.users?.[FOUNDER_USER_ID]?.activatedAt || 1704067200000,
        source: 'founder'
    };
    for (const [uid, rec] of Object.entries(store.users || {})) {
        if (String(uid) === FOUNDER_USER_ID) continue;
        if (!rec || !PLANS[rec.tier] || rec.tier === 'starter') continue;
        if (rec.expiresAt && now > rec.expiresAt) continue;
        const isLifetime = !rec.expiresAt;
        const maxServers = isLifetime ? (rec.tier === 'vip' ? 25 : 5) : PLANS[rec.tier].maxServers;
        out[String(uid)] = {
            tier: rec.tier,
            isLifetime,
            maxServers,
            assignedGuilds: Array.isArray(rec.assignedGuilds) ? rec.assignedGuilds.slice(0, maxServers) : [],
            expiresAt: rec.expiresAt || null,
            activatedAt: rec.activatedAt || null,
            cancelAtPeriodEnd: Boolean(rec.cancelAtPeriodEnd),
            cancelledAt: rec.cancelledAt || null,
            orderId: rec.orderId || null,
            source: rec.source || 'paypal'
        };
    }
    return out;
}

function getUserSubscription(userId) {
    if (!userId) return { tier: 'starter', plan: PLANS.starter, active: true, expiresAt: null, maxServers: 1, assignedGuilds: [] };
    const store = loadStore();
    if (isBotOwner(userId)) {
        const rec = store.users[FOUNDER_USER_ID] || {};
        return {
            tier: 'vip',
            plan: { ...PLANS.vip, name: 'Fondateur Owner', badge: '💎 Fondateur', maxServers: 999, features: [...PLANS.vip.features, ...LIFETIME_FEATURES] },
            active: true,
            isLifetime: true,
            isFounder: true,
            expiresAt: null,
            activatedAt: rec.activatedAt || 1704067200000,
            maxServers: 999,
            assignedGuilds: Array.isArray(rec.assignedGuilds) ? rec.assignedGuilds : [],
            source: 'founder'
        };
    }
    const rec = store.users[String(userId)];
    if (!rec || !PLANS[rec.tier] || rec.tier === 'starter') {
        return { tier: 'starter', plan: PLANS.starter, active: true, expiresAt: null, maxServers: 1, assignedGuilds: [] };
    }
    if (rec.expiresAt && Date.now() > rec.expiresAt) {
        delete store.users[String(userId)];
        saveStore(store);
        return { tier: 'starter', plan: PLANS.starter, active: true, expiresAt: null, maxServers: 1, assignedGuilds: [], expired: true };
    }
    const plan = PLANS[rec.tier];
    const isLifetime = !rec.expiresAt;
    const maxServers = isLifetime ? (rec.tier === 'vip' ? 25 : 5) : plan.maxServers;
    const lifetimeFeatures = isLifetime
        ? ['lifetime_founder_badge', 'zero_watermark', 'beta_early_access', 'unlimited_cloud_backups', 'vip_founder_support']
        : [];
    return {
        tier: rec.tier,
        plan: isLifetime ? { ...plan, maxServers, features: [...plan.features, ...lifetimeFeatures] } : plan,
        active: true,
        isLifetime,
        expiresAt: rec.expiresAt || null,
        activatedAt: rec.activatedAt || null,
        cancelAtPeriodEnd: Boolean(rec.cancelAtPeriodEnd),
        cancelledAt: rec.cancelledAt || null,
        orderId: rec.orderId || null,
        maxServers,
        assignedGuilds: Array.isArray(rec.assignedGuilds) ? rec.assignedGuilds.slice(0, maxServers) : [],
        source: rec.source || 'paypal'
    };
}

function setUserPlan(userId, tier, durationDays = 30, meta = {}) {
    if (!userId || !PLANS[tier]) throw new Error('Plan invalide (starter, premium ou vip).');
    const uid = String(userId);
    const store = loadStore();
    if (tier === 'starter') {
        delete store.users[uid];
        saveStore(store);
        return getUserSubscription(uid);
    }
    const now = Date.now();
    const existing = store.users[uid];
    const baseExp = (existing && existing.tier === tier && existing.expiresAt && existing.expiresAt > now) ? existing.expiresAt : now;
    const expiresAt = durationDays > 0 ? baseExp + durationDays * 24 * 60 * 60 * 1000 : null;
    const prevAssigned = Array.isArray(existing?.assignedGuilds) ? existing.assignedGuilds : [];
    const initialGuilds = meta.initialGuildId && /^\d{17,20}$/.test(meta.initialGuildId)
        ? Array.from(new Set([...prevAssigned, meta.initialGuildId]))
        : prevAssigned;

    store.users[uid] = {
        tier,
        activatedAt: existing?.activatedAt || now,
        expiresAt,
        cancelAtPeriodEnd: false,
        cancelledAt: null,
        assignedGuilds: initialGuilds.slice(0, PLANS[tier].maxServers),
        source: meta.source || 'paypal',
        orderId: meta.orderId || null
    };
    saveStore(store);
    return getUserSubscription(uid);
}

function cancelUserSubscription(userId, immediate = false, reason = '') {
    const uid = String(userId || '').trim();
    if (!uid) throw new Error('Utilisateur invalide.');
    if (isBotOwner(uid)) throw new Error('Le statut Fondateur Owner ne peut pas être annulé.');
    const store = loadStore();
    const rec = store.users[uid];
    if (!rec || rec.tier === 'starter') {
        return getUserSubscription(uid);
    }
    if (immediate || !rec.expiresAt) {
        delete store.users[uid];
    } else {
        rec.cancelAtPeriodEnd = true;
        rec.cancelledAt = Date.now();
        if (reason) rec.cancelReason = String(reason).slice(0, 120);
        store.users[uid] = rec;
    }
    saveStore(store);
    return getUserSubscription(uid);
}

function resumeUserSubscription(userId) {
    const uid = String(userId || '').trim();
    if (!uid) throw new Error('Utilisateur invalide.');
    const store = loadStore();
    const rec = store.users[uid];
    if (!rec || rec.tier === 'starter') {
        throw new Error('Aucun abonnement actif à reprendre.');
    }
    rec.cancelAtPeriodEnd = false;
    rec.cancelledAt = null;
    store.users[uid] = rec;
    saveStore(store);
    return getUserSubscription(uid);
}

function assignGuildToUser(userId, guildId, active = true) {
    const uid = String(userId || '');
    const gid = String(guildId || '');
    if (!/^\d{17,20}$/.test(gid)) throw new Error('ID serveur invalide.');
    const sub = getUserSubscription(uid);
    if (sub.tier === 'starter') {
        throw new Error('Vous devez posséder un abonnement Premium ou VIP Elite sur votre compte.');
    }
    const store = loadStore();
    const rec = store.users[uid];
    let list = Array.isArray(rec.assignedGuilds) ? [...rec.assignedGuilds] : [];
    if (active) {
        if (!list.includes(gid)) {
            if (list.length >= sub.maxServers) {
                throw new Error(`Limite atteinte (${list.length}/${sub.maxServers} serveurs). Retirez d'abord un autre serveur.`);
            }
            list.push(gid);
        }
    } else {
        list = list.filter(id => id !== gid);
    }
    rec.assignedGuilds = list;
    saveStore(store);
    return getUserSubscription(uid);
}

function getGuildSubscription(guildId, ownerUserId = null) {
    if (!guildId) return { tier: 'starter', plan: PLANS.starter, active: true, expiresAt: null, source: 'default' };
    const store = loadStore();
    const rank = { starter: 0, premium: 1, vip: 2 };
    let best = { tier: 'starter', plan: PLANS.starter, active: true, expiresAt: null, source: 'default' };

    // 0. Abonnement Compte Utilisateur (Fondateur = VIP À Vie illimité ; autres = 3/5 serveurs Premium, 10/25 serveurs VIP)
    if (ownerUserId) {
        const ownerSub = getUserSubscription(ownerUserId);
        if (ownerSub && ownerSub.tier !== 'starter' && rank[ownerSub.tier] > rank[best.tier]) {
            const assigned = Array.isArray(ownerSub.assignedGuilds) ? ownerSub.assignedGuilds : [];
            let isAssigned = Boolean(ownerSub.isFounder) || assigned.includes(String(guildId));
            if (!isAssigned && assigned.length === 0 && ownerSub.maxServers > 0) {
                try {
                    assignGuildToUser(ownerUserId, guildId, true);
                    isAssigned = true;
                } catch {}
            }
            if (isAssigned) {
                best = {
                    tier: ownerSub.tier,
                    plan: ownerSub.plan || PLANS[ownerSub.tier],
                    active: true,
                    isLifetime: Boolean(ownerSub.isLifetime),
                    isFounder: Boolean(ownerSub.isFounder),
                    expiresAt: ownerSub.expiresAt || null,
                    activatedAt: ownerSub.activatedAt || null,
                    activatedBy: ownerSub.isFounder ? '💎 Fondateur Owner' : `Compte ${ownerUserId}`,
                    ownerUserId: String(ownerUserId),
                    maxServers: ownerSub.maxServers,
                    assignedCount: Math.max(1, assigned.length),
                    source: ownerSub.isFounder ? 'founder' : 'account_slot'
                };
            }
        }
    }

    // 1. Abonnement direct sur le serveur
    const rec = store.guilds[guildId];
    if (rec && PLANS[rec.tier] && rec.tier !== 'starter') {
        if (rec.expiresAt && Date.now() > rec.expiresAt) {
            delete store.guilds[guildId];
            saveStore(store);
        } else {
            best = {
                tier: rec.tier,
                plan: PLANS[rec.tier],
                active: true,
                expiresAt: rec.expiresAt || null,
                activatedAt: rec.activatedAt || null,
                activatedBy: rec.activatedBy || null,
                source: rec.source || 'license'
            };
        }
    }

    // 2. Abonnement Compte Utilisateur assigné à ce serveur (multi-serveurs 3 ou 10 slots)
    const now = Date.now();
    for (const [uid, uRec] of Object.entries(store.users || {})) {
        if (!uRec || !PLANS[uRec.tier] || uRec.tier === 'starter') continue;
        if (uRec.expiresAt && now > uRec.expiresAt) continue;
        if (Array.isArray(uRec.assignedGuilds) && uRec.assignedGuilds.includes(guildId)) {
            if (rank[uRec.tier] > rank[best.tier]) {
                best = {
                    tier: uRec.tier,
                    plan: PLANS[uRec.tier],
                    active: true,
                    expiresAt: uRec.expiresAt || null,
                    activatedAt: uRec.activatedAt || null,
                    activatedBy: `Compte ${uid}`,
                    ownerUserId: uid,
                    source: 'account_slot'
                };
            }
        }
    }
    return best;
}

function hasFeature(guildId, featureName, userId = null) {
    const sub = getGuildSubscription(guildId, userId);
    return Boolean(sub?.plan?.features?.includes(featureName));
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

function revokeLicenseKey(rawKey) {
    const cleanKey = String(rawKey || '').trim().toUpperCase();
    const store = loadStore();
    if (!store.keys[cleanKey]) return { ok: false, error: 'Clé introuvable.' };
    const removed = store.keys[cleanKey];
    delete store.keys[cleanKey];
    saveStore(store);
    return { ok: true, key: removed };
}

function getSubscriptionAnalytics() {
    const store = loadStore();
    const now = Date.now();
    const activeGuilds = Object.values(store.guilds || {}).filter(r => !r.expiresAt || r.expiresAt > now);
    const activeUsers = Object.values(store.users || {}).filter(r => !r.expiresAt || r.expiresAt > now);
    const allKeys = Object.values(store.keys || {});
    return {
        activeGuilds: activeGuilds.length,
        activeUsers: activeUsers.length,
        totalKeys: allKeys.length,
        redeemedKeys: allKeys.filter(k => k.redeemedByGuild).length,
        availableKeys: allKeys.filter(k => !k.redeemedByGuild).length
    };
}

module.exports = {
    PLANS,
    isBotOwner,
    getUserSubscription,
    getAllActiveUserSubscriptions,
    setUserPlan,
    cancelUserSubscription,
    resumeUserSubscription,
    assignGuildToUser,
    getGuildSubscription,
    hasFeature,
    setGuildPlan,
    generateLicenseKey,
    registerExternalLicenseKey,
    redeemLicenseKey,
    revokeLicenseKey,
    listLicenseKeys,
    getAllActiveSubscriptions,
    getSubscriptionAnalytics
};
