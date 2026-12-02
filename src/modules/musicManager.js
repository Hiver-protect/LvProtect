/**
 * @file musicManager.js
 * @description Moteur Musique & Radio 24/7 pour ShieldGuard (@discordjs/voice) avec 6 playlists automatiques, file d'attente et synchro Web Dashboard.
 */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { Readable } = require('stream');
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

const AUTO_PLAYLISTS = {
    lofi: {
        id: 'lofi',
        name: '🎧 Lo-Fi Chill 24/7',
        genre: 'Chill / Study',
        streamUrl: 'https://streams.ilovemusic.de/iloveradio17.mp3',
        source: 'Radio 24/7'
    },
    rap: {
        id: 'rap',
        name: '🔥 Rap & Hip-Hop 24/7',
        genre: 'Rap / Urban',
        streamUrl: 'https://streams.ilovemusic.de/iloveradio6.mp3',
        source: 'Radio 24/7'
    },
    gaming: {
        id: 'gaming',
        name: '🎮 Gaming & Bass 24/7',
        genre: 'Gaming / Phonk',
        streamUrl: 'https://streams.ilovemusic.de/iloveradio2.mp3',
        source: 'Radio 24/7'
    },
    synthwave: {
        id: 'synthwave',
        name: '⚡ Electro & Dance 24/7',
        genre: 'Electro / Club',
        streamUrl: 'https://streams.ilovemusic.de/iloveradio1.mp3',
        source: 'Radio 24/7'
    },
    pop: {
        id: 'pop',
        name: '🌟 Top Hits & Pop 24/7',
        genre: 'Pop / Hits',
        streamUrl: 'https://streams.ilovemusic.de/iloveradio109.mp3',
        source: 'Radio 24/7'
    },
    night: {
        id: 'night',
        name: '🌙 Night & Relax 24/7',
        genre: 'Ambient / Night',
        streamUrl: 'https://streams.ilovemusic.de/iloveradio7.mp3',
        source: 'Radio 24/7'
    },
    nrj: {
        id: 'nrj',
        name: '🇫🇷 NRJ Hits Live',
        genre: 'FR • Hits & Pop',
        lang: 'fr',
        streamUrl: 'https://scdn.nrjaudio.fm/adwz2/fr/30001/mp3_128.mp3',
        source: 'Radio FR'
    },
    skyrock: {
        id: 'skyrock',
        name: '🇫🇷 Skyrock Rap FR',
        genre: 'FR • Rap Français',
        lang: 'fr',
        streamUrl: 'https://icecast.skyrock.net/s/natio_mp3_128k',
        source: 'Radio FR'
    },
    funradio: {
        id: 'funradio',
        name: '🇫🇷 Fun Radio Electro',
        genre: 'FR • Dance & Club',
        lang: 'fr',
        streamUrl: 'https://streamer-02.rtl.fr/fun-1-44-128',
        source: 'Radio FR'
    },
    cheriefm: {
        id: 'cheriefm',
        name: '🇫🇷 Chérie FM Pop FR',
        genre: 'FR • Variété & Pop',
        lang: 'fr',
        streamUrl: 'https://scdn.nrjaudio.fm/adwz2/fr/30201/mp3_128.mp3',
        source: 'Radio FR'
    },
    rfm: {
        id: 'rfm',
        name: '🇫🇷 RFM Classics FR',
        genre: 'FR • Classiques & Pop',
        lang: 'fr',
        streamUrl: 'https://stream.rfm.fr/rfm.mp3',
        source: 'Radio FR'
    },
    rtl2: {
        id: 'rtl2',
        name: '🇫🇷 RTL2 Pop-Rock FR',
        genre: 'FR • Pop-Rock',
        lang: 'fr',
        streamUrl: 'https://streamer-02.rtl.fr/rtl2-1-44-128',
        source: 'Radio FR'
    },
    nostalgie: {
        id: 'nostalgie',
        name: '🇫🇷 Nostalgie 80s-90s FR',
        genre: 'FR • Classiques 80/90',
        lang: 'fr',
        streamUrl: 'https://scdn.nrjaudio.fm/adwz2/fr/30601/mp3_128.mp3',
        source: 'Radio FR'
    },
    mouv: {
        id: 'mouv',
        name: '🇫🇷 Mouv\' Rap & R&B FR',
        genre: 'FR • Rap & Urbain',
        lang: 'fr',
        streamUrl: 'https://icecast.radiofrance.fr/mouv-midfi.mp3',
        source: 'Radio FR'
    },
    europe2: {
        id: 'europe2',
        name: '🇫🇷 Europe 2 Pop FR',
        genre: 'FR • Pop & Nouveautés',
        lang: 'fr',
        streamUrl: 'https://stream.europe2.fr/europe2.mp3',
        source: 'Radio FR'
    },
    jazz: {
        id: 'jazz',
        name: '🎷 Jazz & Soul Lounge 24/7',
        genre: 'EN • Jazz / Soul',
        lang: 'en',
        streamUrl: 'https://streams.ilovemusic.de/iloveradio10.mp3',
        source: 'Radio EN'
    },
    latino: {
        id: 'latino',
        name: '💃 Latino & Reggaeton 24/7',
        genre: 'EN • Latino / Party',
        lang: 'en',
        streamUrl: 'https://streams.ilovemusic.de/iloveradio19.mp3',
        source: 'Radio EN'
    },
    newmusic: {
        id: 'newmusic',
        name: '🆕 Nouveautés & New Music',
        genre: 'New Releases 24/7',
        streamUrl: 'https://streams.ilovemusic.de/iloveradio104.mp3',
        source: 'Radio 24/7'
    },
    country: {
        id: 'country',
        name: '🤠 Country Hits 24/7',
        genre: 'Country / Folk',
        streamUrl: 'https://streams.ilovemusic.de/iloveradio15.mp3',
        source: 'Radio 24/7'
    },
    rock: {
        id: 'rock',
        name: '🎸 Rock & Classics 24/7',
        genre: 'EN • Rock / Alternative',
        streamUrl: 'https://streams.ilovemusic.de/iloveradio21.mp3',
        source: 'Radio 24/7'
    },
    cheriefm: {
        id: 'cheriefm',
        name: '🇫🇷 Chérie FM Pop FR',
        genre: 'FR • Variété & Pop',
        streamUrl: 'https://scdn.nrjaudio.fm/adwz2/fr/30201/mp3_128.mp3',
        source: 'Radio FR'
    },
    ustrap: {
        id: 'ustrap',
        name: '🇺🇸 US Rap & Trap 24/7',
        genre: 'EN • Hip-Hop / Trap',
        streamUrl: 'https://streams.ilovemusic.de/iloveradio13.mp3',
        source: 'Radio EN'
    },
    ukhits: {
        id: 'ukhits',
        name: '🇬🇧 UK Hits & Dance 24/7',
        genre: 'EN • UK Chart Hits',
        streamUrl: 'https://streams.ilovemusic.de/iloveradio16.mp3',
        source: 'Radio EN'
    }
};

