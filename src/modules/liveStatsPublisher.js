/**
 * @file liveStatsPublisher.js
 * @description Synchronisation BIDIRECTIONNELLE en temps réel (3s) entre le bot Discord (Pterodactyl) et le Site Web (Render) :
 *  - Bot -> Web : pousse toutes les 3s les vraies stats + la configuration complète de chaque serveur
 *  - Web -> Bot : récupère les modifications faites sur le Dashboard Web, les applique immédiatement sur Discord (guildConfig, tickets, automod, lockdown, quarantine, backups...) et renvoie l'état confirmé !
 */

const crypto = require('crypto');
const { buildStatsPayload, buildGuildDashboardPayload, applyGuildPatch } = require('./webApi');

const TARGET_REPO = process.env.WEBSITE_REPO || 'Hiver-protect/ShieldGuard-wbsite';
const TARGET_BRANCH = 'live-data';
const TARGET_FILE = 'live-stats.json';
const DEFAULT_RENDER_URL = 'https://shield-guard-wbsite.vercel.app';
const GITHUB_INTERVAL_MS = 60 * 1000;
const RENDER_INTERVAL_MS = 1200;

let activeClientRef = null;
let fastSyncTimer = null;

let githubTimer = null;
let renderTimer = null;
let isPublishingGithub = false;
let isPublishingRender = false;
let pendingAckIds = [];
let lastCommandsHash = null;
let lastCatalogHash = null;
let lastStatusImgHash = null;
let renderBackoffUntil = 0;
let renderBackoffLogged = false;
const lastGuildSyncState = new Map(); // guildId -> { hash, sentAt }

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

async function pushToRender(client, forceFull = false) {
    const url = getRenderSyncUrl();
    if (!url || isPublishingRender || !client?.isReady?.()) return false;
    if (!forceFull && Date.now() < renderBackoffUntil) return false;
    isPublishingRender = true;

    try {
        const now = Date.now();
        const stats = buildStatsPayload(client);
        const guildSummaries = [];
        let musicCatalogToSend = null;

        for (const g of client.guilds.cache.values()) {
            try {
                const overview = buildGuildDashboardPayload(g, client);
                if (Array.isArray(overview?.music?.playlists) && overview.music.playlists.length > 0 && !musicCatalogToSend) {
                    const catStr = JSON.stringify(overview.music.playlists);
                    const catHash = crypto.createHash('md5').update(catStr).digest('hex');
                    if (forceFull || catHash !== lastCatalogHash) {
                        musicCatalogToSend = overview.music.playlists;
                        lastCatalogHash = catHash;
                    }
                }
                // Retire le catalogue statique de 300 titres de chaque serveur (déjà envoyé une fois au niveau global)
                const compactOverview = overview?.music?.playlists
                    ? { ...overview, music: { ...overview.music, playlists: undefined } }
                    : overview;
                const ovHash = crypto.createHash('md5').update(JSON.stringify(compactOverview)).digest('hex');
                const prevSync = lastGuildSyncState.get(g.id);
                const needsFull = forceFull || !prevSync || prevSync.hash !== ovHash || (now - prevSync.sentAt) > 120000;

                if (needsFull) {
                    guildSummaries.push({
                        id: g.id,
                        name: g.name,
                        icon: g.iconURL({ dynamic: true, size: 128 }),
                        memberCount: g.memberCount,
                        securityScore: overview.audit?.score ?? 0,
                        overview: compactOverview
                    });
                    lastGuildSyncState.set(g.id, { hash: ovHash, sentAt: now });
                } else {
                    guildSummaries.push({
                        id: g.id,
                        memberCount: g.memberCount,
                        securityScore: overview.audit?.score ?? 0,
                        unchanged: true
                    });
                }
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
            avatar: 'config', banner: 'config', ping: 'config', botstats: 'config', utility: 'config',
            premium: 'config'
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

        const cmdHash = crypto.createHash('md5').update(JSON.stringify(commandsList)).digest('hex');
        const sendCommands = forceFull || cmdHash !== lastCommandsHash;
        if (sendCommands) lastCommandsHash = cmdHash;

        let statusImageB64ToSend = null;
        try {
            const { getLatestStatusImage } = require('./statusDashboard');
            const img = getLatestStatusImage();
            if (img?.b64 && (forceFull || img.hash !== lastStatusImgHash)) {
                statusImageB64ToSend = img.b64;
                lastStatusImgHash = img.hash;
            }
        } catch {}

        let userSubscriptions = {};
        try {
            const subManager = require('./subscriptionManager');
            if (typeof subManager.getAllActiveUserSubscriptions === 'function') {
                userSubscriptions = subManager.getAllActiveUserSubscriptions();
            }
        } catch {}

        const acksToSend = [...pendingAckIds];
        const bodyPayload = {
            ...stats,
            guildSummaries,
            userSubscriptions,
            ...(sendCommands ? { commandsList } : {}),
            ...(musicCatalogToSend ? { musicPlaylistsCatalog: musicCatalogToSend } : {}),
            ...(statusImageB64ToSend ? { statusImageB64: statusImageB64ToSend } : {}),
            ackIds: acksToSend
        };
        const res = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(bodyPayload)
        });
        if (!res.ok) {
            if (res.status === 402 || res.status === 429 || res.status === 502 || res.status === 503) {
                renderBackoffUntil = Date.now() + 60 * 1000;
                if (!renderBackoffLogged) {
                    renderBackoffLogged = true;
                    log(`⚠️ Relais Web indisponible (HTTP ${res.status}, ex: quota Render 5 Go) → pause 60s. Le serveur web local du bot (WEB_PORT) reste actif !`);
                }
            }
            // Si le relais a redémarré ou perdu son état, force un resync complet au prochain cycle
            if (res.status >= 400) {
                lastCommandsHash = null;
                lastCatalogHash = null;
                lastGuildSyncState.clear();
            }
            return false;
        }
        renderBackoffUntil = 0;
        renderBackoffLogged = false;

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

        // Si des modifications Web viennent d'être appliquées ou que le relais redemande une synchro complète
        if (data.needsFullSync) {
            lastCommandsHash = null;
            lastCatalogHash = null;
            lastGuildSyncState.clear();
            isPublishingRender = false;
            return await pushToRender(client, true);
        }
        if (appliedAny) {
            isPublishingRender = false;
            const pushed = await pushToRender(client, false);
            // Push de confirmation rapide (+1.2s) pour capturer les titres/pochettes résolus en asynchrone (musique)
            if (commands.some(c => String(c.payload?.action || '').startsWith('music_'))) {
                setTimeout(() => { pushToRender(client, false).catch(() => {}); }, 1200).unref();
            }
            return pushed;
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

function triggerFastSync(delayMs = 150) {
    if (!activeClientRef) return;
    if (fastSyncTimer) clearTimeout(fastSyncTimer);
    fastSyncTimer = setTimeout(() => {
        fastSyncTimer = null;
        if (activeClientRef) pushToRender(activeClientRef, false).catch(() => {});
    }, delayMs);
    if (typeof fastSyncTimer.unref === 'function') fastSyncTimer.unref();
}

function startLiveStatsPublisher(client) {
    activeClientRef = client;
    const renderUrl = getRenderSyncUrl();
    if (renderUrl) {
        pushToRender(client).then(ok => {
            if (ok) log(`✅ Synchro bidirectionnelle ultra-rapide (${RENDER_INTERVAL_MS}ms) active avec ${renderUrl}`);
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
    triggerFastSync,
    startLiveStatsPublisher
};
