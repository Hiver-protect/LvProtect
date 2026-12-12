/**
 * @file levelManager.js
 * @description Moteur persistant d'XP (Texte + Vocal hors salon AFK), Niveaux, Classement Top 10 et Récompenses automatiques de rôles.
 */

const fs = require('fs');
const path = require('path');
const { PermissionFlagsBits } = require('discord.js');
const { getConfig, atomicWriteJson } = require('./guildConfig');
const { getLanguage } = require('./i18n');
const { COLORS, DIVIDER, progressBar, styledEmbed } = require('./uiTheme');
const economyManager = require('./economyManager');

const STORAGE_PATH = path.join(process.cwd(), 'data', 'levels.json');
let cache = null;
const xpCooldowns = new Map(); // `${guildId}-${userId}` -> timestamp (60s anti-spam)
let voiceXpTimer = null;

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

const xpPruner = setInterval(() => {
    const now = Date.now();
    for (const [k, ts] of xpCooldowns.entries()) {
        if (now - ts > 120000) xpCooldowns.delete(k);
    }
}, 10 * 60 * 1000);
if (typeof xpPruner.unref === 'function') xpPruner.unref();

function loadAll() {
    if (cache !== null) return cache;
    try {
        if (!fs.existsSync(STORAGE_PATH)) {
            atomicWriteJson(STORAGE_PATH, {});
            cache = {};
            return cache;
        }
        cache = JSON.parse(fs.readFileSync(STORAGE_PATH, 'utf8') || '{}');
        return cache;
    } catch {
        cache = {};
        return cache;
    }
}

function saveAll(data) {
    try {
        cache = data;
        atomicWriteJson(STORAGE_PATH, data);
    } catch (e) {
        console.error('❌ Erreur save levels:', e.message);
    }
}

/**
 * XP requis pour passer au niveau suivant (courbe équilibrée)
 */
function xpNeededForLevel(level) {
    return 5 * (level * level) + 50 * level + 100;
}

function getUserProfile(guildId, userId) {
    const all = loadAll();
    const gData = all[guildId] || {};
    const p = gData[userId];
    return p
        ? { xp: p.xp || 0, level: p.level || 0, totalXp: p.totalXp || 0, messages: p.messages || 0, voiceMinutes: p.voiceMinutes || 0 }
        : { xp: 0, level: 0, totalXp: 0, messages: 0, voiceMinutes: 0 };
}

function getLeaderboard(guildId, limit = 10) {
    const all = loadAll();
    const gData = all[guildId] || {};
    return Object.entries(gData)
        .map(([userId, data]) => ({
            userId,
            xp: data.xp || 0,
            level: data.level || 0,
            totalXp: data.totalXp || 0,
            messages: data.messages || 0,
            voiceMinutes: data.voiceMinutes || 0
        }))
        .sort((a, b) => (b.totalXp || 0) - (a.totalXp || 0))
        .slice(0, limit);
}

function getUserRank(guildId, userId) {
    const all = loadAll();
    const gData = all[guildId] || {};
    const sorted = Object.entries(gData).sort((a, b) => (b[1].totalXp || 0) - (a[1].totalXp || 0));
    const idx = sorted.findIndex(([id]) => id === userId);
    return idx === -1 ? null : idx + 1;
}

function resetUser(guildId, userId) {
    const all = loadAll();
    if (all[guildId] && all[guildId][userId]) {
        delete all[guildId][userId];
        saveAll(all);
        return true;
    }
    return false;
}

function setUserLevel(guildId, userId, targetLevel) {
    const lvl = Math.max(0, Math.min(500, Math.round(Number(targetLevel) || 0)));
    const all = loadAll();
    if (!all[guildId]) all[guildId] = {};
    const existing = all[guildId][userId] || { xp: 0, level: 0, totalXp: 0, messages: 0, voiceMinutes: 0 };
    let totalXp = 0;
    for (let i = 0; i < lvl; i++) totalXp += xpNeededForLevel(i);
    all[guildId][userId] = { ...existing, xp: 0, level: lvl, totalXp };
    saveAll(all);
    return all[guildId][userId];
}

/**
 * Ajoute de l'XP (texte, vocal ou admin) et gère les passages de niveau + rôles récompenses
 */
