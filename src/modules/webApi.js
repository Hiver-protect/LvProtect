/**
 * @file webApi.js
 * @description API HTTP temps réel (SSE), authentification Discord OAuth2, profils utilisateurs & gestion complète des serveurs ShieldGuard (zéro dépendance externe).
 */

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');
const zlib = require('zlib');
const database = require('./database');
const cyberSecurity = require('./cyberSecurity');
const {
    ChannelType, PermissionsBitField, PermissionFlagsBits,
    EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
    ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SeparatorSpacingSize,
    MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags
} = require('discord.js');
const BUG_REPORT_CHANNEL_ID = (process.env.BUG_REPORT_CHANNEL_ID || '1577049234677567693').trim();

const DEFAULT_PUBLIC_WEB_URL = 'https://shield-guard-wbsite.vercel.app';
function getWebBaseUrl() {
    const raw = (process.env.WEB_URL || process.env.PUBLIC_WEB_URL || DEFAULT_PUBLIC_WEB_URL).trim().replace(/\/+$/, '');
    return raw || DEFAULT_PUBLIC_WEB_URL;
}

const DANGEROUS_PERMISSIONS = [
    PermissionFlagsBits.Administrator,
    PermissionFlagsBits.ManageGuild,
    PermissionFlagsBits.ManageRoles,
    PermissionFlagsBits.ManageChannels,
    PermissionFlagsBits.ManageWebhooks,
    PermissionFlagsBits.BanMembers,
    PermissionFlagsBits.KickMembers,
    PermissionFlagsBits.ModerateMembers,
    PermissionFlagsBits.ManageMessages,
    PermissionFlagsBits.MentionEveryone
];

function isDangerousRole(role) {
    if (!role || role.managed) return true;
    return Boolean(role.permissions?.any?.(DANGEROUS_PERMISSIONS));
}

const { getConfig, updateConfig, atomicWriteJson } = require('./guildConfig');
const antiAlt = require('./antiAlt');
const antiraid = require('./antiraid');
const welcomeConfig = require('./welcomeConfig');
const ticketConfig = require('./ticketConfig');
const autoResponder = require('./autoResponder');
const quarantineManager = require('./quarantineManager');
const backupManager = require('./backupManager');
const serverStats = require('./serverStats');
const inviteTracker = require('./inviteTracker');
const levelManager = require('./levelManager');
const economyManager = require('./economyManager');
const advancedLogger = require('./advancedLogger');
const tempVoice = require('./tempVoice');
const lockdownStore = require('./lockdownStore');
const musicManager = require('./musicManager');
const warnStore = require('./warnStore');
const giveawayManager = require('./giveawayManager');
const verificationEngine = require('./verificationEngine');
const suggestManager = require('./suggestManager');
const birthdayManager = require('./birthdayManager');
const ticketManager = require('./ticketManager');
const pollManager = require('./pollManager');
const subManager = require('./subscriptionManager');
const globalBanlist = require('./globalBanlist');
const officialStaffBadge = require('./officialStaffBadge');
const { getLanguage, setLanguage } = require('./i18n');
const OWNER_FOUNDER_ID = '741434579570655332';

const PROFILES_PATH = path.join(process.cwd(), 'data', 'web_profiles.json');
const SUPPORT_URL = 'https://discord.gg/xzFhXQU9WR';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 jours

let server = null;
let sseInterval = null;
const sseClients = new Set();
const sessions = new Map();
const oauthStates = new Map();
const rateLimitBuckets = new Map();
let profilesCache = null;

const SESSION_SECRET = process.env.SESSION_SECRET
    || crypto.createHash('sha256').update(process.env.DISCORD_TOKEN || 'shieldguard-web-secret').digest('hex');

function safeCompare(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

function checkRateLimit(key, maxRequests = 60, windowMs = 60 * 1000) {
    const now = Date.now();
    let bucket = rateLimitBuckets.get(key);
    if (!bucket || now - bucket.start >= windowMs) {
        bucket = { start: now, count: 0 };
        rateLimitBuckets.set(key, bucket);
    }
    bucket.count += 1;
    return bucket.count <= maxRequests;
}

function getClientIp(req) {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
    return req.socket?.remoteAddress || 'unknown';
}

function isAllowedOrigin(origin, req) {
    if (!origin) return false;
    try {
        const parsed = new URL(origin);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
        const host = (req?.headers?.host || '').toLowerCase();
        if (host && parsed.host.toLowerCase() === host) return true;
        const h = parsed.hostname.toLowerCase();
        if (h === 'localhost' || h === '127.0.0.1' || h === '::1') return true;
        if (h.endsWith('.github.io') || h.endsWith('.onrender.com') || h.endsWith('.vercel.app')) return true;
        const extra = (process.env.ALLOWED_ORIGINS || process.env.WEB_URL || '')
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);
        for (const item of extra) {
            try {
                if (new URL(item).origin === parsed.origin) return true;
            } catch {}
        }
        return false;
    } catch {
        return false;
    }
}

// Nettoyage périodique des sessions, états OAuth et buckets rate-limit
const webCleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [sid, s] of sessions.entries()) {
        if (now > s.expiresAt) sessions.delete(sid);
    }
    for (const [st, v] of oauthStates.entries()) {
        if (now - v.createdAt > 10 * 60 * 1000) oauthStates.delete(st);
    }
    for (const [k, b] of rateLimitBuckets.entries()) {
        if (now - b.start > 120 * 1000) rateLimitBuckets.delete(k);
    }
}, 10 * 60 * 1000);
if (typeof webCleanupTimer.unref === 'function') webCleanupTimer.unref();

const log = (m) => console.log(`\x1b[36m[WEB-API]\x1b[0m ${m}`);

// ==========================================
// 💾 STOCKAGE PROFILS UTILISATEURS (ATOMIQUE)
// ==========================================
function loadProfiles() {
    if (profilesCache !== null) return profilesCache;
    try {
        if (!fs.existsSync(PROFILES_PATH)) {
            atomicWriteJson(PROFILES_PATH, {});
            profilesCache = {};
            return profilesCache;
        }
        profilesCache = JSON.parse(fs.readFileSync(PROFILES_PATH, 'utf8') || '{}');
    } catch {
        profilesCache = {};
    }
    return profilesCache;
}

function getUserProfilePrefs(userId) {
    const all = loadProfiles();
    return all[userId] || {
        lang: 'fr',
        accent: '#ED4245',
        compact: false,
        bio: '',
        customTitle: '',
        bannerStyle: 'crimson',
        bannerImage: '',
        pinnedGuilds: [],
        updatedAt: null
    };
}

function updateUserProfilePrefs(userId, patch) {
    const all = loadProfiles();
    const current = getUserProfilePrefs(userId);
    const allowedAccent = /^#[0-9a-fA-F]{6}$/.test(patch.accent || '') ? patch.accent : current.accent;
    const validBanners = ['crimson', 'indigo', 'emerald', 'gold', 'violet', 'obsidian'];
    const bannerImg = typeof patch.bannerImage === 'string' && /^https?:\/\//i.test(patch.bannerImage.trim())
        ? patch.bannerImage.trim().slice(0, 300)
        : (patch.bannerImage === '' ? '' : (current.bannerImage || ''));
    const updated = {
        lang: patch.lang === 'en' ? 'en' : (patch.lang === 'fr' ? 'fr' : current.lang),
        accent: allowedAccent,
        compact: typeof patch.compact === 'boolean' ? patch.compact : current.compact,
        bio: typeof patch.bio === 'string' ? patch.bio.trim().slice(0, 220) : current.bio,
        customTitle: typeof patch.customTitle === 'string' ? patch.customTitle.trim().slice(0, 28) : (current.customTitle || ''),
        bannerStyle: validBanners.includes(patch.bannerStyle) ? patch.bannerStyle : (current.bannerStyle || 'crimson'),
        bannerImage: bannerImg,
        pinnedGuilds: Array.isArray(patch.pinnedGuilds) ? patch.pinnedGuilds.slice(0, 12).map(String) : current.pinnedGuilds,
        updatedAt: Date.now()
    };
    all[userId] = updated;
    profilesCache = all;
    try {
        atomicWriteJson(PROFILES_PATH, all);
    } catch (e) {
        log(`Erreur sauvegarde web_profiles: ${e.message}`);
    }
    return updated;
}

// ==========================================
// 🔐 SESSIONS SIGNÉES HMAC
// ==========================================
function createSession(user, guilds) {
    const sid = crypto.randomBytes(24).toString('hex');
    const sig = crypto.createHmac('sha256', SESSION_SECRET).update(sid).digest('hex').slice(0, 24);
    const token = `${sid}.${sig}`;
    sessions.set(sid, {
        user,
        guilds,
        createdAt: Date.now(),
        expiresAt: Date.now() + SESSION_TTL_MS
    });
    return token;
}

function getSessionFromReq(req) {
    let token = null;
    const auth = req.headers.authorization || '';
    if (auth.startsWith('Bearer ')) {
        token = auth.slice(7).trim();
    } else if (req.headers.cookie) {
        const match = req.headers.cookie.match(/(?:^|;\s*)sg_session=([^;]+)/);
        if (match) token = decodeURIComponent(match[1]);
    }
    if (!token || !token.includes('.')) return null;

    const [sid, sig] = token.split('.');
    const expected = crypto.createHmac('sha256', SESSION_SECRET).update(sid).digest('hex').slice(0, 24);
    if (!safeCompare(sig, expected)) return null;

    const sess = sessions.get(sid);
    if (!sess) return null;
    if (Date.now() > sess.expiresAt) {
        sessions.delete(sid);
        return null;
    }
    return { sid, ...sess };
}

function hasManagePermission(permBitfieldStr) {
    try {
        const bits = BigInt(permBitfieldStr || '0');
        const ADMIN = 0x8n;
        const MANAGE_GUILD = 0x20n;
        return (bits & ADMIN) === ADMIN || (bits & MANAGE_GUILD) === MANAGE_GUILD;
    } catch {
        return false;
    }
}

function userCanManageGuild(session, guildId, client) {
    if (!session) return false;
    const oauthGuild = (session.guilds || []).find(g => g.id === guildId);
    if (oauthGuild && (oauthGuild.owner || hasManagePermission(oauthGuild.permissions))) {
        return true;
    }
    const liveGuild = client?.guilds?.cache?.get(guildId);
    if (liveGuild) {
        if (liveGuild.ownerId === session.user?.id) return true;
        const member = liveGuild.members.cache.get(session.user?.id);
        if (member && (member.permissions.has(PermissionsBitField.Flags.Administrator) || member.permissions.has(PermissionsBitField.Flags.ManageGuild))) {
            return true;
        }
    }
    return false;
}

// ==========================================
// 📊 SNAPSHOTS TEMPS RÉEL & SCORE D'AUDIT
// ==========================================
function getInviteUrl(client) {
    const clientId = client?.user?.id || process.env.DISCORD_CLIENT_ID || process.env.CLIENT_ID || '123456789012345678';
    return `https://discord.com/oauth2/authorize?client_id=${clientId}&permissions=8&scope=bot%20applications.commands`;
}

function buildStatsPayload(client) {
    const guilds = client?.guilds?.cache;
    const totalServers = guilds ? guilds.size : 0;
    const totalMembers = guilds ? guilds.reduce((acc, g) => acc + (g.memberCount || 0), 0) : 0;
    const totalChannels = client?.channels?.cache ? client.channels.cache.size : 0;
    const totalCommands = client?.commands ? client.commands.size : 33;
    const totalEvents = client?._loadedEvents ? client._loadedEvents.size : 25;
    const ping = Math.max(0, Math.round(client?.ws?.ping || 0));
    const totalMem = os.totalmem();
    const usedMem = totalMem - os.freemem();

    return {
        status: client?.isReady?.() ? 'online' : 'starting',
        version: '10.0.0',
        botName: client?.user?.username || 'ShieldGuard',
        botTag: client?.user?.tag || 'ShieldGuard#0000',
        botId: client?.user?.id || process.env.DISCORD_CLIENT_ID || null,
        avatar: client?.user?.displayAvatarURL?.({ size: 256 }) || null,
        banner: client?.user?.bannerURL?.({ size: 2048, extension: 'png' }) || null,
        servers: totalServers,
        members: totalMembers,
        channels: totalChannels,
        commands: totalCommands,
        events: totalEvents,
        ping,
        uptimeMs: client?.uptime || 0,
        startedAt: client?.uptime ? (Date.now() - client.uptime) : Date.now(),
        ramBotMB: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        ramHostPercent: Math.min(100, Math.round((usedMem / totalMem) * 100)),
        cpuLoad: Number(os.loadavg()[0].toFixed(2)),
        nodeVersion: process.version,
        database: (() => {
            const st = database.getDbStatus();
            return { enabled: st.enabled, connected: st.connected, database: st.database, syncedKeys: st.syncedKeys, latencyMs: st.latencyMs, lastSyncAt: st.lastSyncAt };
        })(),
        staffTeam: (() => {
            const FOUNDER_ID = '741434579570655332';
            const OFFICIAL_GUILD_ID = process.env.SUPPORT_GUILD_ID || '1577049234048417885';
            const list = [];
            const seen = new Set();
            try {
                const g = client?.guilds?.cache?.get(OFFICIAL_GUILD_ID)
                    || client?.guilds?.cache?.find(x => x.ownerId === FOUNDER_ID || x.members?.cache?.has(FOUNDER_ID));
                if (g) {
                    const founderM = g.members.cache.get(FOUNDER_ID);
                    if (founderM && founderM.user) {
                        seen.add(FOUNDER_ID);
                        list.push({
                            id: FOUNDER_ID,
                            name: founderM.displayName || founderM.user.globalName || founderM.user.username,
                            username: founderM.user.username,
                            avatar: founderM.user.displayAvatarURL({ size: 256, extension: 'png' }),
                            role: '💎 Fondateur & Lead Dev',
                            roleEn: '💎 Founder & Lead Dev',
                            color: '#F5C443',
                            isFounder: true
                        });
                    }
                    const staffCandidates = [...g.members.cache.values()]
                        .filter(m => !m.user?.bot && !seen.has(m.id))
                        .filter(m =>
                            m.permissions?.has(PermissionFlagsBits.Administrator)
                            || m.permissions?.has(PermissionFlagsBits.ManageGuild)
                            || m.permissions?.has(PermissionFlagsBits.ModerateMembers)
                            || m.roles?.cache?.some(r => /fondateur|owner|admin|staff|mod|dev|support|helper|gérant|responsable/i.test(r.name))
                        )
                        .sort((a, b) => (b.roles?.highest?.position || 0) - (a.roles?.highest?.position || 0))
                        .slice(0, 7);
                    for (const m of staffCandidates) {
                        seen.add(m.id);
                        const topRole = m.roles?.highest;
                        const roleName = (topRole && topRole.name !== '@everyone') ? topRole.name : 'Staff ShieldGuard';
                        const hex = topRole && topRole.color ? `#${topRole.color.toString(16).padStart(6, '0')}` : '#38BDF8';
                        list.push({
                            id: m.id,
                            name: m.displayName || m.user.globalName || m.user.username,
                            username: m.user.username,
                            avatar: m.user.displayAvatarURL({ size: 256, extension: 'png' }),
                            role: `🛡️ ${roleName}`,
                            roleEn: `🛡️ ${roleName}`,
                            color: hex,
                            isFounder: false
                        });
                    }
                }
            } catch {}
            return list;
        })(),
        inviteUrl: getInviteUrl(client),
        supportUrl: SUPPORT_URL,
        activeGuilds: guilds ? [...guilds.values()].map(g => ({
            id: g.id,
            name: g.name,
            icon: g.iconURL?.({ size: 128 }) || null,
            memberCount: g.memberCount || 0,
            ownerId: g.ownerId || null,
            securityScore: (() => { try { return computeSecurityAudit(g.id, g).score; } catch { return 0; } })()
        })) : [],
        oauthConfigured: Boolean((process.env.DISCORD_CLIENT_ID || client?.user?.id) && process.env.DISCORD_CLIENT_SECRET),
        billing: {
            paypalEmail: (process.env.PAYPAL_EMAIL || 'jdp8532@gmail.com').trim(),
            paypalClientId: (process.env.PAYPAL_CLIENT_ID || 'BAAZDTQjCuct8y8KB8G8NOMNbBlGYpu2Qk-T8gwAhajcD7jm0bO9ElfXU290CvCsHOQfk0jYHeatRmFul4').trim(),
            stripePremiumUrl: (process.env.STRIPE_PREMIUM_URL || '').trim() || null,
            stripeVipUrl: (process.env.STRIPE_VIP_URL || '').trim() || null,
            plans: subManager.PLANS
        },
        timestamp: Date.now()
    };
}

function computeSecurityScore(guildId, gConf, tConf) {
    let score = 0;
    const checks = [
        { key: 'antiRaid', pts: 15, ok: Boolean(gConf.antiRaid) },
        { key: 'antiNuke', pts: 15, ok: Boolean(gConf.antiNuke) },
        { key: 'antiBot', pts: 10, ok: Boolean(gConf.antiBot) },
        { key: 'antiLink', pts: 10, ok: Boolean(gConf.antiLink) },
        { key: 'antiSpam', pts: 10, ok: Boolean(gConf.antiSpam) },
        { key: 'protectServer', pts: 15, ok: Boolean(gConf.protectServer) },
        { key: 'honeypot', pts: 10, ok: Boolean(gConf.honeypotChannel) },
        { key: 'logs', pts: 15, ok: Boolean(gConf.logChannel || (gConf.advancedLogs && Object.values(gConf.advancedLogs).some(Boolean))) }
    ];
    for (const c of checks) {
        if (c.ok) score += c.pts;
    }
    return { score, checks, hasTickets: Boolean(tConf?.categoryId) };
}

const guildMembersWarmup = new Map();

