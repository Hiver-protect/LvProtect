// =========================
// 🔄 MODULE AUTO-UPDATE PRO (Pterodactyl & GitHub) — Avec préservation intégrale de data/
// =========================
const { exec } = require('child_process');
const { promisify } = require('util');
const fs = require('fs');
const path = require('path');
const os = require('os');
const execAsync = promisify(exec);

const CONFIG = {
    enabled: process.env.AUTO_UPDATE !== 'false',
    interval: parseInt(process.env.AUTO_UPDATE_INTERVAL || '30000', 10),
    branch: process.env.GITHUB_BRANCH || 'main',
    forceReset: true,
    npmInstall: true
};

let isUpdating = false;

const log = {
    info: (m) => console.log(`\x1b[36m[AUTO-UPDATE]\x1b[0m ${m}`),
    ok: (m) => console.log(`\x1b[32m[AUTO-UPDATE]\x1b[0m ✔ ${m}`),
    warn: (m) => console.log(`\x1b[33m[AUTO-UPDATE]\x1b[0m ⚠ ${m}`),
    err: (m) => console.error(`\x1b[31m[AUTO-UPDATE]\x1b[0m ✖ ${m}`)
};

const SKIP_BACKUP_DIRS = new Set(['tmp', 'bin', 'cache']);

function copyDirRecursive(src, dest) {
    if (!fs.existsSync(src)) return;
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
        if (entry.isDirectory() && SKIP_BACKUP_DIRS.has(entry.name)) continue;
        const srcPath = path.join(src, entry.name);
        const destPath = path.join(dest, entry.name);
        if (entry.isDirectory()) {
            copyDirRecursive(srcPath, destPath);
        } else {
            fs.copyFileSync(srcPath, destPath);
        }
    }
}

/**
 * Vérifie si le repo distant a de nouveaux commits
 */
async function checkForUpdates() {
    try {
        await execAsync(`git config --global --add safe.directory "*" 2>/dev/null || true; git fetch origin ${CONFIG.branch}`);
        const { stdout: local } = await execAsync('git rev-parse HEAD');
        const { stdout: remote } = await execAsync(`git rev-parse origin/${CONFIG.branch}`);

        return local.trim() !== remote.trim();
    } catch {
        return false;
    }
}

/**
 * Procédure de téléchargement et redémarrage SANS JAMAIS perdre data/
 */
async function performUpdate(client) {
    if (isUpdating) return { success: false, message: "Mise à jour déjà en cours." };
    isUpdating = true;

    const dataDir = path.join(process.cwd(), 'data');
    const backupDir = path.join(os.tmpdir(), `shieldguard-data-bak-${process.pid}`);

    try {
        log.warn('🔄 Nouveau commit détecté sur GitHub ! Téléchargement sécurisé...');

        // 0. Purge préventive de data/tmp (fichiers temporaires PyInstaller) pour éviter tout ENOSPC
        try {
            const tmpInsideData = path.join(dataDir, 'tmp');
            if (fs.existsSync(tmpInsideData)) fs.rmSync(tmpInsideData, { recursive: true, force: true });
        } catch { }

        // 0.5 Sauvegarde de sécurité du dossier data/ (JSON & cookies uniquement, hors bin/tmp) avant tout git reset
        if (fs.existsSync(dataDir)) {
            copyDirRecursive(dataDir, backupDir);
            log.info('💾 Données serveur (data/) sauvegardées avant synchronisation Git.');
        }

        // 1. Reset et Pull
        if (CONFIG.forceReset) {
            await execAsync(`git reset --hard origin/${CONFIG.branch}`);
        }
        await execAsync(`git pull origin ${CONFIG.branch}`);

        // 1.5 Restauration immédiate du dossier data/ pour préserver toutes les configs live
        if (fs.existsSync(backupDir)) {
            copyDirRecursive(backupDir, dataDir);
            fs.rmSync(backupDir, { recursive: true, force: true });
            log.ok('💾 Données serveur (data/) préservées et restaurées intactes.');
        }

        log.ok('✅ Code synchronisé avec succès.');

        // 2. Dépendances npm si package.json a changé
        try {
            const { stdout: changedFiles } = await execAsync('git diff-tree --no-commit-id --name-only -r HEAD');
            if (CONFIG.npmInstall && changedFiles.includes('package.json')) {
                log.info('📦 Changement package.json détecté, installation des dépendances...');
                await execAsync('npm install --production');
                log.ok('Dépendances installées.');
            }
        } catch { }

        log.ok('🚀 Redémarrage automatique du bot sur Pterodactyl...');

        if (client && typeof client.destroy === 'function') {
            try { client.destroy(); } catch { }
        }

        setTimeout(() => {
            // Code 1 pour forcer l'auto-restart Pterodactyl (exit 0 laisse parfois le serveur arrêté !)
            process.exit(1);
        }, 1000);

        return { success: true };

    } catch (e) {
        // Restauration en cas d'échec
        try {
            if (fs.existsSync(backupDir)) {
                copyDirRecursive(backupDir, dataDir);
                fs.rmSync(backupDir, { recursive: true, force: true });
            }
        } catch { }
        log.err(`Échec de la mise à jour: ${e.message}`);
        isUpdating = false;
        return { success: false, error: e.message };
    }
}

/**
 * Surveillance automatique en arrière-plan
 */
function startAutoUpdate(client) {
    if (!CONFIG.enabled) {
        return log.info('Auto-update en arrière-plan désactivé (AUTO_UPDATE=false).');
    }

    log.ok(`Veille active (${CONFIG.interval / 1000}s) sur la branche [${CONFIG.branch}]`);

    const timer = setInterval(async () => {
        if (isUpdating) return;

        const hasUpdate = await checkForUpdates();
        if (hasUpdate) {
            log.info('🔔 Nouveau commit détecté sur GitHub ! Lancement du cycle auto-update...');
            await performUpdate(client);
        }
    }, CONFIG.interval);
    if (client?._intervals) client._intervals.add(timer);
}

module.exports = {
    startAutoUpdate,
    checkForUpdates,
    performUpdate
};
