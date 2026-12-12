/**
 * @file musicManager.js
 * @description Moteur Musique & Radio 24/7 pour ShieldGuard (@discordjs/voice) avec 6 playlists automatiques, file d'attente et synchro Web Dashboard.
 */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { Readable, PassThrough } = require('stream');
const { atomicWriteJson } = require('./guildConfig');
const MUSIC_247_PATH = path.join(process.cwd(), 'data', 'music_247.json');

function load247Store() {
    try {
        if (!fs.existsSync(MUSIC_247_PATH)) return {};
        return JSON.parse(fs.readFileSync(MUSIC_247_PATH, 'utf8') || '{}');
    } catch { return {}; }
}

function save247Entry(guildId, entry) {
    const store = load247Store();
    if (!entry) delete store[guildId];
    else store[guildId] = { ...(store[guildId] || {}), ...entry, updatedAt: Date.now() };
    atomicWriteJson(MUSIC_247_PATH, store);
}
let ffmpegBin = 'ffmpeg';
try {
    const ff = require('ffmpeg-static');
    if (ff) {
        ffmpegBin = ff;
        if (!process.env.FFMPEG_PATH) process.env.FFMPEG_PATH = ff;
    }
} catch { }

const {
    joinVoiceChannel,
    createAudioPlayer,
    createAudioResource,
    AudioPlayerStatus,
    VoiceConnectionStatus,
    StreamType,
    entersState,
    generateDependencyReport,
    NoSubscriberBehavior
} = require('@discordjs/voice');

try {
    const sodium = require('libsodium-wrappers');
    if (sodium?.ready) sodium.ready.catch(() => { });
} catch { }

let depReportLogged = false;

const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { AUTO_PLAYLISTS } = require('./musicPlaylists');
const CUSTOM_PLAYLISTS_PATH = path.join(process.cwd(), 'data', 'custom_playlists.json');
let customPlaylistsCache = null;

function loadCustomPlaylistsStore() {
    if (customPlaylistsCache !== null) return customPlaylistsCache;
    try {
        if (!fs.existsSync(CUSTOM_PLAYLISTS_PATH)) {
            atomicWriteJson(CUSTOM_PLAYLISTS_PATH, {});
            customPlaylistsCache = {};
            return customPlaylistsCache;
        }
        customPlaylistsCache = JSON.parse(fs.readFileSync(CUSTOM_PLAYLISTS_PATH, 'utf8') || '{}');
        return customPlaylistsCache;
    } catch {
        customPlaylistsCache = {};
        return customPlaylistsCache;
    }
}

function saveCustomPlaylistsStore(data) {
    customPlaylistsCache = data;
    try { atomicWriteJson(CUSTOM_PLAYLISTS_PATH, data); } catch {}
}

function getCustomPlaylists(guildId) {
    const all = loadCustomPlaylistsStore();
    return Array.isArray(all[guildId]) ? all[guildId] : [];
}

