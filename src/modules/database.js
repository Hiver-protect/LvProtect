/**
 * @file database.js
 * @description Couche de persistance hybride MySQL (Pterodactyl / Cloud) + JSON local temps réel.
 * - Restaure automatiquement tout le dossier data/ depuis MySQL au démarrage (zéro perte lors des redéploiements).
 * - Migre automatiquement les fichiers data/*.json existants vers MySQL au premier lancement.
 * - Synchronise chaque écriture atomique vers MySQL en arrière-plan (debounce 250ms, 0ms de latence sur le bot).
 * - Bascule automatiquement en mode JSON local pur si MySQL n'est pas configuré ou temporairement indisponible.
 */

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(process.cwd(), 'data');
const TABLE_NAME = 'sg_kv_store';

let pool = null;
let initialized = false;
let pendingTimers = new Map(); // storeKey -> { timer, payload }
let dbState = {
    enabled: false,
    connected: false,
    host: null,
    port: 3306,
    database: null,
    syncedKeys: 0,
    lastSyncAt: null,
    latencyMs: null,
    error: null
};

/**
 * Résout la configuration MySQL depuis .env (supporte MYSQL_URL, DATABASE_URL, jdbc:mysql://... et variables séparées)
 */
function resolveMysqlConfig() {
    const rawUrl = (process.env.MYSQL_URL || process.env.DATABASE_URL || process.env.JDBC_URL || '').trim();
    if (rawUrl) {
        try {
            const normalized = rawUrl.replace(/^jdbc:/i, '');
            const u = new URL(normalized);
            return {
                host: u.hostname,
                port: Number(u.port) || 3306,
                user: decodeURIComponent(u.username || ''),
                password: decodeURIComponent(u.password || ''),
                database: (u.pathname || '').replace(/^\/+/, '')
            };
        } catch {
            // fallback vers variables séparées
        }
    }

    let host = (process.env.MYSQL_HOST || process.env.DB_HOST || '').trim();
    let port = Number(process.env.MYSQL_PORT || process.env.DB_PORT || 3306) || 3306;
    if (host.includes(':')) {
        const [h, p] = host.split(':');
        host = h.trim();
        if (Number(p)) port = Number(p);
    }
    const user = (process.env.MYSQL_USER || process.env.DB_USER || '').trim();
    const password = (process.env.MYSQL_PASSWORD || process.env.DB_PASSWORD || '').trim();
    const database = (process.env.MYSQL_DATABASE || process.env.DB_NAME || '').trim();

    if (!host || !user || !database) return null;
    return { host, port, user, password, database };
}

/**
 * Convertit un chemin absolu data/... en clé sûre (ex: config.json, levels.json)
 */
function toStoreKey(filePath) {
    if (!filePath) return null;
    const resolved = path.resolve(filePath);
    const dataRoot = path.resolve(DATA_DIR);
    if (!resolved.startsWith(dataRoot + path.sep)) return null;
    const rel = path.relative(dataRoot, resolved).replace(/\\/g, '/');
    if (!rel || rel.includes('..') || !rel.endsWith('.json')) return null;
    // Ne jamais synchroniser des fichiers temporaires ou secrets cookies
    if (rel.endsWith('.tmp') || rel.includes('cookie')) return null;
    return rel.slice(0, 128);
}

/**
 * Initialise la connexion MySQL, crée la table et synchronise bidirectionnellement data/*.json
 */