function buildGuildDashboardPayload(guild, client) {
    // Pré-chargement non-bloquant des vrais membres Discord (1x / 5 min) pour que la Vue Virtuelle affiche tout le serveur
    const lastWarm = guildMembersWarmup.get(guild.id) || 0;
    if (Date.now() - lastWarm > 5 * 60 * 1000 && guild.members.cache.size < Math.min(guild.memberCount || 0, 50)) {
        guildMembersWarmup.set(guild.id, Date.now());
        guild.members.fetch({ limit: 60 }).catch(() => {});
    }

    const gConf = getConfig(guild.id) || {};
    const wConf = welcomeConfig.get(guild.id) || {};
    const tConf = ticketConfig.getTicketConfig(guild.id);
    const ecoConf = economyManager.getEcoConfig(guild.id);
    const triggers = autoResponder.listTriggers(guild.id);
    const quarantined = quarantineManager.listQuarantined(guild.id);
    const backups = typeof backupManager.listBackups === 'function' ? backupManager.listBackups(guild.id) : [];
    const topInvites = inviteTracker.getLeaderboard(guild.id, 10);
    const topLevelsRaw = typeof levelManager.getLeaderboard === 'function' ? levelManager.getLeaderboard(guild.id, 10) : [];
    const topLevels = topLevelsRaw.map(e => {
        const m = guild.members.cache.get(e.userId);
        return {
            ...e,
            username: m?.displayName || m?.user?.username || `Membre ${e.userId.slice(-4)}`,
            avatar: m?.user?.displayAvatarURL?.({ size: 64 }) || null
        };
    });
    const topEconomy = economyManager.getEconomyLeaderboard(guild.id, 10).map(e => {
        const m = guild.members.cache.get(e.userId);
        return {
            ...e,
            username: m?.displayName || m?.user?.username || `Membre ${e.userId.slice(-4)}`,
            avatar: m?.user?.displayAvatarURL?.({ size: 64 }) || null
        };
    });
    const audit = computeSecurityScore(guild.id, gConf, tConf);

    // Scan Sécurité Profond en direct (/scan)
    const everyonePerms = guild.roles.everyone?.permissions;
    const everyoneDangerous = [];
    if (everyonePerms?.has(PermissionFlagsBits.Administrator)) everyoneDangerous.push('Administrator');
    if (everyonePerms?.has(PermissionFlagsBits.MentionEveryone)) everyoneDangerous.push('MentionEveryone');
    if (everyonePerms?.has(PermissionFlagsBits.ManageChannels)) everyoneDangerous.push('ManageChannels');
    if (everyonePerms?.has(PermissionFlagsBits.ManageRoles)) everyoneDangerous.push('ManageRoles');
    if (everyonePerms?.has(PermissionFlagsBits.ManageWebhooks)) everyoneDangerous.push('ManageWebhooks');
    const adminRolesCount = [...guild.roles.cache.values()].filter(ro => !ro.managed && ro.id !== guild.id && ro.permissions.has(PermissionFlagsBits.Administrator)).length;
    const botsCount = [...guild.members.cache.values()].filter(m => m.user?.bot).length;
    const deepScan = {
        everyoneDangerous,
        adminRolesCount,
        botsCount,
        verificationLevel: guild.verificationLevel ?? 0,
        hasHoneypot: Boolean(gConf.honeypotChannel),
        hasLogs: Boolean(gConf.logChannel || (gConf.advancedLogs && Object.values(gConf.advancedLogs).some(Boolean)))
    };

    const textChannels = [];
    const voiceChannels = [];
    const categories = [];

    for (const ch of guild.channels.cache.values()) {
        const rawPos = Number(ch.rawPosition ?? 0);
        if (ch.type === ChannelType.GuildText || ch.type === ChannelType.GuildAnnouncement || ch.type === ChannelType.GuildForum) {
            textChannels.push({ id: ch.id, name: ch.name, parentId: ch.parentId, rawPosition: rawPos, type: ch.type });
        } else if (ch.type === ChannelType.GuildVoice || ch.type === ChannelType.GuildStageVoice) {
            voiceChannels.push({ id: ch.id, name: ch.name, parentId: ch.parentId, rawPosition: rawPos, type: ch.type });
        } else if (ch.type === ChannelType.GuildCategory) {
            categories.push({ id: ch.id, name: ch.name, rawPosition: rawPos });
        }
    }
    const sortByPos = (a, b) => (a.rawPosition - b.rawPosition) || String(a.id).localeCompare(String(b.id));
    textChannels.sort(sortByPos);
    voiceChannels.sort(sortByPos);
    categories.sort(sortByPos);

    const roles = [];
    for (const r of guild.roles.cache.values()) {
        if (r.id === guild.id || r.managed) continue;
        roles.push({
            id: r.id,
            name: r.name,
            color: r.hexColor,
            position: r.position,
            hoist: Boolean(r.hoist),
            dangerous: isDangerousRole(r)
        });
    }
    roles.sort((a, b) => b.position - a.position);

    const quarantinedSet = new Set((quarantined || []).map(q => q.userId));
    const members = [];
    for (const m of guild.members.cache.values()) {
        if (members.length >= 80) break;
        const u = m.user;
        if (!u) continue;
        const lvl = typeof levelManager.getUserProfile === 'function' ? levelManager.getUserProfile(guild.id, u.id) : { level: 0 };
        const ecoW = economyManager.getWallet(guild.id, u.id);
        const inv = typeof inviteTracker.getUserInvites === 'function' ? inviteTracker.getUserInvites(guild.id, u.id) : { total: 0 };
        const hoistedRoles = m.roles?.cache
            ? [...m.roles.cache.values()].filter(r => r.id !== guild.id && r.hoist).sort((a, b) => b.position - a.position)
            : [];
        const topHoist = hoistedRoles[0] || null;
        const rawStatus = m.presence?.status || (u.bot ? 'online' : 'offline');
        const dispColor = m.displayHexColor && m.displayHexColor !== '#000000' ? m.displayHexColor : null;
        members.push({
            id: u.id,
            username: u.username,
            globalName: m.displayName || u.globalName || u.username,
            avatar: u.displayAvatarURL({ size: 128 }),
            bot: Boolean(u.bot),
            status: rawStatus,
            displayColor: dispColor,
            hoistRoleId: topHoist ? topHoist.id : null,
            hoistRoleName: topHoist ? topHoist.name : null,
            hoistRolePos: topHoist ? topHoist.position : -1,
            joinedAt: m.joinedTimestamp || null,
            createdAt: u.createdTimestamp || null,
            roles: m.roles?.cache ? m.roles.cache.filter(r => r.id !== guild.id).map(r => r.id).slice(0, 8) : [],
            timedOutUntil: m.communicationDisabledUntilTimestamp && m.communicationDisabledUntilTimestamp > Date.now() ? m.communicationDisabledUntilTimestamp : null,
            isQuarantined: quarantinedSet.has(u.id),
            warnsCount: warnStore.getWarns(guild.id, u.id).length,
            level: lvl.level || 0,
            voiceMinutes: lvl.voiceMinutes || 0,
            balance: ecoW.balance || 0,
            bank: ecoW.bank || 0,
            invites: inv.total || 0
        });
    }
    const statusWeight = (st) => (st === 'online' ? 0 : st === 'idle' ? 1 : st === 'dnd' ? 2 : 3);
    members.sort((a, b) =>
        (b.hoistRolePos - a.hoistRolePos) ||
        (statusWeight(a.status) - statusWeight(b.status)) ||
        (a.globalName || '').localeCompare(b.globalName || '')
    );

    // Helper d'extraction texte Discord Components V2 (Container / Section / TextDisplay)
    const extractComponentsV2Text = (comps, out = []) => {
        if (!Array.isArray(comps)) return out;
        for (const c of comps) {
            if (!c) continue;
            if (typeof c.content === 'string' && c.content.trim()) out.push(c.content.trim());
            if (Array.isArray(c.components)) extractComponentsV2Text(c.components, out);
            if (c.accessory && typeof c.accessory.content === 'string') out.push(c.accessory.content.trim());
        }
        return out;
    };

    // Derniers messages réels en cache par salon textuel (pour la Vue Discord Virtuelle en temps réel)
    const channelMessages = {};
    let chMsgCount = 0;
    for (const ch of guild.channels.cache.values()) {
        if (!ch.isTextBased?.() || !ch.messages?.cache?.size) continue;
        if (chMsgCount >= 30) break;
        const msgs = [...ch.messages.cache.values()]
            .sort((a, b) => a.createdTimestamp - b.createdTimestamp)
            .slice(-20)
            .map(m => {
                const v2Lines = extractComponentsV2Text(m.components || []);
                return {
                    id: m.id,
                    author: m.member?.displayName || m.author?.globalName || m.author?.username || 'Membre',
                    avatar: m.author?.displayAvatarURL?.({ size: 64 }) || null,
                    bot: Boolean(m.author?.bot),
                    content: String(m.content || '').slice(0, 600),
                    v2Text: v2Lines.length ? v2Lines.join('\n').slice(0, 800) : '',
                    timestamp: m.createdTimestamp,
                    embeds: (m.embeds || []).slice(0, 2).map(e => ({
                        title: e.title ? String(e.title).slice(0, 140) : '',
                        description: e.description ? String(e.description).slice(0, 320) : '',
                        color: e.hexColor || '#5865F2'
                    })),
                    image: m.attachments?.first?.()?.url || m.embeds?.[0]?.image?.url || null
                };
            });
        if (msgs.length > 0) {
            channelMessages[ch.id] = msgs;
            chMsgCount++;
        }
    }

    return {
        guild: {
            id: guild.id,
            name: guild.name,
            icon: guild.iconURL({ dynamic: true, size: 256 }),
            memberCount: guild.memberCount,
            boostCount: guild.premiumSubscriptionCount || 0,
            boostTier: guild.premiumTier || 0,
            channelCount: guild.channels.cache.size,
            roleCount: guild.roles.cache.size,
            ownerId: guild.ownerId,
            createdTimestamp: guild.createdTimestamp
        },
        audit,
        deepScan,
        cyberDefense: (() => {
            try { return typeof cyberSecurity?.getCyberStats === 'function' ? cyberSecurity.getCyberStats(guild.id) : { totalBlocked: 0, byType: {}, recent: [] }; }
            catch { return { totalBlocked: 0, byType: {}, recent: [] }; }
        })(),
        antiRaidTelemetry: (() => {
            try { return typeof antiraid?.getAntiRaidTelemetry === 'function' ? antiraid.getAntiRaidTelemetry(guild.id) : { raidActive: false, remainingSeconds: 0, wavesBlocked: 0, raidersNeutralized: 0, chatRaidsBlocked: 0, cloneWavesBlocked: 0, recent: [] }; }
            catch { return { raidActive: false, remainingSeconds: 0, wavesBlocked: 0, raidersNeutralized: 0, chatRaidsBlocked: 0, cloneWavesBlocked: 0, recent: [] }; }
        })(),
        verifyStats: (() => {
            try { return typeof verificationEngine?.getVerifyStats === 'function' ? verificationEngine.getVerifyStats(guild.id) : { verified: 0, failed: 0 }; }
            catch { return { verified: 0, failed: 0 }; }
        })(),
        lockdownActive: typeof lockdownStore.isLocked === 'function' ? lockdownStore.isLocked(guild.id) : false,
        config: {
            lang: getLanguage(guild.id),
            timezone: gConf.timezone || 'UTC+0',
            nightMode: gConf.nightMode || false,
            antiRaid: gConf.antiRaid !== false,
            raidThreshold: gConf.raidThreshold || 6,
            raidAction: gConf.raidAction || 'timeout',
            antiNuke: gConf.antiNuke !== false,
            antiNukeAction: gConf.antiNukeAction || 'strip',
            antiBot: gConf.antiBot !== false,
            antiLink: gConf.antiLink !== false,
            antiSpam: gConf.antiSpam !== false,
            antiMention: gConf.antiMention !== false,
            antiGhostPing: Boolean(gConf.antiGhostPing),
            aiModEnabled: gConf.aiModEnabled !== false,
            quarantineRole: gConf.quarantineRole || null,
            protectServer: Boolean(gConf.protectServer),
            warnTiers: gConf.warnTiers || 'normal',
            honeypotChannel: gConf.honeypotChannel || null,
            logChannel: gConf.logChannel || null,
            advancedLogs: { ...(gConf.logsChannels || {}), ...(gConf.advancedLogs || {}) },
            logsDisabled: gConf.logsDisabled || {},
            tempVoiceHub: gConf.tempVoiceHub || null,
            tempVoiceCategory: gConf.tempVoiceCategory || null,
            tempVoicePanelChannel: gConf.tempVoicePanelChannel || null,
            autoroles: gConf.autoroles || { members: [], bots: [] },
            badWords: Array.isArray(gConf.badWords) ? gConf.badWords : [],
            minAccountAgeDays: gConf.minAccountAgeDays || 0,
            antiAlt: antiAlt.getAntiAltConfig(guild.id),
            antiAltStats: antiAlt.getGuildAltStats(guild.id),
            automodBypassChannels: Array.isArray(gConf.automodBypassChannels) ? gConf.automodBypassChannels : [],
            automodBypassRoles: Array.isArray(gConf.automodBypassRoles) ? gConf.automodBypassRoles : [],
            levelsEnabled: gConf.levelsEnabled !== false,
            voiceXpEnabled: gConf.voiceXpEnabled !== false,
            voiceSoloXp: gConf.voiceSoloXp === true,
            voiceXpPerMin: gConf.voiceXpPerMin || 12,
            msgXpMin: gConf.msgXpMin || 15,
            msgXpMax: gConf.msgXpMax || 25,
            xpCooldownSec: gConf.xpCooldownSec || 60,
            boosterXpBonus: Number.isFinite(Number(gConf.boosterXpBonus)) ? Number(gConf.boosterXpBonus) : 25,
            xpMultiplier: gConf.xpMultiplier || 1,
            xpIgnoredChannels: Array.isArray(gConf.xpIgnoredChannels) ? gConf.xpIgnoredChannels : [],
            xpIgnoredRoles: Array.isArray(gConf.xpIgnoredRoles) ? gConf.xpIgnoredRoles : [],
            levelUpDm: gConf.levelUpDm === true,
            rankCardStyle: gConf.rankCardStyle || 'sapphire',
            rankCardAccent: gConf.rankCardAccent || '',
            rankCardBg: gConf.rankCardBg || '',
            afkVoiceChannelId: gConf.afkVoiceChannelId || guild.afkChannelId || null,
            discordAfkChannelId: guild.afkChannelId || null,
            discordAfkTimeout: guild.afkTimeout || 300,
            levelChannel: gConf.levelChannel || null,
            levelUpMessage: gConf.levelUpMessage || '',
            levelRewards: gConf.levelRewards || {},
            starboardChannel: gConf.starboardChannel || null,
            starboardThreshold: gConf.starboardThreshold || 3,
            birthdayChannel: gConf.birthdayChannel || null,
            suggestChannel: gConf.suggestChannel || null
        },
        economy: ecoConf,
        topEconomy,
        welcome: wConf,
        music: musicManager.getState(guild.id),
        channelMessages,
        tickets: tConf,
        autoResponder: triggers,
        recentLogs: advancedLogger.getRecentLogs(guild.id, 30),
        activity: getActivity(guild.id),
        members,
        quarantine: quarantined,
        backups: backups.slice(0, 10),
        giveaways: typeof giveawayManager.listGuildGiveaways === 'function' ? giveawayManager.listGuildGiveaways(guild.id).slice(0, 12) : [],
        polls: typeof pollManager.listGuildPolls === 'function' ? pollManager.listGuildPolls(guild.id).slice(0, 12) : [],
        verification: verificationEngine.getConfigSync(guild.id),
        suggestions: typeof suggestManager.listGuildSuggestions === 'function' ? suggestManager.listGuildSuggestions(guild.id).slice(0, 20) : [],
        birthdays: typeof birthdayManager.getUpcomingBirthdays === 'function'
            ? birthdayManager.getUpcomingBirthdays(guild.id, 10).map(b => {
                const m = guild.members.cache.get(b.userId);
                return { ...b, username: m?.user?.globalName || m?.user?.username || `Membre ${b.userId.slice(-4)}` };
            })
            : [],
        openTickets: Array.from(guild.channels.cache.values())
            .filter(ch => ticketManager.isTicketChannel(ch))
            .map(ch => ({
                id: ch.id,
                name: ch.name,
                ownerId: ticketManager.extractOwnerId(ch),
                claimedBy: (ch.topic?.match(/Claimed:(\d{17,20})/) || [])[1] || null,
                locked: Boolean(ch.topic?.includes('Locked:true')),
                createdAt: ch.createdTimestamp
            }))
            .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
            .slice(0, 25),
        serverGuard: {
            enabled: Boolean(gConf.protectServer),
            whitelist: Array.isArray(gConf.protectWhitelist) ? gConf.protectWhitelist : [],
            protectedChannels: Array.isArray(gConf.protectedChannels) ? gConf.protectedChannels : [],
            protectedCategories: Array.isArray(gConf.protectedCategories) ? gConf.protectedCategories : []
        },
        notifications: {
            enabled: Boolean(gConf.notifications?.enabled),
            channelId: gConf.notifications?.channelId || gConf.logChannel || null,
            mentionRoleId: gConf.notifications?.mentionRoleId || null,
            cooldownSeconds: Number(gConf.notifications?.cooldownSeconds || 0),
            raidAlerts: gConf.notifications?.raidAlerts !== false,
            nukeAlerts: gConf.notifications?.nukeAlerts !== false,
            dlpAlerts: gConf.notifications?.dlpAlerts !== false,
            banKickAlerts: gConf.notifications?.banKickAlerts !== false,
            boostAlerts: gConf.notifications?.boostAlerts !== false,
            ticketAlerts: gConf.notifications?.ticketAlerts !== false,
            memberJoinLeaveAlerts: Boolean(gConf.notifications?.memberJoinLeaveAlerts),
            levelUpAlerts: Boolean(gConf.notifications?.levelUpAlerts),
            socialFeeds: Array.isArray(gConf.notifications?.socialFeeds) ? gConf.notifications.socialFeeds : []
        },
        subscription: subManager.getGuildSubscription(guild.id, guild.ownerId),
        premiumConfig: {
            aiModEnabled: Boolean(gConf.aiModEnabled),
            aiModSensitivity: gConf.aiModSensitivity || 'medium',
            aiModAction: gConf.aiModAction || 'timeout',
            autoDjEnabled: Boolean(gConf.autoDjEnabled),
            predictiveAntiRaid: Boolean(gConf.predictiveAntiRaid),
            welcomeGifUrl: gConf.welcomeGifUrl || '',
            voiceRecapChannel: gConf.voiceRecapChannel || null,
            autoBackupEnabled: Boolean(gConf.autoBackupEnabled),
            autoBackupHours: Number(gConf.autoBackupHours) || 6,
            htmlTranscripts: tConf.htmlTranscripts !== false,
            globalBanlistEnabled: Boolean(gConf.globalBanlistEnabled),
            globalBanlist: globalBanlist.listGlobalBans(20),
            globalBanStats: globalBanlist.getGlobalStats(),
            lastVipScan: (global.__sgLastVipScans && global.__sgLastVipScans.get(guild.id)) || null,
            aiStats: (() => { try { return require('./aiModeration').getAiStats(guild.id); } catch { return { blocked: 0, categories: {}, recent: [] }; } })(),
            customBotName: gConf.customBotName || '',
            customBotColor: gConf.customBotColor || '#ED4245',
            customBotFooter: gConf.customBotFooter || '',
            privateApiEnabled: Boolean(gConf.privateApiEnabled),
            privateApiKey: gConf.privateApiKey || '',
            savedTranscripts: (() => {
                try {
                    const dir = path.join(process.cwd(), 'data', 'transcripts', guild.id);
                    if (!fs.existsSync(dir)) return [];
                    return fs.readdirSync(dir).filter(f => f.endsWith('.html')).sort().reverse().slice(0, 15);
                } catch { return []; }
            })(),
            billingHistory: (() => {
                try {
                    const p = path.join(process.cwd(), 'data', 'billing_orders.json');
                    if (!fs.existsSync(p)) return [];
                    const all = JSON.parse(fs.readFileSync(p, 'utf8') || '{}');
                    return Object.values(all)
                        .filter(o => o && o.guildId === guild.id)
                        .sort((a, b) => (b.at || 0) - (a.at || 0))
                        .slice(0, 12)
                        .map(o => ({
                            orderId: o.orderId,
                            tier: o.tier,
                            billingCycle: o.billingCycle,
                            amount: o.amount,
                            currency: o.currency || 'USD',
                            verifiedStatus: o.verifiedStatus || 'COMPLETED',
                            at: o.at
                        }));
                } catch { return []; }
            })()
        },
        topInvites,
        topLevels,
        resources: {
            textChannels: textChannels.sort((a, b) => a.name.localeCompare(b.name)),
            voiceChannels: voiceChannels.sort((a, b) => a.name.localeCompare(b.name)),
            categories: categories.sort((a, b) => a.name.localeCompare(b.name)),
            roles
        }
    };
}

// ==========================================
// 🧾 JOURNAL D'ACTIVITÉ (audit des actions faites depuis le panel web)
// ==========================================
const ACTIVITY_PATH = path.join(process.cwd(), 'data', 'web_activity.json');
let activityCache = null;

function loadActivity() {
    if (activityCache !== null) return activityCache;
    try {
        activityCache = fs.existsSync(ACTIVITY_PATH) ? JSON.parse(fs.readFileSync(ACTIVITY_PATH, 'utf8') || '{}') : {};
    } catch {
        activityCache = {};
    }
    return activityCache;
}

function getActivity(guildId, limit = 25) {
    const all = loadActivity();
    return (all[guildId] || []).slice(0, limit);
}

function logActivity(guildId, entry) {
    const all = loadActivity();
    const list = all[guildId] || [];
    list.unshift({ ...entry, at: Date.now() });
    all[guildId] = list.slice(0, 50);
    activityCache = all;
    try { atomicWriteJson(ACTIVITY_PATH, all); } catch {}
}

const SECTION_LABELS = {
    security: 'Sécurité', automod: 'Auto-Mod', verification: 'Vérification Captcha', premium: 'Premium & VIP Elite', tickets: 'Tickets Pro', 'voice-logs': 'Vocaux & Logs',
    welcome: 'Bienvenue & Rôles', community: 'Communauté', economy: 'Économie & Boutique',
    levels: 'Niveaux & XP Vocal', actions: 'Action rapide'
};