function createCustomPlaylist(guildId, { name, emoji = '🎵', genre = 'Custom', tracks = [], createdBy = 'Admin' } = {}) {
    const all = loadCustomPlaylistsStore();
    const list = Array.isArray(all[guildId]) ? [...all[guildId]] : [];
    if (list.length >= 25) return { ok: false, error: 'Maximum 25 playlists custom par serveur.' };
    const cleanName = String(name || 'Ma Playlist').trim().slice(0, 48);
    if (!cleanName) return { ok: false, error: 'Nom requis.' };
    const cleanTracks = (Array.isArray(tracks) ? tracks : [])
        .map(t => String(t || '').trim().slice(0, 220))
        .filter(Boolean)
        .slice(0, 30);
    const pl = {
        id: `cpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        emoji: String(emoji || '🎵').trim().slice(0, 6) || '🎵',
        genre: String(genre || 'Custom').trim().slice(0, 32) || 'Custom',
        tracks: cleanTracks,
        createdBy: String(createdBy || 'Admin').slice(0, 32),
        createdAt: Date.now()
    };
    list.push(pl);
    all[guildId] = list;
    saveCustomPlaylistsStore(all);
    return { ok: true, playlist: pl, list };
}

function addTrackToCustomPlaylist(guildId, playlistId, trackQuery) {
    const all = loadCustomPlaylistsStore();
    const list = Array.isArray(all[guildId]) ? [...all[guildId]] : [];
    const pl = list.find(p => p.id === playlistId);
    if (!pl) return { ok: false, error: 'Playlist introuvable.' };
    const clean = String(trackQuery || '').trim().slice(0, 220);
    if (!clean) return { ok: false, error: 'Titre ou lien vide.' };
    if (!Array.isArray(pl.tracks)) pl.tracks = [];
    if (pl.tracks.length >= 30) return { ok: false, error: 'Maximum 30 titres par playlist.' };
    pl.tracks.push(clean);
    all[guildId] = list;
    saveCustomPlaylistsStore(all);
    return { ok: true, playlist: pl };
}

function removeTrackFromCustomPlaylist(guildId, playlistId, index) {
    const all = loadCustomPlaylistsStore();
    const list = Array.isArray(all[guildId]) ? [...all[guildId]] : [];
    const pl = list.find(p => p.id === playlistId);
    if (!pl || !Array.isArray(pl.tracks)) return { ok: false, error: 'Playlist introuvable.' };
    const idx = Number(index);
    if (idx >= 0 && idx < pl.tracks.length) {
        pl.tracks.splice(idx, 1);
        all[guildId] = list;
        saveCustomPlaylistsStore(all);
    }
    return { ok: true, playlist: pl };
}

function deleteCustomPlaylist(guildId, playlistId) {
    const all = loadCustomPlaylistsStore();
    const list = Array.isArray(all[guildId]) ? all[guildId].filter(p => p.id !== playlistId) : [];
    all[guildId] = list;
    saveCustomPlaylistsStore(all);
    return { ok: true, list };
}

const sessions = new Map(); // guildId -> { connection, player, channelId, channelName, mode247, loop, paused, current, queue }

function getOrCreateSession(guildId) {
    if (!sessions.has(guildId)) {
        const player = createAudioPlayer({
            behaviors: { noSubscriber: NoSubscriberBehavior.Play }
        });
        const state = {
            guildId,
            guild: null,
            connection: null,
            player,
            channelId: null,
            channelName: null,
            mode247: true,
            loop: false,
            queueLoop: false,
            loopMode: 'off', // 'off' | 'queue' | 'track'
            audioFilter: 'normal', // 'normal' | 'bassboost' | '8d' | 'nightcore' | 'vaporwave'
            paused: false,
            pausedAt: null,
            pausedTotalMs: 0,
            volume: 80,
            resource: null,
            current: null,
            activePlaylistId: null,
            playToken: 0,
            switching: false,
            manualSkip: false,
            trackRetryCount: 0,
            seekOffsetSec: 0,
            fastFails: 0,
            streamAbort: null,
            queue: []
        };
        player.on('stateChange', (oldS, newS) => {
            console.log(`[MUSIC] Player (${guildId}): ${oldS.status} -> ${newS.status}`);
        });
        player.on(AudioPlayerStatus.Idle, () => {
            // Ignore les événements Idle provoqués par un changement de playlist ou un stop volontaire
            if (state.switching) return;
            const wasManualSkip = Boolean(state.manualSkip);
            state.manualSkip = false;
            const elapsedMs = Math.max(0, Date.now() - (state.lastPlayAt || 0) - (state.pausedTotalMs || 0));
            const playedSec = Math.floor(elapsedMs / 1000) + (state.seekOffsetSec || 0);
            const expectedDur = Number(state.current?.durationSec || 0);
            const isRadio = /Radio/i.test(state.current?.source || '');

            // Protection Anti-Coupure Prématurée : si une vraie chanson (>= 90s) coupe avant 75% sans skip manuel, on la reprend automatiquement !
            if (!wasManualSkip && !isRadio && state.current && expectedDur >= 90 && playedSec >= 8 && playedSec < Math.floor(expectedDur * 0.75) && (state.trackRetryCount || 0) < 1) {
                state.trackRetryCount = (state.trackRetryCount || 0) + 1;
                const resumeFrom = Math.max(0, playedSec - 2);
                const retryTrack = { ...state.current, _forceAlternativeEngine: false, _resumeAtSec: resumeFrom };
                const tok = state.playToken;
                console.warn(`[MUSIC] ⚠️ Coupure prématurée détectée (${guildId}) sur "${retryTrack.title}" à ${playedSec}s/${expectedDur}s → Reprise automatique à ${resumeFrom}s !`);
                setTimeout(() => {
                    if (state.switching || tok !== state.playToken) return;
                    playTrackInternal(state, retryTrack, tok).then(() => {
                        if (state.guild) syncVoicePanel(state.guild).catch(() => { });
                    }).catch(() => { });
                }, 400);
                return;
            }

            const playedMs = Date.now() - (state.lastPlayAt || 0);
            if (!wasManualSkip && playedMs < 4000) {
                state.fastFails = (state.fastFails || 0) + 1;
                if (state.fastFails >= 5) {
                    console.warn(`[MUSIC] Arrêt anti-boucle (${guildId}) après 5 échecs rapides consécutifs.`);
                    state.current = null;
                    state.paused = false;
                    if (state.guild) syncVoicePanel(state.guild).catch(() => { });
                    return;
                }
            } else {
                state.fastFails = 0;
            }

            // Mode boucle titre unique
            if (!wasManualSkip && state.loop && state.current) {
                if (Date.now() - (state.lastPlayAt || 0) < 3000) return;
                const sameTrack = { ...state.current };
                delete sameTrack._resumeAtSec;
                playTrackInternal(state, sameTrack, state.playToken).catch(() => { });
                return;
            }

            if (state.queue.length > 0) {
                const prev = state.current;
                if (state.queueLoop && prev && (playedMs >= 4000 || wasManualSkip)) {
                    const recycled = { ...prev };
                    delete recycled._resumeAtSec;
                    delete recycled._forceAlternativeEngine;
                    state.queue.push(recycled);
                }
                const next = state.queue.shift();
                const tok = state.playToken;
                const delay = (!wasManualSkip && playedMs < 4000) ? 700 : 150;
                setTimeout(() => {
                    if (state.switching || tok !== state.playToken) return;
                    playTrackInternal(state, next, tok).then(() => {
                        if (state.guild) syncVoicePanel(state.guild).catch(() => { });
                    }).catch(() => { });
                }, delay);
                return;
            }

            // Auto-DJ IA (Premium / VIP) : enchaîne automatiquement un vrai hit si la file est vide
            try {
                const { getConfig } = require('./guildConfig');
                const subMgr = require('./subscriptionManager');
                const gConf = getConfig(guildId) || {};
                const curatedLists = Object.values(AUTO_PLAYLISTS).filter(p => p.kind === 'music' && Array.isArray(p.tracks) && p.tracks.length > 0);
                if (gConf.autoDjEnabled && subMgr.hasFeature(guildId, 'audio_dsp') && curatedLists.length && state.connection) {
                    const allHits = curatedLists.flatMap(p => p.tracks || []);
                    const pick = allHits[Math.floor(Math.random() * allHits.length)];
                    if (pick) {
                        const djTrack = {
                            id: `autodj_${Date.now()}`,
                            title: pick,
                            source: 'Auto-DJ IA • YouTube HD',
                            lazyQuery: pick,
                            requestedBy: '🎧 Auto-DJ IA',
                            addedAt: Date.now()
                        };
                        const tok = state.playToken;
                        setTimeout(() => {
                            if (state.switching || tok !== state.playToken) return;
                            playTrackInternal(state, djTrack, tok).then(() => {
                                if (state.guild) syncVoicePanel(state.guild).catch(() => {});
                            }).catch(() => {});
                        }, 500);
                        return;
                    }
                }
            } catch {}
            state.current = null;
            state.activePlaylistId = null;
            state.paused = false;
            if (state.guild) syncVoicePanel(state.guild).catch(() => { });
            // En mode 24/7, le bot reste connecté dans le salon vocal !
            if (!state.mode247 && state.connection) {
                try { state.connection.destroy(); } catch { }
                state.connection = null;
                state.channelId = null;
                state.channelName = null;
            }
        });
        player.on('error', (err) => {
            console.error(`[MUSIC] Player error (${guildId}):`, err.message);
            if (state.switching) return;
            if (state.queue.length > 0) {
                const next = state.queue.shift();
                playTrackInternal(state, next, state.playToken).then(() => {
                    if (state.guild) syncVoicePanel(state.guild).catch(() => { });
                }).catch(() => { });
            } else {
                state.current = null;
                if (state.guild) syncVoicePanel(state.guild).catch(() => { });
            }
        });
        sessions.set(guildId, state);
    }
    return sessions.get(guildId);
}

async function joinChannel(guild, voiceChannel, mode247 = true) {
    if (!guild || !voiceChannel) throw new Error('Salon vocal introuvable.');
    if (!depReportLogged) {
        depReportLogged = true;
        console.log('[MUSIC] Voice Dependencies:\n' + generateDependencyReport());
    }
    const state = getOrCreateSession(guild.id);
    state.guild = guild;
    state.mode247 = Boolean(mode247);

    if (state.connection && state.channelId === voiceChannel.id) {
        return getState(guild.id);
    }

    if (state.connection) {
        try { state.connection.destroy(); } catch { }
    }

    const connection = joinVoiceChannel({
        channelId: voiceChannel.id,
        guildId: guild.id,
        adapterCreator: guild.voiceAdapterCreator,
        selfDeaf: true,
        selfMute: false
    });

    connection.on('stateChange', (oldS, newS) => {
        console.log(`[MUSIC] Conn (${guild.id}): ${oldS.status} -> ${newS.status}`);
    });
    connection.on(VoiceConnectionStatus.Disconnected, async () => {
        try {
            await Promise.race([
                entersState(connection, VoiceConnectionStatus.Signalling, 5000),
                entersState(connection, VoiceConnectionStatus.Connecting, 5000)
            ]);
        } catch {
            if (state.mode247) {
                try { connection.rejoin(); } catch { }
            } else {
                try { connection.destroy(); } catch { }
                state.connection = null;
                state.channelId = null;
                state.channelName = null;
            }
        }
    });

    connection.subscribe(state.player);
    try {
        await entersState(connection, VoiceConnectionStatus.Ready, 10_000);
    } catch { }
    // Dé-mute automatiquement le bot (si mute serveur ou salon Stage)
    try {
        const meVoice = guild.members?.me?.voice;
        if (meVoice?.serverMute) await meVoice.setMute(false).catch(() => { });
        if (meVoice?.suppress) await meVoice.setSuppressed(false).catch(() => { });
    } catch { }
    state.connection = connection;
    state.channelId = voiceChannel.id;
    state.channelName = voiceChannel.name;
    if (state.mode247) {
        save247Entry(guild.id, { channelId: voiceChannel.id, mode247: true, volume: state.volume ?? 80 });
    }
    syncVoicePanel(guild).catch(() => {});
    return getState(guild.id);
}

async function fetchIcyNowPlaying(streamUrl) {
    try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 3500);
        const res = await fetch(streamUrl, {
            headers: { 'Icy-MetaData': '1', 'User-Agent': 'ShieldGuard-Music/6.0' },
            signal: ctrl.signal
        });
        const metaint = Number(res.headers.get('icy-metaint') || 0);
        if (!metaint || !res.body) { clearTimeout(timer); ctrl.abort(); return null; }
        const reader = res.body.getReader();
        let buf = Buffer.alloc(0);
        while (buf.length < metaint + 512) {
            const { value, done } = await reader.read();
            if (done || !value) break;
            buf = Buffer.concat([buf, Buffer.from(value)]);
        }
        clearTimeout(timer);
        ctrl.abort();
        if (buf.length <= metaint) return null;
        const metaLen = buf[metaint] * 16;
        if (!metaLen || buf.length < metaint + 1 + metaLen) return null;
        const metaStr = buf.subarray(metaint + 1, metaint + 1 + metaLen).toString('utf8');
        const m = metaStr.match(/StreamTitle='([^']+)'/i);
        return m ? m[1].trim().slice(0, 120) : null;
    } catch { return null; }
}

const YTDLP_TMP_DIR = path.join(process.cwd(), 'data', 'tmp');
function purgeYtDlpTmp() {
    try {
        if (fs.existsSync(YTDLP_TMP_DIR)) {
            fs.rmSync(YTDLP_TMP_DIR, { recursive: true, force: true });
        }
    } catch { }
}
// Nettoie les anciens dossiers PyInstaller _MEI* au démarrage pour garder le disque Pterodactyl 100% propre
purgeYtDlpTmp();

let _ytBlockedUntil = 0;
let _ytCookiesMtime = 0;

function getYoutubeCookiesPath() {
    const candidates = [
        path.join(process.cwd(), 'cookies.txt'),
        path.join(process.cwd(), 'youtube_cookies.txt'),
        path.join(process.cwd(), 'www.youtube.com_cookies.txt'),
        path.join(process.cwd(), 'data', 'youtube_cookies.txt'),
        path.join(process.cwd(), 'data', 'cookies.txt'),
        path.join(process.cwd(), 'data', 'www.youtube.com_cookies.txt')
    ];
    let best = null;
    let bestMtime = 0;
    for (const p of candidates) {
        try {
            if (fs.existsSync(p)) {
                const st = fs.statSync(p);
                if (st.size > 50 && st.mtimeMs >= bestMtime) {
                    best = p;
                    bestMtime = st.mtimeMs;
                }
            }
        } catch { }
    }
    return best || path.join(process.cwd(), 'data', 'youtube_cookies.txt');
}

function isYoutubeAllowed() {
    try {
        const p = getYoutubeCookiesPath();
        if (fs.existsSync(p)) {
            const mtime = fs.statSync(p).mtimeMs || 0;
            if (mtime && mtime !== _ytCookiesMtime) {
                _ytCookiesMtime = mtime;
                _ytBlockedUntil = 0; // Nouveaux cookies détectés -> réactive YouTube HD immédiatement
            }
        }
    } catch { }
    return Date.now() >= _ytBlockedUntil;
}
let _ytdlpPath = null;
let _ytdlpDownloading = null;
async function ensureYtDlpBinary() {
    if (_ytdlpPath && fs.existsSync(_ytdlpPath)) return _ytdlpPath;
    if (_ytdlpDownloading) return _ytdlpDownloading;

    _ytdlpDownloading = (async () => {
        try {
            const binDir = path.join(process.cwd(), 'data', 'bin');
            if (!fs.existsSync(binDir)) fs.mkdirSync(binDir, { recursive: true });
            const isWin = process.platform === 'win32';
            const fileName = isWin ? 'yt-dlp.exe' : 'yt-dlp';
            const dest = path.join(binDir, fileName);

            if (fs.existsSync(dest)) {
                const st = fs.statSync(dest);
                const ageDays = (Date.now() - st.mtimeMs) / (24 * 60 * 60 * 1000);
                if (st.size > 1_000_000 && ageDays < 3) {
                    if (!isWin) { try { fs.chmodSync(dest, 0o755); } catch { } }
                    _ytdlpPath = dest;
                    return dest;
                }
            }

            let dlUrl = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux';
            if (isWin) dlUrl = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe';
            else if (process.platform === 'linux' && process.arch === 'arm64') dlUrl = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux_aarch64';
            else if (process.platform === 'darwin') dlUrl = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos';

            console.log(`[MUSIC] ⬇️ Téléchargement du moteur yt-dlp officiel (${fileName})...`);
            const res = await fetch(dlUrl);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const buf = Buffer.from(await res.arrayBuffer());
            if (buf.length < 1_000_000) throw new Error('Binaire yt-dlp incomplet');
            fs.writeFileSync(dest, buf);
            if (!isWin) { try { fs.chmodSync(dest, 0o755); } catch { } }
            _ytdlpPath = dest;
            console.log(`[MUSIC] ✅ Moteur yt-dlp prêt (${Math.round(buf.length / 1024 / 1024)} MB) !`);
            return dest;
        } catch (e) {
            console.warn('[MUSIC] Téléchargement yt-dlp échoué:', e.message);
            return null;
        } finally {
            _ytdlpDownloading = null;
        }
    })();
    return _ytdlpDownloading;
}
// Pré-charge le binaire yt-dlp au démarrage en arrière-plan
setTimeout(() => { ensureYtDlpBinary().catch(() => { }); }, 3000).unref();

let _ytdlModCache = undefined;
async function loadYtdlModule() {
    if (_ytdlModCache !== undefined) return _ytdlModCache;
    try {
        // Dynamic ESM import() — 100% compatible Node 18, 20, 22, 26 (ne lance jamais ERR_REQUIRE_ESM)
        const mod = await import('@distube/ytdl-core');
        if (mod?.Ytdl && mod?.chooseFormat) {
            _ytdlModCache = { ytdl: new mod.Ytdl(), chooseFormat: mod.chooseFormat };
            return _ytdlModCache;
        }
    } catch (e) {
        console.warn('[MUSIC] @distube/ytdl-core import indisponible sur ce runtime:', e.message);
    }
    _ytdlModCache = null;
    return null;
}

let _scClientId = null;
let _scClientIdAt = 0;
async function scrapeSoundCloudClientIdDirect() {
    try {
        const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';
        const pageRes = await fetch('https://soundcloud.com/', { headers: { 'User-Agent': ua } });
        if (!pageRes.ok) return null;
        const html = await pageRes.text();
        const scripts = [...html.matchAll(/src="(https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js)"/g)].map(m => m[1]);
        for (const scriptUrl of scripts.reverse().slice(0, 8)) {
            try {
                const jsRes = await fetch(scriptUrl, { headers: { 'User-Agent': ua } });
                if (!jsRes.ok) continue;
                const js = await jsRes.text();
                const m = js.match(/client_id\s*[:=]\s*["']([a-zA-Z0-9]{20,40})["']/);
                if (m?.[1]) return m[1];
            } catch { }
        }
    } catch { }
    return null;
}

async function getSoundCloudClientId() {
    if (_scClientId && (Date.now() - _scClientIdAt) < 45 * 60 * 1000) return _scClientId;
    try {
        if (playDl && typeof playDl.getFreeClientID === 'function') {
            const cid = await playDl.getFreeClientID();
            if (cid) {
                _scClientId = cid;
                _scClientIdAt = Date.now();
                return cid;
            }
        }
    } catch { }
    const directCid = await scrapeSoundCloudClientIdDirect();
    if (directCid) {
        _scClientId = directCid;
        _scClientIdAt = Date.now();
        return directCid;
    }
    return _scClientId;
}

/**
 * Résout une VRAIE chanson COMPLÈTE (3 à 5 min, 160kbps HLS/MP3) via SoundCloud API v2.
 * 100% compatible Node 18 & IP VPS Pterodactyl — ignore STRICTEMENT les extraits SNIP 30s !
 */
async function resolveSoundCloudFullTrack(searchTerm, requestedBy = 'Playlist') {
    const clean = String(searchTerm || '').trim();
    if (!clean) return null;
    try {
        const cid = await getSoundCloudClientId();
        if (!cid) return null;

        const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ');
        const qBase = clean.replace(/\s*[-—–]\s*/g, ' ').replace(/\s+/g, ' ').trim();
        const qAscii = norm(qBase).replace(/\s+/g, ' ').trim();
        const queries = [qBase];
        if (qAscii && qAscii.toLowerCase() !== qBase.toLowerCase()) queries.push(qAscii);

        const itemsMap = new Map();
        for (const q of queries) {
            const res = await fetch(`https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(q)}&client_id=${encodeURIComponent(cid)}&limit=25`);
            if (!res.ok) {
                if (res.status === 401 || res.status === 403) { _scClientId = null; _scClientIdAt = 0; }
                continue;
            }
            const data = await res.json();
            const col = Array.isArray(data?.collection) ? data.collection : [];
            for (const tr of col) {
                if (tr?.id && !itemsMap.has(tr.id)) itemsMap.set(tr.id, tr);
            }
            if (itemsMap.size >= 12) break;
        }
        const items = [...itemsMap.values()];

        // Filtre UNIQUEMENT les chansons COMPLÈTES (>= 75s, JAMAIS de preview SNIP 30s) ayant un flux playable
        const fullCandidates = items.filter(tr => {
            if (!tr || tr.policy === 'SNIP' || tr.monetization_model === 'SUB_HIGH_TIER') return false;
            const dur = Number(tr.duration || 0);
            const fullDur = Number(tr.full_duration || dur);
            if (dur < 75000) return false;
            if (fullDur > 0 && dur < fullDur * 0.85) return false;
            const trans = tr.media?.transcodings || [];
            return trans.some(t => t?.url && (t.format?.protocol === 'progressive' || t.format?.protocol === 'hls'));
        });

        if (!fullCandidates.length) return null;
        const strictNoiseRe = /\b(remix|rmx|r3m1x|remake|rework|funk|phonk|drill|drr11lll|techno|house|hardstyle|club|dj|mix|megamix|mashup|sped\s*up|speed\s*up|slowed|slow|speed|reverb|nightcore|8d|8-d|karaoke|instrumental|edit|bootleg|flip|tribute|parody|type\s*beat|lofi|lo-fi|snippet|demo|pitch|pitched|bass\s*boost|cover|acoustic|piano|reprise|live|concert|unplugged|tiktok|chipmunk|chopped|screwed|hdwav|5\.1|male\s*ver|female\s*ver|version\s*homme|version\s*femme)\b|c\s*&\s*s/i;
        const isLeetspeakSpam = (title) => (String(title || '').normalize('NFKC').match(/[a-zA-Z]\d+[a-zA-Z]/g) || []).length >= 2;
        const userAskedRemix = strictNoiseRe.test(clean.normalize('NFKC'));
        const cleanCandidates = userAskedRemix
            ? fullCandidates
            : fullCandidates.filter(tr => {
                const tNorm = String(tr.title || '').normalize('NFKC');
                return !strictNoiseRe.test(tNorm) && !isLeetspeakSpam(tNorm) && !/\b(remix|dj|beats|prod|covers?|karaoke|nightcore)\b/i.test(String(tr.user?.username || '').normalize('NFKC'));
            });
        if (!cleanCandidates.length) return null;

        const STOP = new Set(['the', 'les', 'des', 'une', 'and', 'feat', 'official', 'audio', 'video', 'clip', 'music', 'de', 'du', 'la', 'le', 'et']);
        const toTokens = (s) => norm(s).split(/\s+/).filter(w => w.length >= 2 && !STOP.has(w));

        const parts = clean.split(/\s*[-—–]\s*/);
        const artistTokens = parts.length >= 2 ? toTokens(parts[0]) : [];
        const titleTokens = parts.length >= 2 ? toTokens(parts.slice(1).join(' ')) : toTokens(clean);

        const scored = cleanCandidates.map(tr => {
            const hayAll = norm(`${tr.title || ''} ${tr.user?.username || ''}`);
            const hayTitle = norm(tr.title || '');
            let score = 0;
            let aHits = 0;
            let tHits = 0;
            if (artistTokens.length > 0) {
                aHits = artistTokens.filter(t => hayAll.includes(t)).length;
                score += aHits * 30;
            }
            if (titleTokens.length > 0) {
                tHits = titleTokens.filter(t => hayTitle.includes(t) || hayAll.includes(t)).length;
                if (tHits < Math.max(1, Math.ceil(titleTokens.length * 0.5))) return { tr, score: -100 };
                score += tHits * 35;
            }
            // Si titre générique (1 seul mot), on exige au moins 1 match artiste pour éviter une mauvaise chanson
            if (artistTokens.length > 0 && aHits === 0) {
                if (titleTokens.length < 2 || tHits < titleTokens.length) return { tr, score: -100 };
                score -= 10;
            }
            const durSec = Math.round((tr.duration || 0) / 1000);
            if (durSec >= 120 && durSec <= 420) score += 20;
            if (tr.user?.verified) score += 15;
            if (tr.media?.transcodings?.some(t => t?.format?.protocol === 'progressive')) score += 10;
            return { tr, score };
        }).filter(x => x.score > 0).sort((a, b) => b.score - a.score);

        const picked = scored[0]?.tr;
        if (!picked) return null;
        const trans = picked.media?.transcodings || [];
        const tc = trans.find(t => t?.url && t.format?.protocol === 'progressive')
            || trans.find(t => t?.url && t.format?.protocol === 'hls');
        if (!tc?.url) return null;

        const mRes = await fetch(`${tc.url}?client_id=${encodeURIComponent(cid)}`);
        if (!mRes.ok) return null;
        const mData = await mRes.json();
        if (!mData?.url) return null;

        const artist = picked.user?.username || '';
        const rawTitle = picked.title || clean;
        const displayTitle = artist && !rawTitle.toLowerCase().includes(artist.toLowerCase())
            ? `${rawTitle} — ${artist}`
            : rawTitle;
        return {
            id: `sc_${picked.id}_${Date.now()}`,
            title: displayTitle.slice(0, 110),
            source: 'SoundCloud HD (Complet)',
            streamUrl: mData.url,
            artwork: picked.artwork_url ? picked.artwork_url.replace('-large.', '-t500x500.') : null,
            durationSec: Math.round((picked.duration || 0) / 1000),
            requestedBy: String(requestedBy || 'Admin').slice(0, 32),
            addedAt: Date.now()
        };
    } catch (e) {
        console.warn('[MUSIC] SoundCloud search error:', e.message);
        return null;
    }
}

const AUDIO_FILTERS = {
    normal: null,
    bassboost: 'bass=g=8,dynaudnorm=f=200',
    studio: 'equalizer=f=60:t=h:w=100:g=4,equalizer=f=1000:t=h:w=200:g=2,equalizer=f=8000:t=h:w=2000:g=3,dynaudnorm=f=180',
    warm: 'bass=g=4,treble=g=-2,dynaudnorm=f=220',
    '8d': 'apulsator=hz=0.125',
    nightcore: 'asetrate=48000*1.2,aresample=48000',
    vaporwave: 'asetrate=48000*0.85,aresample=48000'
};

function buildFfmpegArgs(state, seekSec = 0) {
    const args = [
        '-loglevel', 'error',
        '-analyzeduration', '2000000',
        '-probesize', '2000000',
        '-i', 'pipe:0'
    ];
    if (seekSec > 0) {
        args.push('-ss', String(Math.floor(seekSec)));
    }
    args.push('-vn');
    const af = AUDIO_FILTERS[state?.audioFilter || 'normal'];
    // Décodage 48kHz Stéréo pur sans async=1 (zéro déformation, zéro effet robotique, zéro pitch drift)
    if (af) {
        args.push('-af', af);
    }
    args.push('-f', 's16le', '-ar', '48000', '-ac', '2', 'pipe:1');
    return args;
}

const BAD_VERSION_RE = /\b(sped\s*up|speed\s*up|nightcore|slowed|reverb|8d\s*audio|remix|bootleg|cover|karaoke|instrumental|chipmunk|bass\s*boost|1\s*hour|10\s*hours|looped|tiktok\s*version|pitch|pitched|mashup|live\s+at|concert)\b/i;

function runYtDlpJson(args, timeoutMs = 15000) {
    return new Promise(async (resolve) => {
        const bin = await ensureYtDlpBinary();
        if (!bin) return resolve([]);
        const cookiesFile = getYoutubeCookiesPath();
        const fullArgs = fs.existsSync(cookiesFile) ? ['--cookies', cookiesFile, ...args] : [...args];
        const tmpDir = path.join(process.cwd(), 'data', 'tmp');
        if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
        const proc = spawn(bin, fullArgs, {
            stdio: ['ignore', 'pipe', 'pipe'],
            env: { ...process.env, TMPDIR: tmpDir, TEMP: tmpDir, TMP: tmpDir }
        });
        let out = '';
        proc.stdout.on('data', d => { out += d.toString(); });
        const timer = setTimeout(() => {
            try { proc.kill('SIGKILL'); } catch {}
            resolve([]);
        }, timeoutMs);
        proc.on('close', () => {
            clearTimeout(timer);
            const items = [];
            for (const line of out.split(/\r?\n/)) {
                const t = line.trim();
                if (!t || !t.startsWith('{')) continue;
                try { items.push(JSON.parse(t)); } catch {}
            }
            resolve(items);
        });
        proc.on('error', () => {
            clearTimeout(timer);
            resolve([]);
        });
    });
}

const PIPED_INSTANCES = [
    'https://pipedapi.kavin.rocks',
    'https://pipedapi.adminforge.de',
    'https://api.piped.private.coffee',
    'https://pipedapi.drgns.space'
];

const INVIDIOUS_INSTANCES = [
    'https://inv.nadeko.net',
    'https://invidious.nerdvpn.de',
    'https://yewtu.be',
    'https://inv.perditum.com'
];

const _deadRelayUntil = new Map();

async function resolveInvidiousAudioStream(ytUrl) {
    const m = String(ytUrl || '').match(/(?:v=|youtu\.be\/|shorts\/)([a-zA-Z0-9_-]{11})/);
    const vid = m?.[1];
    if (!vid) return null;
    const now = Date.now();

    const tryPiped = async (base) => {
        if ((_deadRelayUntil.get(base) || 0) > now) throw new Error('dead');
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4000);
        try {
            const res = await fetch(`${base}/streams/${vid}`, {
                headers: { 'User-Agent': 'ShieldGuard-Music/10.0' },
                signal: ctrl.signal
            });
            clearTimeout(timer);
            if (!res.ok) { _deadRelayUntil.set(base, now + 5 * 60 * 1000); throw new Error(`HTTP ${res.status}`); }
            const data = await res.json();
            const streams = Array.isArray(data?.audioStreams) ? data.audioStreams : [];
            const best = streams
                .filter(f => f?.url && !f.videoOnly)
                .sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0))[0];
            if (!best?.url) throw new Error('no audio');
            return {
                streamUrl: best.url,
                durationSec: Number(data.duration || 0),
                title: data.title || null
            };
        } catch (err) {
            clearTimeout(timer);
            if (!/no audio/i.test(err.message)) _deadRelayUntil.set(base, now + 3 * 60 * 1000);
            throw err;
        }
    };

    const tryInvidious = async (base) => {
        if ((_deadRelayUntil.get(base) || 0) > now) throw new Error('dead');
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4000);
        try {
            const res = await fetch(`${base}/api/v1/videos/${vid}?fields=adaptiveFormats,title,lengthSeconds`, {
                headers: { 'User-Agent': 'ShieldGuard-Music/10.0' },
                signal: ctrl.signal
            });
            clearTimeout(timer);
            if (!res.ok) { _deadRelayUntil.set(base, now + 5 * 60 * 1000); throw new Error(`HTTP ${res.status}`); }
            const data = await res.json();
            const formats = Array.isArray(data?.adaptiveFormats) ? data.adaptiveFormats : [];
            const audioFmt = formats
                .filter(f => f?.url && /^audio\//i.test(f.type || ''))
                .sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0))[0];
            if (!audioFmt?.url) throw new Error('no audio');
            return {
                streamUrl: audioFmt.url,
                durationSec: Number(data.lengthSeconds || 0),
                title: data.title || null
            };
        } catch (err) {
            clearTimeout(timer);
            if (!/no audio/i.test(err.message)) _deadRelayUntil.set(base, now + 3 * 60 * 1000);
            throw err;
        }
    };

    const jobs = [
        ...PIPED_INSTANCES.map(b => tryPiped(b)),
        ...INVIDIOUS_INSTANCES.map(b => tryInvidious(b))
    ];
    try {
        return await Promise.any(jobs);
    } catch {
        return null;
    }
}

/**
 * Résout la VRAIE piste officielle YouTube (complète, vitesse normale 1.0x, zéro sped-up / nightcore / remix / short)
 */
async function resolveYouTubeOfficialMeta(searchTerm) {
    const clean = String(searchTerm || '').trim();
    if (!clean) return null;
    const userAskedSpecial = BAD_VERSION_RE.test(clean);
    const items = await runYtDlpJson([
        '--flat-playlist',
        '--dump-json',
        '--no-warnings',
        '--quiet',
        `ytsearch5:${clean} official audio`
    ], 14000);
    if (!items.length) return null;

    const scored = items
        .filter(it => it && (it.id || it.url))
        .map(it => {
            const title = String(it.title || '');
            const channel = String(it.channel || it.uploader || '');
            const dur = Number(it.duration) || 0;
            let score = 0;
            if (!userAskedSpecial && BAD_VERSION_RE.test(title)) score -= 100;
            if (dur > 0 && dur < 50) score -= 80; // évite les Shorts / extraits
            if (dur > 720) score -= 40; // évite les compilations 1h
            if (dur >= 90 && dur <= 480) score += 20;
            if (/-\s*topic$/i.test(channel) || /vevo/i.test(channel)) score += 35;
            if (/official\s*(audio|video|music)/i.test(title)) score += 20;
            if (/lyric/i.test(title)) score += 5;
            return { it, score };
        })
        .sort((a, b) => b.score - a.score);

    const best = scored[0]?.it;
    if (!best) return null;
    const ytId = best.id;
    const ytUrl = best.webpage_url || (ytId ? `https://www.youtube.com/watch?v=${ytId}` : best.url);
    const thumb = best.thumbnail || (Array.isArray(best.thumbnails) && best.thumbnails.length ? best.thumbnails[best.thumbnails.length - 1].url : (ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : null));
    return {
        title: String(best.title || clean).slice(0, 110),
        ytUrl,
        durationSec: Number(best.duration) || 0,
        artwork: thumb
    };
}

