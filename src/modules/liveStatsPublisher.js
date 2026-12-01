/**
 * @file liveStatsPublisher.js
 * @description Publie les vraies statistiques temps réel du bot vers la branche `live-data` du site web (Hiver-protect/ShieldGuard-wbsite) via l'API GitHub si GITHUB_TOKEN est configuré.
 */

const { buildStatsPayload } = require('./webApi');

const TARGET_REPO = process.env.WEBSITE_REPO || 'Hiver-protect/ShieldGuard-wbsite';
const TARGET_BRANCH = 'live-data';
const TARGET_FILE = 'live-stats.json';
const PUBLISH_INTERVAL_MS = 60 * 1000; // 60s

let publishTimer = null;
let isPublishing = false;

const log = (m) => console.log(`\x1b[36m[LIVE-STATS]\x1b[0m ${m}`);

function getToken() {
    return (process.env.STATS_GITHUB_TOKEN || process.env.GITHUB_TOKEN || '').trim();
}

async function ensureLiveBranch(token) {
    const headers = {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'ShieldGuard-Bot'
    };

    const refRes = await fetch(`https://api.github.com/repos/${TARGET_REPO}/git/ref/heads/${TARGET_BRANCH}`, { headers });
    if (refRes.ok) return true;

    const mainRes = await fetch(`https://api.github.com/repos/${TARGET_REPO}/git/ref/heads/main`, { headers });
    if (!mainRes.ok) return false;
    const mainData = await mainRes.json();
    const sha = mainData?.object?.sha;
    if (!sha) return false;

    const createRes = await fetch(`https://api.github.com/repos/${TARGET_REPO}/git/refs`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ref: `refs/heads/${TARGET_BRANCH}`, sha })
    });
    return createRes.ok;
}

async function publishLiveStats(client) {
    const token = getToken();
    if (!token || isPublishing || !client?.isReady?.()) return false;
    isPublishing = true;

    try {
        const ready = await ensureLiveBranch(token);
        if (!ready) return false;

        const headers = {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'ShieldGuard-Bot',
            'Content-Type': 'application/json'
        };

        const stats = buildStatsPayload(client);
        const contentB64 = Buffer.from(JSON.stringify(stats, null, 2), 'utf8').toString('base64');

        // Récupérer le SHA existant si le fichier existe déjà
        let sha = undefined;
        const getRes = await fetch(
            `https://api.github.com/repos/${TARGET_REPO}/contents/${TARGET_FILE}?ref=${TARGET_BRANCH}`,
            { headers }
        );
        if (getRes.ok) {
            const existing = await getRes.json();
            sha = existing.sha;
        }

        const putRes = await fetch(
            `https://api.github.com/repos/${TARGET_REPO}/contents/${TARGET_FILE}`,
            {
                method: 'PUT',
                headers,
                body: JSON.stringify({
                    message: `chore(stats): live telemetry update (${stats.servers} servers, ${stats.members} members)`,
                    content: contentB64,
                    branch: TARGET_BRANCH,
                    ...(sha ? { sha } : {})
                })
            }
        );

        return putRes.ok;
    } catch (err) {
        log(`Erreur publication live-stats: ${err.message}`);
        return false;
    } finally {
        isPublishing = false;
    }
}

function startLiveStatsPublisher(client) {
    if (!getToken()) return null;
    publishLiveStats(client).then(ok => {
        if (ok) log(`✅ Synchronisation temps réel active vers ${TARGET_REPO} (${TARGET_BRANCH}/${TARGET_FILE})`);
    }).catch(() => {});

    if (publishTimer) clearInterval(publishTimer);
    publishTimer = setInterval(() => {
        publishLiveStats(client).catch(() => {});
    }, PUBLISH_INTERVAL_MS);
    if (client?._intervals) client._intervals.add(publishTimer);
    if (typeof publishTimer.unref === 'function') publishTimer.unref();
    return publishTimer;
}

module.exports = {
    publishLiveStats,
    startLiveStatsPublisher
};