// ==========================================
// 🔁 APPLICATION UNIFIÉE D'UN PATCH SERVEUR (Web HTTP direct OU Queue Sync Render)
// ==========================================
async function sendWebBugReportToDiscord(client, report) {
    const chId = BUG_REPORT_CHANNEL_ID || '1577049234677567693';
    const channel = client?.channels?.cache?.get(chId) || await client?.channels?.fetch?.(chId).catch(() => null);
    if (!channel || !channel.isTextBased()) {
        throw new Error(`Salon de signalement introuvable (${chId}).`);
    }

    const sevMap = {
        critical: { label: '🔴 CRITIQUE', color: 0xEF4444 },
        high:     { label: '🟠 IMPORTANT', color: 0xF97316 },
        medium:   { label: '🟡 MOYEN', color: 0xF59E0B },
        low:      { label: '🟢 MINEUR', color: 0x10B981 }
    };
    const catMap = {
        website: '🌐 Site Web / Dashboard',
        bot: '🤖 Bot Discord / Commandes',
        security: '🛡️ Sécurité / Anti-Raid',
        music: '🎵 Studio Musique HD',
        tickets: '🎫 Tickets / Économie',
        billing: '👑 Premium / Paiement',
        other: '✨ Suggestion / Autre'
    };

    const sev = sevMap[String(report.severity || 'medium').toLowerCase()] || sevMap.medium;
    const catLabel = catMap[String(report.category || 'website').toLowerCase()] || catMap.website;
    const reportId = String(report.id || `BUG-${crypto.randomBytes(2).toString('hex').toUpperCase()}`).slice(0, 24);
    const title = String(report.title || 'Sans titre').trim().slice(0, 120);
    const description = String(report.description || 'Aucune description').trim().slice(0, 1600);
    const contact = String(report.contact || '').trim().slice(0, 80);
    const userId = /^\d{17,20}$/.test(String(report.userId || '')) ? String(report.userId) : null;
    const userTag = String(report.userTag || '').trim().slice(0, 80);
    const reporterLine = userId
        ? `<@${userId}> (\`${userTag || userId}\`)`
        : (contact ? `\`${contact}\` (Visiteur Web)` : 'Visiteur Web anonyme');
    const pageUrl = String(report.pageUrl || '#home').trim().slice(0, 180);
    const viewport = String(report.viewport || 'N/A').trim().slice(0, 40);
    const theme = String(report.theme || 'carbon').trim().slice(0, 24);
    const langCode = String(report.lang || 'fr').toUpperCase().slice(0, 5);
    const guildId = /^\d{17,20}$/.test(String(report.guildId || '')) ? String(report.guildId) : null;
    const screenshotUrl = /^https?:\/\/[^\s<>"]{6,500}$/i.test(String(report.screenshotUrl || '').trim())
        ? String(report.screenshotUrl).trim()
        : null;

    const container = new ContainerBuilder()
        .setAccentColor(sev.color)
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `# 🐛 Nouveau Signalement de Bug • \`${reportId}\`\n` +
                `**Priorité :** ${sev.label}  •  **Catégorie :** ${catLabel}\n` +
                `**Signalé par :** ${reporterLine}  •  <t:${Math.floor(Date.now() / 1000)}:R>`
            )
        )
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `### 📌 ${title}\n${description}`
            )
        )
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `-# 🔍 **Contexte Web** • Page : \`${pageUrl}\` • Langue : \`${langCode}\` • Thème : \`${theme}\` • Écran : \`${viewport}\`${guildId ? ` • Serveur : \`${guildId}\`` : ''}`
            )
        );

    if (screenshotUrl) {
        try {
            container.addMediaGalleryComponents(
                new MediaGalleryBuilder().addItems(
                    new MediaGalleryItemBuilder().setURL(screenshotUrl).setDescription(`Capture ${reportId}`)
                )
            );
        } catch {}
    }

    await channel.send({
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] }
    });
    log(`🐛 Signalement ${reportId} envoyé sur le salon ${chId} (${title})`);
    return { ok: true, id: reportId, channelId: chId };
}

async function applyGuildPatch(guild, section, body, client, actor = null) {
    const guildId = guild.id;

    if (section === 'actions' && body.action === 'web_bug_report' && body.report) {
        await sendWebBugReportToDiscord(client, body.report);
        return buildGuildDashboardPayload(guild, client);
    }

    if (section === 'actions' && body.action === 'cancel_user_subscription' && body.userId) {
        subscriptionManager.cancelUserSubscription(String(body.userId), Boolean(body.immediate), String(body.reason || ''));
        return buildGuildDashboardPayload(guild, client);
    }

    if (section === 'actions' && body.action === 'resume_user_subscription' && body.userId) {
        subscriptionManager.resumeUserSubscription(String(body.userId));
        return buildGuildDashboardPayload(guild, client);
    }

    if (section === 'actions' && (body.action === 'send_announcement' || body.action === 'announce')) {
        const channel = guild.channels.cache.get(body.channelId);
        if (!channel || !channel.isTextBased() || channel.guildId !== guildId) {
            throw new Error('Salon introuvable ou invalide.');
        }
        const title = String(body.title || '').trim().slice(0, 256);
        const message = String(body.message || '').trim().slice(0, 3500);
        const fields = Array.isArray(body.fields)
            ? body.fields
                .map(f => ({
                    name: String(f?.name || '').trim().slice(0, 256),
                    value: String(f?.value || '').trim().slice(0, 1024),
                    inline: Boolean(f?.inline)
                }))
                .filter(f => f.name && f.value)
                .slice(0, 6)
            : [];
        if (!title && !message && !fields.length) throw new Error('Annonce vide.');

        const embed = new EmbedBuilder()
            .setColor(ticketConfig.parseHexColor(body.color, 0x38BDF8))
            .setFooter({ text: String(body.footerText || '').trim().slice(0, 120) || `ShieldGuard • ${actor || 'Web Dashboard'}` });
        if (body.showTimestamp !== false) embed.setTimestamp();
        if (body.authorName && String(body.authorName).trim()) {
            const authorObj = { name: String(body.authorName).trim().slice(0, 128) };
            if (body.authorIcon && /^https?:\/\//i.test(String(body.authorIcon).trim())) {
                authorObj.iconURL = String(body.authorIcon).trim();
            }
            embed.setAuthor(authorObj);
        }
        if (title) embed.setTitle(title);
        if (body.titleUrl && /^https?:\/\//i.test(String(body.titleUrl).trim())) {
            embed.setURL(String(body.titleUrl).trim());
        }
        if (message) embed.setDescription(message.replace(/\\n/g, '\n'));
        if (fields.length) embed.addFields(fields);
        if (body.thumbnail && /^https?:\/\//i.test(String(body.thumbnail).trim())) {
            embed.setThumbnail(String(body.thumbnail).trim());
        }
        if (body.image && /^https?:\/\//i.test(String(body.image).trim())) {
            embed.setImage(String(body.image).trim());
        }

        // Optional clickable Link Buttons (up to 3)
        const components = [];
        const rawButtons = Array.isArray(body.buttons) ? body.buttons.slice(0, 3) : [];
        const validButtons = rawButtons
            .map(b => ({ label: String(b?.label || '').trim().slice(0, 60), url: String(b?.url || '').trim() }))
            .filter(b => b.label && /^https?:\/\//i.test(b.url));
        if (validButtons.length) {
            const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
            const row = new ActionRowBuilder().addComponents(
                validButtons.map(b => new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(b.label).setURL(b.url))
            );
            components.push(row);
        }

        // Optional safe role mention
        let content = undefined;
        let allowedMentions = { parse: [] };
        if (body.mentionRoleId === 'here') {
            content = '@here';
            allowedMentions = { parse: ['everyone'] };
        } else if (body.mentionRoleId && guild.roles.cache.has(body.mentionRoleId)) {
            content = `<@&${body.mentionRoleId}>`;
            allowedMentions = { roles: [body.mentionRoleId] };
        }

        // Mode Discord Components V2 Pro (Modern Container Card)
        if (body.useComponentsV2 === true) {
            const { ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SeparatorSpacingSize, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
            const accent = ticketConfig.parseHexColor(body.color, 0x38BDF8);
            const container = new ContainerBuilder().setAccentColor(accent);
            const headerLines = [];
            if (content) headerLines.push(content);
            if (body.authorName && String(body.authorName).trim()) headerLines.push(`-# ${String(body.authorName).trim().slice(0, 128)}`);
            if (title) headerLines.push(`## ${body.titleUrl && /^https?:\/\//i.test(String(body.titleUrl).trim()) ? `[${title}](${String(body.titleUrl).trim()})` : title}`);
            if (headerLines.length) {
                container.addTextDisplayComponents(new TextDisplayBuilder().setContent(headerLines.join('\n')));
            }
            if (message) {
                container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true));
                container.addTextDisplayComponents(new TextDisplayBuilder().setContent(message.replace(/\\n/g, '\n')));
            }
            if (fields.length) {
                container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true));
                container.addTextDisplayComponents(new TextDisplayBuilder().setContent(fields.map(f => `**${f.name}**\n${f.value}`).join('\n\n')));
            }
            if (body.image && /^https?:\/\//i.test(String(body.image).trim())) {
                container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(String(body.image).trim())));
            }
            const footStr = String(body.footerText || '').trim().slice(0, 120) || `ShieldGuard • ${actor || 'Web Dashboard'}`;
            container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true));
            container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${footStr}${body.showTimestamp !== false ? ` • <t:${Math.floor(Date.now() / 1000)}:R>` : ''}`));
            if (validButtons.length) {
                const v2Row = new ActionRowBuilder().addComponents(
                    validButtons.map(b => new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(b.label).setURL(b.url))
                );
                container.addActionRowComponents(v2Row);
            }
            await channel.send({ components: [container], flags: MessageFlags.IsComponentsV2, allowedMentions });
        } else {
            await channel.send({ content, embeds: [embed], components, allowedMentions });
        }
    } else if (section === 'actions' && body.action === 'create_poll') {
        const channel = guild.channels.cache.get(body.channelId);
        if (channel && channel.isTextBased() && channel.guildId === guildId) {
            const question = String(body.question || '').trim().slice(0, 250);
            const options = (Array.isArray(body.options) ? body.options : []).map(o => String(o || '').trim().slice(0, 100)).filter(Boolean).slice(0, 6);
            const durationMins = Number(body.minutes) > 0 ? Math.min(10080, Number(body.minutes)) : null;
            if (question && options.length >= 2) {
                await pollManager.createPoll({
                    guild,
                    channel,
                    authorId: body.actorId || client.user.id,
                    question,
                    options,
                    durationMs: durationMins ? durationMins * 60 * 1000 : null,
                    description: String(body.description || '').trim().slice(0, 600),
                    color: body.color || '#38BDF8',
                    mentionRoleId: body.mentionRoleId || null
                });
            }
        }
    } else if (section === 'actions' && body.action === 'create_giveaway') {
        const channel = guild.channels.cache.get(body.channelId);
        if (channel && channel.isTextBased() && channel.guildId === guildId) {
            const prize = String(body.prize || '').trim().slice(0, 180);
            const mins = Math.min(10080, Math.max(1, Number(body.minutes) || 60));
            const winners = Math.min(10, Math.max(1, Number(body.winners) || 1));
            if (prize) {
                await giveawayManager.startGiveaway({
                    guild,
                    channel,
                    hostId: body.actorId || client.user.id,
                    prize,
                    winnerCount: winners,
                    durationMs: mins * 60 * 1000,
                    requiredRoleId: body.requiredRoleId || null,
                    description: String(body.description || '').trim().slice(0, 600),
                    color: body.color || '#F59E0B',
                    image: String(body.image || '').trim(),
                    boosterBonus: Boolean(body.boosterBonus),
                    mentionRoleId: body.mentionRoleId || null
                });
            }
        }
    } else if (section === 'verification') {
        const current = verificationEngine.getConfigSync(guildId);
        let roleId = Object.prototype.hasOwnProperty.call(body, 'roleId') ? (body.roleId || null) : current.roleId;
        if (roleId) {
            const r = guild.roles.cache.get(roleId);
            if (!r || isDangerousRole(r)) roleId = current.roleId;
        }
        const patch = {
            enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
            roleId,
            mode: ['CHANNEL', 'DM'].includes(body.mode) ? body.mode : current.mode,
            logChannelId: Object.prototype.hasOwnProperty.call(body, 'logChannelId') ? (body.logChannelId || null) : current.logChannelId
        };
        await verificationEngine.saveConfig(guildId, patch);
        if (roleId) updateConfig(guildId, 'verifiedRole', roleId);
    } else if (section === 'premium') {
        const ownerOrActor = guild.ownerId || null;
        if (!subManager.hasFeature(guildId, 'ai_mod', ownerOrActor) && !subManager.hasFeature(guildId, 'auto_dj', ownerOrActor) && !subManager.hasFeature(guildId, 'custom_branding', ownerOrActor)) {
            throw new Error('Abonnement Compte Premium ou VIP requis pour modifier ces fonctionnalités avancées.');
        }
        if (typeof body.aiModEnabled === 'boolean' && subManager.hasFeature(guildId, 'ai_mod', ownerOrActor)) updateConfig(guildId, 'aiModEnabled', body.aiModEnabled);
        if (['low', 'medium', 'strict'].includes(body.aiModSensitivity) && subManager.hasFeature(guildId, 'ai_mod', ownerOrActor)) updateConfig(guildId, 'aiModSensitivity', body.aiModSensitivity);
        if (['delete', 'timeout', 'quarantine'].includes(body.aiModAction) && subManager.hasFeature(guildId, 'ai_mod', ownerOrActor)) updateConfig(guildId, 'aiModAction', body.aiModAction);
        if (typeof body.autoDjEnabled === 'boolean' && subManager.hasFeature(guildId, 'auto_dj', ownerOrActor)) updateConfig(guildId, 'autoDjEnabled', body.autoDjEnabled);
        if (typeof body.predictiveAntiRaid === 'boolean' && subManager.hasFeature(guildId, 'predictive_raid', ownerOrActor)) updateConfig(guildId, 'predictiveAntiRaid', body.predictiveAntiRaid);
        if (typeof body.welcomeGifUrl === 'string' && subManager.hasFeature(guildId, 'gif_cards', ownerOrActor)) {
            const gif = body.welcomeGifUrl.trim();
            updateConfig(guildId, 'welcomeGifUrl', /^https?:\/\/.+/i.test(gif) ? gif.slice(0, 320) : '');
        }
        if (Object.prototype.hasOwnProperty.call(body, 'voiceRecapChannel') && subManager.hasFeature(guildId, 'voice_recap', ownerOrActor)) {
            updateConfig(guildId, 'voiceRecapChannel', body.voiceRecapChannel || null);
        }
        if (typeof body.autoBackupEnabled === 'boolean' && subManager.hasFeature(guildId, 'auto_backup', ownerOrActor)) updateConfig(guildId, 'autoBackupEnabled', body.autoBackupEnabled);
        if (Number(body.autoBackupHours) >= 1 && subManager.hasFeature(guildId, 'auto_backup', ownerOrActor)) updateConfig(guildId, 'autoBackupHours', Math.min(168, Math.max(1, Math.round(Number(body.autoBackupHours)))));
        if (typeof body.htmlTranscripts === 'boolean' && subManager.hasFeature(guildId, 'html_transcripts', ownerOrActor)) ticketConfig.updateTicketConfig(guildId, { htmlTranscripts: body.htmlTranscripts });
        if (typeof body.globalBanlistEnabled === 'boolean' && subManager.hasFeature(guildId, 'global_banlist', ownerOrActor)) updateConfig(guildId, 'globalBanlistEnabled', body.globalBanlistEnabled);
        if (typeof body.privateApiEnabled === 'boolean' && subManager.hasFeature(guildId, 'private_api', ownerOrActor)) updateConfig(guildId, 'privateApiEnabled', body.privateApiEnabled);
        if (typeof body.customBotColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.customBotColor.trim()) && subManager.hasFeature(guildId, 'custom_branding', ownerOrActor)) {
            updateConfig(guildId, 'customBotColor', body.customBotColor.trim());
        }
        if (typeof body.customBotFooter === 'string' && subManager.hasFeature(guildId, 'custom_branding', ownerOrActor)) updateConfig(guildId, 'customBotFooter', body.customBotFooter.trim().slice(0, 80));
        if (typeof body.customBotName === 'string' && subManager.hasFeature(guildId, 'custom_branding', ownerOrActor)) {
            const nick = body.customBotName.trim().slice(0, 32);
            updateConfig(guildId, 'customBotName', nick);
            if (guild.members?.me) {
                await guild.members.me.setNickname(nick || null, `ShieldGuard VIP Branding (${actor || 'Admin'})`).catch(() => {});
            }
        }
    }

    if (section === 'notifications') {
        const cur = getConfig(guildId)?.notifications || {};
        updateConfig(guildId, 'notifications', {
            ...cur,
            enabled: typeof body.enabled === 'boolean' ? body.enabled : Boolean(cur.enabled),
            channelId: body.channelId !== undefined ? (body.channelId || null) : (cur.channelId || null),
            mentionRoleId: body.mentionRoleId !== undefined ? (body.mentionRoleId || null) : (cur.mentionRoleId || null),
            cooldownSeconds: body.cooldownSeconds !== undefined ? Math.max(0, Math.min(300, Number(body.cooldownSeconds) || 0)) : Number(cur.cooldownSeconds || 0),
            raidAlerts: typeof body.raidAlerts === 'boolean' ? body.raidAlerts : (cur.raidAlerts !== false),
            nukeAlerts: typeof body.nukeAlerts === 'boolean' ? body.nukeAlerts : (cur.nukeAlerts !== false),
            dlpAlerts: typeof body.dlpAlerts === 'boolean' ? body.dlpAlerts : (cur.dlpAlerts !== false),
            banKickAlerts: typeof body.banKickAlerts === 'boolean' ? body.banKickAlerts : (cur.banKickAlerts !== false),
            boostAlerts: typeof body.boostAlerts === 'boolean' ? body.boostAlerts : (cur.boostAlerts !== false),
            ticketAlerts: typeof body.ticketAlerts === 'boolean' ? body.ticketAlerts : (cur.ticketAlerts !== false),
            memberJoinLeaveAlerts: typeof body.memberJoinLeaveAlerts === 'boolean' ? body.memberJoinLeaveAlerts : Boolean(cur.memberJoinLeaveAlerts),
            levelUpAlerts: typeof body.levelUpAlerts === 'boolean' ? body.levelUpAlerts : Boolean(cur.levelUpAlerts)
        });
    }

    if (section === 'security') {
        const boolKeys = ['antiRaid', 'antiNuke', 'antiBot', 'antiLink', 'antiSpam', 'antiMention', 'antiGhostPing', 'antiInvite', 'antiZalgo', 'antiMassEmoji', 'protectServer'];
        for (const k of boolKeys) {
            if (typeof body[k] === 'boolean') updateConfig(guildId, k, body[k]);
        }
        if (Number.isInteger(body.raidThreshold)) {
            updateConfig(guildId, 'raidThreshold', Math.min(20, Math.max(2, body.raidThreshold)));
        }
        if (body.lang === 'fr' || body.lang === 'en') setLanguage(guildId, body.lang);
        if (typeof body.timezone === 'string') updateConfig(guildId, 'timezone', body.timezone.slice(0, 20));
        if (body.nightMode === false || body.nightMode === true || body.nightMode === 'auto') {
            updateConfig(guildId, 'nightMode', body.nightMode);
        }
        if (['soft', 'normal', 'strict'].includes(body.warnTiers)) {
            updateConfig(guildId, 'warnTiers', body.warnTiers);
        }
        if (Object.prototype.hasOwnProperty.call(body, 'honeypotChannel')) {
            updateConfig(guildId, 'honeypotChannel', body.honeypotChannel || null);
        }
        if (body.antiAlt && typeof body.antiAlt === 'object') {
            antiAlt.updateAntiAltConfig(guildId, body.antiAlt);
        }
    } else if (section === 'economy') {
        economyManager.updateEcoConfig(guildId, body || {});
    } else if (section === 'levels') {
        if (typeof body.levelsEnabled === 'boolean') updateConfig(guildId, 'levelsEnabled', body.levelsEnabled);
        if (typeof body.voiceXpEnabled === 'boolean') updateConfig(guildId, 'voiceXpEnabled', body.voiceXpEnabled);
        if (body.voiceXpPerMin !== undefined) {
            updateConfig(guildId, 'voiceXpPerMin', Math.max(1, Math.min(200, Math.round(Number(body.voiceXpPerMin) || 12))));
        }
        if (body.msgXpMin !== undefined) {
            updateConfig(guildId, 'msgXpMin', Math.max(1, Math.min(200, Math.round(Number(body.msgXpMin) || 15))));
        }
        if (body.msgXpMax !== undefined) {
            updateConfig(guildId, 'msgXpMax', Math.max(1, Math.min(500, Math.round(Number(body.msgXpMax) || 25))));
        }
        if (body.xpMultiplier !== undefined) {
            const m = Number(body.xpMultiplier);
            if ([1, 1.5, 2, 3].includes(m)) updateConfig(guildId, 'xpMultiplier', m);
        }
        if (body.voiceSoloXp !== undefined) {
            updateConfig(guildId, 'voiceSoloXp', Boolean(body.voiceSoloXp));
        }
        if (body.levelUpDm !== undefined) {
            updateConfig(guildId, 'levelUpDm', Boolean(body.levelUpDm));
        }
        if (body.xpCooldownSec !== undefined) {
            updateConfig(guildId, 'xpCooldownSec', Math.max(10, Math.min(300, Math.round(Number(body.xpCooldownSec) || 60))));
        }
        if (body.boosterXpBonus !== undefined) {
            updateConfig(guildId, 'boosterXpBonus', Math.max(0, Math.min(200, Math.round(Number(body.boosterXpBonus) || 0))));
        }
        if (Array.isArray(body.xpIgnoredChannels)) {
            updateConfig(guildId, 'xpIgnoredChannels', body.xpIgnoredChannels.map(String).filter(Boolean).slice(0, 40));
        }
        if (Array.isArray(body.xpIgnoredRoles)) {
            updateConfig(guildId, 'xpIgnoredRoles', body.xpIgnoredRoles.map(String).filter(Boolean).slice(0, 40));
        }
        if (typeof body.rankCardStyle === 'string' && ['sapphire', 'crimson', 'gold', 'emerald', 'cyber', 'minimal', 'obsidian', 'aurora', 'sunset', 'royal'].includes(body.rankCardStyle)) {
            updateConfig(guildId, 'rankCardStyle', body.rankCardStyle);
        }
        if (typeof body.rankCardAccent === 'string') {
            updateConfig(guildId, 'rankCardAccent', /^#[0-9A-Fa-f]{6}$/.test(body.rankCardAccent) ? body.rankCardAccent : '');
        }
        if (typeof body.rankCardBg === 'string') {
            const bg = body.rankCardBg.trim();
            updateConfig(guildId, 'rankCardBg', /^https?:\/\//i.test(bg) ? bg.slice(0, 300) : '');
        }
        if (Object.prototype.hasOwnProperty.call(body, 'levelChannel')) {
            updateConfig(guildId, 'levelChannel', body.levelChannel || null);
        }
        if (typeof body.levelUpMessage === 'string') {
            updateConfig(guildId, 'levelUpMessage', body.levelUpMessage.trim().slice(0, 300));
        }
        if (Object.prototype.hasOwnProperty.call(body, 'afkVoiceChannelId')) {
            const afkId = body.afkVoiceChannelId || null;
            updateConfig(guildId, 'afkVoiceChannelId', afkId);
            if (body.syncDiscordAfk) {
                await guild.setAFKChannel(afkId, `ShieldGuard Web (${actor || 'Admin'})`).catch(() => {});
                if (body.discordAfkTimeout !== undefined) {
                    const validTimeouts = [60, 300, 900, 1800, 3600];
                    const t = Number(body.discordAfkTimeout);
                    if (validTimeouts.includes(t)) {
                        await guild.setAFKTimeout(t, `ShieldGuard Web (${actor || 'Admin'})`).catch(() => {});
                    }
                }
            }
        }
    } else if (section === 'automod') {
        if (Array.isArray(body.badWords)) {
            updateConfig(guildId, 'badWords', body.badWords.map(w => String(w).trim().toLowerCase()).filter(Boolean).slice(0, 100));
        }
        if (Number.isInteger(body.minAccountAgeDays)) {
            updateConfig(guildId, 'minAccountAgeDays', Math.min(365, Math.max(0, body.minAccountAgeDays)));
        }
        if (Array.isArray(body.automodBypassChannels)) {
            updateConfig(guildId, 'automodBypassChannels', body.automodBypassChannels.slice(0, 30));
        }
        if (Array.isArray(body.automodBypassRoles)) {
            updateConfig(guildId, 'automodBypassRoles', body.automodBypassRoles.slice(0, 30));
        }
    } else if (section === 'tickets') {
        const allowed = ['categoryId', 'supportRoleId', 'logChannelId', 'panelStyle', 'panelLayout', 'panelTemplate', 'useComponentsV2', 'panelTitle', 'panelDescription', 'panelColor', 'panelBanner', 'panelThumbnail', 'panelFooter', 'welcomeMessage', 'maxTicketsPerUser', 'categories'];
        const patch = {};
        for (const k of allowed) {
            if (Object.prototype.hasOwnProperty.call(body, k)) patch[k] = body[k];
        }
        if (patch.panelColor) patch.panelColor = ticketConfig.formatHexColor(patch.panelColor);
        if (patch.maxTicketsPerUser !== undefined) {
            patch.maxTicketsPerUser = Math.min(5, Math.max(1, parseInt(patch.maxTicketsPerUser, 10) || 1));
        }
        ticketConfig.updateTicketConfig(guildId, patch);
        if (body.syncLive !== false) {
            await ticketConfig.syncLivePanel(guild, client).catch(() => {});
        }
    } else if (section === 'voice-logs') {
        if (Object.prototype.hasOwnProperty.call(body, 'tempVoiceHub')) updateConfig(guildId, 'tempVoiceHub', body.tempVoiceHub || null);
        if (Object.prototype.hasOwnProperty.call(body, 'tempVoiceCategory')) updateConfig(guildId, 'tempVoiceCategory', body.tempVoiceCategory || null);
        if (Object.prototype.hasOwnProperty.call(body, 'tempVoicePanelChannel')) updateConfig(guildId, 'tempVoicePanelChannel', body.tempVoicePanelChannel || null);
        if (Object.prototype.hasOwnProperty.call(body, 'logChannel')) updateConfig(guildId, 'logChannel', body.logChannel || null);
        if (body.advancedLogs && typeof body.advancedLogs === 'object') {
            const prev = { ...(getConfig(guildId).logsChannels || {}), ...(getConfig(guildId).advancedLogs || {}) };
            const merged = { ...prev, ...body.advancedLogs };
            updateConfig(guildId, 'advancedLogs', merged);
            updateConfig(guildId, 'logsChannels', merged);
        }
        if (body.logsDisabled && typeof body.logsDisabled === 'object') {
            updateConfig(guildId, 'logsDisabled', body.logsDisabled);
        }
    } else if (section === 'welcome') {
        const curW = welcomeConfig.get(guildId) || {};
        const nextW = { ...curW };
        const wFields = [
            'enabled', 'channelId', 'message', 'color', 'image',
            'cardEnabled', 'cardTitle', 'cardSubtitle', 'cardBackgroundUrl', 'cardTheme', 'cardAccent', 'cardTitleColor', 'cardStyle', 'cardOverlay',
            'leaveEnabled', 'leaveChannelId', 'leaveMessage', 'leaveColor',
            'leaveCardEnabled', 'leaveCardTitle', 'leaveCardSubtitle', 'leaveCardBackgroundUrl', 'leaveCardTheme', 'leaveCardAccent'
        ];
        for (const k of wFields) {
            if (Object.prototype.hasOwnProperty.call(body, k)) nextW[k] = body[k];
        }
        welcomeConfig.set(guildId, nextW);
        if (body.autoroles && typeof body.autoroles === 'object') {
            const isSafeRole = (rid) => {
                const r = guild.roles.cache.get(rid);
                return Boolean(r && r.id !== guild.id && !isDangerousRole(r));
            };
            updateConfig(guildId, 'autoroles', {
                members: Array.isArray(body.autoroles.members) ? body.autoroles.members.filter(isSafeRole).slice(0, 10) : [],
                bots: Array.isArray(body.autoroles.bots) ? body.autoroles.bots.filter(isSafeRole).slice(0, 10) : []
            });
        }
    } else if (section === 'community') {
        if (typeof body.levelsEnabled === 'boolean') updateConfig(guildId, 'levelsEnabled', body.levelsEnabled);
        if (Object.prototype.hasOwnProperty.call(body, 'levelChannel')) updateConfig(guildId, 'levelChannel', body.levelChannel || null);
        if (Object.prototype.hasOwnProperty.call(body, 'starboardChannel')) updateConfig(guildId, 'starboardChannel', body.starboardChannel || null);
        if (Number.isInteger(body.starboardThreshold)) {
            updateConfig(guildId, 'starboardThreshold', Math.min(25, Math.max(1, body.starboardThreshold)));
        }
        if (Object.prototype.hasOwnProperty.call(body, 'birthdayChannel')) updateConfig(guildId, 'birthdayChannel', body.birthdayChannel || null);
        if (Object.prototype.hasOwnProperty.call(body, 'suggestChannel')) updateConfig(guildId, 'suggestChannel', body.suggestChannel || null);
        if (body.addTrigger?.trigger && body.addTrigger?.response) {
            autoResponder.addTrigger(guildId, body.addTrigger.trigger, body.addTrigger.response, body.addTrigger.mode || 'exact');
        }
        if (body.removeTrigger) {
            autoResponder.removeTrigger(guildId, body.removeTrigger);
        }
    } else if (section === 'actions') {
        if (body.action === 'full_shield') {
            for (const k of ['antiRaid', 'antiBot', 'antiNuke', 'antiLink', 'antiSpam', 'antiMention', 'protectServer']) {
                updateConfig(guildId, k, true);
            }
            updateConfig(guildId, 'raidThreshold', 4);
            updateConfig(guildId, 'warnTiers', 'strict');
            updateConfig(guildId, 'nightMode', 'auto');
        } else if (body.action === 'sync_ticket_panel') {
            await ticketConfig.syncLivePanel(guild, client).catch(() => {});
        } else if (body.action === 'create_backup' && typeof backupManager.createBackup === 'function') {
            await backupManager.createBackup(guild, `Snapshot ${new Date().toLocaleDateString('fr-FR')}`).catch(() => {});
        } else if (body.action === 'restore_backup' && body.backupId && typeof backupManager.restoreBackup === 'function') {
            await backupManager.restoreBackup(guild, String(body.backupId)).catch(e => console.error('[WEB-BACKUP] restore:', e.message));
        } else if (body.action === 'delete_backup' && body.backupId && typeof backupManager.deleteBackup === 'function') {
            backupManager.deleteBackup(guildId, String(body.backupId));
        } else if (body.action === 'wizard_setup_all') {
            for (const [k, v] of Object.entries({
                antiRaid: true, antiNuke: true, antiBot: true, antiLink: true,
                antiSpam: true, antiMention: true, protectServer: true,
                levelsEnabled: true, voiceXpEnabled: true
            })) {
                updateConfig(guildId, k, v);
            }
            economyManager.updateEcoConfig(guildId, { enabled: true });
            const cNow = getConfig(guildId) || {};
            const hasLogs = Boolean(cNow.logChannel || (cNow.advancedLogs && Object.values(cNow.advancedLogs).some(Boolean)));
            if (!hasLogs) {
                const cat = guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && /shieldguard|logs/i.test(c.name))
                    || await guild.channels.create({
                        name: '📊 SHIELDGUARD LOGS',
                        type: ChannelType.GuildCategory,
                        permissionOverwrites: [{ id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] }]
                    }).catch(() => null);
                const defs = [
                    ['moderation', '🛡️-logs-moderation'], ['messages', '💬-logs-messages'],
                    ['members', '👥-logs-membres'], ['voice', '🎙️-logs-vocaux'],
                    ['server', '⚙️-logs-serveur'], ['security', '🚨-logs-securite']
                ];
                const advLogs = { ...(cNow.advancedLogs || {}) };
                for (const [key, chName] of defs) {
                    const ch = await guild.channels.create({ name: chName, type: ChannelType.GuildText, parent: cat?.id || null }).catch(() => null);
                    if (ch) advLogs[key] = ch.id;
                }
                updateConfig(guildId, 'advancedLogs', advLogs);
                updateConfig(guildId, 'logsChannels', advLogs);
                if (advLogs.moderation) updateConfig(guildId, 'logChannel', advLogs.moderation);
            }
            await backupManager.createBackup(guild, `Setup Auto ${new Date().toLocaleDateString('fr-FR')}`).catch(() => {});
        } else if (body.action === 'stats_setup') {
            await serverStats.setupStats(guild, client).catch(e => console.error('[WEB-STATS] setup:', e.message));
        } else if (body.action === 'stats_refresh') {
            await serverStats.updateGuildStats(guild).catch(() => {});
        } else if (body.action === 'stats_disable') {
            await serverStats.disableStats(guild).catch(() => {});
        } else if (body.action === 'deploy_role_panel' && body.channelId && Array.isArray(body.roleIds)) {
            const targetCh = guild.channels.cache.get(body.channelId);
            if (targetCh && targetCh.isTextBased?.()) {
                const me = guild.members.me;
                const safeRoles = [];
                const seen = new Set();
                for (const rid of body.roleIds.slice(0, 5)) {
                    if (!rid || seen.has(rid)) continue;
                    seen.add(rid);
                    const role = guild.roles.cache.get(rid);
                    if (!role || role.id === guild.id || role.managed || isDangerousRole(role)) continue;
                    if (me && role.position >= me.roles.highest.position) continue;
                    safeRoles.push(role);
                }
                if (safeRoles.length > 0) {
                    const title = String(body.title || 'Choisissez vos Rôles').trim().slice(0, 120);
                    const desc = String(body.description || 'Cliquez sur un bouton ci-dessous pour **obtenir** ou **retirer** le rôle correspondant instantanément !').trim().slice(0, 1500);
                    const color = ticketConfig.parseHexColor(body.color, 0xED4245);
                    const embed = new EmbedBuilder()
                        .setColor(color)
                        .setTitle(`🎭 ${title}`)
                        .setDescription(`${desc}\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n**Rôles Disponibles :**\n${safeRoles.map(ro => `• ${ro}`).join('\n')}`)
                        .setThumbnail(guild.iconURL({ dynamic: true }))
                        .setFooter({ text: 'ShieldGuard Self-Roles Engine', iconURL: client.user.displayAvatarURL() })
                        .setTimestamp();
                    const row = new ActionRowBuilder().addComponents(
                        safeRoles.map(ro =>
                            new ButtonBuilder()
                                .setCustomId(`selfrole_${ro.id}`)
                                .setLabel(ro.name.slice(0, 70))
                                .setEmoji('🏷️')
                                .setStyle(ButtonStyle.Primary)
                        )
                    );
                    await targetCh.send({ embeds: [embed], components: [row] }).catch(() => {});
                }
            }
        } else if (body.action === 'channel_purge' && body.channelId) {
            const targetCh = guild.channels.cache.get(body.channelId);
            const count = Math.max(1, Math.min(100, Math.round(Number(body.amount) || 10)));
            if (targetCh && targetCh.isTextBased?.() && typeof targetCh.bulkDelete === 'function') {
                await targetCh.bulkDelete(count, true).catch(() => {});
            }
        } else if (body.action === 'channel_slowmode' && body.channelId) {
            const targetCh = guild.channels.cache.get(body.channelId);
            const secs = Math.max(0, Math.min(21600, Math.round(Number(body.seconds) || 0)));
            if (targetCh && typeof targetCh.setRateLimitPerUser === 'function') {
                await targetCh.setRateLimitPerUser(secs, `Web Dashboard (${actor || 'Admin'})`).catch(() => {});
            }
        } else if (body.action === 'channel_renew' && body.channelId) {
            const targetCh = guild.channels.cache.get(body.channelId);
            if (targetCh && targetCh.type === ChannelType.GuildText && typeof targetCh.clone === 'function') {
                const pos = targetCh.position;
                const cloned = await targetCh.clone({ reason: `Web Dashboard Renew (${actor || 'Admin'})` }).catch(() => null);
                if (cloned) {
                    await cloned.setPosition(pos).catch(() => {});
                    await targetCh.delete(`Web Dashboard Renew (${actor || 'Admin'})`).catch(() => {});
                    await cloned.send('♻️ **Salon réinitialisé proprement depuis le Dashboard ShieldGuard.**').catch(() => {});
                }
            }
        } else if (body.action === 'member_unban' && body.userId) {
            const cleanUid = String(body.userId).replace(/[^0-9]/g, '');
            if (cleanUid) {
                await guild.members.unban(cleanUid, `Web Dashboard (${actor || 'Admin'})`).catch(() => {});
            }
        } else if (body.action === 'invites_reset' && typeof inviteTracker.resetGuild === 'function') {
            inviteTracker.resetGuild(guildId);
        } else if (body.action === 'toggle_lockdown') {
            if (typeof lockdownStore.isLocked === 'function' && lockdownStore.isLocked(guildId)) {
                await lockdownStore.unlockGuild(guild).catch(() => {});
            } else if (typeof lockdownStore.lockGuild === 'function') {
                await lockdownStore.lockGuild(guild).catch(() => {});
            }
        } else if (body.action === 'release_quarantine' && body.userId) {
            const member = guild.members.cache.get(body.userId)
                || await guild.members.fetch(body.userId).catch(() => null);
            if (member && typeof quarantineManager.releaseMember === 'function') {
                await quarantineManager.releaseMember(guild, member).catch(() => {});
            }
        } else if (body.action === 'member_quarantine' && body.userId) {
            const member = guild.members.cache.get(body.userId)
                || await guild.members.fetch(body.userId).catch(() => null);
            if (member && member.manageable && typeof quarantineManager.quarantineMember === 'function') {
                await quarantineManager.quarantineMember(guild, member, body.reason || `Web Dashboard (${actor || 'Admin'})`).catch(() => {});
            }
        } else if (body.action === 'member_warn' && body.userId) {
            const member = guild.members.cache.get(body.userId)
                || await guild.members.fetch(body.userId).catch(() => null);
            if (member && !member.user?.bot) {
                const reason = String(body.reason || 'Avertissement via Dashboard Web').trim().slice(0, 200);
                warnStore.addWarn(guildId, body.userId, reason, actor || 'Web Dashboard');
                const warnEmbed = new EmbedBuilder()
                    .setColor(0xF59E0B)
                    .setTitle(`⚠️ Avertissement — ${guild.name}`)
                    .setDescription(`Vous avez reçu un avertissement officiel du staff.\n\n**Raison :** ${reason}\n**Modérateur :** ${actor || 'Admin'}`)
                    .setTimestamp();
                await member.send({ embeds: [warnEmbed] }).catch(() => {});
            }
        } else if (body.action === 'member_clear_warns' && body.userId) {
            warnStore.clearWarns(guildId, body.userId);
        } else if (body.action === 'giveaway_end' && body.giveawayId) {
            await giveawayManager.endGiveaway(client, String(body.giveawayId)).catch(() => {});
        } else if (body.action === 'poll_end' && body.pollId) {
            await pollManager.endPoll(client, String(body.pollId)).catch(() => {});
        } else if (body.action === 'giveaway_reroll' && body.giveawayId) {
            await giveawayManager.rerollGiveaway(client, String(body.giveawayId)).catch(() => {});
        } else if (body.action === 'honeypot_auto_setup') {
            const existing = guild.channels.cache.find(ch => ch.type === ChannelType.GuildText && /honeypot|bot-trap|ne-pas-ecrire/i.test(ch.name));
            const hpCh = existing || await guild.channels.create({
                name: '⚠️-ne-pas-ecrire-bot-trap',
                type: ChannelType.GuildText,
                topic: '🍯 Salon piège anti-bot ShieldGuard. NE PAS ÉCRIRE ICI sous peine de quarantaine automatique.'
            }).catch(() => null);
            if (hpCh) {
                updateConfig(guildId, 'honeypotChannel', hpCh.id);
                const hpEmbed = new EmbedBuilder()
                    .setColor(0xED4245)
                    .setTitle('🍯 Piège Anti-Bot ShieldGuard (Honeypot)')
                    .setDescription('**NE PAS ÉCRIRE DANS CE SALON !**\nCe salon piège sert à détecter et neutraliser automatiquement les comptes piratés et bots spammeurs en temps réel.')
                    .setFooter({ text: 'ShieldGuard Anti-Bot Honeypot' })
                    .setTimestamp();
                await hpCh.send({ embeds: [hpEmbed] }).catch(() => {});
            }
        } else if (body.action === 'member_timeout' && body.userId) {
            const member = guild.members.cache.get(body.userId)
                || await guild.members.fetch(body.userId).catch(() => null);
            const mins = Math.min(10080, Math.max(1, parseInt(body.minutes, 10) || 10));
            if (member && member.moderatable) {
                await member.timeout(mins * 60 * 1000, body.reason || `Web Dashboard (${actor || 'Admin'})`).catch(() => {});
            }
        } else if (body.action === 'member_untimeout' && body.userId) {
            const member = guild.members.cache.get(body.userId)
                || await guild.members.fetch(body.userId).catch(() => null);
            if (member && member.moderatable) {
                await member.timeout(null, `Web Dashboard (${actor || 'Admin'})`).catch(() => {});
            }
        } else if (body.action === 'member_kick' && body.userId) {
            const member = guild.members.cache.get(body.userId)
                || await guild.members.fetch(body.userId).catch(() => null);
            if (member && member.kickable) {
                await member.kick(body.reason || `Web Dashboard (${actor || 'Admin'})`).catch(() => {});
            }
        } else if (body.action === 'member_ban' && body.userId) {
            const member = guild.members.cache.get(body.userId)
                || await guild.members.fetch(body.userId).catch(() => null);
            if (member && member.bannable) {
                await member.ban({ reason: body.reason || `Web Dashboard (${actor || 'Admin'})` }).catch(() => {});
            }
        } else if ((body.action === 'member_add_role' || body.action === 'member_remove_role') && body.userId && body.roleId) {
            const member = guild.members.cache.get(body.userId)
                || await guild.members.fetch(body.userId).catch(() => null);
            const role = guild.roles.cache.get(body.roleId);
            const me = guild.members.me;
            if (member && role && !role.managed && me && me.roles.highest.position > role.position) {
                if (body.action === 'member_add_role') await member.roles.add(role, `Web Dashboard (${actor || 'Admin'})`).catch(() => {});
                else await member.roles.remove(role, `Web Dashboard (${actor || 'Admin'})`).catch(() => {});
            }
        } else if (body.action === 'member_dm' && body.userId && body.message) {
            const member = guild.members.cache.get(body.userId)
                || await guild.members.fetch(body.userId).catch(() => null);
            const txt = String(body.message || '').trim().slice(0, 1500);
            if (member && txt) {
                const dmEmbed = new EmbedBuilder()
                    .setColor(0x38BDF8)
                    .setAuthor({ name: `${guild.name} • Message du Staff`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
                    .setDescription(txt)
                    .setFooter({ text: `Envoyé par ${actor || 'Staff'} via ShieldGuard` })
                    .setTimestamp();
                await member.send({ embeds: [dmEmbed] }).catch(() => {});
            }
        } else if (body.action === 'members_bulk_action' && Array.isArray(body.userIds) && body.op) {
            const ids = body.userIds.map(String).filter(Boolean).slice(0, 25);
            const reason = String(body.reason || '').trim().slice(0, 200) || `Action groupée Web (${actor || 'Admin'})`;
            const op = String(body.op);
            for (const uid of ids) {
                const member = guild.members.cache.get(uid) || await guild.members.fetch(uid).catch(() => null);
                if (!member) continue;
                if (op === 'ban' && member.bannable) {
                    await member.ban({ reason, deleteMessageSeconds: body.purgeMessages ? 86400 : 0 }).catch(() => {});
                } else if (op === 'kick' && member.kickable) {
                    await member.kick(reason).catch(() => {});
                } else if (op === 'timeout' && member.moderatable) {
                    const mins = Math.min(10080, Math.max(1, parseInt(body.minutes, 10) || 10));
                    await member.timeout(mins * 60 * 1000, reason).catch(() => {});
                } else if (op === 'untimeout' && member.moderatable) {
                    await member.timeout(null, reason).catch(() => {});
                } else if (op === 'quarantine') {
                    await quarantineManager.quarantineMember(member, reason, actor || 'Web Dashboard').catch(() => {});
                } else if (op === 'release_quarantine') {
                    await quarantineManager.releaseMember(member, reason).catch(() => {});
                } else if (op === 'add_role' && body.roleId) {
                    const role = guild.roles.cache.get(body.roleId);
                    const me = guild.members.me;
                    if (role && !role.managed && !isDangerousRole(role) && me && me.roles.highest.position > role.position) {
                        await member.roles.add(role, reason).catch(() => {});
                    }
                }
            }
        } else if (body.action === 'channel_create' && body.name) {
            const cleanName = String(body.name).trim().slice(0, 40);
            if (cleanName) {
                const type = body.type === 'voice' ? ChannelType.GuildVoice : ChannelType.GuildText;
                await guild.channels.create({
                    name: cleanName,
                    type,
                    parent: body.parentId || undefined,
                    reason: `Web Dashboard (${actor || 'Admin'})`
                }).catch(() => {});
            }
        } else if (body.action === 'test_welcome' || body.action === 'test_leave') {
            const isLeave = body.action === 'test_leave';
            const wConf = welcomeConfig.get(guildId);
            const chId = isLeave
                ? (body.channelId || wConf.leaveChannelId || wConf.channelId)
                : (body.channelId || wConf.channelId);
            const fallbackCh = guild.systemChannel || guild.channels.cache.find(ch =>
                ch.type === ChannelType.GuildText && ch.permissionsFor(guild.members.me)?.has('SendMessages')
            );
            const targetCh = (chId ? guild.channels.cache.get(chId) : null) || fallbackCh;
            if (targetCh && targetCh.isTextBased()) {
                const { AttachmentBuilder } = require('discord.js');
                const { renderWelcomeCard } = require('./welcomeCard');
                const testName = String(body.username || actor || 'Membre').slice(0, 32);
                const rawAv = body.avatarUrl || guild.iconURL({ extension: 'png', size: 256 }) || client.user.displayAvatarURL({ extension: 'png', size: 256 });
                const testAvatar = rawAv ? String(rawAv).replace(/\.webp(\?|$)/i, '.png$1') : null;
                const rep = (s) => String(s || '')
                    .replace(/{user}/g, `**@${testName}**`)
                    .replace(/{username}/g, testName)
                    .replace(/{tag}/g, testName)
                    .replace(/{server}/g, guild.name)
                    .replace(/{count}/g, String(guild.memberCount));

                const msgText = rep(isLeave
                    ? (wConf.leaveMessage || 'Au revoir **{username}**, bonne continuation !')
                    : (wConf.message || 'Bienvenue {user} sur **{server}** !'));

                const useCard = isLeave ? wConf.leaveCardEnabled !== false : wConf.cardEnabled !== false;
                const bgUrl = isLeave ? (wConf.leaveCardBackgroundUrl || '') : (wConf.cardBackgroundUrl || '');
                const cardTitle = rep(isLeave ? (wConf.leaveCardTitle || 'AU REVOIR') : (wConf.cardTitle || 'BIENVENUE'));
                const cardSub = rep(isLeave ? (wConf.leaveCardSubtitle ?? '{server}') : (wConf.cardSubtitle ?? 'Membre #{count}'));
                const cardAccent = isLeave ? (wConf.leaveCardAccent || '#ED4245') : (wConf.cardAccent || '#ED4245');

                let pngBuf = null;
                if (useCard) {
                    try {
                        pngBuf = await renderWelcomeCard({
                            username: testName,
                            title: cardTitle,
                            subtitle: cardSub,
                            avatarUrl: testAvatar,
                            backgroundUrl: bgUrl,
                            backgroundTheme: isLeave ? (wConf.leaveCardTheme || 'crimson') : (wConf.cardTheme || 'aurora'),
                            accentColor: isLeave ? (wConf.leaveCardAccent || '#ED4245') : (wConf.cardAccent || '#FFFFFF'),
                            titleColor: wConf.cardTitleColor || '#FFFFFF',
                            cardStyle: wConf.cardStyle || 'classic',
                            overlayOpacity: wConf.cardOverlay ?? 42
                        });
                    } catch (e) {
                        console.error('[WEB-API] test_welcome card error:', e.message);
                    }
                }

                if (pngBuf) {
                    const att = new AttachmentBuilder(pngBuf, { name: isLeave ? 'test-goodbye.png' : 'test-welcome.png' });
                    await targetCh.send({ content: `🧪 *(Test Dashboard)* ${msgText}`, files: [att] });
                } else {
                    const fallbackEmbed = new EmbedBuilder()
                        .setColor(ticketConfig.parseHexColor(cardAccent, 0xED4245))
                        .setTitle(`${cardTitle} • ${testName}`)
                        .setDescription(msgText)
                        .setFooter({ text: cardSub || guild.name })
                        .setTimestamp();
                    if (testAvatar) fallbackEmbed.setThumbnail(testAvatar);
                    if (bgUrl && /^https?:\/\//i.test(bgUrl)) fallbackEmbed.setImage(bgUrl);
                    await targetCh.send({ content: `🧪 *(Test Dashboard)* ${msgText}`, embeds: [fallbackEmbed] });
                }
            }
        } else if (body.action === 'test_security_alert' || body.action === 'test_log') {
            const c = getConfig(guildId) || {};
            const chId = body.action === 'test_security_alert'
                ? (c.advancedLogs?.security || c.logChannel)
                : (c.logChannel || c.advancedLogs?.server || c.advancedLogs?.messages);
            const fallbackCh = guild.systemChannel || guild.channels.cache.find(ch =>
                ch.type === ChannelType.GuildText && ch.permissionsFor(guild.members.me)?.has('SendMessages')
            );
            const targetCh = (chId ? guild.channels.cache.get(chId) : null) || fallbackCh;
            if (targetCh && targetCh.isTextBased()) {
                const { EmbedBuilder } = require('discord.js');
                const isSec = body.action === 'test_security_alert';
                const embed = new EmbedBuilder()
                    .setColor(isSec ? 0xED4245 : 0x5865F2)
                    .setTitle(isSec ? '🧪 Test Alerte Sécurité ShieldGuard' : '🧪 Test Journal des Logs ShieldGuard')
                    .setDescription(isSec
                        ? '✅ Votre système d\'alertes **Anti-Raid / Anti-Nuke / ServerGuard** est bien connecté et opérationnel en temps réel.'
                        : '✅ Votre salon de **Logs Serveur** reçoit correctement les événements en temps réel depuis le Dashboard Web.')
                    .addFields(
                        { name: '👮 Déclenché par', value: `${actor || 'Web Dashboard'}`, inline: true },
                        { name: '📡 Synchro', value: '🟢 Temps Réel OK', inline: true }
                    )
                    .setFooter({ text: `ShieldGuard v10.0 • ${guild.name}` })
                    .setTimestamp();
                await targetCh.send({ embeds: [embed] }).catch(() => {});
            }
        } else if (body.action === 'logs_auto_setup') {
            const everyone = guild.roles.everyone;
            const cat = await guild.channels.create({
                name: '📜 LOGS SHIELDGUARD',
                type: ChannelType.GuildCategory,
                permissionOverwrites: [{ id: everyone.id, deny: [PermissionFlagsBits.ViewChannel] }],
                reason: `ShieldGuard Web Auto-Setup Logs (${actor || 'Admin'})`
            }).catch(() => null);
            if (cat) {
                const specs = [
                    ['messages', '💬-logs-messages'],
                    ['members', '👥-logs-membres'],
                    ['voice', '🔊-logs-vocaux'],
                    ['moderation', '⚖️-logs-moderation'],
                    ['server', '🏰-logs-serveur'],
                    ['security', '🛡️-logs-securite']
                ];
                const createdMap = {};
                for (const [key, chName] of specs) {
                    const ch = await guild.channels.create({
                        name: chName,
                        type: ChannelType.GuildText,
                        parent: cat.id,
                        reason: `ShieldGuard Web Auto-Setup Logs (${actor || 'Admin'})`
                    }).catch(() => null);
                    if (ch) createdMap[key] = ch.id;
                }
                if (Object.keys(createdMap).length > 0) {
                    updateConfig(guildId, 'advancedLogs', createdMap);
                    updateConfig(guildId, 'logsChannels', createdMap);
                    if (createdMap.security) updateConfig(guildId, 'logChannel', createdMap.security);
                }
            }
        } else if (body.action === 'deploy_voice_panel') {
            const c = getConfig(guildId) || {};
            const chId = body.channelId || c.tempVoicePanelChannel;
            const targetCh = chId ? guild.channels.cache.get(chId) : null;
            if (targetCh && targetCh.isTextBased()) {
                const isEn = getLanguage(guildId) === 'en';
                const panelPayload = tempVoice.buildVoiceControlPanel(null, isEn);
                await targetCh.send(panelPayload).catch(() => {});
            }
        } else if (body.action === 'panic_mode') {
            for (const [k, v] of Object.entries({
                antiRaid: true, raidThreshold: 3, antiNuke: true, antiBot: true,
                antiLink: true, antiSpam: true, antiMention: true, protectServer: true,
                warnTiers: 'strict', nightMode: 'auto'
            })) {
                updateConfig(guildId, k, v);
            }
            await lockdownStore.lockGuild(guild);
        } else if (body.action === 'quarantine_setup') {
            await quarantineManager.setupQuarantine(guild, client);
        } else if (body.action === 'deploy_verification_panel' && body.channelId) {
            const targetCh = guild.channels.cache.get(body.channelId);
            if (targetCh && targetCh.isTextBased()) {
                const isEn = getLanguage(guildId) === 'en';
                const embed = new EmbedBuilder()
                    .setColor(0x2ECC71)
                    .setTitle(isEn ? '🛡️ Server Security Verification' : '🛡️ Vérification de Sécurité du Serveur')
                    .setDescription(isEn
                        ? 'Click the button below to complete a quick visual captcha and unlock access to the server.'
                        : 'Cliquez sur le bouton ci-dessous pour valider un captcha visuel rapide et débloquer l\'accès au serveur.')
                    .setFooter({ text: `ShieldGuard Captcha • ${guild.name}` })
                    .setTimestamp();
                const row = new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setCustomId('start_verify')
                        .setLabel(isEn ? 'Verify Me' : 'Se Vérifier')
                        .setEmoji('🛡️')
                        .setStyle(ButtonStyle.Success)
                );
                await targetCh.send({ embeds: [embed], components: [row] }).catch(() => {});
            }
        } else if (body.action === 'suggestion_review' && body.suggestionId && ['approved', 'rejected'].includes(body.decision)) {
            await suggestManager.reviewSuggestion({
                client,
                guild,
                sugId: String(body.suggestionId),
                decision: body.decision,
                comment: String(body.comment || '').trim().slice(0, 500) || null,
                reviewerTag: actor || 'Web Dashboard'
            });
        } else if (body.action === 'ticket_close_web' && body.channelId) {
            const ch = guild.channels.cache.get(body.channelId);
            if (ch && ticketManager.isTicketChannel(ch)) {
                await ch.send(`🔒 Ticket fermé à distance depuis le Dashboard Web par **${actor || 'Staff'}**.`).catch(() => {});
                await ch.delete(`Fermé depuis le Dashboard Web par ${actor || 'Staff'}`).catch(() => {});
            }
        } else if (body.action === 'serverguard_whitelist_add' && body.userId) {
            const uid = String(body.userId).trim();
            if (/^\d{17,20}$/.test(uid)) {
                const c = getConfig(guildId) || {};
                const wl = Array.from(new Set([...(Array.isArray(c.protectWhitelist) ? c.protectWhitelist : []), uid]));
                updateConfig(guildId, 'protectWhitelist', wl.slice(0, 30));
            }
        } else if (body.action === 'serverguard_whitelist_remove' && body.userId) {
            const uid = String(body.userId).trim();
            const c = getConfig(guildId) || {};
            const wl = (Array.isArray(c.protectWhitelist) ? c.protectWhitelist : []).filter(id => id !== uid);
            updateConfig(guildId, 'protectWhitelist', wl);
        } else if (body.action === 'channel_quick_action' && body.channelId && body.op) {
            const ch = guild.channels.cache.get(body.channelId) || await guild.channels.fetch(body.channelId).catch(() => null);
            if (!ch || !ch.isTextBased?.()) throw new Error('Salon textuel introuvable.');
            const op = String(body.op);
            if (op === 'lock') {
                await ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: false }, { reason: `Web Lock par ${actor || 'Admin'}` }).catch(() => {});
                await ch.send(`🔒 **Salon verrouillé** depuis le Dashboard Web par **${actor || 'Staff'}**.`).catch(() => {});
            } else if (op === 'unlock') {
                await ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: null }, { reason: `Web Unlock par ${actor || 'Admin'}` }).catch(() => {});
                await ch.send(`🔓 **Salon déverrouillé** depuis le Dashboard Web par **${actor || 'Staff'}**.`).catch(() => {});
            } else if (op === 'slowmode') {
                const sec = Math.max(0, Math.min(21600, parseInt(body.seconds, 10) || 0));
                await ch.setRateLimitPerUser(sec, `Web Slowmode par ${actor || 'Admin'}`).catch(() => {});
                await ch.send(sec > 0 ? `🐢 **Slowmode réglé à ${sec}s** par **${actor || 'Staff'}**.` : `⚡ **Slowmode désactivé** par **${actor || 'Staff'}**.`).catch(() => {});
            } else if (op === 'clear') {
                const count = Math.max(1, Math.min(100, parseInt(body.amount, 10) || 25));
                await ch.bulkDelete(count, true).catch(() => {});
            } else if (op === 'nuke') {
                const pos = ch.position;
                const parentId = ch.parentId;
                const cloned = await ch.clone({ reason: `Web /nuke par ${actor || 'Admin'}` });
                if (parentId) await cloned.setParent(parentId, { lockPermissions: false }).catch(() => {});
                await cloned.setPosition(pos).catch(() => {});
                await ch.delete(`Web /nuke par ${actor || 'Admin'}`).catch(() => {});
                await cloned.send(`☢️ **Salon réinitialisé (/nuke)** depuis le Dashboard Web par **${actor || 'Staff'}**.`).catch(() => {});
            }
        } else if (body.action === 'server_stats_setup') {
            const serverStats = require('./serverStats');
            if (typeof serverStats.setupStatsChannels === 'function') {
                await serverStats.setupStatsChannels(guild).catch(() => {});
            }
        } else if (body.action === 'server_stats_disable') {
            const serverStats = require('./serverStats');
            if (typeof serverStats.disableStatsChannels === 'function') {
                await serverStats.disableStatsChannels(guild).catch(() => {});
            }
        } else if (body.action === 'redeem_license_key' && body.key) {
            const res = subManager.redeemLicenseKey(guildId, body.key, actor || 'Web Dashboard');
            if (!res.ok) throw new Error(res.error);
        } else if (body.action === 'register_license_key' && body.key) {
            if (!subManager.isBotOwner(body._actorId)) {
                throw new Error('Action strictement réservée au fondateur.');
            }
            subManager.registerExternalLicenseKey(body.key, body.tier || 'premium', body.days ?? 30, actor || 'Founder');
        } else if (body.action === 'owner_grant_plan' && ['starter', 'premium', 'vip'].includes(body.tier)) {
            if (!subManager.isBotOwner(body._actorId)) {
                throw new Error('Action strictement réservée au fondateur.');
            }
            const days = Math.max(0, Math.min(3650, Math.round(Number(body.days ?? 30))));
            subManager.setGuildPlan(guildId, body.tier, days, { activatedBy: actor || 'Founder', source: 'owner_grant' });
        } else if (body.action === 'sync_user_plan' && body.userId && ['starter', 'premium', 'vip'].includes(body.tier)) {
            const days = Math.max(0, Math.min(3650, Math.round(Number(body.days ?? 30))));
            subManager.setUserPlan(body.userId, body.tier, days, {
                source: body.source || 'paypal',
                orderId: body.orderId || null,
                initialGuildId: body.initialGuildId || null
            });
        } else if (body.action === 'assign_user_guild' && body.userId && body.targetGuildId) {
            subManager.assignGuildToUser(body.userId, body.targetGuildId, Boolean(body.active));
        } else if (body.action === 'activate_paypal_plan' && ['premium', 'vip'].includes(body.tier)) {
            const days = Math.max(1, Math.min(3650, Math.round(Number(body.days) || 30)));
            subManager.setGuildPlan(guildId, body.tier, days, {
                activatedBy: `${actor || 'Web'} (PayPal ${body.orderId || ''})`.trim(),
                source: 'paypal'
            });
        } else if (body.action === 'test_notification') {
            const gConf = getConfig(guildId) || {};
            const chId = body.channelId || gConf.notifications?.channelId || gConf.logChannel;
            const ch = chId ? (guild.channels.cache.get(chId) || await guild.channels.fetch(chId).catch(() => null)) : null;
            if (!ch || !ch.isTextBased?.()) throw new Error('Salon de notification introuvable.');
            const mentionId = body.mentionRoleId || gConf.notifications?.mentionRoleId;
            const pingTxt = mentionId ? `<@&${mentionId}>` : '';
            const testEmbed = new EmbedBuilder()
                .setColor(0x38BDF8)
                .setTitle('🔔 Test de Notification Avancée — ShieldGuard v10.0')
                .setDescription(`Les **6 alertes temps réel** (Anti-Raid, Anti-Nuke, Bans, Boosts, Tickets, Niveaux) sont **opérationnelles** sur **${guild.name}**.\nDéclenché par **${actor || 'Dashboard Web'}**.`)
                .setTimestamp();
            await ch.send({ content: pingTxt || undefined, embeds: [testEmbed] });
            // Teste aussi le 1er flux social configuré s'il y en a un pour confirmer le salon social
            const feeds = Array.isArray(gConf.notifications?.socialFeeds) ? gConf.notifications.socialFeeds : [];
            if (feeds.length > 0) {
                try {
                    const socialNotifier = require('./socialNotifier');
                    await socialNotifier.testSocialFeed(guild, feeds[0]).catch(() => {});
                } catch {}
            }
        } else if (body.action === 'social_notif_test' && body.id) {
            const feeds = Array.isArray(getConfig(guildId)?.notifications?.socialFeeds) ? getConfig(guildId).notifications.socialFeeds : [];
            const feed = feeds.find(f => f.id === body.id);
            if (feed) {
                const socialNotifier = require('./socialNotifier');
                await socialNotifier.testSocialFeed(guild, feed).catch(() => {});
            }
        } else if (body.action === 'social_notif_add' && body.platform && body.target) {
            const cur = getConfig(guildId)?.notifications || {};
            const feeds = Array.isArray(cur.socialFeeds) ? [...cur.socialFeeds] : [];
            const id = `soc_${Date.now().toString(36)}`;
            const newFeed = {
                id,
                platform: String(body.platform).slice(0, 24),
                target: String(body.target).trim().slice(0, 180),
                channelId: body.channelId || cur.channelId || null,
                mentionRoleId: body.mentionRoleId || cur.mentionRoleId || null,
                message: String(body.message || '').trim().slice(0, 220),
                createdAt: Date.now()
            };
            feeds.push(newFeed);
            updateConfig(guildId, 'notifications', { ...cur, socialFeeds: feeds.slice(0, 25) });
            try {
                const socialNotifier = require('./socialNotifier');
                socialNotifier.runSocialPoll(client).catch(() => {});
            } catch {}
        } else if (body.action === 'social_notif_toggle' && body.id) {
            const cur = getConfig(guildId)?.notifications || {};
            const feeds = (Array.isArray(cur.socialFeeds) ? cur.socialFeeds : []).map(f =>
                f.id === body.id ? { ...f, paused: !Boolean(f.paused) } : f
            );
            updateConfig(guildId, 'notifications', { ...cur, socialFeeds: feeds });
        } else if (body.action === 'social_notif_remove' && body.id) {
            const cur = getConfig(guildId)?.notifications || {};
            const feeds = (Array.isArray(cur.socialFeeds) ? cur.socialFeeds : []).filter(f => f.id !== body.id);
            updateConfig(guildId, 'notifications', { ...cur, socialFeeds: feeds });
        } else if (body.action === 'generate_api_key') {
            if (!subManager.hasFeature(guildId, 'private_api')) {
                throw new Error('Plan VIP Elite requis pour l\'API Privée & Webhooks.');
            }
            const newKey = `sg_live_${crypto.randomBytes(18).toString('hex')}`;
            updateConfig(guildId, 'privateApiKey', newKey);
            updateConfig(guildId, 'privateApiEnabled', true);
        } else if (body.action === 'global_ban_add' && body.userId) {
            if (!subManager.hasFeature(guildId, 'global_banlist')) {
                throw new Error('Plan VIP Elite requis pour la Global Banlist.');
            }
            globalBanlist.addGlobalBan(body.userId, body.reason || 'Raider signalé', actor || 'VIP Admin', {
                category: body.category || 'raider',
                severity: body.severity || 'high'
            });
        } else if (body.action === 'global_ban_remove' && body.userId) {
            globalBanlist.removeGlobalBan(body.userId);
        } else if (body.action === 'global_ban_scan') {
            if (!subManager.hasFeature(guildId, 'global_banlist')) {
                throw new Error('Plan VIP Elite requis pour le Scanner Global Banlist.');
            }
            const report = await globalBanlist.scanGuildMembers(guild);
            if (!global.__sgLastVipScans) global.__sgLastVipScans = new Map();
            global.__sgLastVipScans.set(guildId, { ...report, scannedAt: Date.now() });
        } else if (body.action === 'restore_backup_selective' && body.backupId) {
            if (!subManager.hasFeature(guildId, 'auto_backup_1h')) {
                throw new Error('Plan VIP Elite requis pour la restauration sélective.');
            }
            await backupManager.restoreBackupSelective(guild, String(body.backupId), {
                restoreRoles: body.restoreRoles !== false,
                restoreChannels: body.restoreChannels !== false
            });
        } else if (body.action === 'fetch_channel_messages' && body.channelId) {
            const targetCh = guild.channels.cache.get(body.channelId);
            if (targetCh && targetCh.isTextBased?.()) {
                await targetCh.messages.fetch({ limit: 25 }).catch(() => {});
            }
            if (guild.members.cache.size < Math.min(guild.memberCount || 0, 50)) {
                await guild.members.fetch({ limit: 60 }).catch(() => {});
            }
        } else if (body.action === 'delete_channel_message' && body.channelId && body.messageId) {
            const targetCh = guild.channels.cache.get(body.channelId);
            if (targetCh && targetCh.isTextBased?.()) {
                const msg = targetCh.messages.cache.get(body.messageId) || await targetCh.messages.fetch(body.messageId).catch(() => null);
                if (msg) await msg.delete().catch(() => {});
            }
        } else if (body.action === 'shop_add_item') {
            let roleId = body.roleId || null;
            if (roleId) {
                const role = guild.roles.cache.get(roleId);
                if (!role || isDangerousRole(role)) roleId = null;
            }
            economyManager.addShopItem(guildId, {
                name: body.name || 'Article',
                emoji: body.emoji || '🎁',
                description: body.description || '',
                price: Number(body.price) || 100,
                roleId,
                stock: body.stock === '' || body.stock === undefined || body.stock === null ? -1 : Number(body.stock)
            });
        } else if (body.action === 'shop_remove_item' && body.itemId) {
            economyManager.removeShopItem(guildId, body.itemId);
        } else if (body.action === 'shop_seed_starter') {
            const starters = [
                { emoji: '👑', name: 'Statut VIP', price: 1500, description: 'Accès privilégié & badge VIP sur le serveur' },
                { emoji: '🎨', name: 'Couleur Custom', price: 750, description: 'Débloque une couleur de pseudo personnalisée' },
                { emoji: '🎟️', name: 'Pass Giveaway x2', price: 500, description: 'Double vos chances lors des prochains giveaways' },
                { emoji: '⚡', name: 'Boost Renommée', price: 1000, description: 'Mention spéciale dans le salon communautaire' }
            ];
            for (const it of starters) economyManager.addShopItem(guildId, it);
        } else if (body.action === 'shop_publish_panel' && body.channelId) {
            const targetCh = guild.channels.cache.get(body.channelId);
            if (targetCh && targetCh.isTextBased()) {
                const ecoCfg = economyManager.getEcoConfig(guildId);
                const sym = ecoCfg.currencySymbol || '🪙';
                const shop = economyManager.getShop(guildId);
                const lines = shop.length
                    ? shop.map((it, i) => `**${i + 1}. ${it.emoji || '🎁'} ${it.name}** — \`${Number(it.price || 0).toLocaleString()}\` ${sym}${it.roleId ? ` • <@&${it.roleId}>` : ''}${it.description ? `\n> *${it.description}*` : ''}`).join('\n\n')
                    : '*Boutique en cours de préparation.*';
                const embed = new EmbedBuilder()
                    .setColor(0xF59E0B)
                    .setTitle(`🛒 ${guild.name} • Boutique Officielle`)
                    .setDescription(`${lines}\n\n💡 Utilisez \`/shop buy article:<nom>\` pour acheter instantanément !`)
                    .setFooter({ text: `ShieldGuard Économie • ${ecoCfg.currencyName || 'ShieldCoins'}` })
                    .setTimestamp();
                await targetCh.send({ embeds: [embed] }).catch(() => {});
            }
        } else if (body.action === 'test_rank_card') {
            const c = getConfig(guildId) || {};
            const targetCh = guild.channels.cache.get(body.channelId || c.levelChannel)
                || guild.channels.cache.find(ch => ch.isTextBased() && !ch.isThread() && ch.permissionsFor(guild.members.me)?.has('SendMessages'));
            if (targetCh && targetCh.isTextBased()) {
                const { AttachmentBuilder } = require('discord.js');
                const rankCard = require('./rankCard');
                const testMember = (body.userId && await guild.members.fetch(body.userId).catch(() => null)) || guild.members.me;
                const prof = levelManager.getUserProfile(guildId, testMember.id);
                const lvl = Math.max(1, prof.level || 12);
                const needed = levelManager.xpNeededForLevel(lvl);
                const buf = await rankCard.renderRankCard({
                    username: testMember.displayName || testMember.user.username,
                    avatarUrl: testMember.user.displayAvatarURL({ extension: 'png', size: 256 }),
                    level: lvl,
                    rank: levelManager.getUserRank(guildId, testMember.id) || 1,
                    xp: prof.xp || Math.round(needed * 0.68),
                    neededXp: needed,
                    totalXp: prof.totalXp || 8920,
                    messages: prof.messages || 342,
                    voiceMinutes: prof.voiceMinutes || 185,
                    coins: economyManager.getBalance(guildId, testMember.id).bank || 2450,
                    guildName: guild.name,
                    cardStyle: body.cardStyle || c.rankCardStyle || 'sapphire',
                    accentColor: body.accentColor || c.rankCardAccent || null,
                    backgroundUrl: body.backgroundUrl !== undefined ? body.backgroundUrl : (c.rankCardBg || '')
                }).catch(() => null);
                const customMsg = (body.levelUpMessage || c.levelUpMessage || 'Bravo {user} ! Tu viens d\'atteindre le **Niveau {level}** ! 🏆')
                    .replace(/\{user\}/gi, `${testMember.user}`)
                    .replace(/\{level\}/gi, String(lvl))
                    .replace(/\{xp\}/gi, (prof.totalXp || 8920).toLocaleString())
                    .replace(/\{server\}/gi, guild.name);
                if (buf) {
                    const att = new AttachmentBuilder(buf, { name: 'shieldguard-rank-preview.png' });
                    await targetCh.send({ content: `🧪 **Aperçu Live Studio** — ${customMsg}`, files: [att] }).catch(() => {});
                } else {
                    await targetCh.send({ content: `🧪 **Aperçu Live Studio** — ${customMsg}` }).catch(() => {});
                }
            }
        } else if (body.action === 'level_reward_add' && body.level && body.roleId) {
            const lvl = Math.max(1, Math.min(200, Math.round(Number(body.level) || 1)));
            const role = guild.roles.cache.get(body.roleId);
            if (role && !isDangerousRole(role)) {
                const c = getConfig(guildId) || {};
                const rewards = { ...(c.levelRewards || {}) };
                rewards[String(lvl)] = role.id;
                updateConfig(guildId, 'levelRewards', rewards);
            }
        } else if (body.action === 'level_reward_remove' && body.level) {
            const c = getConfig(guildId) || {};
            const rewards = { ...(c.levelRewards || {}) };
            delete rewards[String(body.level)];
            updateConfig(guildId, 'levelRewards', rewards);
        } else if (body.action === 'eco_give_user' && body.userId) {
            const amt = Math.round(Number(body.amount) || 0);
            if (amt > 0) economyManager.addCoins(guildId, body.userId, amt);
            else if (amt < 0) economyManager.removeCoins(guildId, body.userId, Math.abs(amt));
        } else if (body.action === 'eco_set_user' && body.userId) {
            economyManager.setCoins(guildId, body.userId, Math.max(0, Math.round(Number(body.amount) || 0)));
        } else if (body.action === 'level_set_user' && body.userId) {
            levelManager.setUserLevel(guildId, body.userId, Math.max(0, Math.round(Number(body.level) || 0)));
        } else if (body.action === 'level_reset_user' && body.userId) {
            levelManager.resetUser(guildId, body.userId);
        } else if (body.action === 'role_create' && body.name) {
            const cleanName = String(body.name).trim().slice(0, 40);
            if (cleanName) {
                await guild.roles.create({
                    name: cleanName,
                    color: ticketConfig.parseHexColor(body.color, 0xED4245),
                    reason: `Web Dashboard (${actor || 'Admin'})`
                }).catch(() => {});
            }
        } else if (body.action === 'channel_lock' && body.channelId) {
            const targetCh = guild.channels.cache.get(body.channelId);
            if (targetCh && targetCh.type === ChannelType.GuildText) {
                const locked = Boolean(body.locked);
                await targetCh.permissionOverwrites.edit(
                    guild.roles.everyone,
                    { SendMessages: locked ? false : null },
                    { reason: `Web Dashboard (${actor || 'Admin'})` }
                ).catch(() => {});
            }
        } else if (body.action === 'deploy_role_menu' && body.channelId && Array.isArray(body.roleIds)) {
            const targetCh = guild.channels.cache.get(body.channelId);
            if (targetCh && targetCh.isTextBased()) {
                const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
                const validRoles = body.roleIds
                    .map(id => guild.roles.cache.get(id))
                    .filter(r => r && r.id !== guild.id && !isDangerousRole(r))
                    .slice(0, 5);
                if (validRoles.length > 0) {
                    const title = String(body.title || '🎭 Choisissez vos Rôles').trim().slice(0, 120);
                    const desc = String(body.description || 'Cliquez sur un bouton ci-dessous pour ajouter ou retirer un rôle.').trim().slice(0, 500);
                    const embed = new EmbedBuilder()
                        .setColor(0xED4245)
                        .setTitle(title)
                        .setDescription(desc + '\n\n' + validRoles.map(r => `• <@&${r.id}>`).join('\n'))
                        .setFooter({ text: `ShieldGuard v10.0 • ${guild.name}` })
                        .setTimestamp();
                    const row = new ActionRowBuilder().addComponents(
                        validRoles.map(r =>
                            new ButtonBuilder()
                                .setCustomId(`rolepanel:${r.id}`)
                                .setLabel(r.name.slice(0, 60))
                                .setStyle(ButtonStyle.Secondary)
                        )
                    );
                    await targetCh.send({ embeds: [embed], components: [row] }).catch(() => {});
                }
            }
        } else if (body.action === 'music_join' && body.channelId) {
            const vCh = guild.channels.cache.get(body.channelId);
            if (vCh && vCh.isVoiceBased?.()) await musicManager.joinChannel(guild, vCh, true).catch(e => console.error('[WEB-MUSIC] join:', e.message));
        } else if (body.action === 'music_leave') {
            musicManager.leave(guildId);
        } else if (body.action === 'music_play' && body.query) {
            const pickVoice = () => (body.channelId ? guild.channels.cache.get(body.channelId) : null)
                || guild.channels.cache.find(c => c.isVoiceBased?.() && c.members?.size > 0)
                || guild.channels.cache.find(c => c.isVoiceBased?.()) || null;
            await musicManager.enqueueOrPlay(guild, pickVoice(), body.query, actor || 'Dashboard').catch(e => console.error('[WEB-MUSIC] play:', e.message));
        } else if (body.action === 'music_playlist' && body.playlistId) {
            const pickVoice = () => (body.channelId ? guild.channels.cache.get(body.channelId) : null)
                || guild.channels.cache.find(c => c.isVoiceBased?.() && c.members?.size > 0)
                || guild.channels.cache.find(c => c.isVoiceBased?.()) || null;
            await musicManager.startAutoPlaylist(guild, pickVoice(), body.playlistId, actor || 'Dashboard').catch(e => console.error('[WEB-MUSIC] playlist:', e.message));
        } else if (body.action === 'music_custom_create') {
            musicManager.createCustomPlaylist(guildId, {
                name: body.name,
                emoji: body.emoji || '🎵',
                genre: body.genre || 'Custom',
                tracks: Array.isArray(body.tracks) ? body.tracks : [],
                createdBy: actor || 'Dashboard'
            });
        } else if (body.action === 'music_custom_add_track' && body.playlistId && body.track) {
            musicManager.addTrackToCustomPlaylist(guildId, body.playlistId, body.track);
        } else if (body.action === 'music_custom_remove_track' && body.playlistId) {
            musicManager.removeTrackFromCustomPlaylist(guildId, body.playlistId, body.index);
        } else if (body.action === 'music_custom_delete' && body.playlistId) {
            musicManager.deleteCustomPlaylist(guildId, body.playlistId);
        } else if (body.action === 'music_custom_play' && body.playlistId) {
            const pickVoice = () => (body.channelId ? guild.channels.cache.get(body.channelId) : null)
                || guild.channels.cache.find(c => c.isVoiceBased?.() && c.members?.size > 0)
                || guild.channels.cache.find(c => c.isVoiceBased?.()) || null;
            await musicManager.playCustomPlaylist(guild, pickVoice(), body.playlistId, actor || 'Dashboard').catch(e => console.error('[WEB-MUSIC] custom_play:', e.message));
        } else if (body.action === 'music_pause') {
            musicManager.pause(guildId);
        } else if (body.action === 'music_resume') {
            musicManager.resume(guildId);
        } else if (body.action === 'music_skip') {
            musicManager.skip(guildId);
        } else if (body.action === 'music_stop') {
            musicManager.stop(guildId);
        } else if (body.action === 'music_toggle_247') {
            musicManager.toggle247(guildId);
        } else if (body.action === 'music_volume') {
            musicManager.setVolume(guildId, body.volume);
        } else if (body.action === 'music_shuffle') {
            musicManager.shuffleQueue(guildId);
        } else if (body.action === 'music_remove_queue') {
            musicManager.removeFromQueue(guildId, body.index);
        } else if (body.action === 'music_clear_queue') {
            musicManager.clearQueue(guildId);
        } else if (body.action === 'music_jump_queue') {
            await musicManager.jumpToQueue(guildId, body.index).catch(() => {});
        } else if (body.action === 'music_cycle_loop') {
            musicManager.cycleLoopMode(guildId);
        } else if (body.action === 'music_filter' && body.filter) {
            musicManager.setAudioFilter(guildId, body.filter);
        } else if (body.action === 'music_set_yt_cookies') {
            musicManager.saveYoutubeCookies(body.cookies || '');
        } else if (body.action === 'music_clear_yt_cookies') {
            musicManager.saveYoutubeCookies('');
        } else if (body.action === 'set_language' && (body.language === 'fr' || body.language === 'en')) {
            setLanguage(guildId, body.language);
            updateConfig(guildId, 'language', body.language);
        } else if (body.action === 'member_nick' && body.userId) {
            const member = guild.members.cache.get(body.userId) || await guild.members.fetch(body.userId).catch(() => null);
            if (member && member.manageable) {
                const nick = body.nickname ? String(body.nickname).trim().slice(0, 32) : null;
                await member.setNickname(nick, `Web Dashboard (${actor || 'Admin'})`).catch(() => {});
            }
        } else if (body.action === 'cyber_full_shield') {
            const preset = {
                antiRaid: true, antiBot: true, antiNuke: true, antiNukeAction: 'ban',
                antiLink: true, antiSpam: true, antiMention: true, antiInvite: true,
                antiZalgo: true, antiMassEmoji: true, antiAltEnabled: true, antiAltThreshold: 60,
                protectServer: true, raidThreshold: 4, raidAction: 'quarantine',
                nightMode: 'auto', warnTiers: 'strict', staffAlerts: true, aiModEnabled: true
            };
            for (const [k, v] of Object.entries(preset)) updateConfig(guildId, k, v);
        } else if (body.action === 'save_cyber_config') {
            if (typeof body.antiRaid === 'boolean') updateConfig(guildId, 'antiRaid', body.antiRaid);
            if (typeof body.antiLink === 'boolean') updateConfig(guildId, 'antiLink', body.antiLink);
            if (typeof body.antiSpam === 'boolean') updateConfig(guildId, 'antiSpam', body.antiSpam);
            if (typeof body.antiBot === 'boolean') updateConfig(guildId, 'antiBot', body.antiBot);
            if (typeof body.antiNuke === 'boolean') updateConfig(guildId, 'antiNuke', body.antiNuke);
            if (typeof body.aiModEnabled === 'boolean') updateConfig(guildId, 'aiModEnabled', body.aiModEnabled);
            if (body.raidThreshold !== undefined) {
                const th = Math.max(2, Math.min(30, Number(body.raidThreshold) || 6));
                updateConfig(guildId, 'raidThreshold', th);
            }
            if (['timeout', 'quarantine', 'kick', 'ban', 'lockdown'].includes(body.raidAction)) {
                updateConfig(guildId, 'raidAction', body.raidAction);
            }
            if (['strip', 'kick', 'ban'].includes(body.antiNukeAction)) {
                updateConfig(guildId, 'antiNukeAction', body.antiNukeAction);
            }
            if (body.quarantineRole !== undefined) {
                updateConfig(guildId, 'quarantineRole', body.quarantineRole || null);
            }
        } else if (body.action === 'pause_incidents') {
            if (typeof guild.setIncidentActions === 'function') {
                const mins = Math.max(5, Math.min(120, Number(body.minutes) || 15));
                const until = new Date(Date.now() + mins * 60 * 1000);
                await guild.setIncidentActions({ invitesDisabledUntil: until, dmsDisabledUntil: until }).catch(() => {});
            }
        } else if (body.action === 'resume_incidents') {
            if (typeof guild.setIncidentActions === 'function') {
                await guild.setIncidentActions({ invitesDisabledUntil: null, dmsDisabledUntil: null }).catch(() => {});
            }
        } else if (body.action === 'sync_staff_badge') {
            const officialStaffBadge = require('./officialStaffBadge');
            await officialStaffBadge.syncGuildOfficialStaff(guild, client).catch(() => {});
        } else if (body.action === 'deploy_captcha_panel' && body.channelId) {
            const vEng = require('./verificationEngine');
            if (body.roleId) {
                updateConfig(guildId, 'verifiedRole', body.roleId);
                await vEng.saveConfig(guildId, { roleId: body.roleId, enabled: true, mode: body.mode === 'DM' ? 'DM' : 'CHANNEL', channelId: body.channelId });
            } else {
                await vEng.saveConfig(guildId, { enabled: true, mode: body.mode === 'DM' ? 'DM' : 'CHANNEL', channelId: body.channelId });
            }
            const ch = guild.channels.cache.get(body.channelId) || await guild.channels.fetch(body.channelId).catch(() => null);
            if (ch && ch.isTextBased?.()) {
                await vEng.sendVerificationPanel(ch, body.title || null, body.description || null).catch(() => {});
            }
        } else if (body.action === 'lock_captcha_channel' && body.channelId) {
            const vEng = require('./verificationEngine');
            const ch = guild.channels.cache.get(body.channelId) || await guild.channels.fetch(body.channelId).catch(() => null);
            if (ch) {
                await vEng.configureCaptchaChannel(ch, body.roleId || null).catch(() => {});
            }
        } else if (body.action === 'save_serverguard') {
            if (typeof body.enabled === 'boolean') {
                updateConfig(guildId, 'protectServer', body.enabled);
            }
            if (Array.isArray(body.protectedChannels)) {
                const chans = body.protectedChannels.filter(id => typeof id === 'string' && /^\d{17,20}$/.test(id)).slice(0, 50);
                updateConfig(guildId, 'protectedChannels', chans);
            }
            if (Array.isArray(body.protectedCategories)) {
                const cats = body.protectedCategories.filter(id => typeof id === 'string' && /^\d{17,20}$/.test(id)).slice(0, 30);
                updateConfig(guildId, 'protectedCategories', cats);
            }
            if (Array.isArray(body.whitelist)) {
                const wl = body.whitelist.filter(id => typeof id === 'string' && /^\d{17,20}$/.test(id)).slice(0, 30);
                updateConfig(guildId, 'protectWhitelist', wl);
            }
        }
    }

    logActivity(guildId, {
        actor: actor || 'Web Dashboard',
        section,
        label: SECTION_LABELS[section] || section,
        action: section === 'actions' ? (body.action || '') : ''
    });
    const fresh = buildGuildDashboardPayload(guild, client);
    broadcastEvent('guild_updated', { guildId, timestamp: Date.now() });
    return fresh;
}