/**
 * Extrait les vraies pistes d'une URL Spotify (track, playlist ou album) via la page embed officielle Spotify
 */
async function resolveSpotifyTracksFromUrl(url) {
    try {
        const m = String(url).match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|playlist|album)\/([a-zA-Z0-9]+)/i);
        if (!m) return null;
        const kind = m[1].toLowerCase();
        const id = m[2];
        const embedUrl = `https://open.spotify.com/embed/${kind}/${id}`;
        const res = await fetch(embedUrl, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
        });
        if (!res.ok) return null;
        const html = await res.text();
        const nextMatch = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
        if (!nextMatch) return null;
        const nextData = JSON.parse(nextMatch[1]);
        const entity = nextData?.props?.pageProps?.state?.data?.entity;
        if (!entity) return null;

        if (kind === 'track') {
            const artists = Array.isArray(entity.artists) ? entity.artists.map(a => a.name).filter(Boolean).join(', ') : '';
            const q = artists ? `${artists} - ${entity.name || entity.title}` : (entity.name || entity.title);
            const cover = entity.visualIdentity?.image?.[0]?.url || entity.coverArt?.sources?.[0]?.url || null;
            return {
                kind: 'track',
                name: q,
                tracks: [{ query: q, title: q, durationSec: Math.round((entity.duration || 0) / 1000), artwork: cover }]
            };
        }

        const list = Array.isArray(entity.trackList) ? entity.trackList : [];
        const tracks = list.slice(0, 50).map(tr => {
            const artist = String(tr.subtitle || '').replace(/\u00A0/g, ' ').trim();
            const title = String(tr.title || '').trim();
            const q = artist ? `${artist} - ${title}` : title;
            return {
                query: q,
                title: q,
                durationSec: Math.round((tr.duration || 0) / 1000),
                artwork: null
            };
        }).filter(t => t.title);

        return {
            kind,
            name: entity.name || entity.title || 'Spotify Playlist',
            tracks
        };
    } catch {
        return null;
    }
}