const sessions = new Map(); // guildId -> { connection, player, channelId, channelName, mode247, loop, paused, current, queue }

function getOrCreateSession(guildId) {
    if (!sessions.has(guildId)) {
        const player = createAudioPlayer({
            behaviors: { noSubscriber: NoSubscriberBehavior.Play }
        });
        const state = {
            guildId,
            connection: null,
            player,
            channelId: null,
            channelName: null,
            mode247: true,
            loop: false,
            paused: false,
            volume: 80,
            resource: null,
            current: null,
            queue: []
        };
        player.on('stateChange', (oldS, newS) => {
            console.log(`[MUSIC] Player (${guildId}): ${oldS.status} -> ${newS.status}`);
        });
        player.on(AudioPlayerStatus.Idle, () => {
            if (state.loop && state.current) {
                // Cooldown 3s anti-spam si un flux coupe brutalement
                if (Date.now() - (state.lastPlayAt || 0) < 3000) return;
                playTrackInternal(state, state.current).catch(() => { });
                return;
            }
            if (state.queue.length > 0) {
                const next = state.queue.shift();
                playTrackInternal(state, next).catch(() => { });
            } else {
                state.current = null;
                state.paused = false;
                // En mode 24/7, le bot reste connecté dans le salon vocal !
                if (!state.mode247 && state.connection) {
                    try { state.connection.destroy(); } catch { }
                    state.connection = null;
                    state.channelId = null;
                    state.channelName = null;
                }
            }
        });
        player.on('error', (err) => {
            console.error(`[MUSIC] Player error (${guildId}):`, err.message);
            if (state.queue.length > 0) {
                const next = state.queue.shift();
                playTrackInternal(state, next).catch(() => { });
            } else {
                state.current = null;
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

async function playTrackInternal(state, track) {
    if (!track || !state.connection) return;
    if (state.ffmpegProc) {
        try { state.ffmpegProc.kill('SIGKILL'); } catch { }
        state.ffmpegProc = null;
    }
    state.current = track;
    state.paused = false;
    state.lastPlayAt = Date.now();

    if (track.ytUrl && playDl) {
        try {
            const st = await playDl.stream(track.ytUrl);
            const resource = createAudioResource(st.stream, { inputType: st.type, inlineVolume: false });
            state.resource = resource;
            state.player.play(resource);
            console.log(`[MUSIC] ▶️ Lecture YouTube (${state.guildId}): ${track.title} | conn=${state.connection.state.status}`);
            return;
        } catch (e) {
            console.warn(`[MUSIC] play-dl stream fallback (${state.guildId}):`, e.message);
        }
    }

    const streamUrl = track.streamUrl || AUTO_PLAYLISTS.lofi.streamUrl;
    try {
        const res = await fetch(streamUrl, { headers: { 'User-Agent': 'ShieldGuard-Music/6.0' } });
        if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
        const nodeStream = Readable.fromWeb(res.body);
        const resource = createAudioResource(nodeStream, {
            inputType: StreamType.Arbitrary,
            inlineVolume: true
        });
        resource.volume?.setVolume((state.volume ?? 80) / 100);
        state.resource = resource;
        state.player.play(resource);
        console.log(`[MUSIC] ▶️ Lecture Radio (${state.guildId}): ${track.title} | conn=${state.connection.state.status} | player=${state.player.state.status}`);
        // Récupère le vrai titre en cours de diffusion (ICY StreamTitle)
        fetchIcyNowPlaying(streamUrl).then(np => {
            if (np && state.current && state.current.id === track.id) {
                state.current.nowPlaying = np;
            }
        }).catch(() => { });
    } catch (e) {
        console.error(`[MUSIC] Stream error (${state.guildId}):`, e.message);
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

    if (playDl) {
        try {
            let searchTerm = cleanQ;
            let sourceLabel = src;
            if (/spotify\.com/i.test(cleanQ)) {
                const spTitle = await resolveSpotifyTitle(cleanQ);
                if (spTitle) searchTerm = spTitle;
                sourceLabel = 'Spotify → YT';
            }
            if (/youtube\.com|youtu\.be/i.test(searchTerm) && playDl.yt_validate(searchTerm) === 'video') {
                const info = await playDl.video_basic_info(searchTerm).catch(() => null);
                return {
                    id: `yt_${Date.now()}`,
                    title: info?.video_details?.title || searchTerm.slice(0, 100),
                    source: 'YouTube',
                    ytUrl: searchTerm,
                    requestedBy: String(requestedBy || 'Admin').slice(0, 32),
                    addedAt: Date.now()
                };
            }
            const results = await playDl.search(searchTerm, { limit: 1, source: { youtube: 'video' } });
            if (results && results[0]?.url) {
                return {
                    id: `yt_${Date.now()}`,
                    title: results[0].title || searchTerm.slice(0, 100),
                    source: sourceLabel === 'Auto-Search' ? 'YouTube' : sourceLabel,
                    ytUrl: results[0].url,
                    requestedBy: String(requestedBy || 'Admin').slice(0, 32),
                    addedAt: Date.now()
                };
            }
        } catch (e) {
            console.warn('[MUSIC] play-dl fallback:', e.message);
        }
    }

    // Fallback radio thématique fiable si play-dl indisponible
    let matchedPl = AUTO_PLAYLISTS.lofi;
    if (/rap|hip|drill|trap/i.test(cleanQ)) matchedPl = AUTO_PLAYLISTS.rap;
    else if (/phonk|gaming|bass|hard/i.test(cleanQ)) matchedPl = AUTO_PLAYLISTS.gaming;
    else if (/electro|edm|dance|synth|techno/i.test(cleanQ)) matchedPl = AUTO_PLAYLISTS.synthwave;
    else if (/pop|hit|top|radio/i.test(cleanQ)) matchedPl = AUTO_PLAYLISTS.pop;
    else if (/night|sleep|relax|ambient/i.test(cleanQ)) matchedPl = AUTO_PLAYLISTS.night;

    return {
        id: `trk_${Date.now()}`,
        title: cleanQ.slice(0, 100),
        source: src,
        streamUrl: matchedPl.streamUrl,
        requestedBy: String(requestedBy || 'Admin').slice(0, 32),
        addedAt: Date.now()
    };
}

async function enqueueOrPlay(guild, voiceChannel, query, requestedBy = 'Admin') {
    const state = getOrCreateSession(guild.id);
    if (!state.connection && voiceChannel) {
        await joinChannel(guild, voiceChannel, state.mode247);
    }
    if (!state.connection) throw new Error('Rejoignez un salon vocal ou utilisez /join d\'abord.');

    const track = await resolvePlayableTrack(query, requestedBy);

    if (!state.current) {
        await playTrackInternal(state, track);
    } else {
        state.queue.push(track);
    }
    return { track, state: getState(guild.id) };
}

async function startAutoPlaylist(guild, voiceChannel, playlistId, requestedBy = 'Admin') {
    const pl = AUTO_PLAYLISTS[playlistId] || AUTO_PLAYLISTS.lofi;
    const state = getOrCreateSession(guild.id);
    if (voiceChannel) {
        await joinChannel(guild, voiceChannel, true);
    }
    if (!state.connection) throw new Error('Sélectionnez un salon vocal ou utilisez /join d\'abord.');

    const track = {
        id: `pl_${pl.id}_${Date.now()}`,
        title: pl.name,
        source: pl.source,
        streamUrl: pl.streamUrl,
        requestedBy: String(requestedBy || 'Admin').slice(0, 32),
        addedAt: Date.now()
    };
    // Remplit la file avec la rotation des autres flux pour pouvoir utiliser Skip librement
    state.queue = Object.values(AUTO_PLAYLISTS)
        .filter(x => x.id !== pl.id)
        .slice(0, 5)
        .map(x => ({
            id: `rot_${x.id}_${Date.now()}`,
            title: x.name,
            source: x.source,
            streamUrl: x.streamUrl,
            requestedBy: 'Auto-Rotation',
            addedAt: Date.now()
        }));
    state.loop = true;
    save247Entry(guild.id, { channelId: state.channelId, mode247: true, playlistId: pl.id, volume: state.volume ?? 80 });
    await playTrackInternal(state, track);
    return { playlist: pl, state: getState(guild.id) };
}

function pause(guildId) {
    const state = sessions.get(guildId);
    if (!state) return getState(guildId);
    state.player.pause();
    state.paused = true;
    return getState(guildId);
}

function resume(guildId) {
    const state = sessions.get(guildId);
    if (!state) return getState(guildId);
    state.player.unpause();
    state.paused = false;
    return getState(guildId);
}

function skip(guildId) {
    const state = sessions.get(guildId);
    if (!state) return getState(guildId);
    state.loop = false;
    state.player.stop(true);
    return getState(guildId);
}

function stop(guildId) {
    const state = sessions.get(guildId);
    if (!state) return getState(guildId);
    if (state.ffmpegProc) { try { state.ffmpegProc.kill('SIGKILL'); } catch { } state.ffmpegProc = null; }
    state.queue = [];
    state.current = null;
    state.paused = false;
    state.loop = false;
    state.player.stop(true);
    return getState(guildId);
}

function setVolume(guildId, percent) {
    const state = getOrCreateSession(guildId);
    const v = Math.min(150, Math.max(0, Number(percent) || 80));
    state.volume = v;
    if (state.resource?.volume) {
        try { state.resource.volume.setVolume(v / 100); } catch { }
    }
    return getState(guildId);
}

function toggle247(guildId) {
    const state = getOrCreateSession(guildId);
    state.mode247 = !state.mode247;
    return getState(guildId);
}

function leave(guildId) {
    const state = sessions.get(guildId);
    if (!state) return getState(guildId);
    if (state.ffmpegProc) { try { state.ffmpegProc.kill('SIGKILL'); } catch { } state.ffmpegProc = null; }
    state.mode247 = false;
    state.queue = [];
    state.current = null;
    state.paused = false;
    try { state.player.stop(true); } catch { }
    if (state.connection) {
        try { state.connection.destroy(); } catch { }
    }
    state.connection = null;
    state.channelId = null;
    state.channelName = null;
    save247Entry(guildId, null);
    return getState(guildId);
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

function getState(guildId) {
    const state = sessions.get(guildId);
    return {
        connected: Boolean(state?.connection),
        channelId: state?.channelId || null,
        channelName: state?.channelName || null,
        mode247: state ? Boolean(state.mode247) : true,
        loop: Boolean(state?.loop),
        paused: Boolean(state?.paused),
        volume: state?.volume ?? 80,
        current: state?.current || null,
        queue: (state?.queue || []).slice(0, 15),
        playlists: Object.values(AUTO_PLAYLISTS).map(({ id, name, genre, lang }) => ({ id, name, genre, lang: lang || 'en' }))
    };
}

module.exports = {
    AUTO_PLAYLISTS,
    joinChannel,
    enqueueOrPlay,
    startAutoPlaylist,
    pause,
    resume,
    skip,
    stop,
    setVolume,
    toggle247,
    leave,
    getState,
    restore247Sessions
};