async function awardXp(guild, member, gained, client, { source = 'message', fallbackChannel = null, voiceMinutesDelta = 0 } = {}) {
    if (!guild || !member || member.user?.bot) return null;
    const guildId = guild.id;
    const userId = member.id;
    const config = getConfig(guildId) || {};

    const all = loadAll();
    if (!all[guildId]) all[guildId] = {};
    if (!all[guildId][userId]) {
        all[guildId][userId] = { xp: 0, level: 0, totalXp: 0, messages: 0, voiceMinutes: 0 };
    }

    const profile = all[guildId][userId];
    const mult = Math.max(1, Math.min(5, Number(config.xpMultiplier) || 1));
    const boosterBonusPct = member.premiumSince ? Math.max(0, Math.min(200, Number(config.boosterXpBonus) || 0)) : 0;
    const totalMult = mult * (1 + boosterBonusPct / 100);
    const amt = Math.max(0, Math.round((Number(gained) || 0) * totalMult));
    profile.xp = (profile.xp || 0) + amt;
    profile.totalXp = (profile.totalXp || 0) + amt;
    if (source === 'message') profile.messages = (profile.messages || 0) + 1;
    if (voiceMinutesDelta > 0) profile.voiceMinutes = (profile.voiceMinutes || 0) + voiceMinutesDelta;

    const prevLevel = profile.level || 0;
    let leveledUp = false;
    while (profile.xp >= xpNeededForLevel(profile.level)) {
        profile.xp -= xpNeededForLevel(profile.level);
        profile.level += 1;
        leveledUp = true;
    }

    saveAll(all);

    if (leveledUp) {
        const isEn = getLanguage(guildId) === 'en';
        let rewardText = '';

        // Attribution automatique de TOUS les rôles récompenses débloqués entre prevLevel+1 et profile.level
        const rewards = config.levelRewards || {};
        const unlockedRoles = [];
        if (member) {
            const me = guild.members.me;
            for (let lvl = prevLevel + 1; lvl <= profile.level; lvl++) {
                const rewardRoleId = rewards[String(lvl)];
                if (!rewardRoleId) continue;
                const role = guild.roles.cache.get(rewardRoleId);
                if (
                    role && me &&
                    me.roles.highest.position > role.position &&
                    !role.managed &&
                    !role.permissions.any(DANGEROUS_PERMISSIONS) &&
                    !member.roles.cache.has(role.id)
                ) {
                    const granted = await member.roles.add(role, `[ShieldGuard Level] Récompense Niveau ${lvl}`).then(() => true).catch(() => false);
                    if (granted) unlockedRoles.push(role);
                }
            }
            if (unlockedRoles.length > 0) {
                rewardText = isEn
                    ? `\n🎁 **Unlocked Role${unlockedRoles.length > 1 ? 's' : ''} :** ${unlockedRoles.join(', ')}`
                    : `\n🎁 **Rôle${unlockedRoles.length > 1 ? 's' : ''} débloqué${unlockedRoles.length > 1 ? 's' : ''} :** ${unlockedRoles.join(', ')}`;
            }
        }

        const targetChannel = (config.levelChannel && guild.channels.cache.get(config.levelChannel)) || fallbackChannel;
        if (targetChannel && targetChannel.isTextBased()) {
            const needed = xpNeededForLevel(profile.level);
            const { bar, percent } = progressBar(profile.xp, needed, 10);
            const sourceTag = source === 'voice' ? (isEn ? '🎙️ Voice XP' : '🎙️ XP Vocal') : '💬 Chat XP';
            const customTpl = typeof config.levelUpMessage === 'string' && config.levelUpMessage.trim()
                ? config.levelUpMessage.trim()
                    .replace(/\{user\}/gi, `${member.user}`)
                    .replace(/\{level\}/gi, String(profile.level))
                    .replace(/\{xp\}/gi, profile.totalXp.toLocaleString())
                    .replace(/\{server\}/gi, guild.name)
                : (isEn
                    ? `Congratulations ${member.user}! You just reached **Level ${profile.level}**! 🏆`
                    : `Félicitations ${member.user} ! Tu viens d'atteindre le **Niveau ${profile.level}** ! 🏆`);

            const embed = styledEmbed(client, {
                color: COLORS.GOLD,
                title: isEn ? `🎉 LEVEL UP! • ${sourceTag}` : `🎉 NIVEAU SUPÉRIEUR ! • ${sourceTag}`,
                description:
                    customTpl +
                    rewardText +
                    `\n\n${DIVIDER}\n` +
                    `✨ \`${bar}\` **${percent}%** • Total: \`${profile.totalXp.toLocaleString()} XP\``
            }).setThumbnail(member.user.displayAvatarURL({ dynamic: true }));

            const msg = await targetChannel.send({ embeds: [embed] }).catch(() => null);
            if (msg && !config.levelChannel) {
                setTimeout(() => msg.delete().catch(() => {}), 15000);
            }
            if (config.levelUpDm && member?.user) {
                await member.user.send({ embeds: [embed] }).catch(() => {});
            }
        } else if (config.levelUpDm && member?.user) {
            const needed = xpNeededForLevel(profile.level);
            const { bar, percent } = progressBar(profile.xp, needed, 10);
            const embed = styledEmbed(client, {
                color: COLORS.GOLD,
                title: isEn ? `🎉 LEVEL UP on ${guild.name}!` : `🎉 NIVEAU SUPÉRIEUR sur ${guild.name} !`,
                description: (isEn
                    ? `Congratulations! You reached **Level ${profile.level}**! 🏆`
                    : `Félicitations ! Tu viens d'atteindre le **Niveau ${profile.level}** ! 🏆`) +
                    rewardText + `\n\n${DIVIDER}\n✨ \`${bar}\` **${percent}%** • Total: \`${profile.totalXp.toLocaleString()} XP\``
            }).setThumbnail(member.user.displayAvatarURL({ dynamic: true }));
            await member.user.send({ embeds: [embed] }).catch(() => {});
        }
    }

    return { profile: { ...profile }, leveledUp };
}

