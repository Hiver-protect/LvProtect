/**
 * @file webApi.js
 * @description API HTTP temps réel (SSE), authentification Discord OAuth2, profils utilisateurs & gestion complète des serveurs ShieldGuard (zéro dépendance externe).
 */

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { ChannelType, PermissionsBitField, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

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
const { getLanguage, setLanguage } = require('./i18n');

const PROFILES_PATH = path.join(process.cwd(), 'data', 'web_profiles.json');
const SUPPORT_URL = 'https://discord.gg/xzFhXQU9WR';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 jours

let server = null;
let sseInterval = null;
const sseClients = new Set();
const sessions = new Map();
const oauthStates = new Map();
let profilesCache = null;

const SESSION_SECRET = process.env.SESSION_SECRET
    || crypto.createHash('sha256').update(process.env.DISCORD_TOKEN || 'shieldguard-web-secret').digest('hex');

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
    if (sig !== expected) return null;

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
        version: '6.0.0',
        botName: client?.user?.username || 'ShieldGuard',
        botTag: client?.user?.tag || 'ShieldGuard#0000',
        botId: client?.user?.id || process.env.DISCORD_CLIENT_ID || null,
        avatar: client?.user?.displayAvatarURL?.({ size: 256 }) || null,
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
        inviteUrl: getInviteUrl(client),
        supportUrl: SUPPORT_URL,
        oauthConfigured: Boolean((process.env.DISCORD_CLIENT_ID || client?.user?.id) && process.env.DISCORD_CLIENT_SECRET),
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
        if (ch.type === ChannelType.GuildText || ch.type === ChannelType.GuildAnnouncement) {
            textChannels.push({ id: ch.id, name: ch.name, parentId: ch.parentId });
        } else if (ch.type === ChannelType.GuildVoice) {
            voiceChannels.push({ id: ch.id, name: ch.name, parentId: ch.parentId });
        } else if (ch.type === ChannelType.GuildCategory) {
            categories.push({ id: ch.id, name: ch.name });
        }
    }

    const roles = [];
    for (const r of guild.roles.cache.values()) {
        if (r.id === guild.id || r.managed) continue;
        roles.push({
            id: r.id,
            name: r.name,
            color: r.hexColor,
            position: r.position,
            dangerous: isDangerousRole(r)
        });
    }
    roles.sort((a, b) => b.position - a.position);

    const quarantinedSet = new Set((quarantined || []).map(q => q.userId));
    const members = [];
    for (const m of guild.members.cache.values()) {
        if (members.length >= 60) break;
        const u = m.user;
        if (!u) continue;
        const lvl = typeof levelManager.getUserProfile === 'function' ? levelManager.getUserProfile(guild.id, u.id) : { level: 0 };
        const ecoW = economyManager.getWallet(guild.id, u.id);
        const inv = typeof inviteTracker.getUserInvites === 'function' ? inviteTracker.getUserInvites(guild.id, u.id) : { total: 0 };
        members.push({
            id: u.id,
            username: u.username,
            globalName: m.displayName || u.globalName || u.username,
            avatar: u.displayAvatarURL({ size: 128 }),
            bot: Boolean(u.bot),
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
    members.sort((a, b) => Number(a.bot) - Number(b.bot) || (a.globalName || '').localeCompare(b.globalName || ''));

    // Derniers messages réels en cache par salon textuel (pour la Vue Discord Virtuelle en temps réel)
    const channelMessages = {};
    let chMsgCount = 0;
    for (const ch of guild.channels.cache.values()) {
        if (!ch.isTextBased?.() || !ch.messages?.cache?.size) continue;
        if (chMsgCount >= 25) break;
        const msgs = [...ch.messages.cache.values()]
            .sort((a, b) => a.createdTimestamp - b.createdTimestamp)
            .slice(-12)
            .map(m => ({
                id: m.id,
                author: m.member?.displayName || m.author?.globalName || m.author?.username || 'Membre',
                avatar: m.author?.displayAvatarURL?.({ size: 64 }) || null,
                bot: Boolean(m.author?.bot),
                content: String(m.content || '').slice(0, 400),
                timestamp: m.createdTimestamp,
                embeds: (m.embeds || []).slice(0, 2).map(e => ({
                    title: e.title ? String(e.title).slice(0, 120) : '',
                    description: e.description ? String(e.description).slice(0, 240) : '',
                    color: e.hexColor || '#ED4245'
                })),
                image: m.attachments?.first?.()?.url || m.embeds?.[0]?.image?.url || null
            }));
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
        lockdownActive: typeof lockdownStore.isLocked === 'function' ? lockdownStore.isLocked(guild.id) : false,
        config: {
            lang: getLanguage(guild.id),
            timezone: gConf.timezone || 'UTC+0',
            nightMode: gConf.nightMode || false,
            antiRaid: Boolean(gConf.antiRaid),
            raidThreshold: gConf.raidThreshold || 5,
            antiNuke: Boolean(gConf.antiNuke),
            antiBot: Boolean(gConf.antiBot),
            antiLink: Boolean(gConf.antiLink),
            antiSpam: Boolean(gConf.antiSpam),
            antiMention: Boolean(gConf.antiMention),
            antiGhostPing: Boolean(gConf.antiGhostPing),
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
            automodBypassChannels: Array.isArray(gConf.automodBypassChannels) ? gConf.automodBypassChannels : [],
            automodBypassRoles: Array.isArray(gConf.automodBypassRoles) ? gConf.automodBypassRoles : [],
            levelsEnabled: gConf.levelsEnabled !== false,
            voiceXpEnabled: gConf.voiceXpEnabled !== false,
            voiceXpPerMin: gConf.voiceXpPerMin || 12,
            msgXpMin: gConf.msgXpMin || 15,
            msgXpMax: gConf.msgXpMax || 25,
            xpMultiplier: gConf.xpMultiplier || 1,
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
    security: 'Sécurité', automod: 'Auto-Mod', tickets: 'Tickets Pro', 'voice-logs': 'Vocaux & Logs',
    welcome: 'Bienvenue & Rôles', community: 'Communauté', economy: 'Économie & Boutique',
    levels: 'Niveaux & XP Vocal', actions: 'Action rapide'
};

// ==========================================
// 🔁 APPLICATION UNIFIÉE D'UN PATCH SERVEUR (Web HTTP direct OU Queue Sync Render)
// ==========================================
async function applyGuildPatch(guild, section, body, client, actor = null) {
    const guildId = guild.id;

    if (section === 'actions' && (body.action === 'send_announcement' || body.action === 'announce')) {
        const channel = guild.channels.cache.get(body.channelId);
        if (!channel || !channel.isTextBased() || channel.guildId !== guildId) {
            throw new Error('Salon introuvable ou invalide.');
        }
        const title = String(body.title || '').trim().slice(0, 256);
        const message = String(body.message || '').trim().slice(0, 3500);
        if (!title && !message) throw new Error('Annonce vide.');
        const embed = new EmbedBuilder()
            .setColor(ticketConfig.parseHexColor(body.color, 0xED4245))
            .setFooter({ text: `ShieldGuard • ${actor || 'Web Dashboard'}` })
            .setTimestamp();
        if (title) embed.setTitle(title);
        if (message) embed.setDescription(message.replace(/\\n/g, '\n'));
        if (body.image && /^https?:\/\//i.test(String(body.image).trim())) embed.setImage(String(body.image).trim());
        await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
    } else if (section === 'actions' && body.action === 'create_poll') {
        const channel = guild.channels.cache.get(body.channelId);
        if (channel && channel.isTextBased() && channel.guildId === guildId) {
            const question = String(body.question || '').trim().slice(0, 250);
            const options = (Array.isArray(body.options) ? body.options : []).map(o => String(o || '').trim().slice(0, 100)).filter(Boolean).slice(0, 4);
            if (question && options.length >= 2) {
                const nums = ['1️⃣', '2️⃣', '3️⃣', '4️⃣'];
                const embed = new EmbedBuilder()
                    .setColor(0xED4245)
                    .setTitle(`📊 ${question}`)
                    .setDescription(options.map((o, i) => `${nums[i]}  **${o}**`).join('\n\n'))
                    .setFooter({ text: `Sondage Web Dashboard • ${actor || 'Admin'}` })
                    .setTimestamp();
                const msg = await channel.send({ embeds: [embed] }).catch(() => null);
                if (msg) {
                    for (let i = 0; i < options.length; i++) await msg.react(nums[i]).catch(() => {});
                }
            }
        }
    } else if (section === 'actions' && body.action === 'create_giveaway') {
        const channel = guild.channels.cache.get(body.channelId);
        if (channel && channel.isTextBased() && channel.guildId === guildId) {
            const prize = String(body.prize || '').trim().slice(0, 180);
            const mins = Math.min(10080, Math.max(1, Number(body.minutes) || 60));
            const winners = Math.min(10, Math.max(1, Number(body.winners) || 1));
            if (prize) {
                const endTs = Math.floor((Date.now() + mins * 60 * 1000) / 1000);
                const embed = new EmbedBuilder()
                    .setColor(0xED4245)
                    .setTitle(`🎉 GIVEAWAY — ${prize}`)
                    .setDescription(`Réagissez avec 🎉 pour participer !\n\n🏆 **Gagnant(s)** : \`${winners}\`\n⏰ **Fin** : <t:${endTs}:R> (<t:${endTs}:F>)`)
                    .setFooter({ text: `Lancé depuis le Dashboard • ${actor || 'Admin'}` })
                    .setTimestamp();
                const msg = await channel.send({ embeds: [embed] }).catch(() => null);
                if (msg) await msg.react('🎉').catch(() => {});
            }
        }
    }

    if (section === 'security') {
        const boolKeys = ['antiRaid', 'antiNuke', 'antiBot', 'antiLink', 'antiSpam', 'antiMention', 'antiGhostPing', 'protectServer'];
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
        if (typeof body.rankCardStyle === 'string' && ['sapphire', 'crimson', 'gold', 'emerald', 'cyber', 'minimal'].includes(body.rankCardStyle)) {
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
        const allowed = ['categoryId', 'supportRoleId', 'logChannelId', 'panelStyle', 'panelTitle', 'panelDescription', 'panelColor', 'panelBanner', 'panelThumbnail', 'panelFooter', 'welcomeMessage', 'maxTicketsPerUser', 'categories'];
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
                    .setFooter({ text: `ShieldGuard v6.0 • ${guild.name}` })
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
            const everyone = guild.roles.everyone;
            const textChannels = guild.channels.cache.filter(ch => ch.type === ChannelType.GuildText);
            for (const ch of textChannels.values()) {
                await ch.permissionOverwrites.edit(everyone, { SendMessages: false }, { reason: `ShieldGuard Web Panic (${actor || 'Admin'})` }).catch(() => {});
            }
        } else if (body.action === 'fetch_channel_messages' && body.channelId) {
            const targetCh = guild.channels.cache.get(body.channelId);
            if (targetCh && targetCh.isTextBased?.()) {
                await targetCh.messages.fetch({ limit: 20 }).catch(() => {});
            }
            if (guild.members.cache.size < Math.min(guild.memberCount || 0, 50)) {
                await guild.members.fetch({ limit: 60 }).catch(() => {});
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
        } else if (body.action === 'channel_slowmode' && body.channelId) {
            const targetCh = guild.channels.cache.get(body.channelId);
            if (targetCh && targetCh.type === ChannelType.GuildText) {
                const secs = Math.min(21600, Math.max(0, Number(body.seconds) || 0));
                await targetCh.setRateLimitPerUser(secs, `Web Dashboard (${actor || 'Admin'})`).catch(() => {});
            }
        } else if (body.action === 'channel_purge' && body.channelId) {
            const targetCh = guild.channels.cache.get(body.channelId);
            if (targetCh && targetCh.type === ChannelType.GuildText) {
                const count = Math.min(50, Math.max(1, Number(body.amount) || 10));
                await targetCh.bulkDelete(count, true).catch(() => {});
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
                        .setFooter({ text: `ShieldGuard v6.0 • ${guild.name}` })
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
    if (origin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
    } else {
        res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function sendJson(req, res, statusCode, data) {
    setCorsHeaders(req, res);
    res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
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
                resolve(JSON.parse(body));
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
    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        return res.end();
    }

    const host = req.headers.host || 'localhost';
    const url = new URL(req.url, `http://${host}`);
    const pathname = url.pathname;

    // 1. HEALTH & STATS PUBLICS
    if (req.method === 'GET' && (pathname === '/api/health' || pathname === '/api/stats')) {
        return sendJson(req, res, 200, buildStatsPayload(client));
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
        const clientId = process.env.DISCORD_CLIENT_ID || client?.user?.id;
        const clientSecret = process.env.DISCORD_CLIENT_SECRET;
        const redirectUri = process.env.DISCORD_REDIRECT_URI || `${url.protocol}//${host}/api/auth/callback`;
        const returnTo = url.searchParams.get('returnTo') || process.env.WEB_URL || 'https://hiver-protect.github.io/ShieldGuard-wbsite/';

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

            res.writeHead(302, {
                'Set-Cookie': `sg_session=${encodeURIComponent(sessionToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`,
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
                avatar: sess.user.avatar
                    ? `https://cdn.discordapp.com/avatars/${sess.user.id}/${sess.user.avatar}.png?size=256`
                    : `https://cdn.discordapp.com/embed/avatars/${Number(BigInt(sess.user.id) % 6n)}.png`,
                bannerColor: sess.user.banner_color || '#ED4245'
            },
            profile: getUserProfilePrefs(sess.user.id),
            guilds: manageable
        });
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
        const sess = getSessionFromReq(req);
        if (!sess) return sendJson(req, res, 401, { error: 'UNAUTHORIZED' });
        if (!userCanManageGuild(sess, guildId, client)) {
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
            try {
                const body = await readJsonBody(req);
                const fresh = await applyGuildPatch(guild, section, body, client, sess.user?.global_name || sess.user?.username);
                return sendJson(req, res, 200, { ok: true, data: fresh });
            } catch (err) {
                return sendJson(req, res, 400, { error: err.message });
            }
        }
    }

    // 10. SERVIR LE FRONTEND STATIQUE SI PRÉSENT DANS /website
    const webDir = path.join(process.cwd(), 'website');
    if (req.method === 'GET' && fs.existsSync(webDir)) {
        const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
        const safePath = path.normalize(path.join(webDir, rel));
        if (safePath.startsWith(webDir) && fs.existsSync(safePath) && fs.statSync(safePath).isFile()) {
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
            res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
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
            log(`Erreur requête HTTP: ${err.message}`);
            if (!res.headersSent) {
                sendJson(req, res, 500, { error: 'INTERNAL_SERVER_ERROR' });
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
        broadcastStats(client);
    }, 3000);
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
    updateUserProfilePrefs
};