// ==========================================
// 📡 BROADCAST SSE TEMPS RÉEL
// ==========================================
function broadcastEvent(eventName, payload) {
    if (sseClients.size === 0) return;
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of sseClients) {
        try {
            res.write(frame);
        } catch {
            sseClients.delete(res);
        }
    }
}

function broadcastStats(client) {
    broadcastEvent('stats', buildStatsPayload(client));
}

// ==========================================
// 🌐 HELPERS HTTP
// ==========================================
function setCorsHeaders(req, res) {
    const origin = req.headers.origin;
    if (origin && isAllowedOrigin(origin, req)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
    } else if (!origin) {
        res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Discord-Token');
}

function acceptsGzip(req) {
    return /\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''));
}

function sendJson(req, res, statusCode, data) {
    setCorsHeaders(req, res);
    const json = JSON.stringify(data);
    if (json.length > 512 && acceptsGzip(req)) {
        zlib.gzip(json, (err, gz) => {
            if (err) {
                res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
                return res.end(json);
            }
            res.writeHead(statusCode, {
                'Content-Type': 'application/json; charset=utf-8',
                'Content-Encoding': 'gzip',
                'Vary': 'Accept-Encoding'
            });
            res.end(gz);
        });
        return;
    }
    res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(json);
}

function readJsonBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', chunk => {
            body += chunk;
            if (body.length > 512 * 1024) {
                reject(new Error('Payload too large'));
                req.destroy();
            }
        });
        req.on('end', () => {
            if (!body.trim()) return resolve({});
            try {
                resolve(cyberSecurity.sanitizeJsonObject(JSON.parse(body)));
            } catch {
                reject(new Error('Invalid JSON'));
            }
        });
        req.on('error', reject);
    });
}