/**
 * Extrait toutes les pistes d'une playlist YouTube complète (jusqu'à 50 titres)
 */
async function resolveYouTubePlaylist(url) {
    const items = await runYtDlpJson([
        '--flat-playlist',
        '--dump-json',
        '--no-warnings',
        '--quiet',
        '--playlist-end', '50',
        url
    ], 18000);
    if (!items.length) return [];
    return items
        .filter(it => it && (it.id || it.url) && it.title && !/^\[(?:Private|Deleted) video\]$/i.test(it.title))
        .map(it => ({
            id: `ytpl_${it.id}_${Date.now()}`,
            title: String(it.title).slice(0, 110),
            source: 'YouTube Playlist HD',
            ytUrl: it.webpage_url || `https://www.youtube.com/watch?v=${it.id}`,
            lazyQuery: it.title,
            durationSec: Number(it.duration) || 0,
            artwork: it.thumbnail || (it.id ? `https://i.ytimg.com/vi/${it.id}/hqdefault.jpg` : null)
        }));
}

function cleanupAudioPipeline(state) {
    if (state.streamAbort) {
        try { state.streamAbort.abort(); } catch { }
        state.streamAbort = null;
    }
    if (state.ytdlpProc) {
        try { state.ytdlpProc.kill('SIGKILL'); } catch { }
        state.ytdlpProc = null;
    }
    if (state.ffmpegProc) {
        try { state.ffmpegProc.kill('SIGKILL'); } catch { }
        state.ffmpegProc = null;
    }
}

/**
 * Diffuse la VRAIE musique officielle complète depuis YouTube via le binaire autonome yt-dlp -> ffmpeg PCM 48kHz Stéréo.
 * Utilise un tampon 512KB + retries infinis sur fragments pour garantir 0 coupure prématurée.
 */
async function spawnYtDlpPcmResource(state, targetUrlOrSearch, expectedToken = null, opts = {}) {
    const bin = await ensureYtDlpBinary();
    if (!bin) throw new Error('yt-dlp indisponible');
    cleanupAudioPipeline(state);

    const { useCookies = true, playerClients = null, seekSec = 0, matchFilter = null, maxDownloads = null } = opts;
    const isSoundCloud = /^scsearch\d*:/i.test(String(targetUrlOrSearch || '')) || /soundcloud\.com/i.test(String(targetUrlOrSearch || ''));
    const ytArgs = [
        ...(maxDownloads ? [] : ['--no-playlist']),
        '--no-warnings',
        '--no-part',
        '--quiet',
        '--geo-bypass',
        '--retries', 'infinite',
        '--fragment-retries', 'infinite',
        '--extractor-retries', '5',
        '--socket-timeout', '15',
        '--buffer-size', '32K',
        ...(!isSoundCloud ? ['--js-runtimes', 'node', '--remote-components', 'ejs:github'] : []),
        '-f', 'bestaudio/best/ba/b',
        '-o', '-',
        targetUrlOrSearch
    ];
    if (matchFilter) {
        ytArgs.unshift('--match-filter', matchFilter);
    }
    if (maxDownloads) {
        ytArgs.unshift('--max-downloads', String(maxDownloads));
    }
    if (playerClients) {
        ytArgs.unshift('--extractor-args', `youtube:player_client=${playerClients}`);
    }
    const ytProxy = (process.env.YTDLP_PROXY || process.env.YOUTUBE_PROXY || '').trim();
    if (ytProxy) {
        ytArgs.unshift('--proxy', ytProxy);
    }
    const cookiesFile = getYoutubeCookiesPath();
    if (useCookies && fs.existsSync(cookiesFile)) {
        ytArgs.unshift('--cookies', cookiesFile);
    }
    // Dossier TMPDIR exécutable dans data/tmp (corrige les conteneurs Pterodactyl où /tmp est monté noexec)
    const tmpDir = path.join(process.cwd(), 'data', 'tmp');
    if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
    const ytdlpProc = spawn(bin, ytArgs, {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, TMPDIR: tmpDir, TEMP: tmpDir, TMP: tmpDir }
    });
    const ffProc = spawn(ffmpegBin, buildFfmpegArgs(state, seekSec), { stdio: ['pipe', 'pipe', 'pipe'] });

    state.ytdlpProc = ytdlpProc;
    state.ffmpegProc = ffProc;

    let ytErr = '';
    ytdlpProc.stderr.on('data', d => { ytErr += d.toString(); });
    ytdlpProc.stdout.on('error', () => { });
    ffProc.stdin.on('error', () => { });
    ffProc.stdout.on('error', () => { });
    ffProc.stderr.on('data', d => {
        const msg = d.toString().trim();
        if (msg && !/Invalid data found|Error opening input/i.test(msg)) {
            console.warn(`[MUSIC-FFMPEG] (${state.guildId}):`, msg.slice(0, 160));
        }
    });

    ytdlpProc.stdout.pipe(ffProc.stdin);

    // Tampon PCM 512KB (~2.7s d'avance) : empêche Discord de couper prématurément lors d'un micro-lag réseau
    const out = new PassThrough({ highWaterMark: 512 * 1024 });
    ffProc.stdout.pipe(out);

    // Attend la première trame audio PCM réelle (max 22s) pour confirmer que YouTube diffuse bien la vraie musique
    await new Promise((resolve, reject) => {
        let settled = false;
        let received = 0;
        const finish = (err) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            ffProc.stdout.off('data', onData);
            ytdlpProc.off('exit', onExit);
            ffProc.off('exit', onExit);
            if (err) {
                cleanupAudioPipeline(state);
                reject(err);
            } else {
                resolve();
            }
        };
        const onData = (chunk) => {
            if (expectedToken !== null && expectedToken !== state.playToken) return finish(new Error('Cancelled'));
            received += chunk.length;
            if (received >= 3840) finish(null);
        };
        const onExit = (code) => {
            if (received < 3840) finish(new Error(ytErr.trim().split('\n')[0] || `yt-dlp exit ${code}`));
        };
        const timer = setTimeout(() => finish(new Error(ytErr.trim().split('\n')[0] || 'yt-dlp timeout (22s)')), 22000);
        ffProc.stdout.on('data', onData);
        ytdlpProc.once('exit', onExit);
        ffProc.once('exit', onExit);
    });

    const resource = createAudioResource(out, {
        inputType: StreamType.Raw,
        inlineVolume: true
    });
    resource.volume?.setVolume((state.volume ?? 80) / 100);
    return resource;
}

