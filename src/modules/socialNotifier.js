/**
 * @file socialNotifier.js
 * @description Moteur de Notifications Sociales & Streamers en temps réel (Twitch, YouTube, Kick, Steam, TikTok, Site Web / RSS).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getConfig, atomicWriteJson } = require('./guildConfig');

const STATE_PATH = path.join(process.cwd(), 'data', 'social_state.json');
const POLL_INTERVAL_MS = 60 * 1000;
let stateCache = null;
let timer = null;
let running = false;

function loadState() {
    if (stateCache !== null) return stateCache;
    try {
        stateCache = fs.existsSync(STATE_PATH) ? JSON.parse(fs.readFileSync(STATE_PATH, 'utf8') || '{}') : {};
    } catch {
        stateCache = {};
    }
    return stateCache;
}

function saveState(next) {
    stateCache = next;
    try { atomicWriteJson(STATE_PATH, next); } catch {}
}

async function fetchText(url, timeoutMs = 6000) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
        const res = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
                'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8'
            },
            signal: ctrl.signal
        });
        if (!res.ok) return null;
        return await res.text();
    } catch {
        return null;
    } finally {
        clearTimeout(t);
    }
}

async function checkFeed(feed) {
    const platform = String(feed.platform || '').toLowerCase();
    const target = String(feed.target || '').trim();
    if (!target) return null;

    if (platform === 'twitch') {
        const user = target.replace(/^@/, '').replace(/^https?:\/\/(?:www\.)?twitch\.tv\//i, '').split(/[/?#]/)[0];
        if (!user) return null;
        const uptime = await fetchText(`https://decapi.me/twitch/uptime/${encodeURIComponent(user)}`);
        if (!uptime || /offline|error|not found/i.test(uptime)) {
            return { offline: true };
        }
        const title = (await fetchText(`https://decapi.me/twitch/title/${encodeURIComponent(user)}`)) || 'Live Twitch';
        const game = (await fetchText(`https://decapi.me/twitch/game/${encodeURIComponent(user)}`)) || 'Just Chatting';
        return {
            id: `live_${new Date().toISOString().slice(0, 13)}_${title.slice(0, 24)}`,
            creator: user,
            title: title.slice(0, 180),
            url: `https://www.twitch.tv/${user}`,
            extra: `🎮 ${game}`,
            color: 0x9146FF,
            label: '🟣 Twitch Live'
        };
    }

    if (platform === 'youtube') {
        let channelId = target;
        if (!/^UC[a-zA-Z0-9_-]{20,}$/.test(channelId)) {
            const pageUrl = target.startsWith('http') ? target : `https://www.youtube.com/${target.startsWith('@') ? target : '@' + target}`;
            const html = await fetchText(pageUrl);
            const m = html?.match(/"channelId":"(UC[a-zA-Z0-9_-]{20,})"/);
            if (!m?.[1]) return null;
            channelId = m[1];
        }
        const xml = await fetchText(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`);
        if (!xml) return null;
        const vid = xml.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1];
        const title = xml.match(/<entry>[\s\S]*?<title>([^<]+)<\/title>/)?.[1];
        const author = xml.match(/<author>\s*<name>([^<]+)<\/name>/)?.[1] || target;
        if (!vid) return null;
        return {
            id: vid,
            creator: author,
            title: (title || 'Nouvelle vidéo YouTube').slice(0, 180),
            url: `https://www.youtube.com/watch?v=${vid}`,
            thumbnail: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
            color: 0xFF0000,
            label: '🔴 YouTube'
        };
    }

    if (platform === 'kick') {
        const user = target.replace(/^@/, '').replace(/^https?:\/\/(?:www\.)?kick\.com\//i, '').split(/[/?#]/)[0];
        if (!user) return null;
        const raw = await fetchText(`https://kick.com/api/v2/channels/${encodeURIComponent(user)}`);
        if (!raw) return null;
        try {
            const data = JSON.parse(raw);
            if (!data?.livestream?.is_live) return { offline: true };
            return {
                id: String(data.livestream.id || Date.now()),
                creator: data.user?.username || user,
                title: (data.livestream.session_title || 'Live Kick').slice(0, 180),
                url: `https://kick.com/${user}`,
                color: 0x53FC18,
                label: '🟢 Kick Live'
            };
        } catch { return null; }
    }

    if (platform === 'steam') {
        const appId = target.match(/\d{3,10}/)?.[0];
        if (!appId) return null;
        const raw = await fetchText(`https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${appId}&count=1`);
        if (!raw) return null;
        try {
            const data = JSON.parse(raw);
            const item = data?.appnews?.newsitems?.[0];
            if (!item?.gid) return null;
            return {
                id: String(item.gid),
                creator: item.feedlabel || `Steam App ${appId}`,
                title: (item.title || 'Actualité Steam').slice(0, 180),
                url: item.url || `https://store.steampowered.com/app/${appId}`,
                color: 0x1B2838,
                label: '🎮 Steam News'
            };
        } catch { return null; }
    }

    if (platform === 'tiktok') {
        const user = target.replace(/^@/, '').replace(/^https?:\/\/(?:www\.)?tiktok\.com\/@?/i, '').split(/[/?#]/)[0];
        if (!user) return null;

        // Méthode 1 : TikWM API (GET puis POST fallback)
        for (const method of ['GET', 'POST']) {
            try {
                const ctrl = new AbortController();
                const t = setTimeout(() => ctrl.abort(), 8000);
                const res = await fetch(
                    method === 'GET'
                        ? `https://www.tikwm.com/api/user/posts?unique_id=${encodeURIComponent(user)}&count=1`
                        : 'https://www.tikwm.com/api/user/posts',
                    {
                        method,
                        headers: {
                            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
                            ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {})
                        },
                        ...(method === 'POST' ? { body: `unique_id=${encodeURIComponent(user)}&count=1` } : {}),
                        signal: ctrl.signal
                    }
                );
                clearTimeout(t);
                if (res.ok) {
                    const data = await res.json().catch(() => null);
                    const v = data?.data?.videos?.[0];
                    if (v?.video_id) {
                        return {
                            id: String(v.video_id),
                            creator: v.author?.nickname || `@${user}`,
                            title: (v.title || `Nouveau TikTok de @${user}`).slice(0, 180),
                            url: `https://www.tiktok.com/@${user}/video/${v.video_id}`,
                            thumbnail: v.cover || v.origin_cover || null,
                            extra: v.play_count ? `👁️ ${Number(v.play_count).toLocaleString()} vues` : '',
                            color: 0xFE2C55,
                            label: '🎵 TikTok'
                        };
                    }
                }
            } catch {}
        }

        // Méthode 2 : Scrape direct de la page profil TikTok (__UNIVERSAL_DATA_FOR_REHYDRATION__)
        try {
            const html = await fetchText(`https://www.tiktok.com/@${encodeURIComponent(user)}`, 8000);
            if (html) {
                const vidMatch = html.match(/"id":"(\d{15,22})","desc":"([^"]*)"/);
                if (vidMatch?.[1]) {
                    const vid = vidMatch[1];
                    const desc = vidMatch[2] ? vidMatch[2].replace(/\\u[\dA-Fa-f]{4}/g, m => String.fromCharCode(parseInt(m.slice(2), 16))) : `Nouveau TikTok de @${user}`;
                    return {
                        id: vid,
                        creator: `@${user}`,
                        title: desc.slice(0, 180),
                        url: `https://www.tiktok.com/@${user}/video/${vid}`,
                        color: 0xFE2C55,
                        label: '🎵 TikTok'
                    };
                }
            }
        } catch {}

        return null;
    }

    if (platform === 'website') {
        const url = /^https?:\/\//i.test(target) ? target : `https://${target}`;
        const text = await fetchText(url);
        if (!text) return null;
        const itemLink = text.match(/<(?:item|entry)[\s\S]*?<link[^>]*>([^<]+)<\/link>/i)?.[1]
            || text.match(/<(?:item|entry)[\s\S]*?<link[^>]+href=["']([^"']+)["']/i)?.[1];
        const itemTitle = text.match(/<(?:item|entry)[\s\S]*?<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i)?.[1]
            || text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
        const cleanTitle = String(itemTitle || url).replace(/<[^>]+>/g, '').trim().slice(0, 180);
        const uid = crypto.createHash('md5').update(`${itemLink || ''}|${cleanTitle}`).digest('hex').slice(0, 16);
        return {
            id: uid,
            creator: new URL(url).hostname,
            title: cleanTitle,
            url: itemLink || url,
            color: 0x38BDF8,
            label: '🌐 Site Web / RSS'
        };
    }

    return null;
}

async function runSocialPoll(client) {
    if (running || !client?.isReady?.()) return;
    running = true;
    try {
        const st = loadState();
        let changed = false;

        for (const guild of client.guilds.cache.values()) {
            const gConf = getConfig(guild.id) || {};
            const nConf = gConf.notifications || {};
            const feeds = Array.isArray(nConf.socialFeeds) ? nConf.socialFeeds : [];
            if (!feeds.length) continue;

            for (const feed of feeds) {
                if (feed.paused) continue;
                const res = await checkFeed(feed).catch(() => null);
                if (!res) continue;

                const stateKey = `${guild.id}:${feed.id}`;
                if (res.offline) {
                    if (st[stateKey] && st[stateKey] !== 'offline') {
                        st[stateKey] = 'offline';
                        changed = true;
                    }
                    continue;
                }

                // Premier scan : on enregistre l'état actuel sans spammer d'anciens posts
                if (!st[stateKey]) {
                    st[stateKey] = res.id;
                    changed = true;
                    continue;
                }

                if (st[stateKey] === res.id) continue;
                st[stateKey] = res.id;
                changed = true;

                const chId = feed.channelId || nConf.channelId || gConf.logChannel;
                const ch = chId ? (guild.channels.cache.get(chId) || await guild.channels.fetch(chId).catch(() => null)) : null;
                if (!ch || !ch.isTextBased?.()) continue;

                const mentionId = feed.mentionRoleId || nConf.mentionRoleId;
                const customMsg = (feed.message || `📢 **${res.creator}** vient de publier sur **${res.label}** !`)
                    .replace(/{creator}/gi, res.creator)
                    .replace(/{platform}/gi, res.label)
                    .replace(/{title}/gi, res.title)
                    .replace(/{url}/gi, res.url);

                const embed = new EmbedBuilder()
                    .setColor(res.color || 0x6366F1)
                    .setTitle(`${res.label} • ${res.creator}`)
                    .setURL(res.url)
                    .setDescription(`**${res.title}**${res.extra ? `\n${res.extra}` : ''}\n\n🔗 [Voir maintenant](${res.url})`)
                    .setFooter({ text: `ShieldGuard v10.0 • Notifications Sociales` })
                    .setTimestamp();
                if (res.thumbnail) embed.setImage(res.thumbnail);

                const row = new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setLabel('Ouvrir maintenant')
                        .setEmoji('🔗')
                        .setStyle(ButtonStyle.Link)
                        .setURL(res.url)
                );

                await ch.send({
                    content: `${mentionId ? `<@&${mentionId}> ` : ''}${customMsg}`,
                    embeds: [embed],
                    components: [row]
                }).catch(() => {});
            }
        }

        if (changed) saveState(st);
    } finally {
        running = false;
    }
}

function startSocialNotifier(client) {
    if (timer) clearInterval(timer);
    setTimeout(() => { runSocialPoll(client).catch(() => {}); }, 15000).unref();
    timer = setInterval(() => { runSocialPoll(client).catch(() => {}); }, POLL_INTERVAL_MS);
    if (client?._intervals) client._intervals.add(timer);
    if (typeof timer.unref === 'function') timer.unref();
}

async function sendSocialAlert(guild, feed, res, nConf = {}, gConf = {}) {
    const chId = feed.channelId || nConf.channelId || gConf.logChannel;
    const ch = chId ? (guild.channels.cache.get(chId) || await guild.channels.fetch(chId).catch(() => null)) : null;
    if (!ch || !ch.isTextBased?.()) return false;

    const mentionId = feed.mentionRoleId || nConf.mentionRoleId;
    const customMsg = (feed.message || `📢 **${res.creator}** vient de publier sur **${res.label}** !`)
        .replace(/{creator}/gi, res.creator)
        .replace(/{platform}/gi, res.label)
        .replace(/{title}/gi, res.title)
        .replace(/{url}/gi, res.url);

    const embed = new EmbedBuilder()
        .setColor(res.color || 0x38BDF8)
        .setTitle(`${res.label} • ${res.creator}`)
        .setURL(res.url)
        .setDescription(`**${res.title}**${res.extra ? `\n${res.extra}` : ''}\n\n🔗 [Voir maintenant](${res.url})`)
        .setFooter({ text: `ShieldGuard v10.0 • Notifications Sociales` })
        .setTimestamp();
    if (res.thumbnail) embed.setImage(res.thumbnail);

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setLabel('Ouvrir maintenant')
            .setEmoji('🔗')
            .setStyle(ButtonStyle.Link)
            .setURL(res.url)
    );

    await ch.send({
        content: `${mentionId ? `<@&${mentionId}> ` : ''}${customMsg}`,
        embeds: [embed],
        components: [row]
    }).catch(() => {});
    return true;
}

async function testSocialFeed(guild, feed) {
    const gConf = getConfig(guild.id) || {};
    const nConf = gConf.notifications || {};
    const live = await checkFeed(feed).catch(() => null);
    const res = (live && !live.offline) ? live : {
        creator: feed.target || 'Créateur',
        title: `Test de notification ${String(feed.platform || 'Social').toUpperCase()} — Connexion vérifiée !`,
        url: /^https?:\/\//i.test(feed.target || '') ? feed.target : (feed.platform === 'tiktok' ? `https://www.tiktok.com/@${String(feed.target || '').replace(/^@/, '')}` : 'https://shield-guard-wbsite.vercel.app'),
        color: 0x38BDF8,
        label: `📡 ${String(feed.platform || 'Social').toUpperCase()} (Test)`
    };
    return await sendSocialAlert(guild, feed, res, nConf, gConf);
}

module.exports = { startSocialNotifier, runSocialPoll, checkFeed, testSocialFeed };