async function initDatabase() {
    if (initialized) return dbState;
    initialized = true;

    const cfg = resolveMysqlConfig();
    if (!cfg) {
        dbState.enabled = false;
        dbState.connected = false;
        console.log('[DATABASE] ℹ️ MYSQL_HOST non configuré dans .env — mode JSON local actif (ajoutez MYSQL_HOST, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE dans .env).');
        return dbState;
    }

    dbState.enabled = true;
    dbState.host = cfg.host;
    dbState.port = cfg.port;
    dbState.database = cfg.database;

    let mysql;
    try {
        mysql = require('mysql2/promise');
    } catch {
        dbState.error = 'Package mysql2 non installé (exécutez npm install)';
        console.warn('[DATABASE] ⚠️ Package mysql2 introuvable — mode JSON local actif.');
        return dbState;
    }

    try {
        const t0 = Date.now();
        pool = mysql.createPool({
            host: cfg.host,
            port: cfg.port,
            user: cfg.user,
            password: cfg.password,
            database: cfg.database,
            waitForConnections: true,
            connectionLimit: 5,
            queueLimit: 0,
            connectTimeout: 7000,
            enableKeepAlive: true,
            keepAliveInitialDelay: 15000
        });

        await pool.query(`
            CREATE TABLE IF NOT EXISTS \`${TABLE_NAME}\` (
                store_key VARCHAR(128) NOT NULL PRIMARY KEY,
                payload LONGTEXT NOT NULL,
                updated_at BIGINT NOT NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        const latencyMs = Date.now() - t0;
        dbState.connected = true;
        dbState.latencyMs = latencyMs;
        dbState.error = null;

        if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

        // 1. Hydratation MySQL -> fichiers locaux data/*.json
        const [rows] = await pool.query(`SELECT store_key, payload, updated_at FROM \`${TABLE_NAME}\``);
        const remoteMap = new Map();
        let restoredCount = 0;

        for (const row of rows || []) {
            const key = String(row.store_key || '');
            if (!key || key.includes('..') || !key.endsWith('.json')) continue;
            remoteMap.set(key, Number(row.updated_at) || 0);

            const targetPath = path.join(DATA_DIR, key);
            const targetDir = path.dirname(targetPath);
            if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

            let shouldRestore = !fs.existsSync(targetPath);
            if (!shouldRestore) {
                try {
                    const st = fs.statSync(targetPath);
                    if ((Number(row.updated_at) || 0) > st.mtimeMs + 1000) shouldRestore = true;
                } catch {
                    shouldRestore = true;
                }
            }
            if (shouldRestore && typeof row.payload === 'string' && row.payload.trim()) {
                try {
                    JSON.parse(row.payload); // validation JSON avant écriture
                    fs.writeFileSync(targetPath, row.payload, 'utf8');
                    restoredCount++;
                } catch { /* ignore payload corrompu */ }
            }
        }

        // 2. Migration automatique fichiers locaux data/*.json -> MySQL (si absent ou plus récent)
        let pushedCount = 0;
        const localFiles = fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.json') && !f.includes('cookie'));
        for (const f of localFiles) {
            const fullPath = path.join(DATA_DIR, f);
            try {
                const st = fs.statSync(fullPath);
                if (!st.isFile() || st.size > 15 * 1024 * 1024) continue;
                const remoteTs = remoteMap.get(f) || 0;
                if (!remoteMap.has(f) || st.mtimeMs > remoteTs + 2000) {
                    const raw = fs.readFileSync(fullPath, 'utf8');
                    if (raw && raw.trim()) {
                        await upsertKey(f, raw);
                        pushedCount++;
                        remoteMap.set(f, Date.now());
                    }
                }
            } catch { /* silent */ }
        }

        dbState.syncedKeys = remoteMap.size;
        dbState.lastSyncAt = Date.now();
        console.log(
            `[DATABASE] ✅ MySQL connecté (${cfg.database} @ ${cfg.host}:${cfg.port}) • ${latencyMs}ms • ` +
            `${remoteMap.size} store(s) actif(s) (${restoredCount} restauré(s), ${pushedCount} migré(s))`
        );
    } catch (err) {
        dbState.connected = false;
        dbState.error = err?.message || String(err);
        pool = null;
        console.warn(`[DATABASE] ⚠️ Impossible de joindre MySQL (${cfg.host}:${cfg.port}/${cfg.database}) : ${dbState.error} — fallback JSON local actif.`);
    }

    return dbState;
}

async function upsertKey(storeKey, payload) {
    if (!pool || !dbState.connected) return false;
    try {
        const t0 = Date.now();
        await pool.query(
            `INSERT INTO \`${TABLE_NAME}\` (store_key, payload, updated_at) VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE payload = VALUES(payload), updated_at = VALUES(updated_at)`,
            [storeKey, payload, Date.now()]
        );
        dbState.latencyMs = Date.now() - t0;
        dbState.lastSyncAt = Date.now();
        return true;
    } catch (err) {
        dbState.error = err?.message || String(err);
        return false;
    }
}

/**
 * Planifie la synchronisation asynchrone (debounced 250ms) d'un fichier data/*.json vers MySQL
 */
function scheduleSync(filePath, serializedJson) {
    if (!pool || !dbState.connected) return;
    const key = toStoreKey(filePath);
    if (!key) return;

    const existing = pendingTimers.get(key);
    if (existing) clearTimeout(existing.timer);

    const timer = setTimeout(async () => {
        pendingTimers.delete(key);
        await upsertKey(key, serializedJson);
    }, 250);
    if (typeof timer.unref === 'function') timer.unref();

    pendingTimers.set(key, { timer, payload: serializedJson });
}

/**
 * Force l'envoi de toutes les écritures en attente avant l'arrêt propre du bot
 */
async function flushPending() {
    if (!pool || !dbState.connected) return;
    const entries = [...pendingTimers.entries()];
    pendingTimers.clear();
    for (const [key, item] of entries) {
        clearTimeout(item.timer);
        await upsertKey(key, item.payload).catch(() => {});
    }
    try { await pool.end(); } catch {}
}

function getDbStatus() {
    return { ...dbState };
}

module.exports = {
    initDatabase,
    scheduleSync,
    flushPending,
    getDbStatus
};
