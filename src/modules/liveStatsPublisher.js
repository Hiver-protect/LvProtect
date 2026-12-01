/**
 * @file liveStatsPublisher.js
 * @description Publie les vraies statistiques temps réel du bot :
 *  1) Directement vers votre site Render (WEBSITE_SYNC_URL, toutes les 5s -> zéro latence !)
 *  2) Vers la branche `live-data` de ShieldGuard-wbsite via GitHub API si STATS_GITHUB_TOKEN est configuré.
 */

const { buildStatsPayload, buildGuildDashboardPayload } = require('./webApi');

const TARGET_REPO = process.env.WEBSITE_REPO || 'Hiver-protect/ShieldGuard-wbsite';
const TARGET_BRANCH = 'live-data';
const TARGET_FILE = 'live-stats.json';
const GITHUB_INTERVAL_MS = 60 * 1000;
const RENDER_INTERVAL_MS = 5 * 1000;

let githubTimer = null;
let renderTimer = null;
let isPublishingGithub = false;
let isPublishingRender = false;

const log = (m) => console.log(`\x1b[36m[LIVE-STATS]\x1b[0m ${m}`);

function getGithubToken() {
    return (process.env.STATS_GITHUB_TOKEN || process.env.GITHUB_TOKEN || '').trim();
}

const DEFAULT_RENDER_URL = 'https://shieldguard-wbsite.onrender.com';

function getRenderSyncUrl() {
    if (process.env.WEBSITE_SYNC_URL === 'false') return '';
    const raw = (process.env.WEBSITE_SYNC_URL || process.env.RENDER_URL || DEFAULT_RENDER_URL).trim().replace(/\/+$/, '');
    if (!raw) return '';
    return raw.endsWith('/api/push-stats') ? raw : `${raw}/api/push-stats`;
}

async function pushToRender(client) {
    const url = getRenderSyncUrl();
    if (!url || isPublishingRender || !client?.isReady?.()) return false;
    isPublishingRender = true;

    try {
        const stats = buildStatsPayload(client);
        const guildSummaries = [];
        for (const g of client.guilds.cache.values()) {
            try {
                const overview = buildGuildDashboardPayload(g, client);
                guildSummaries.push({
                    id: g.id,
                    name: g.name,
                    icon: g.iconURL({ dynamic: true, size: 128 }),
                    memberCount: g.memberCount,
                    securityScore: overview.audit?.score ?? 0,
                    overview
                });
            } catch {}
        }

        const headers = { 'Content-Type': 'application/json' };
        const secret = (process.env.SYNC_SECRET || '').trim();
        if (secret) headers['X-Sync-Secret'] = secret;

        const res = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify({ ...stats, guildSummaries })
        });
        return res.ok;
    } catch {
        return false;
    } finally {
        isPublishingRender = false;
    }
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

async function publishToGithub(client) {
    const token = getGithubToken();
    if (!token || isPublishingGithub || !client?.isReady?.()) return false;
    isPublishingGithub = true;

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
                    message: `chore(stats): live telemetry (${stats.servers} servers, ${stats.members} members)`,
                    content: contentB64,
                    branch: TARGET_BRANCH,
                    ...(sha ? { sha } : {})
                })
            }
        );
        return putRes.ok;
    } catch (err) {
        log(`Erreur publication GitHub live-stats: ${err.message}`);
        return false;
    } finally {
        isPublishingGithub = false;
    }
}

async function publishLiveStats(client) {
    await Promise.allSettled([
        pushToRender(client),
        publishToGithub(client)
    ]);
}

function startLiveStatsPublisher(client) {
    const renderUrl = getRenderSyncUrl();
    if (renderUrl) {
        pushToRender(client).then(ok => {
            if (ok) log(`✅ Push temps réel (5s) connecté à Render: ${renderUrl}`);
        }).catch(() => {});

        if (renderTimer) clearInterval(renderTimer);
        renderTimer = setInterval(() => {
            pushToRender(client).catch(() => {});
        }, RENDER_INTERVAL_MS);
        if (client?._intervals) client._intervals.add(renderTimer);
        if (typeof renderTimer.unref === 'function') renderTimer.unref();
    }

    if (getGithubToken()) {
        publishToGithub(client).then(ok => {
            if (ok) log(`✅ Synchronisation live active vers ${TARGET_REPO} (${TARGET_BRANCH})`);
        }).catch(() => {});

        if (githubTimer) clearInterval(githubTimer);
        githubTimer = setInterval(() => {
            publishToGithub(client).catch(() => {});
        }, GITHUB_INTERVAL_MS);
        if (client?._intervals) client._intervals.add(githubTimer);
        if (typeof githubTimer.unref === 'function') githubTimer.unref();
    }
}

module.exports = {
    publishLiveStats,
    startLiveStatsPublisher
};