/**
 * Décode n'importe quel flux (YouTube, SoundCloud HLS m3u8, MP3, Radio Icecast) en PCM 48kHz Stéréo EXACT (StreamType.Raw).
 * 100% du réseau HTTPS est géré par Node.js fetch() puis pipé dans ffmpeg pipe:0 -> ZERO erreur TLS/HLS sur Pterodactyl, ZERO accélération !
 */
async function spawnPcmResource(state, audioUrl, isLiveRadio = false, expectedToken = null, seekSec = 0) {
    cleanupAudioPipeline(state);
    const ctrl = new AbortController();
    state.streamAbort = ctrl;
    const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';
    const isHls = /\.m3u8(\?|$)/i.test(audioUrl) || /\/playlist(\?|$)/i.test(audioUrl);

    const proc = spawn(ffmpegBin, buildFfmpegArgs(state, isLiveRadio ? 0 : seekSec), { stdio: ['pipe', 'pipe', 'pipe'] });

    proc.stdin.on('error', () => { });
    proc.stdout.on('error', () => { });
    proc.stderr.on('data', d => {
        const msg = d.toString().trim();
        if (msg && !isLiveRadio) console.warn(`[MUSIC-FFMPEG] (${state.guildId}):`, msg.slice(0, 180));
    });
    proc.on('error', err => console.error(`[MUSIC-FFMPEG] spawn err (${state.guildId}):`, err.message));
    state.ffmpegProc = proc;

    if (isHls) {
        const m3u8Res = await fetch(audioUrl, { headers: { 'User-Agent': ua }, signal: ctrl.signal });
        if (!m3u8Res.ok) {
            cleanupAudioPipeline(state);
            throw new Error(`HLS playlist HTTP ${m3u8Res.status}`);
        }
        const m3u8Text = await m3u8Res.text();
        const segUrls = m3u8Text.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
        const initMatch = m3u8Text.match(/#EXT-X-MAP:URI="([^"]+)"/);
        if (initMatch?.[1]) segUrls.unshift(initMatch[1]);
        if (!segUrls.length) {
            cleanupAudioPipeline(state);
            throw new Error('HLS playlist vide');
        }

        // Télécharge tous les segments HLS rapidement en lots de 6 avec 3 essais par segment AVANT expiration des URLs signées SoundCloud
        // puis les pousse dans l'ordre exact vers ffmpeg pipe:0 -> ZERO coupure en milieu de chanson !
        (async () => {
            try {
                const downloaded = new Array(segUrls.length);
                let nextWriteIdx = 0;
                let writing = false;
                const writeReady = async () => {
                    if (writing) return;
                    writing = true;
                    try {
                        while (nextWriteIdx < downloaded.length && downloaded[nextWriteIdx] !== undefined) {
                            if (ctrl.signal.aborted || proc.killed || !proc.stdin.writable) return;
                            const buf = downloaded[nextWriteIdx];
                            downloaded[nextWriteIdx] = null; // libère la RAM dès l'envoi
                            nextWriteIdx++;
                            if (buf && buf.length > 0) {
                                const ok = proc.stdin.write(buf);
                                if (!ok) {
                                    await new Promise(resolve => {
                                        const done = () => { proc.stdin.off('drain', done); proc.stdin.off('close', done); resolve(); };
                                        proc.stdin.once('drain', done);
                                        proc.stdin.once('close', done);
                                    });
                                }
                            }
                        }
                    } finally {
                        writing = false;
                    }
                };

                const fetchSegmentWithRetry = async (segUrl) => {
                    for (let attempt = 0; attempt < 3; attempt++) {
                        if (ctrl.signal.aborted) return Buffer.alloc(0);
                        try {
                            const sRes = await fetch(segUrl, { headers: { 'User-Agent': ua }, signal: ctrl.signal });
                            if (sRes.ok) return Buffer.from(await sRes.arrayBuffer());
                        } catch { }
                        if (attempt < 2) await new Promise(r => setTimeout(r, 250 * (attempt + 1)));
                    }
                    return Buffer.alloc(0);
                };

                const BATCH = 6;
                for (let start = 0; start < segUrls.length; start += BATCH) {
                    if (ctrl.signal.aborted || proc.killed || (expectedToken !== null && expectedToken !== state.playToken)) break;
                    const slice = segUrls.slice(start, start + BATCH);
                    await Promise.all(slice.map(async (segUrl, offset) => {
                        downloaded[start + offset] = await fetchSegmentWithRetry(segUrl);
                    }));
                    writeReady().catch(() => { });
                }
                while (writing) await new Promise(r => setTimeout(r, 50));
                await writeReady();
            } catch { }
            try { if (proc.stdin.writable) proc.stdin.end(); } catch { }
        })();
    } else {
        const res = await fetch(audioUrl, { headers: { 'User-Agent': ua }, signal: ctrl.signal });
        if (!res.ok || !res.body) {
            cleanupAudioPipeline(state);
            throw new Error(`Audio HTTP ${res.status}`);
        }
        const nodeStream = Readable.fromWeb(res.body);
        nodeStream.on('error', () => { });
        nodeStream.pipe(proc.stdin);
    }

    const out = new PassThrough({ highWaterMark: 512 * 1024 });
    proc.stdout.pipe(out);

    const resource = createAudioResource(out, {
        inputType: StreamType.Raw,
        inlineVolume: true
    });
    resource.volume?.setVolume((state.volume ?? 80) / 100);
    return resource;
}

async function resolveDeezerTrack(searchTerm, requestedBy = 'Playlist') {
    const clean = String(searchTerm || '').trim();
    if (!clean) return null;
    const queries = [];
    const parts = clean.split(' - ');
    if (parts.length >= 2) {
        const artist = parts[0].trim();
        const title = parts.slice(1).join(' - ').trim();
        queries.push(`artist:"${artist}" track:"${title}"`);
        queries.push(`${artist} ${title}`);
    } else {
        queries.push(clean);
    }
    const ascii = clean.replace(' - ', ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    if (ascii && !queries.includes(ascii)) queries.push(ascii);

    for (const q of queries) {
        try {
            const res = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=3`);
            if (!res.ok) continue;
            const data = await res.json();
            const tr = (data?.data || []).find(x => x && x.preview);
            if (tr?.preview) {
                return {
                    id: `dz_${tr.id}_${Date.now()}`,
                    title: `${tr.title}${tr.artist?.name ? ` — ${tr.artist.name}` : ''}`.slice(0, 110),
                    source: 'Deezer HD',
                    streamUrl: tr.preview,
                    artwork: tr.album?.cover_medium || tr.artist?.picture_medium || null,
                    requestedBy: String(requestedBy || 'Admin').slice(0, 32),
                    addedAt: Date.now()
                };
            }
        } catch { }
    }
    return null;
}

async function playTrackInternal(state, track, expectedToken = null) {
    if (!track || !state.connection) return;
    if (expectedToken !== null && expectedToken !== state.playToken) return;
    const token = expectedToken ?? state.playToken;

    cleanupAudioPipeline(state);
    const seekSec = Math.max(0, Number(track._resumeAtSec || 0));
    if (!seekSec) state.trackRetryCount = 0;
    state.seekOffsetSec = seekSec;
    state.current = track;
    state.paused = false;
    state.pausedAt = null;
    state.pausedTotalMs = 0;
    state.lastPlayAt = Date.now();

    // Purge les URLs signées expirées (> 5 min, ex: SoundCloud HLS après boucle 24/7) pour toujours re-résoudre un flux frais !
    const isRadioTrack = /Radio/i.test(track.source || '');
    if (!isRadioTrack && track.streamUrl && (track._streamResolvedAt && (Date.now() - track._streamResolvedAt) > 5 * 60 * 1000 || /sndcdn\.com|cf-hls-media|soundcloud/i.test(track.streamUrl) && !track._streamResolvedAt)) {
        track.streamUrl = null;
        if (!track.ytUrl && !track.ytSearch) track.ytSearch = track.lazyQuery || track.title;
    }

    // Résolution paresseuse (pour les playlists YouTube/Spotify & Playlists Custom)
    if (track.lazyQuery && !track.ytUrl && !track.ytSearch && !track.streamUrl) {
        try {
            const resolved = await resolvePlayableTrack(track.lazyQuery, track.requestedBy || 'Playlist');
            if (token !== state.playToken) return;
            track.title = resolved.title || track.title;
            track.source = resolved.source || track.source;
            track.ytUrl = resolved.ytUrl || null;
            track.ytSearch = resolved.ytSearch || null;
            track.streamUrl = resolved.streamUrl || null;
            if (resolved.durationSec) track.durationSec = resolved.durationSec;
            if (resolved.artwork) track.artwork = resolved.artwork;
        } catch (e) {
            console.warn(`[MUSIC] Résolution impossible pour "${track.lazyQuery}":`, e.message);
        }
    }
    if (token !== state.playToken) return;

    // Moteur 1A & 1B (YouTube HD officiel 100% complet via yt-dlp) :
    // 1A = cookies YouTube si configurés, 1B = clients mobile/TV sans cookies (android_vr, tv_embedded, ios)
    // Cooldown automatique 10 min dès que YouTube bloque l'IP/cookies VPS (évite tout spam & latence)
    const ytAllowed = isYoutubeAllowed();
    if ((track.ytUrl || track.ytSearch) && ytAllowed) {
        let target = track.ytUrl;
        if (!target && track.ytSearch) {
            const meta = await resolveYouTubeOfficialMeta(track.lazyQuery || track.ytSearch.replace(/\s+official audio$/i, ''));
            if (token !== state.playToken) return;
            if (meta?.ytUrl) {
                target = meta.ytUrl;
                track.ytUrl = meta.ytUrl;
                if (meta.durationSec) track.durationSec = meta.durationSec;
                if (meta.artwork && !track.artwork) track.artwork = meta.artwork;
            } else {
                target = `ytsearch1:${track.ytSearch}`;
            }
        }
        if (!target && track.ytSearch) target = `ytsearch1:${track.ytSearch}`;

        const ytAttempts = [];
        if (hasYoutubeCookies()) {
            ytAttempts.push({ label: 'YouTube HD (Cookies)', useCookies: true, playerClients: null });
        }
        ytAttempts.push({ label: 'YouTube HD (Mobile/TV)', useCookies: false, playerClients: 'android_vr,tv_embedded,ios' });
        if (!hasYoutubeCookies()) {
            ytAttempts.push({ label: 'YouTube HD (Web)', useCookies: false, playerClients: null });
        }

        let botBlocked = false;
        for (const attempt of ytAttempts) {
            if (token !== state.playToken) return;
            try {
                const resource = await spawnYtDlpPcmResource(state, target, token, {
                    useCookies: attempt.useCookies,
                    playerClients: attempt.playerClients,
                    seekSec
                });
                if (token !== state.playToken) { cleanupAudioPipeline(state); return; }
                track.source = track.source && /Spotify/i.test(track.source) ? 'Spotify → YouTube HD' : 'YouTube HD';
                state.resource = resource;
                state.switching = false;
                state.lastPlayAt = Date.now();
                state.lastAudioError = null;
                state.player.play(resource);
                if (state.guild) syncVoicePanel(state.guild).catch(() => {});
                try { require('./liveStatsPublisher').triggerFastSync(150); } catch {}
                console.log(`[MUSIC] ▶️ Musique COMPLÈTE ${attempt.label} 48kHz 1.0x (${state.guildId}): ${track.title}${seekSec ? ` [reprise ${seekSec}s]` : ''}`);
                return;
            } catch (e) {
                const errMsg = String(e.message || 'yt-dlp error');
                if (/Sign in to confirm|not a bot|429|Too Many Requests|login required|cookies are no longer valid|page needs to be reloaded/i.test(errMsg)) {
                    botBlocked = true;
                }
                state.lastAudioError = errMsg.slice(0, 140);
                purgeYtDlpTmp();
                console.warn(`[MUSIC] ${attempt.label} échoué (${state.guildId}) [${track.title}]: ${errMsg.slice(0, 110)}`);
                if (token !== state.playToken) return;
            }
        }
        if (botBlocked) {
            _ytBlockedUntil = Date.now() + 10 * 60 * 1000;
            console.warn('[MUSIC] ⚠️ YouTube bloque temporairement l\'IP/cookies VPS → bascule directe sur Relais Proxy & SoundCloud HD (10 min).');
        } else if (!hasYoutubeCookies()) {
            _ytBlockedUntil = Date.now() + 5 * 60 * 1000;
        }
    }

    // Moteur 1C : Relais YouTube Piped + Invidious en parallèle (100% musiques complètes même si l'IP VPS est bloquée)
    if (track.ytUrl && !track.streamUrl) {
        const inv = await resolveInvidiousAudioStream(track.ytUrl);
        if (token !== state.playToken) return;
        if (inv?.streamUrl) {
            track.streamUrl = inv.streamUrl;
            if (inv.durationSec && !track.durationSec) track.durationSec = inv.durationSec;
            if (inv.title && (!track.title || /^https?:\/\//i.test(track.title))) track.title = inv.title.slice(0, 110);
            track.source = track.source && /Spotify/i.test(track.source) ? 'Spotify → YouTube HD' : 'YouTube HD (Proxy)';
            track.ytUrl = null;
            track.ytSearch = null;
        }
    }

    // Moteur 2A : SoundCloud HD COMPLET via API v2 (3 à 5 min, zéro extrait 30s !)
    if ((track.ytUrl || track.ytSearch) && !track.streamUrl) {
        const searchQ = track.lazyQuery || track.ytSearch || track.title;
        const sc = await resolveSoundCloudFullTrack(searchQ, track.requestedBy);
        if (token !== state.playToken) return;
        if (sc?.streamUrl) {
            track.title = sc.title;
            track.source = sc.source;
            track.streamUrl = sc.streamUrl;
            track._streamResolvedAt = Date.now();
            track.durationSec = sc.durationSec || track.durationSec;
            track.artwork = sc.artwork || track.artwork;
            track.ytUrl = null;
            track.ytSearch = null;
        }
    }

    // Moteur 2B : SoundCloud HD COMPLET via yt-dlp (scsearch5 + filtre >= 75s, zéro blocage IP VPS, zéro cookies)
    if ((track.ytUrl || track.ytSearch) && !track.streamUrl) {
        const rawQ = String(track.lazyQuery || track.title || '').replace(/\s*[-—–]\s*/g, ' ').replace(/\s+official audio$/i, '').trim();
        const asciiQ = rawQ.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
        if (asciiQ) {
            try {
                const resource = await spawnYtDlpPcmResource(state, `scsearch5:${asciiQ}`, token, {
                    useCookies: false,
                    playerClients: null,
                    seekSec,
                    matchFilter: "duration >= 75 & duration <= 480 & title !~* '(?i)(remix|nightcore|sped.?up|slowed|cover|karaoke|instrumental|8d|reverb|bass.?boost|mashup|live|chipmunk|pitch)'",
                    maxDownloads: 1
                });
                if (token !== state.playToken) { cleanupAudioPipeline(state); return; }
                track.source = 'SoundCloud HD (Complet)';
                track.ytUrl = null;
                track.ytSearch = null;
                state.resource = resource;
                state.switching = false;
                state.lastPlayAt = Date.now();
                state.lastAudioError = null;
                state.player.play(resource);
                if (state.guild) syncVoicePanel(state.guild).catch(() => {});
                console.log(`[MUSIC] ▶️ Musique COMPLÈTE SoundCloud HD (yt-dlp) 48kHz (${state.guildId}): ${track.title}`);
                return;
            } catch {
                purgeYtDlpTmp();
                if (token !== state.playToken) return;
            }
        }
        console.warn(`[MUSIC] ⚠️ Aucune source COMPLÈTE trouvée pour "${track.title}" (extrait 30s ignoré) → passage au titre suivant.`);
        if (state.queue.length > 0 && token === state.playToken) {
            const next = state.queue.shift();
            return await playTrackInternal(state, next, token);
        }
        state.current = null;
        state.switching = false;
        if (state.guild) syncVoicePanel(state.guild).catch(() => {});
        return;
    }

    const streamUrl = track.streamUrl;
    if (!streamUrl) {
        console.warn(`[MUSIC] Aucune URL audio valide pour: ${track.title}`);
        if (state.queue.length > 0 && token === state.playToken) {
            const next = state.queue.shift();
            return await playTrackInternal(state, next, token);
        }
        state.current = null;
        state.switching = false;
        return;
    }
    try {
        const isRadio = /Radio/i.test(track.source || '');
        const resource = await spawnPcmResource(state, streamUrl, isRadio, token, seekSec);
        if (token !== state.playToken) { cleanupAudioPipeline(state); return; }
        state.resource = resource;
        state.switching = false;
        state.lastPlayAt = Date.now();
        state.lastAudioError = null;
        state.player.play(resource);
        if (state.guild) syncVoicePanel(state.guild).catch(() => {});
        try { require('./liveStatsPublisher').triggerFastSync(150); } catch {}
        console.log(`[MUSIC] ▶️ Lecture 48kHz ${track.source || 'Audio'} (${state.guildId}): ${track.title} | conn=${state.connection.state.status} | player=${state.player.state.status}`);
        // Récupère le vrai titre en cours de diffusion (ICY StreamTitle) pour les radios live
        if (isRadio) {
            fetchIcyNowPlaying(streamUrl).then(np => {
                if (np && state.current && state.current.id === track.id) {
                    state.current.nowPlaying = np;
                }
            }).catch(() => { });
        }
    } catch (e) {
        console.error(`[MUSIC] Stream error (${state.guildId}):`, e.message);
        // Si URL signée expirée (HTTP 403 HLS après boucle 24/7), on re-résout une URL fraîche automatiquement !
        if (!track._retriedFresh && !/Radio/i.test(track.source || '') && token === state.playToken) {
            track._retriedFresh = true;
            track.streamUrl = null;
            track._streamResolvedAt = 0;
            if (!track.ytUrl && !track.ytSearch) track.ytSearch = track.lazyQuery || track.title;
            console.log(`[MUSIC] 🔄 Renouvellement automatique du flux expiré pour "${track.title}"...`);
            return await playTrackInternal(state, track, token);
        }
        if (state.queue.length > 0 && token === state.playToken) {
            const next = state.queue.shift();
            return await playTrackInternal(state, next, token);
        }
        state.switching = false;
    }
}

function detectSource(query) {
    const q = String(query || '').trim();
    if (/spotify\.com/i.test(q)) return 'Spotify';
    if (/youtube\.com|youtu\.be/i.test(q)) return 'YouTube';
    if (/^https?:\/\/.+\.(mp3|ogg|wav|m3u8)/i.test(q)) return 'Stream';
    return 'Auto-Search';
}

let playDl = null;
try { playDl = require('play-dl'); } catch { }

async function resolveSpotifyTitle(url) {
    try {
        const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`);
        if (!res.ok) return null;
        const data = await res.json();
        return data?.title || null;
    } catch { return null; }
}

async function resolvePlayableTrack(query, requestedBy) {
    const cleanQ = String(query || '').trim();
    const src = detectSource(cleanQ);
    const isDirectAudio = /^https?:\/\/.+\.(mp3|ogg|wav|aac)/i.test(cleanQ);

    if (isDirectAudio) {
        return {
            id: `trk_${Date.now()}`,
            title: cleanQ.slice(0, 100),
            source: 'Stream',
            streamUrl: cleanQ,
            requestedBy: String(requestedBy || 'Admin').slice(0, 32),
            addedAt: Date.now()
        };
    }

    let searchTerm = cleanQ;
    let sourceLabel = src;
    let spArtwork = null;
    let spDuration = 0;
    if (/spotify\.com/i.test(cleanQ)) {
        const spResolved = await resolveSpotifyTracksFromUrl(cleanQ);
        if (spResolved?.tracks?.[0]) {
            searchTerm = spResolved.tracks[0].query;
            spArtwork = spResolved.tracks[0].artwork || null;
            spDuration = spResolved.tracks[0].durationSec || 0;
        } else {
            const spTitle = await resolveSpotifyTitle(cleanQ);
            if (spTitle) searchTerm = spTitle;
        }
        sourceLabel = 'Spotify → YouTube HD';
    }

    if (/^(https?:\/\/)?(www\.|m\.)?(youtube\.com\/watch\?v=|youtu\.be\/)/i.test(searchTerm)) {
        const ytIdMatch = searchTerm.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
        const ytId = ytIdMatch ? ytIdMatch[1] : null;
        return {
            id: `yt_${Date.now()}`,
            title: searchTerm.slice(0, 100),
            source: 'YouTube HD',
            ytUrl: searchTerm,
            lazyQuery: searchTerm,
            artwork: ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : null,
            requestedBy: String(requestedBy || 'Admin').slice(0, 32),
            addedAt: Date.now()
        };
    }

    // Résout la vraie piste officielle YouTube + pochette & durée exacte (zéro sped-up / nightcore)
    let artwork = spArtwork;
    let durationSec = spDuration;
    let ytUrl = null;
    if (isYoutubeAllowed()) {
        const ytMeta = await resolveYouTubeOfficialMeta(searchTerm);
        if (ytMeta?.ytUrl) {
            ytUrl = ytMeta.ytUrl;
            if (!artwork && ytMeta.artwork) artwork = ytMeta.artwork;
            if (!durationSec && ytMeta.durationSec) durationSec = ytMeta.durationSec;
        }
    }
    if (!artwork) {
        try {
            const dzMeta = await resolveDeezerTrack(searchTerm, requestedBy);
            if (dzMeta?.artwork) artwork = dzMeta.artwork;
        } catch { }
    }

    return {
        id: `yt_${Date.now()}`,
        title: searchTerm.slice(0, 110),
        source: sourceLabel === 'Auto-Search' ? 'YouTube HD' : sourceLabel,
        ytUrl,
        ytSearch: `${searchTerm} official audio`,
        lazyQuery: searchTerm,
        artwork,
        durationSec,
        requestedBy: String(requestedBy || 'Admin').slice(0, 32),
        addedAt: Date.now()
    };
}

async function enqueueOrPlay(guild, voiceChannel, query, requestedBy = 'Admin') {
    const state = getOrCreateSession(guild.id);
    state.guild = guild;
    if (!state.connection && voiceChannel) {
        await joinChannel(guild, voiceChannel, state.mode247);
    }
    if (!state.connection) throw new Error('Rejoignez un salon vocal ou utilisez /join d\'abord.');

    const cleanQ = String(query || '').trim();
    const isSpotifyList = /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album)\//i.test(cleanQ);
    const isYoutubeList = /(?:youtube\.com\/playlist\?list=|[?&]list=)/i.test(cleanQ) && /youtube\.com|youtu\.be/i.test(cleanQ);

    // Import complet d'une Playlist / Album Spotify OU Playlist YouTube en temps réel (jusqu'à 50 titres)
    if (isSpotifyList || isYoutubeList) {
        let imported = [];
        if (isSpotifyList) {
            const sp = await resolveSpotifyTracksFromUrl(cleanQ);
            if (sp?.tracks?.length) {
                imported = sp.tracks.map((t, idx) => ({
                    id: `sppl_${idx}_${Date.now()}`,
                    title: t.title,
                    source: 'Spotify → YouTube HD',
                    lazyQuery: t.query,
                    durationSec: t.durationSec || 0,
                    artwork: t.artwork || null,
                    requestedBy: `${requestedBy} • ${sp.name}`.slice(0, 48),
                    addedAt: Date.now()
                }));
            }
        } else if (isYoutubeList) {
            const ytList = await resolveYouTubePlaylist(cleanQ);
            imported = ytList.map(t => ({
                ...t,
                requestedBy: String(requestedBy || 'Admin').slice(0, 32),
                addedAt: Date.now()
            }));
        }

        if (imported.length > 0) {
            const first = imported[0];
            const rest = imported.slice(1);
            if (!state.current) {
                state.playToken = (state.playToken || 0) + 1;
                state.queueLoop = false;
                state.loop = false;
                state.activePlaylistId = null;
                state.queue.push(...rest);
                await playTrackInternal(state, first, state.playToken);
            } else {
                state.queue.push(...imported);
            }
            syncVoicePanel(guild).catch(() => {});
            return { track: first, importedCount: imported.length, state: getState(guild.id) };
        }
    }

    const track = await resolvePlayableTrack(cleanQ, requestedBy);

    if (!state.current) {
        state.playToken = (state.playToken || 0) + 1;
        state.queueLoop = false;
        state.loop = false;
        state.activePlaylistId = null;
        await playTrackInternal(state, track, state.playToken);
    } else {
        state.queue.push(track);
    }
    syncVoicePanel(guild).catch(() => {});
    return { track, state: getState(guild.id) };
}

async function startAutoPlaylist(guild, voiceChannel, playlistId, requestedBy = 'Admin') {
    const pl = AUTO_PLAYLISTS[playlistId] || AUTO_PLAYLISTS.lofi;
    const state = getOrCreateSession(guild.id);
    state.guild = guild;
    if (voiceChannel) {
        await joinChannel(guild, voiceChannel, true);
    }
    if (!state.connection) throw new Error('Sélectionnez un salon vocal ou utilisez /join d\'abord.');

    // Stoppe proprement l'ancienne lecture et incrémente le token anti-collision
    state.playToken = (state.playToken || 0) + 1;
    const token = state.playToken;
    state.switching = true;
    state.fastFails = 0;
    cleanupAudioPipeline(state);
    try { state.player.stop(true); } catch { }

    if (pl.kind === 'music' && Array.isArray(pl.tracks) && pl.tracks.length > 0) {
        state.activePlaylistId = pl.id;
        state.loop = false;
        state.queueLoop = true;
        state.queue = pl.tracks.slice(1).map((q, idx) => ({
            id: `plq_${pl.id}_${idx}_${Date.now()}`,
            title: q,
            source: detectSource(q) === 'Auto-Search' ? 'YouTube / Spotify' : detectSource(q),
            lazyQuery: q,
            requestedBy: pl.name.slice(0, 32),
            addedAt: Date.now()
        }));
        const firstTrack = {
            id: `plq_${pl.id}_0_${Date.now()}`,
            title: pl.tracks[0],
            source: detectSource(pl.tracks[0]) === 'Auto-Search' ? 'YouTube / Spotify' : detectSource(pl.tracks[0]),
            lazyQuery: pl.tracks[0],
            requestedBy: `${requestedBy || 'Dashboard'} • ${pl.name}`.slice(0, 48),
            addedAt: Date.now()
        };
        save247Entry(guild.id, { channelId: state.channelId, mode247: true, playlistId: pl.id, volume: state.volume ?? 80 });
        await playTrackInternal(state, firstTrack, token);
        syncVoicePanel(guild).catch(() => {});
        return { playlist: pl, state: getState(guild.id) };
    }

    const track = {
        id: `pl_${pl.id}_${Date.now()}`,
        title: pl.name,
        source: pl.source,
        streamUrl: pl.streamUrl,
        requestedBy: String(requestedBy || 'Admin').slice(0, 32),
        addedAt: Date.now()
    };
    state.activePlaylistId = pl.id;
    state.queue = [];
    state.queueLoop = false;
    state.loop = true;
    save247Entry(guild.id, { channelId: state.channelId, mode247: true, playlistId: pl.id, volume: state.volume ?? 80 });
    await playTrackInternal(state, track, token);
    syncVoicePanel(guild).catch(() => {});
    return { playlist: pl, state: getState(guild.id) };
}

async function playCustomPlaylist(guild, voiceChannel, playlistId, requestedBy = 'Admin') {
    const list = getCustomPlaylists(guild.id);
    const pl = list.find(p => p.id === playlistId);
    if (!pl || !Array.isArray(pl.tracks) || pl.tracks.length === 0) {
        throw new Error('Playlist custom vide ou introuvable.');
    }
    const state = getOrCreateSession(guild.id);
    state.guild = guild;
    if (voiceChannel) {
        await joinChannel(guild, voiceChannel, state.mode247);
    }
    if (!state.connection) throw new Error('Sélectionnez un salon vocal d\'abord.');

    state.playToken = (state.playToken || 0) + 1;
    const token = state.playToken;
    state.switching = true;
    state.fastFails = 0;
    cleanupAudioPipeline(state);
    try { state.player.stop(true); } catch { }

    state.activePlaylistId = pl.id;
    state.loop = false;
    state.queueLoop = true;
    state.queue = pl.tracks.slice(1).map((q, idx) => ({
        id: `cplq_${pl.id}_${idx}_${Date.now()}`,
        title: q,
        source: detectSource(q) === 'Auto-Search' ? 'Playlist Custom' : detectSource(q),
        lazyQuery: q,
        requestedBy: `${pl.emoji || '🎵'} ${pl.name}`.slice(0, 32),
        addedAt: Date.now()
    }));
    const firstTrack = {
        id: `cplq_${pl.id}_0_${Date.now()}`,
        title: pl.tracks[0],
        source: detectSource(pl.tracks[0]) === 'Auto-Search' ? 'Playlist Custom' : detectSource(pl.tracks[0]),
        lazyQuery: pl.tracks[0],
        requestedBy: `${requestedBy} • ${pl.name}`.slice(0, 48),
        addedAt: Date.now()
    };
    await playTrackInternal(state, firstTrack, token);
    syncVoicePanel(guild).catch(() => {});
    return { playlist: pl, state: getState(guild.id) };
}

function shuffleQueue(guildId) {
    const state = sessions.get(guildId);
    if (!state || !Array.isArray(state.queue) || state.queue.length < 2) return getState(guildId);
    for (let i = state.queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [state.queue[i], state.queue[j]] = [state.queue[j], state.queue[i]];
    }
    if (state.guild) syncVoicePanel(state.guild).catch(() => {});
    return getState(guildId);
}

function removeFromQueue(guildId, index) {
    const state = sessions.get(guildId);
    const idx = Number(index);
    if (!state || !Array.isArray(state.queue) || isNaN(idx) || idx < 0 || idx >= state.queue.length) return getState(guildId);
    state.queue.splice(idx, 1);
    if (state.guild) syncVoicePanel(state.guild).catch(() => {});
    return getState(guildId);
}

function clearQueue(guildId) {
    const state = sessions.get(guildId);
    if (!state) return getState(guildId);
    state.queue = [];
    if (state.guild) syncVoicePanel(state.guild).catch(() => {});
    return getState(guildId);
}

async function jumpToQueue(guildId, index) {
    const state = sessions.get(guildId);
    const idx = Number(index);
    if (!state || !Array.isArray(state.queue) || isNaN(idx) || idx < 0 || idx >= state.queue.length) return getState(guildId);
    const [picked] = state.queue.splice(idx, 1);
    state.playToken = (state.playToken || 0) + 1;
    const token = state.playToken;
    state.switching = true;
    state.fastFails = 0;
    cleanupAudioPipeline(state);
    try { state.player.stop(true); } catch { }
    await playTrackInternal(state, picked, token);
    if (state.guild) syncVoicePanel(state.guild).catch(() => {});
    return getState(guildId);
}

function cycleLoopMode(guildId) {
    const state = getOrCreateSession(guildId);
    const order = ['off', 'queue', 'track'];
    const cur = state.loopMode || (state.loop ? 'track' : (state.queueLoop ? 'queue' : 'off'));
    const next = order[(order.indexOf(cur) + 1) % order.length];
    state.loopMode = next;
    state.loop = next === 'track';
    state.queueLoop = next === 'queue';
    if (state.guild) syncVoicePanel(state.guild).catch(() => {});
    return getState(guildId);
}

function setAudioFilter(guildId, filterName) {
    const state = getOrCreateSession(guildId);
    const key = Object.prototype.hasOwnProperty.call(AUDIO_FILTERS, filterName) ? filterName : 'normal';
    state.audioFilter = key;
    if (state.current && state.connection) {
        state.playToken = (state.playToken || 0) + 1;
        const token = state.playToken;
        state.switching = true;
        cleanupAudioPipeline(state);
        try { state.player.stop(true); } catch { }
        playTrackInternal(state, { ...state.current }, token).catch(() => {});
    }
    return getState(guildId);
}

function pause(guildId) {
    const state = sessions.get(guildId);
    if (!state) return getState(guildId);
    state.player.pause();
    if (!state.paused) {
        state.paused = true;
        state.pausedAt = Date.now();
    }
    if (state.guild) syncVoicePanel(state.guild).catch(() => {});
    return getState(guildId);
}

function resume(guildId) {
    const state = sessions.get(guildId);
    if (!state) return getState(guildId);
    state.player.unpause();
    if (state.paused && state.pausedAt) {
        state.pausedTotalMs = (state.pausedTotalMs || 0) + (Date.now() - state.pausedAt);
        state.pausedAt = null;
    }
    state.paused = false;
    if (state.guild) syncVoicePanel(state.guild).catch(() => {});
    return getState(guildId);
}

function skip(guildId) {
    const state = sessions.get(guildId);
    if (!state) return getState(guildId);
    cleanupAudioPipeline(state);
    state.manualSkip = true;
    state.trackRetryCount = 0;
    state.seekOffsetSec = 0;
    state.fastFails = 0;
    state.paused = false;
    state.pausedAt = null;
    state.pausedTotalMs = 0;
    state.lastPlayAt = 0;
    state.switching = false;
    state.player.stop(true);
    return getState(guildId);
}

function stop(guildId) {
    const state = sessions.get(guildId);
    if (!state) return getState(guildId);
    state.playToken = (state.playToken || 0) + 1;
    state.switching = true;
    state.fastFails = 0;
    cleanupAudioPipeline(state);
    state.queue = [];
    state.current = null;
    state.activePlaylistId = null;
    state.paused = false;
    state.pausedAt = null;
    state.pausedTotalMs = 0;
    state.loop = false;
    state.queueLoop = false;
    state.player.stop(true);
    setTimeout(() => { state.switching = false; }, 150);
    if (state.guild) syncVoicePanel(state.guild).catch(() => {});
    return getState(guildId);
}

function setVolume(guildId, percent) {
    const state = getOrCreateSession(guildId);
    const parsed = Number(percent);
    const v = Number.isFinite(parsed) ? Math.min(150, Math.max(0, Math.round(parsed))) : 80;
    state.volume = v;
    if (state.resource?.volume) {
        try { state.resource.volume.setVolume(v / 100); } catch { }
    }
    if (state.guild) syncVoicePanel(state.guild).catch(() => {});
    return getState(guildId);
}

function toggle247(guildId) {
    const state = getOrCreateSession(guildId);
    state.mode247 = !state.mode247;
    save247Entry(guildId, state.mode247 && state.channelId ? { channelId: state.channelId, track: state.current || null } : null);
    if (state.guild) syncVoicePanel(state.guild).catch(() => {});
    return getState(guildId);
}

function leave(guildId) {
    const state = sessions.get(guildId);
    if (!state) return getState(guildId);
    state.playToken = (state.playToken || 0) + 1;
    state.switching = true;
    cleanupAudioPipeline(state);
    state.mode247 = false;
    state.queue = [];
    state.current = null;
    state.paused = false;
    state.panelMsg = null;
    try { state.player.stop(true); } catch { }
    if (state.connection) {
        try { state.connection.destroy(); } catch { }
    }
    state.connection = null;
    state.channelId = null;
    state.channelName = null;
    save247Entry(guildId, null);
    sessions.delete(guildId);
    return getState(guildId);
}

function formatDurationSec(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function buildProgressBar(elapsedSec, totalSec, size = 12) {
    if (!totalSec || totalSec <= 0) return '🔴 LIVE • 48kHz HD';
    const pct = Math.min(1, Math.max(0, elapsedSec / totalSec));
    const idx = Math.min(size - 1, Math.round(pct * (size - 1)));
    const bar = '▬'.repeat(idx) + '🔘' + '▬'.repeat(Math.max(0, size - 1 - idx));
    return `\`${formatDurationSec(elapsedSec)}\` ${bar} \`${formatDurationSec(totalSec)}\``;
}

function buildMusicPanelPayload(guild) {
    const {
        ContainerBuilder,
        SectionBuilder,
        ThumbnailBuilder,
        TextDisplayBuilder,
        SeparatorBuilder,
        SeparatorSpacingSize,
        MessageFlags
    } = require('discord.js');
    const st = getState(guild.id);
    const rawState = sessions.get(guild.id);
    const elapsedSec = st.current && st.startedAt
        ? Math.floor(Math.max(0, (st.paused && rawState?.pausedAt ? rawState.pausedAt : Date.now()) - st.startedAt - (st.pausedTotalMs || 0)) / 1000) + (rawState?.seekOffsetSec || 0)
        : 0;
    const loopLabels = { off: 'Off', queue: '🔁 File', track: '🔂 Titre' };
    const filterLabels = { normal: 'Normal', bassboost: 'BassBoost', studio: 'Studio EQ', warm: 'Warm', '8d': '8D', nightcore: 'Nightcore', vaporwave: 'Vaporwave' };

    const trackBlock = st.current
        ? `**${st.paused ? '⏸️ En Pause' : '▶️ En Lecture'}** — **${st.current.title}**${st.current.nowPlaying ? `\n🎶 \`${st.current.nowPlaying}\`` : ''}\n${buildProgressBar(elapsedSec, st.current.durationSec || 0)}\n📡 \`${st.current.source || 'Live'}\` • Demandé par \`${st.current.requestedBy || 'Dashboard'}\``
        : 'Aucune musique en cours. Utilisez `/music playlist`, `/music play` ou le **Panel Web** !';

    const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('music_btn:toggle').setLabel(st.paused ? 'Reprendre' : 'Pause').setEmoji(st.paused ? '▶️' : '⏸️').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('music_btn:skip').setLabel('Skip').setEmoji('⏭️').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('music_btn:stop').setLabel('Stop').setEmoji('⏹️').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('music_btn:voldown').setLabel('-15%').setEmoji('🔉').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('music_btn:volup').setLabel('+15%').setEmoji('🔊').setStyle(ButtonStyle.Secondary)
    );
    const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('music_btn:shuffle').setLabel('Mélanger').setEmoji('🔀').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('music_btn:loop').setLabel(`Boucle: ${loopLabels[st.loopMode] || 'Off'}`).setEmoji('🔁').setStyle(st.loopMode !== 'off' ? ButtonStyle.Success : ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('music_btn:247').setLabel(`24/7: ${st.mode247 ? 'ON' : 'OFF'}`).setEmoji('♾️').setStyle(st.mode247 ? ButtonStyle.Success : ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('music_btn:leave').setLabel('Quitter').setEmoji('🚪').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setLabel('Panel Web').setEmoji('🌐').setStyle(ButtonStyle.Link).setURL(`${require('./webApi').getWebBaseUrl()}/#dashboard/${guild.id}`)
    );

    const hasArt = st.current?.artwork && /^https?:\/\//i.test(st.current.artwork);
    const container = new ContainerBuilder()
        .setAccentColor(st.current && !st.paused ? 0x38BDF8 : 0xEF4444)
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `### 🎵 ShieldGuard Music • ${st.channelName ? `🔊 ${st.channelName}` : guild.name}\n-# ShieldGuard v10.0 • Audio 48kHz Complet • 24/7 ${st.mode247 ? 'ON' : 'OFF'}`
            )
        )
        .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true));

    if (hasArt) {
        container.addSectionComponents(
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(trackBlock))
                .setThumbnailAccessory(new ThumbnailBuilder().setURL(st.current.artwork))
        );
    } else {
        container.addTextDisplayComponents(new TextDisplayBuilder().setContent(trackBlock));
    }

    container
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `🔊 Volume : \`${st.volume ?? 80}%\`  •  🔁 Boucle : \`${loopLabels[st.loopMode] || 'Off'}\`  •  🎚️ DSP : \`${filterLabels[st.audioFilter] || 'Normal'}\`  •  📜 File : \`${st.queue.length}\``
            )
        )
        .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
        .addActionRowComponents(row1, row2);

    return { components: [container], flags: MessageFlags.IsComponentsV2 };
}