// ==========================================
// 🚦 ROUTEUR HTTP PRINCIPAL
// ==========================================
async function handleRequest(req, res, client) {
    setCorsHeaders(req, res);
    cyberSecurity.applySecurityHeaders(req, res, true);
    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        return res.end();
    }

    const host = req.headers.host || 'localhost';
    const url = new URL(req.url, `http://${host}`);
    const pathname = url.pathname;

    // WAF Applicatif (bloque sondes .env/.git/wp-admin, path traversal, SQLi/XSS, scanners)
    const wafCheck = cyberSecurity.inspectHttpRequest(req, pathname);
    if (wafCheck.blocked) {
        return sendJson(req, res, wafCheck.status || 403, { error: wafCheck.reason });
    }

    // Rate Limiter global par IP (protège l'API contre le flood / DDoS applicatif)
    if (!checkRateLimit(`global:${getClientIp(req)}`, 180, 60 * 1000)) {
        res.setHeader('Retry-After', '60');
        return sendJson(req, res, 429, { error: 'RATE_LIMITED' });
    }

    // 1. HEALTH & STATS PUBLICS
    if (req.method === 'GET' && (pathname === '/api/health' || pathname === '/api/stats')) {
        return sendJson(req, res, 200, buildStatsPayload(client));
    }

    // 1B. RÉCEPTION SIGNALEMENTS DE BUGS SITE WEB -> SALON DISCORD 1577049234677567693
    if (req.method === 'POST' && pathname === '/api/bug-report') {
        if (!checkRateLimit(`bugreport:${getClientIp(req)}`, 8, 10 * 60 * 1000)) {
            return sendJson(req, res, 429, { error: 'RATE_LIMITED', message: 'Trop de signalements envoyés, patientez quelques minutes.' });
        }
        try {
            const body = await readJsonBody(req);
            const title = String(body?.title || '').trim();
            const description = String(body?.description || '').trim();
            if (title.length < 3 || description.length < 8) {
                return sendJson(req, res, 400, { error: 'INVALID_REPORT', message: 'Veuillez renseigner un titre et une description détaillée.' });
            }
            const sent = await sendWebBugReportToDiscord(client, body);
            return sendJson(req, res, 200, sent);
        } catch (err) {
            return sendJson(req, res, 500, { error: 'BUG_REPORT_FAILED', message: err.message });
        }
    }

    // 2. CATALOGUE LIVE DES COMMANDES
    if (req.method === 'GET' && pathname === '/api/commands') {
        const list = [];
        if (client?.commands) {
            for (const cmd of client.commands.values()) {
                try {
                    const json = cmd.data.toJSON();
                    const subs = (json.options || [])
                        .filter(o => o.type === 1)
                        .map(o => ({
                            name: o.name,
                            description: o.description,
                            descriptionEn: o.description_localizations?.['en-US'] || o.description
                        }));
                    list.push({
                        name: json.name,
                        description: json.description,
                        descriptionEn: json.description_localizations?.['en-US'] || json.description,
                        subcommands: subs
                    });
                } catch {}
            }
        }
        list.sort((a, b) => a.name.localeCompare(b.name));
        return sendJson(req, res, 200, { count: list.length, commands: list });
    }

    // 3. FLUX SSE TEMPS RÉEL
    if (req.method === 'GET' && pathname === '/api/stream') {
        res.writeHead(200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            'Connection': 'keep-alive'
        });
        res.write(`event: stats\ndata: ${JSON.stringify(buildStatsPayload(client))}\n\n`);
        sseClients.add(res);
        req.on('close', () => sseClients.delete(res));
        return;
    }

    // 4. DISCORD OAUTH2 LOGIN
    if (req.method === 'GET' && pathname === '/api/auth/discord') {
        if (!checkRateLimit(`oauth:${getClientIp(req)}`, 20, 60 * 1000)) {
            return sendJson(req, res, 429, { error: 'RATE_LIMITED' });
        }
        const clientId = process.env.DISCORD_CLIENT_ID || client?.user?.id;
        const clientSecret = process.env.DISCORD_CLIENT_SECRET;
        const redirectUri = process.env.DISCORD_REDIRECT_URI || `${url.protocol}//${host}/api/auth/callback`;
        const defaultReturn = process.env.WEB_URL || 'https://hiver-protect.github.io/ShieldGuard-wbsite/';
        const rawReturnTo = url.searchParams.get('returnTo') || defaultReturn;
        let returnTo = defaultReturn;
        try {
            const parsedReturn = new URL(rawReturnTo);
            if (isAllowedOrigin(parsedReturn.origin, req)) {
                returnTo = parsedReturn.toString();
            }
        } catch {}

        if (!clientId || !clientSecret) {
            return sendJson(req, res, 503, {
                error: 'OAUTH_NOT_CONFIGURED',
                message: 'Set DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET in the bot .env to enable live Discord login.'
            });
        }

        const state = crypto.randomBytes(16).toString('hex');
        oauthStates.set(state, { returnTo, redirectUri, createdAt: Date.now() });
        // Nettoyage états expirés (> 10 min)
        for (const [k, v] of oauthStates.entries()) {
            if (Date.now() - v.createdAt > 10 * 60 * 1000) oauthStates.delete(k);
        }

        const oauthUrl = new URL('https://discord.com/api/oauth2/authorize');
        oauthUrl.searchParams.set('client_id', clientId);
        oauthUrl.searchParams.set('redirect_uri', redirectUri);
        oauthUrl.searchParams.set('response_type', 'code');
        oauthUrl.searchParams.set('scope', 'identify guilds');
        oauthUrl.searchParams.set('state', state);

        res.writeHead(302, { Location: oauthUrl.toString() });
        return res.end();
    }

    // 5. DISCORD OAUTH2 CALLBACK
    if (req.method === 'GET' && pathname === '/api/auth/callback') {
        const code = url.searchParams.get('code');
        const state = url.searchParams.get('state');
        const savedState = state ? oauthStates.get(state) : null;
        if (state) oauthStates.delete(state);

        if (!code || !savedState) {
            return sendJson(req, res, 400, { error: 'INVALID_OAUTH_STATE' });
        }

        const clientId = process.env.DISCORD_CLIENT_ID || client?.user?.id;
        const clientSecret = process.env.DISCORD_CLIENT_SECRET;

        try {
            const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({
                    client_id: clientId,
                    client_secret: clientSecret,
                    grant_type: 'authorization_code',
                    code,
                    redirect_uri: savedState.redirectUri
                })
            });
            const tokenData = await tokenRes.json();
            if (!tokenRes.ok || !tokenData.access_token) {
                return sendJson(req, res, 401, { error: 'TOKEN_EXCHANGE_FAILED', details: tokenData });
            }

            const [userRes, guildsRes] = await Promise.all([
                fetch('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${tokenData.access_token}` } }),
                fetch('https://discord.com/api/users/@me/guilds', { headers: { Authorization: `Bearer ${tokenData.access_token}` } })
            ]);
            const user = await userRes.json();
            const guilds = await guildsRes.json();

            const sessionToken = createSession(user, Array.isArray(guilds) ? guilds : []);
            const target = new URL(savedState.returnTo);
            target.hash = `sg_token=${encodeURIComponent(sessionToken)}`;

            const isHttps = req.headers['x-forwarded-proto'] === 'https' || url.protocol === 'https:';
            res.writeHead(302, {
                'Set-Cookie': `sg_session=${encodeURIComponent(sessionToken)}; Path=/; HttpOnly; SameSite=Lax${isHttps ? '; Secure' : ''}; Max-Age=604800`,
                Location: target.toString()
            });
            return res.end();
        } catch (err) {
            return sendJson(req, res, 500, { error: 'OAUTH_ERROR', message: err.message });
        }
    }

    // 6. AUTH ME + LISTE SERVEURS ADMINISTRABLES
    if (req.method === 'GET' && pathname === '/api/auth/me') {
        const sess = getSessionFromReq(req);
        if (!sess) return sendJson(req, res, 401, { error: 'UNAUTHORIZED' });

        const manageable = (sess.guilds || [])
            .filter(g => g.owner || hasManagePermission(g.permissions))
            .map(g => {
                const live = client?.guilds?.cache?.get(g.id);
                const gConf = live ? (getConfig(g.id) || {}) : null;
                const tConf = live ? ticketConfig.getTicketConfig(g.id) : null;
                const audit = live ? computeSecurityScore(g.id, gConf, tConf) : null;
                return {
                    id: g.id,
                    name: live?.name || g.name,
                    icon: live?.iconURL?.({ dynamic: true, size: 128 })
                        || (g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=128` : null),
                    owner: Boolean(g.owner),
                    botPresent: Boolean(live),
                    memberCount: live?.memberCount || null,
                    securityScore: audit?.score ?? null,
                    inviteUrl: `${getInviteUrl(client)}&guild_id=${g.id}`
                };
            })
            .sort((a, b) => Number(b.botPresent) - Number(a.botPresent) || a.name.localeCompare(b.name));

        return sendJson(req, res, 200, {
            user: {
                id: sess.user.id,
                username: sess.user.username,
                globalName: sess.user.global_name || sess.user.username,
                isOwner: subManager.isBotOwner(sess.user.id),
                avatar: sess.user.avatar
                    ? `https://cdn.discordapp.com/avatars/${sess.user.id}/${sess.user.avatar}.png?size=256`
                    : `https://cdn.discordapp.com/embed/avatars/${Number(BigInt(sess.user.id) % 6n)}.png`,
                bannerColor: sess.user.banner_color || '#ED4245'
            },
            profile: getUserProfilePrefs(sess.user.id),
            accountSubscription: subManager.getUserSubscription(sess.user.id),
            guilds: manageable
        });
    }

    // 6A. ATTRIBUTION / RETRAIT D'UN SLOT SERVEUR DEPUIS L'ABONNEMENT COMPTE
    if (req.method === 'POST' && pathname === '/api/account/assign-guild') {
        const sess = getSessionFromReq(req);
        if (!sess) return sendJson(req, res, 401, { error: 'UNAUTHORIZED' });
        try {
            const body = await readJsonBody(req);
            const guildId = String(body.guildId || '').trim();
            const active = body.active !== false;
            if (!/^\d{17,20}$/.test(guildId)) return sendJson(req, res, 400, { error: 'INVALID_GUILD_ID' });
            if (active && !userCanManageGuild(sess, guildId, client)) {
                return sendJson(req, res, 403, { error: 'FORBIDDEN' });
            }
            const accountSubscription = subManager.assignGuildToUser(sess.user.id, guildId, active);
            broadcastEvent('guild_updated', { guildId, section: 'premium', source: 'account_slot' });
            return sendJson(req, res, 200, { ok: true, accountSubscription });
        } catch (err) {
            return sendJson(req, res, 400, { error: err.message });
        }
    }

    // 6B. PANEL OWNER (Génération de clés & suivi des abonnements actifs — Owner uniquement)
    if (pathname === '/api/owner/keys' && req.method === 'GET') {
        const sess = getSessionFromReq(req);
        if (!sess || !subManager.isBotOwner(sess.user?.id)) {
            return sendJson(req, res, 403, { error: 'OWNER_ONLY' });
        }
        return sendJson(req, res, 200, {
            keys: subManager.listLicenseKeys(30),
            activeSubscriptions: subManager.getAllActiveSubscriptions()
        });
    }
    if (pathname === '/api/owner/generate-key' && req.method === 'POST') {
        const sess = getSessionFromReq(req);
        if (!sess || !subManager.isBotOwner(sess.user?.id)) {
            return sendJson(req, res, 403, { error: 'OWNER_ONLY' });
        }
        try {
            const body = await readJsonBody(req);
            const tier = body.tier === 'vip' ? 'vip' : 'premium';
            const days = Math.max(0, Math.min(3650, Math.round(Number(body.days ?? 30))));
            const key = subManager.generateLicenseKey(tier, days, sess.user.username || 'Owner');
            return sendJson(req, res, 200, { ok: true, key, keys: subManager.listLicenseKeys(30) });
        } catch (err) {
            return sendJson(req, res, 400, { error: err.message });
        }
    }

    // 7. LOGOUT
    if (req.method === 'POST' && pathname === '/api/auth/logout') {
        const sess = getSessionFromReq(req);
        if (sess) sessions.delete(sess.sid);
        res.setHeader('Set-Cookie', 'sg_session=; Path=/; HttpOnly; Max-Age=0');
        return sendJson(req, res, 200, { ok: true });
    }

    // 8. MISE À JOUR PROFIL UTILISATEUR
    if (req.method === 'PATCH' && pathname === '/api/profile') {
        const sess = getSessionFromReq(req);
        if (!sess) return sendJson(req, res, 401, { error: 'UNAUTHORIZED' });
        try {
            const body = await readJsonBody(req);
            const updated = updateUserProfilePrefs(sess.user.id, body);
            return sendJson(req, res, 200, { ok: true, profile: updated });
        } catch (err) {
            return sendJson(req, res, 400, { error: err.message });
        }
    }

    // 9. GESTION D'UN SERVEUR SPÉCIFIQUE (/api/guilds/:id...)
    const guildMatch = pathname.match(/^\/api\/guilds\/(\d{17,20})(?:\/([a-z-]+))?$/);
    if (guildMatch) {
        const guildId = guildMatch[1];
        const section = guildMatch[2] || 'overview';
        const syncSecret = (process.env.SYNC_SECRET || '').trim();
        const providedSyncSecret = String(req.headers['x-sync-secret'] || '').trim();
        const relayActorId = String(req.headers['x-actor-id'] || '').trim();
        const secretOk = !syncSecret || (providedSyncSecret && safeCompare(providedSyncSecret, syncSecret));
        let isTrustedRelay = false;
        const isFounderActor = relayActorId === '741434579570655332';
        if (secretOk && /^\d{17,20}$/.test(relayActorId)) {
            const gObj = client?.guilds?.cache?.get(guildId);
            const mObj = gObj ? (gObj.members.cache.get(relayActorId) || await gObj.members.fetch(relayActorId).catch(() => null)) : null;
            if (gObj && (isFounderActor || gObj.ownerId === relayActorId || mObj?.permissions?.has?.(PermissionFlagsBits.ManageGuild) || mObj?.permissions?.has?.(PermissionFlagsBits.Administrator))) {
                isTrustedRelay = true;
            }
        }
        const sess = isTrustedRelay
            ? { user: { id: relayActorId, username: String(req.headers['x-actor-name'] || 'Dashboard') }, guilds: [] }
            : getSessionFromReq(req);
        if (!sess) return sendJson(req, res, 401, { error: 'UNAUTHORIZED' });
        if (!isTrustedRelay && !userCanManageGuild(sess, guildId, client)) {
            return sendJson(req, res, 403, { error: 'FORBIDDEN', message: 'You need Administrator or Manage Server permission.' });
        }

        const guild = client?.guilds?.cache?.get(guildId);
        if (!guild) {
            return sendJson(req, res, 404, { error: 'BOT_NOT_IN_GUILD', inviteUrl: `${getInviteUrl(client)}&guild_id=${guildId}` });
        }

        if (req.method === 'GET' && section === 'overview') {
            return sendJson(req, res, 200, buildGuildDashboardPayload(guild, client));
        }

        if (req.method === 'PATCH' || req.method === 'POST') {
            if (!checkRateLimit(`write:${sess.user?.id || getClientIp(req)}`, 60, 60 * 1000)) {
                return sendJson(req, res, 429, { error: 'RATE_LIMITED', message: 'Trop de requêtes, patientez quelques secondes.' });
            }
            try {
                const body = await readJsonBody(req);
                if (body && typeof body === 'object') body._actorId = sess.user?.id || null;
                const fresh = await applyGuildPatch(guild, section, body, client, sess.user?.global_name || sess.user?.username);
                return sendJson(req, res, 200, { ok: true, data: fresh });
            } catch (err) {
                return sendJson(req, res, 400, { error: err.message });
            }
        }
    }

    // 9A. LECTEUR DE TRANSCRIPTS TICKETS HTML (Authentifié + Permission Serveur)
    const trMatch = pathname.match(/^\/api\/guilds\/(\d{17,20})\/transcripts\/([a-zA-Z0-9._-]+\.html)$/);
    if (req.method === 'GET' && trMatch) {
        const guildId = trMatch[1];
        const fileName = trMatch[2];
        const sess = getSessionFromReq(req);
        if (!sess) return sendJson(req, res, 401, { error: 'UNAUTHORIZED' });
        if (!userCanManageGuild(sess, guildId, client)) return sendJson(req, res, 403, { error: 'FORBIDDEN' });
        const trDir = path.join(process.cwd(), 'data', 'transcripts', guildId);
        const fullPath = path.normalize(path.join(trDir, fileName));
        if (!fullPath.startsWith(trDir + path.sep) || !fs.existsSync(fullPath)) {
            return sendJson(req, res, 404, { error: 'TRANSCRIPT_NOT_FOUND' });
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return fs.createReadStream(fullPath).pipe(res);
    }

    // 9B. API REST PRIVÉE & WEBHOOKS (Tebex / FiveM / Roblox — VIP Elite)
    const privMatch = pathname.match(/^\/api\/v1\/guilds\/(\d{17,20})\/webhook$/);
    if (req.method === 'POST' && privMatch) {
        if (!checkRateLimit(`privapi:${getClientIp(req)}`, 60, 60 * 1000)) {
            return sendJson(req, res, 429, { error: 'RATE_LIMITED' });
        }
        const guildId = privMatch[1];
        const guild = client?.guilds?.cache?.get(guildId);
        if (!guild) return sendJson(req, res, 404, { error: 'GUILD_NOT_FOUND' });
        if (!subManager.hasFeature(guildId, 'private_api')) {
            return sendJson(req, res, 403, { error: 'VIP_REQUIRED', message: 'Plan VIP Elite requis.' });
        }
        const gConf = getConfig(guildId) || {};
        const providedKey = String(req.headers['x-api-key'] || '').trim();
        if (!gConf.privateApiEnabled || !gConf.privateApiKey || !safeCompare(providedKey, gConf.privateApiKey)) {
            return sendJson(req, res, 401, { error: 'INVALID_API_KEY' });
        }
        try {
            const body = await readJsonBody(req);
            const action = String(body.action || '').trim();
            if (action === 'give_coins' && body.userId && Number(body.amount) > 0) {
                economyManager.addCoins(guildId, String(body.userId), Math.round(Number(body.amount)));
                return sendJson(req, res, 200, { ok: true, action, userId: body.userId, amount: Math.round(Number(body.amount)) });
            }
            if (action === 'remove_coins' && body.userId && Number(body.amount) > 0) {
                economyManager.removeCoins(guildId, String(body.userId), Math.round(Number(body.amount)));
                return sendJson(req, res, 200, { ok: true, action });
            }
            if (action === 'add_role' && body.userId && body.roleId) {
                const member = await guild.members.fetch(String(body.userId)).catch(() => null);
                const role = guild.roles.cache.get(String(body.roleId));
                if (!member || !role || isDangerousRole(role)) return sendJson(req, res, 400, { error: 'INVALID_MEMBER_OR_ROLE' });
                await member.roles.add(role, 'ShieldGuard Private API (FiveM/Roblox/Tebex)');
                return sendJson(req, res, 200, { ok: true, action, userId: member.id, roleId: role.id });
            }
            if (action === 'remove_role' && body.userId && body.roleId) {
                const member = await guild.members.fetch(String(body.userId)).catch(() => null);
                const role = guild.roles.cache.get(String(body.roleId));
                if (!member || !role || isDangerousRole(role)) return sendJson(req, res, 400, { error: 'INVALID_MEMBER_OR_ROLE' });
                await member.roles.remove(role, 'ShieldGuard Private API');
                return sendJson(req, res, 200, { ok: true, action });
            }
            if (action === 'send_embed' && body.channelId) {
                const ch = guild.channels.cache.get(String(body.channelId));
                if (!ch || !ch.isTextBased()) return sendJson(req, res, 400, { error: 'INVALID_CHANNEL' });
                const emb = new EmbedBuilder()
                    .setColor(ticketConfig.parseHexColor(body.color || gConf.customBotColor, 0xED4245))
                    .setTitle(String(body.title || 'Notification').slice(0, 250))
                    .setDescription(String(body.description || '').slice(0, 3500))
                    .setFooter({ text: gConf.customBotFooter || 'ShieldGuard Private API' })
                    .setTimestamp();
                await ch.send({ embeds: [emb], allowedMentions: { parse: [] } });
                return sendJson(req, res, 200, { ok: true, action });
            }
            return sendJson(req, res, 400, { error: 'UNSUPPORTED_ACTION' });
        } catch (err) {
            return sendJson(req, res, 400, { error: err.message });
        }
    }

    // 9C-bis. CAPTURE & ACTIVATION PAYPAL SMART PAYMENTS (Activation instantanée Premium / VIP)
    if (req.method === 'POST' && pathname === '/api/billing/paypal/capture') {
        const sess = getSessionFromReq(req);
        if (!sess) return sendJson(req, res, 401, { error: 'UNAUTHORIZED' });
        if (!checkRateLimit(`paypal:${sess.user?.id || getClientIp(req)}`, 15, 60 * 1000)) {
            return sendJson(req, res, 429, { error: 'RATE_LIMITED' });
        }
        try {
            const body = await readJsonBody(req);
            const orderId = String(body.orderId || '').trim();
            const guildId = String(body.guildId || '').trim();
            const tier = body.tier === 'vip' ? 'vip' : (body.tier === 'premium' ? 'premium' : null);
            const billingCycle = ['weekly', 'monthly', 'yearly', 'lifetime'].includes(body.billing) ? body.billing : 'monthly';
            const hasGuild = /^\d{17,20}$/.test(guildId);

            if (!orderId || orderId.length < 8 || !tier) {
                return sendJson(req, res, 400, { error: 'INVALID_PAYPAL_PAYLOAD' });
            }
            if (hasGuild && !userCanManageGuild(sess, guildId, client)) {
                return sendJson(req, res, 403, { error: 'FORBIDDEN' });
            }

            const expectedAmounts = {
                premium: { weekly: 3.00, monthly: 3.74, yearly: 33.74, lifetime: 89.99 },
                vip: { weekly: 4.49, monthly: 7.49, yearly: 67.49, lifetime: 179.99 }
            };
            const PROMO_CODES = {
                SHIELD10: { pct: 10, cycles: ['weekly', 'monthly', 'yearly', 'lifetime'] },
                VIP15: { pct: 15, cycles: ['monthly', 'yearly', 'lifetime'] },
                FOUNDER20: { pct: 20, cycles: ['lifetime'] }
            };
            const promoCode = String(body.promoCode || '').trim().toUpperCase();
            const promoObj = PROMO_CODES[promoCode];
            const discountPct = (promoObj && promoObj.cycles.includes(billingCycle)) ? promoObj.pct : 0;
            const baseAmount = expectedAmounts[tier][billingCycle];
            const expectedAmount = Number((baseAmount * (1 - discountPct / 100)).toFixed(2));
            const days = billingCycle === 'lifetime' ? 0 : (billingCycle === 'yearly' ? 365 : (billingCycle === 'weekly' ? 7 : 30));

            // Anti-rejeu : empêcher l'utilisation d'un même orderId deux fois
            const ordersPath = path.join(process.cwd(), 'data', 'billing_orders.json');
            let orders = {};
            try { orders = fs.existsSync(ordersPath) ? JSON.parse(fs.readFileSync(ordersPath, 'utf8') || '{}') : {}; } catch {}
            if (orders[orderId]) {
                return sendJson(req, res, 409, { error: 'ORDER_ALREADY_USED', message: 'Cette commande PayPal a déjà été activée.' });
            }

            // Vérification stricte serveur PayPal API v2 si PAYPAL_SECRET est configuré dans .env
            const ppSecret = (process.env.PAYPAL_SECRET || '').trim();
            const ppClientId = (process.env.PAYPAL_CLIENT_ID || 'BAAZDTQjCuct8y8KB8G8NOMNbBlGYpu2Qk-T8gwAhajcD7jm0bO9ElfXU290CvCsHOQfk0jYHeatRmFul4').trim();
            let verifiedStatus = 'CLIENT_CAPTURED';
            if (ppSecret && ppClientId) {
                const apiBase = (process.env.PAYPAL_MODE || 'live').toLowerCase() === 'sandbox'
                    ? 'https://api-m.sandbox.paypal.com'
                    : 'https://api-m.paypal.com';
                const authBasic = Buffer.from(`${ppClientId}:${ppSecret}`).toString('base64');
                const tokRes = await fetch(`${apiBase}/v1/oauth2/token`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Basic ${authBasic}`,
                        'Content-Type': 'application/x-www-form-urlencoded'
                    },
                    body: 'grant_type=client_credentials'
                });
                const tokData = await tokRes.json();
                if (!tokRes.ok || !tokData.access_token) {
                    return sendJson(req, res, 502, { error: 'PAYPAL_AUTH_FAILED' });
                }
                const ordRes = await fetch(`${apiBase}/v2/checkout/orders/${encodeURIComponent(orderId)}`, {
                    headers: { 'Authorization': `Bearer ${tokData.access_token}` }
                });
                const ordData = await ordRes.json();
                const paidVal = Number(ordData?.purchase_units?.[0]?.amount?.value || 0);
                if (!ordRes.ok || ordData.status !== 'COMPLETED' || paidVal + 0.01 < expectedAmount) {
                    return sendJson(req, res, 402, { error: 'PAYPAL_VERIFICATION_FAILED', status: ordData?.status || 'UNKNOWN' });
                }
                verifiedStatus = 'SERVER_VERIFIED_COMPLETED';
            }

            orders[orderId] = {
                orderId,
                guildId,
                userId: sess.user.id,
                username: sess.user.global_name || sess.user.username,
                tier,
                billingCycle,
                promoCode: discountPct > 0 ? promoCode : null,
                discountPct,
                amount: expectedAmount,
                currency: 'USD',
                verifiedStatus,
                payerEmail: String(body.payerEmail || '').slice(0, 120),
                at: Date.now()
            };
            atomicWriteJson(ordersPath, orders);

            // Crédite l'abonnement sur le COMPTE Discord de l'acheteur (3 serveurs Premium / 10 serveurs VIP) + assigne le serveur initial si choisi
            const accountSub = subManager.setUserPlan(sess.user.id, tier, days, {
                source: 'paypal',
                orderId,
                initialGuildId: hasGuild ? guildId : null
            });
            if (hasGuild) broadcastEvent('guild_updated', { guildId, section: 'premium', source: 'paypal' });

            // Envoi d'un reçu officiel propre par MP Discord à l'acheteur
            try {
                const buyer = await client?.users?.fetch(sess.user.id).catch(() => null);
                if (buyer) {
                    const planName = tier === 'vip' ? '👑 VIP Elite' : '⚡ Premium';
                    const receiptEmbed = new EmbedBuilder()
                        .setColor(tier === 'vip' ? 0xF5C443 : 0x2ECC71)
                        .setTitle(`🧾 Reçu Officiel — ${planName}`)
                        .setDescription(`Merci pour votre confiance ! Votre compte possède maintenant **${planName}** (jusqu'à **${accountSub.maxServers} serveurs**).\nChoisissez et gérez vos serveurs actifs à tout moment depuis **Mon Profil → Mes Serveurs**.`)
                        .addFields(
                            { name: '💎 Plan Compte', value: `${planName} (${accountSub.maxServers} slots)`, inline: true },
                            { name: '💵 Montant', value: `$${expectedAmount.toFixed(2)} USD${discountPct > 0 ? ` (-${discountPct}% ${promoCode})` : ''}`, inline: true },
                            { name: '⏳ Durée', value: days === 0 ? '♾️ À Vie (Permanent)' : `${days} jours`, inline: true },
                            { name: '🔖 Référence PayPal', value: `\`${orderId}\``, inline: false }
                        )
                        .setFooter({ text: 'ShieldGuard Billing • Abonnement Multi-Serveurs' })
                        .setTimestamp();
                    await buyer.send({ embeds: [receiptEmbed] }).catch(() => {});
                }
            } catch {}

            return sendJson(req, res, 200, { ok: true, accountSubscription: accountSub, order: orders[orderId] });
        } catch (err) {
            return sendJson(req, res, 400, { error: err.message });
        }
    }

    // 9C-ter. HISTORIQUE DES PAIEMENTS DE L'UTILISATEUR CONNECTÉ
    if (req.method === 'GET' && pathname === '/api/billing/history') {
        const sess = getSessionFromReq(req);
        if (!sess?.user?.id) return sendJson(req, res, 401, { error: 'UNAUTHORIZED' });
        const ordersPath = path.join(process.cwd(), 'data', 'billing_orders.json');
        let orders = {};
        try { orders = fs.existsSync(ordersPath) ? JSON.parse(fs.readFileSync(ordersPath, 'utf8') || '{}') : {}; } catch {}
        const mine = Object.values(orders)
            .filter(o => String(o.userId) === String(sess.user.id))
            .sort((a, b) => (b.at || 0) - (a.at || 0))
            .slice(0, 20);
        return sendJson(req, res, 200, { ok: true, orders: mine });
    }

    // 9C. WEBHOOK BILLING STRIPE (Activation automatique Premium / VIP Elite après paiement)
    if (req.method === 'POST' && pathname === '/api/billing/webhook') {
        const expectedSecret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
        const providedSecret = String(req.headers['x-webhook-secret'] || req.headers['stripe-signature'] || '').trim();
        if (expectedSecret && !providedSecret) {
            return sendJson(req, res, 401, { error: 'MISSING_WEBHOOK_SIGNATURE' });
        }
        try {
            const body = await readJsonBody(req);
            const obj = body?.data?.object || body;
            const guildId = String(obj?.metadata?.guildId || obj?.client_reference_id || body.guildId || '').trim();
            const tier = String(obj?.metadata?.tier || body.tier || 'premium').toLowerCase();
            const days = Number(obj?.metadata?.days || body.days || 30);
            if (!/^\d{17,20}$/.test(guildId) || !['premium', 'vip'].includes(tier)) {
                return sendJson(req, res, 400, { error: 'INVALID_BILLING_PAYLOAD' });
            }
            const sub = subManager.setGuildPlan(guildId, tier, days, { activatedBy: 'Stripe Checkout', source: 'stripe' });
            broadcastEvent('guild_updated', { guildId, section: 'premium', source: 'billing' });
            return sendJson(req, res, 200, { ok: true, subscription: sub });
        } catch (err) {
            return sendJson(req, res, 400, { error: err.message });
        }
    }

    // 9D. PANEL OWNER / FONDATEUR COMMAND CENTER (Strictement verrouillé au Fondateur 741434579570655332)
    if (pathname === '/api/owner/overview' || pathname === '/api/owner/action') {
        const directSess = getSessionFromReq(req);
        const actorIdHeader = String(req.headers['x-actor-id'] || '').trim();
        const syncSecretEnv = (process.env.SYNC_SECRET || '').trim();
        const syncSecretHeader = String(req.headers['x-sync-secret'] || '').trim();
        const isDirectFounder = String(directSess?.user?.id || '') === OWNER_FOUNDER_ID;
        const isProxyFounder = actorIdHeader === OWNER_FOUNDER_ID && (!syncSecretEnv || syncSecretHeader === syncSecretEnv);
        if (!isDirectFounder && !isProxyFounder) {
            return sendJson(req, res, 403, { error: 'FOUNDER_ONLY' });
        }

        if (req.method === 'GET' && pathname === '/api/owner/overview') {
            const stats = buildStatsPayload(client);
            const guilds = [];
            let totalCyberBlocked = 0;
            let totalRaidersNeutralized = 0;
            let totalWavesBlocked = 0;
            let activeRaidsCount = 0;
            let lowScoreCount = 0;

            for (const g of client.guilds.cache.values()) {
                try {
                    const gConf = getConfig(g.id) || {};
                    const tConf = ticketConfig.getConfig(g.id) || {};
                    const audit = computeSecurityScore(g.id, gConf, tConf);
                    const cyber = (() => {
                        try { return typeof cyberSecurity?.getCyberStats === 'function' ? cyberSecurity.getCyberStats(g.id) : { totalBlocked: 0 }; }
                        catch { return { totalBlocked: 0 }; }
                    })();
                    const raidTel = (() => {
                        try { return typeof antiraid?.getAntiRaidTelemetry === 'function' ? antiraid.getAntiRaidTelemetry(g.id) : { raidActive: false, wavesBlocked: 0, raidersNeutralized: 0 }; }
                        catch { return { raidActive: false, wavesBlocked: 0, raidersNeutralized: 0 }; }
                    })();
                    const sub = (() => {
                        try { return subManager.getGuildSubscription(g.id); }
                        catch { return { tier: 'starter' }; }
                    })();
                    const lockActive = typeof lockdownStore.isLocked === 'function' ? lockdownStore.isLocked(g.id) : false;
                    const cyberBlocked = Number(cyber?.totalBlocked || 0);
                    const raidersNeut = Number(raidTel?.raidersNeutralized || 0);
                    const wavesBlk = Number(raidTel?.wavesBlocked || 0);
                    const raidActive = Boolean(raidTel?.raidActive);
                    const score = Number(audit?.score ?? 0);

                    totalCyberBlocked += cyberBlocked;
                    totalRaidersNeutralized += raidersNeut;
                    totalWavesBlocked += wavesBlk;
                    if (raidActive) activeRaidsCount++;
                    if (score < 70) lowScoreCount++;

                    guilds.push({
                        id: g.id,
                        name: g.name,
                        icon: g.iconURL({ dynamic: true, size: 128 }),
                        ownerId: g.ownerId,
                        memberCount: g.memberCount || 0,
                        channelsCount: g.channels.cache.size,
                        rolesCount: g.roles.cache.size,
                        securityScore: score,
                        antiRaid: gConf.antiRaid !== false,
                        antiNuke: gConf.antiNuke !== false,
                        protectServer: Boolean(gConf.protectServer),
                        antiBot: gConf.antiBot !== false,
                        aiModEnabled: Boolean(gConf.aiModEnabled),
                        lockdownActive: lockActive,
                        raidActive,
                        raidRemainingSeconds: Number(raidTel?.remainingSeconds || 0),
                        cyberBlocked,
                        raidersNeutralized: raidersNeut,
                        wavesBlocked: wavesBlk,
                        planTier: sub?.tier || 'starter',
                        joinedAt: g.joinedTimestamp || null
                    });
                } catch {}
            }

            guilds.sort((a, b) => {
                if (a.raidActive !== b.raidActive) return a.raidActive ? -1 : 1;
                if (a.lockdownActive !== b.lockdownActive) return a.lockdownActive ? -1 : 1;
                return (b.memberCount || 0) - (a.memberCount || 0);
            });

            const globalBans = typeof globalBanlist.listGlobalBans === 'function' ? globalBanlist.listGlobalBans(100) : [];
            const globalBanStats = typeof globalBanlist.getGlobalStats === 'function' ? globalBanlist.getGlobalStats() : { totalEntries: globalBans.length, totalBlocked: 0, categories: {} };

            return sendJson(req, res, 200, {
                ok: true,
                stats,
                fleetSummary: {
                    totalGuilds: guilds.length,
                    totalMembers: guilds.reduce((acc, x) => acc + (x.memberCount || 0), 0),
                    activeRaidsCount,
                    lowScoreCount,
                    totalCyberBlocked,
                    totalRaidersNeutralized,
                    totalWavesBlocked,
                    globalBanCount: globalBanStats.totalEntries || globalBans.length,
                    globalBanBlocks: globalBanStats.totalBlocked || 0
                },
                guilds,
                globalBans,
                globalBanStats,
                timestamp: Date.now()
            });
        }

        if (req.method === 'POST' && pathname === '/api/owner/action') {
            try {
                const body = await readJsonBody(req);
                const action = String(body.action || '').trim();
                const guildId = String(body.guildId || '').trim();
                const fullShieldPatch = {
                    antiRaid: true,
                    antiNuke: true,
                    protectServer: true,
                    antiBot: true,
                    antiLink: true,
                    antiSpam: true,
                    antiMention: true,
                    antiGhostPing: true,
                    aiModEnabled: true
                };

                if (action === 'full_shield_guild') {
                    const g = client.guilds.cache.get(guildId);
                    if (!g) return sendJson(req, res, 404, { error: 'GUILD_NOT_FOUND' });
                    updateConfig(guildId, fullShieldPatch);
                    broadcastEvent('guild_updated', { guildId, section: 'security', source: 'founder' });
                    return sendJson(req, res, 200, { ok: true, action, guildId, guildName: g.name });
                }

                if (action === 'full_shield_all') {
                    let count = 0;
                    for (const g of client.guilds.cache.values()) {
                        updateConfig(g.id, fullShieldPatch);
                        count++;
                    }
                    broadcastEvent('fleet_updated', { action, count, source: 'founder' });
                    return sendJson(req, res, 200, { ok: true, action, count });
                }

                if (action === 'pause_incidents_guild') {
                    const g = client.guilds.cache.get(guildId);
                    if (!g) return sendJson(req, res, 404, { error: 'GUILD_NOT_FOUND' });
                    const minutes = Math.max(0, Math.min(1440, Math.round(Number(body.minutes ?? 15))));
                    const until = minutes > 0 ? new Date(Date.now() + minutes * 60 * 1000) : null;
                    if (typeof g.setIncidentActions === 'function') {
                        await g.setIncidentActions({
                            invitesDisabledUntil: until,
                            dmsDisabledUntil: until
                        });
                    } else {
                        return sendJson(req, res, 501, { error: 'INCIDENT_ACTIONS_UNSUPPORTED' });
                    }
                    broadcastEvent('guild_updated', { guildId, section: 'security', source: 'founder' });
                    return sendJson(req, res, 200, { ok: true, action, guildId, guildName: g.name, paused: minutes > 0, minutes });
                }

                if (action === 'global_ban_add') {
                    const userId = String(body.userId || '').trim();
                    if (!/^\d{17,20}$/.test(userId)) return sendJson(req, res, 400, { error: 'INVALID_USER_ID' });
                    if (userId === OWNER_FOUNDER_ID || userId === client.user?.id) {
                        return sendJson(req, res, 400, { error: 'CANNOT_BAN_PROTECTED_ID' });
                    }
                    const reason = String(body.reason || 'Raid / Menace inter-serveurs détectée par le Fondateur').slice(0, 200);
                    const category = ['raider', 'scammer', 'nuker', 'malicious_bot', 'harassment'].includes(body.category) ? body.category : 'raider';
                    const severity = ['critical', 'high', 'medium'].includes(body.severity) ? body.severity : 'critical';
                    const propagate = body.propagate !== false;

                    const record = globalBanlist.addGlobalBan(userId, {
                        reason,
                        category,
                        severity,
                        addedBy: 'Fondateur ShieldGuard',
                        sourceGuild: 'Owner Command Center'
                    });

                    let bannedGuildsCount = 0;
                    if (propagate) {
                        for (const g of client.guilds.cache.values()) {
                            try {
                                const me = g.members.me || await g.members.fetchMe().catch(() => null);
                                if (!me || !me.permissions.has(PermissionFlagsBits.BanMembers)) continue;
                                await g.members.ban(userId, { reason: `[ShieldGuard Global Ban] ${reason}` });
                                bannedGuildsCount++;
                                globalBanlist.recordGlobalBlock(userId);
                            } catch {}
                        }
                    }
                    return sendJson(req, res, 200, { ok: true, action, record, bannedGuildsCount, totalGuilds: client.guilds.cache.size });
                }

                if (action === 'global_ban_remove') {
                    const userId = String(body.userId || '').trim();
                    if (!/^\d{17,20}$/.test(userId)) return sendJson(req, res, 400, { error: 'INVALID_USER_ID' });
                    const removed = globalBanlist.removeGlobalBan(userId);
                    return sendJson(req, res, 200, { ok: true, action, userId, removed });
                }

                if (action === 'sync_staff_all') {
                    if (typeof officialStaffBadge?.syncAllGuildsOfficialStaff === 'function') {
                        officialStaffBadge.syncAllGuildsOfficialStaff(client).catch(() => {});
                    }
                    return sendJson(req, res, 200, { ok: true, action, totalGuilds: client.guilds.cache.size });
                }

                if (action === 'grant_guild_plan') {
                    if (!/^\d{17,20}$/.test(guildId)) return sendJson(req, res, 400, { error: 'INVALID_GUILD_ID' });
                    const tier = ['starter', 'premium', 'vip'].includes(body.tier) ? body.tier : 'vip';
                    const days = Math.max(0, Math.min(3650, Math.round(Number(body.days ?? 30))));
                    const sub = subManager.setGuildPlan(guildId, tier, days, { activatedBy: 'Owner Command Center', source: 'founder' });
                    broadcastEvent('guild_updated', { guildId, section: 'premium', source: 'founder' });
                    return sendJson(req, res, 200, { ok: true, action, guildId, subscription: sub });
                }

                if (action === 'leave_guild') {
                    const g = client.guilds.cache.get(guildId);
                    if (!g) return sendJson(req, res, 404, { error: 'GUILD_NOT_FOUND' });
                    const gName = g.name;
                    await g.leave();
                    return sendJson(req, res, 200, { ok: true, action, guildId, guildName: gName });
                }

                return sendJson(req, res, 400, { error: 'UNKNOWN_OWNER_ACTION' });
            } catch (err) {
                return sendJson(req, res, 500, { error: err?.message || 'OWNER_ACTION_FAILED' });
            }
        }
    }

    // 10. SERVIR LE FRONTEND STATIQUE SI PRÉSENT DANS /website (Gzip + ETag + Cache-Control)
    const webDir = path.join(process.cwd(), 'website');
    if (req.method === 'GET' && fs.existsSync(webDir)) {
        const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
        const safePath = path.normalize(path.join(webDir, rel));
        if (safePath.startsWith(webDir + path.sep) && fs.existsSync(safePath) && fs.statSync(safePath).isFile()) {
            const ext = path.extname(safePath).toLowerCase();
            const mimeTypes = {
                '.html': 'text/html; charset=utf-8',
                '.css': 'text/css; charset=utf-8',
                '.js': 'application/javascript; charset=utf-8',
                '.json': 'application/json; charset=utf-8',
                '.svg': 'image/svg+xml',
                '.png': 'image/png',
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.webp': 'image/webp',
                '.ico': 'image/x-icon'
            };
            const stat = fs.statSync(safePath);
            const etag = `W/"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
            const isHtml = ext === '.html';
            const isMedia = ['.png', '.jpg', '.jpeg', '.webp', '.ico', '.svg'].includes(ext);
            const cacheControl = isHtml ? 'no-cache' : (isMedia ? 'public, max-age=604800' : 'public, max-age=86400');

            if (req.headers['if-none-match'] === etag) {
                res.writeHead(304, { 'ETag': etag, 'Cache-Control': cacheControl });
                return res.end();
            }

            if (['.html', '.css', '.js', '.json', '.svg'].includes(ext) && stat.size > 512 && acceptsGzip(req)) {
                const raw = fs.readFileSync(safePath);
                return zlib.gzip(raw, (err, gz) => {
                    if (err) {
                        res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream', 'ETag': etag, 'Cache-Control': cacheControl });
                        return res.end(raw);
                    }
                    res.writeHead(200, {
                        'Content-Type': mimeTypes[ext] || 'application/octet-stream',
                        'Content-Encoding': 'gzip',
                        'Vary': 'Accept-Encoding',
                        'ETag': etag,
                        'Cache-Control': cacheControl
                    });
                    res.end(gz);
                });
            }

            res.writeHead(200, {
                'Content-Type': mimeTypes[ext] || 'application/octet-stream',
                'ETag': etag,
                'Cache-Control': cacheControl
            });
            return fs.createReadStream(safePath).pipe(res);
        }
    }

    return sendJson(req, res, 404, { error: 'NOT_FOUND' });
}

function startWebApi(client, portOverride = null) {
    if (process.env.WEB_ENABLED === 'false') {
        log('Web API désactivée via WEB_ENABLED=false.');
        return null;
    }
    if (server) return server;

    const port = Number(portOverride ?? process.env.WEB_PORT ?? process.env.SERVER_PORT ?? process.env.PORT ?? 3000);
    server = http.createServer((req, res) => {
        handleRequest(req, res, client).catch(err => {
            log(`[WEB-API] Erreur requête HTTP ${req.method} ${req.url}: ${err?.stack || err?.message || err}`);
            if (!res.headersSent) {
                sendJson(req, res, 500, {
                    error: 'INTERNAL_SERVER_ERROR',
                    message: 'Erreur temporaire du serveur bot, réessayez dans quelques secondes.'
                });
            }
        });
    });

    server.on('error', (err) => {
        log(`⚠️ Impossible de démarrer l'API Web sur le port ${port}: ${err.message}`);
    });

    server.listen(port, '0.0.0.0', () => {
        log(`✅ API Temps Réel & Dashboard actifs sur le port ${port} (SSE /api/stream 3s)`);
    });
    if (typeof server.unref === 'function') server.unref();

    sseInterval = setInterval(() => {
        if (sseClients.size > 0) broadcastStats(client);
    }, 5000);
    if (client?._intervals) client._intervals.add(sseInterval);
    if (typeof sseInterval.unref === 'function') sseInterval.unref();

    return server;
}

function stopWebApi() {
    if (sseInterval) {
        clearInterval(sseInterval);
        sseInterval = null;
    }
    for (const res of sseClients) {
        try { res.end(); } catch {}
    }
    sseClients.clear();
    if (server) {
        server.close();
        server = null;
    }
}

module.exports = {
    startWebApi,
    stopWebApi,
    broadcastStats,
    broadcastEvent,
    buildStatsPayload,
    buildGuildDashboardPayload,
    applyGuildPatch,
    createSession,
    getUserProfilePrefs,
    updateUserProfilePrefs,
    getWebBaseUrl
};