/**
 * Traite l'attribution d'XP lors d'un message normal
 */
async function handleMessageXp(message, client) {
    if (!message?.guild || message.author?.bot) return;
    const guildId = message.guild.id;
    const config = getConfig(guildId) || {};
    if (config.levelsEnabled === false) return;

    // Exclusions anti-farm (salons & rôles sans XP)
    const ignoredCh = Array.isArray(config.xpIgnoredChannels) ? config.xpIgnoredChannels : [];
    if (ignoredCh.includes(message.channel?.id) || ignoredCh.includes(message.channel?.parentId)) return;
    const ignoredRoles = Array.isArray(config.xpIgnoredRoles) ? config.xpIgnoredRoles : [];
    if (ignoredRoles.length && message.member?.roles?.cache?.some(r => ignoredRoles.includes(r.id))) return;

    const userId = message.author.id;
    const key = `${guildId}-${userId}`;
    const now = Date.now();
    const cooldownMs = Math.max(10, Math.min(300, Number(config.xpCooldownSec) || 60)) * 1000;
    const last = xpCooldowns.get(key) || 0;
    if (now - last < cooldownMs) return;
    xpCooldowns.set(key, now);

    const minXp = Math.max(1, Math.min(200, Number(config.msgXpMin) || 15));
    const maxXp = Math.max(minXp, Math.min(500, Number(config.msgXpMax) || 25));
    const gained = Math.floor(Math.random() * (maxXp - minXp + 1)) + minXp;

    await awardXp(message.guild, message.member, gained, client, {
        source: 'message',
        fallbackChannel: message.channel
    });
}

/**
 * Veille XP Vocal + Coins Vocal toutes les 60s (ignore automatiquement le salon vocal AFK et les membres sourds/AFK)
 */
function startVoiceXpWatcher(client) {
    if (voiceXpTimer) clearInterval(voiceXpTimer);

    voiceXpTimer = setInterval(async () => {
        for (const guild of client.guilds.cache.values()) {
            try {
                const config = getConfig(guild.id) || {};
                const levelsOn = config.levelsEnabled !== false && config.voiceXpEnabled !== false;
                const ecoCfg = economyManager.getEcoConfig(guild.id);
                const ecoOn = ecoCfg.enabled && (ecoCfg.voiceCoinsPerMin || 0) > 0;
                if (!levelsOn && !ecoOn) continue;

                const afkChannelId = config.afkVoiceChannelId || guild.afkChannelId || null;
                const voiceXpPerMin = Math.max(1, Math.min(200, Number(config.voiceXpPerMin) || 12));

                // Compter les humains actifs par salon vocal (anti-farming vocal en solo)
                const activeCountByChannel = new Map();
                for (const vs of guild.voiceStates.cache.values()) {
                    if (!vs.channelId || !vs.member || vs.member.user?.bot) continue;
                    if (afkChannelId && vs.channelId === afkChannelId) continue;
                    if (vs.selfDeaf || vs.serverDeaf) continue;
                    activeCountByChannel.set(vs.channelId, (activeCountByChannel.get(vs.channelId) || 0) + 1);
                }

                for (const vs of guild.voiceStates.cache.values()) {
                    const member = vs.member;
                    if (!member || member.user?.bot) continue;
                    if (!vs.channelId) continue;
                    // Ignore le salon vocal AFK (custom ShieldGuard OU AFK natif Discord)
                    if (afkChannelId && vs.channelId === afkChannelId) continue;
                    // Ignore salons & rôles exclus de l'XP
                    const ignoredCh = Array.isArray(config.xpIgnoredChannels) ? config.xpIgnoredChannels : [];
                    if (ignoredCh.includes(vs.channelId)) continue;
                    const ignoredRoles = Array.isArray(config.xpIgnoredRoles) ? config.xpIgnoredRoles : [];
                    if (ignoredRoles.length && member.roles?.cache?.some(r => ignoredRoles.includes(r.id))) continue;
                    // Ignore si sourd (AFK)
                    if (vs.selfDeaf || vs.serverDeaf) continue;
                    // Anti-farm : au moins 2 humains actifs dans le salon vocal (sauf si voiceSoloXp === true)
                    if (config.voiceSoloXp !== true && (activeCountByChannel.get(vs.channelId) || 0) < 2) continue;

                    if (levelsOn) {
                        await awardXp(guild, member, voiceXpPerMin, client, {
                            source: 'voice',
                            fallbackChannel: null,
                            voiceMinutesDelta: 1
                        }).catch(() => {});
                    }
                    if (ecoOn) {
                        economyManager.addCoins(guild.id, member.id, ecoCfg.voiceCoinsPerMin);
                    }
                }
            } catch { /* silent */ }
        }
    }, 60 * 1000);

    if (client._intervals) client._intervals.add(voiceXpTimer);
    if (typeof voiceXpTimer.unref === 'function') voiceXpTimer.unref();
}

module.exports = {
    xpNeededForLevel,
    getUserProfile,
    getLeaderboard,
    getUserRank,
    resetUser,
    setUserLevel,
    awardXp,
    handleMessageXp,
    startVoiceXpWatcher
};