async function syncVoicePanel(guild) {
    if (!guild) return;
    const state = sessions.get(guild.id);
    if (!state?.channelId) return;
    const vCh = guild.channels.cache.get(state.channelId);
    if (!vCh || typeof vCh.send !== 'function') return;
    const payload = buildMusicPanelPayload(guild);
    try {
        if (!state.panelMsg && vCh.messages?.fetch) {
            const recent = await vCh.messages.fetch({ limit: 15 }).catch(() => null);
            const existingPanels = recent
                ? [...recent.values()].filter(m => m.author?.id === guild.client.user?.id && (
                    m.embeds?.[0]?.title?.includes('ShieldGuard Music') ||
                    m.components?.some(c => JSON.stringify(c).includes('ShieldGuard Music'))
                ))
                : [];
            if (existingPanels.length > 0) {
                state.panelMsg = existingPanels[0];
                // Supprime automatiquement les doublons éventuels
                for (const dup of existingPanels.slice(1)) {
                    await dup.delete().catch(() => {});
                }
            }
        }
        if (state.panelMsg) {
            await state.panelMsg.edit(payload);
        } else {
            state.panelMsg = await vCh.send(payload);
        }
    } catch {
        try { state.panelMsg = await vCh.send(payload); } catch {}
    }
}

async function restore247Sessions(client) {
    const store = load247Store();
    let count = 0;
    for (const [guildId, entry] of Object.entries(store)) {
        if (!entry?.mode247 || !entry?.channelId) continue;
        const guild = client.guilds.cache.get(guildId);
        const vCh = guild?.channels.cache.get(entry.channelId);
        if (!guild || !vCh || !vCh.isVoiceBased?.()) continue;
        try {
            const st = getOrCreateSession(guildId);
            if (typeof entry.volume === 'number') st.volume = entry.volume;
            await joinChannel(guild, vCh, true);
            if (entry.playlistId && AUTO_PLAYLISTS[entry.playlistId]) {
                await startAutoPlaylist(guild, vCh, entry.playlistId, 'Auto 24/7');
            }
            count++;
        } catch (e) {
            console.warn(`[MUSIC] Restore 24/7 failed (${guildId}):`, e.message);
        }
    }
    if (count > 0) console.log(`[MUSIC] ♾️ ${count} session(s) vocale(s) 24/7 restaurée(s) automatiquement.`);
}

