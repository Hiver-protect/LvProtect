const fs = require('fs');
const path = require('path');

const dataDir = path.join(process.cwd(), 'data');
const file = path.join(dataDir, 'lockdown.json');

function ensureDir() {
    if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
    }
}

function load() {
    try {
        ensureDir();
        if (!fs.existsSync(file)) return {};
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
        console.error("Erreur save lockdownStore:", e);
    }
}

module.exports = { load, save };