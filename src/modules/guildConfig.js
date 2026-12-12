/**
 * @file guildConfig.js
 * @description Gestion avancée et ultra-performante de la configuration par serveur avec cache mémoire et écritures atomiques.
 */

const fs = require('fs');
const path = require('path');
const database = require('./database');

const configPath = path.join(process.cwd(), 'data', 'config.json');

// Cache mémoire pour des lectures instantanées sans I/O bloquant
let configCache = null;

// Regex détectant exclusivement une mention Discord (<#ID>, <@ID>, <@!ID>, <@&ID>)
const DISCORD_MENTION_REGEX = /^<(?:#|@!?|@&)(\d{17,20})>$/;

function cleanId(val) {
    if (typeof val === 'string') {
        const trimmed = val.trim();
        const match = trimmed.match(DISCORD_MENTION_REGEX);
        if (match) return match[1];
        return trimmed;
    }
    return val;
}

function sanitizeConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return {};
    const sanitized = { ...cfg };
    for (const key of Object.keys(sanitized)) {
        if (typeof sanitized[key] === 'string') {
            sanitized[key] = cleanId(sanitized[key]);
        }
    }
    return sanitized;
}

function atomicWriteJson(filePath, data) {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    const serialized = JSON.stringify(data, null, 2);
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    try {
        fs.writeFileSync(tmpPath, serialized, 'utf8');
        fs.renameSync(tmpPath, filePath);
        database.scheduleSync(filePath, serialized);
    } catch (err) {
        // Fallback sécurisé sur Windows / OneDrive si le fichier cible est temporairement verrouillé (EPERM / EBUSY)
        try { fs.unlinkSync(tmpPath); } catch {}
        if (err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES')) {
            fs.writeFileSync(filePath, serialized, 'utf8');
            database.scheduleSync(filePath, serialized);
            return;
        }
        throw err;
    }
}

function loadConfigs() {
    if (configCache !== null) return configCache;
    try {
        const dir = path.dirname(configPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        if (!fs.existsSync(configPath)) {
            atomicWriteJson(configPath, {});
            configCache = {};
            return configCache;
        }
        const raw = fs.readFileSync(configPath, 'utf8');
        const parsed = JSON.parse(raw || '{}');
        configCache = {};
        for (const [gid, cfg] of Object.entries(parsed)) {
            configCache[gid] = sanitizeConfig(cfg);
        }
        return configCache;
    } catch (err) {
        console.error("❌ Erreur lors du chargement de config.json:", err.message);
        configCache = {};
        return configCache;
    }
}

function saveConfigs(data) {
    try {
        atomicWriteJson(configPath, data);
    } catch (err) {
        console.error("❌ Erreur lors de l'enregistrement de config.json:", err.message);
    }
}

function getConfig(guildId) {
    if (!guildId) return {};
    const data = loadConfigs();
    return data[guildId] || {};
}

function setConfig(guildId, config) {
    if (!guildId) return {};
    const data = loadConfigs();
    data[guildId] = sanitizeConfig(config);
    configCache = data;
    saveConfigs(data);
    return data[guildId];
}

function updateConfig(guildId, key, value) {
    if (!guildId) return {};
    const data = loadConfigs();
    if (!data[guildId]) data[guildId] = {};
    data[guildId][key] = cleanId(value);
    configCache = data;
    saveConfigs(data);
    return data[guildId];
}

module.exports = {
    getConfig,
    setConfig,
    updateConfig,
    cleanId,
    atomicWriteJson
};