function hasYoutubeCookies() {
    try {
        const p = getYoutubeCookiesPath();
        return fs.existsSync(p) && fs.statSync(p).size > 50;
    } catch { return false; }
}

function saveYoutubeCookies(rawText) {
    const clean = String(rawText || '').trim();
    // Toujours sauvegarder dans data/youtube_cookies.txt (préservé automatiquement par auto-update lors des git reset)
    const targetPath = path.join(process.cwd(), 'data', 'youtube_cookies.txt');
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    if (!clean) {
        try { if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath); } catch { }
        return false;
    }
    fs.writeFileSync(targetPath, clean + '\n', 'utf8');
    _ytCookiesMtime = 0;
    _ytBlockedUntil = 0; // Réactive immédiatement YouTube HD dès que les cookies sont enregistrés !
    return true;
}

function getState(guildId) {
    const state = sessions.get(guildId);
    return {
        connected: Boolean(state?.connection),
        channelId: state?.channelId || null,
        channelName: state?.channelName || null,
        mode247: state ? Boolean(state.mode247) : true,
        loop: Boolean(state?.loop),
        queueLoop: Boolean(state?.queueLoop),
        loopMode: state?.loopMode || (state?.loop ? 'track' : (state?.queueLoop ? 'queue' : 'off')),
        audioFilter: state?.audioFilter || 'normal',
        paused: Boolean(state?.paused),
        startedAt: state?.lastPlayAt || null,
        pausedTotalMs: state?.pausedTotalMs || 0,
        volume: state?.volume ?? 80,
        activePlaylistId: state?.activePlaylistId || null,
        lastAudioError: state?.lastAudioError || null,
        youtubeCookiesConfigured: hasYoutubeCookies(),
        current: state?.current || null,
        queue: (state?.queue || []).slice(0, 20),
        customPlaylists: getCustomPlaylists(guildId),
        playlists: Object.values(AUTO_PLAYLISTS).map(({ id, name, genre, cat, lang, kind, tracks }) => ({
            id,
            name,
            genre,
            cat: cat || 'pop',
            lang: lang || 'en',
            kind: kind || 'radio',
            trackCount: Array.isArray(tracks) ? tracks.length : 0,
            tracks: Array.isArray(tracks) ? tracks : []
        }))
    };
}

module.exports = {
    AUTO_PLAYLISTS,
    joinChannel,
    enqueueOrPlay,
    startAutoPlaylist,
    getCustomPlaylists,
    createCustomPlaylist,
    addTrackToCustomPlaylist,
    removeTrackFromCustomPlaylist,
    deleteCustomPlaylist,
    playCustomPlaylist,
    shuffleQueue,
    removeFromQueue,
    clearQueue,
    jumpToQueue,
    cycleLoopMode,
    setAudioFilter,
    hasYoutubeCookies,
    saveYoutubeCookies,
    pause,
    resume,
    skip,
    stop,
    setVolume,
    toggle247,
    leave,
    getState,
    buildMusicPanelPayload,
    syncVoicePanel,
    restore247Sessions
};
