/**
 * @file liveStatsPublisher.js
 * @description Synchronisation BIDIRECTIONNELLE en temps réel (3s) entre le bot Discord (Pterodactyl) et le Site Web (Render) :
 *  - Bot -> Web : pousse toutes les 3s les vraies stats + la configuration complète de chaque serveur
 *  - Web -> Bot : récupère les modifications faites sur le Dashboard Web, les applique immédiatement sur Discord (guildConfig, tickets, automod, lockdown, quarantine, backups...) et renvoie l'état confirmé !
 */

const { buildStatsPayload, buildGuildDashboardPayload, applyGuildPatch } = require('./webApi');

const TARGET_REPO = process.env.WEBSITE_REPO || 'Hiver-protect/ShieldGuard-wbsite';
const TARGET_BRANCH = 'live-data';
const TARGET_FILE = 'live-stats.json';
const DEFAULT_RENDER_URL = 'https://shieldguard-wbsite.onrender.com';
const GITHUB_INTERVAL_MS = 60 * 1000;
const RENDER_INTERVAL_MS = 1500;

let githubTimer = null;
let renderTimer = null;
let isPublishingGithub = false;
let isPublishingRender = false;
let pendingAckIds = [];

const log = (m) => console.log(`\x1b[36m[SYNC-LIVE]\x1b[0m ${m}`);

function getGithubToken() {
    return (process.env.STATS_GITHUB_TOKEN || process.env.GITHUB_TOKEN || '').trim();
}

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

        const CMD_CAT_MAP = {
            security: 'security', antiraid: 'security', panic: 'security', scan: 'security',
            protect: 'security', backup: 'security', quarantine: 'security', automod: 'security',
            honeypot: 'security',
            ticket: 'tickets',
            voice: 'voice', logs: 'voice', music: 'voice', join: 'voice', stats: 'voice',
            economy: 'community', shop: 'community', level: 'community', giveaway: 'community',
            poll: 'community', starboard: 'community', suggest: 'community', autoresponder: 'community',
            birthday: 'community', fun: 'community', invites: 'community', afk: 'community',
            remind: 'community', announce: 'community', embed: 'community', say: 'community',
            moderation: 'mod', clear: 'mod', slowmode: 'mod', lock: 'mod', unlock: 'mod',
            nick: 'mod', addrole: 'mod', removerole: 'mod',
            setup: 'config', setting: 'config', dashboard: 'config', language: 'config',
            autoroles: 'config', rolepanel: 'config', help: 'config', changelog: 'config',
            serverinfo: 'config', userinfo: 'config', roleinfo: 'config', channelinfo: 'config',
            avatar: 'config', banner: 'config', ping: 'config', botstats: 'config', utility: 'config'
        };

        const commandsList = [];
        for (const cmd of (client.commands?.values?.() || [])) {
            try {
                const j = cmd.data?.toJSON?.();
                if (!j?.name) continue;
                const subs = [];
                for (const o of (j.options || [])) {
                    if (o.type === 1) {
                        subs.push({ name: o.name, description: o.description || '' });
                    } else if (o.type === 2 && Array.isArray(o.options)) {
                        for (const sub of o.options) {
                            if (sub.type === 1) subs.push({ name: `${o.name} ${sub.name}`, description: sub.description || '' });
                        }
                    }
                }
                commandsList.push({
                    name: j.name,
                    cat: CMD_CAT_MAP[j.name] || 'config',
                    description: j.description || '',
                    descriptionEn: j.description_localizations?.['en-US'] || j.description || '',
                    subcommands: subs
                });
            } catch {}
        }

        const acksToSend = [...pendingAckIds];
        const res = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify({ ...stats, guildSummaries, commandsList, ackIds: acksToSend })
        });
        if (!res.ok) return false;

        // Nettoie les acks confirmés par Render
        if (acksToSend.length > 0) {
            pendingAckIds = pendingAckIds.filter(id => !acksToSend.includes(id));
        }

        // Exécute en temps réel toutes les modifications en attente venant du site web !
        const data = await res.json().catch(() => ({}));
        const commands = Array.isArray(data.commands) ? data.commands : [];
        let appliedAny = false;

        for (const cmd of commands) {
            if (!cmd?.id || !cmd?.guildId || !cmd?.section) continue;
            const guild = client.guilds.cache.get(cmd.guildId);
            if (guild) {
                try {
                    await applyGuildPatch(guild, cmd.section, cmd.payload || {}, client, cmd.actorName || null);
                    appliedAny = true;
                    log(`🔄 Synchro Web -> Discord appliquée [${cmd.section}] sur ${guild.name}`);
                } catch (e) {
                    log(`⚠️ Erreur synchro Web -> Discord [${cmd.section}]: ${e.message}`);
                    try {
                        const errorLogger = require('./errorLogger');
                        if (typeof errorLogger.logError === 'function') {
                            errorLogger.logError(client, e, {
                                context: `WebSync / ${cmd.section}${cmd.payload?.action ? ` (${cmd.payload.action})` : ''}`,
                                guild
                            }).catch(() => {});
                        }
                    } catch {}
                }
            }
            if (!pendingAckIds.includes(cmd.id)) {
                pendingAckIds.push(cmd.id);
            }
        }

        // Si des modifications Web viennent d'être appliquées, renvoie immédiatement le nouvel état confirmé !
        if (appliedAny) {
            isPublishingRender = false;
            return await pushToRender(client);
        }

        return true;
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
            if (ok) log(`✅ Synchro bidirectionnelle temps réel (3s) active avec ${renderUrl}`);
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
    pushToRender,
    startLiveStatsPublisher
};
