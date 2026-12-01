/**
 * @file levelManager.js
 * @description Moteur persistant d'XP, Niveaux, Classement Top 10 et Récompenses automatiques de rôles.
 */

const fs = require('fs');
const path = require('path');
const { getConfig, atomicWriteJson } = require('./guildConfig');
const { getLanguage } = require('./i18n');
const { COLORS, DIVIDER, progressBar, styledEmbed } = require('./uiTheme');

const STORAGE_PATH = path.join(process.cwd(), 'data', 'levels.json');
let cache = null;
const xpCooldowns = new Map(); // `${guildId}-${userId}` -> timestamp (60s anti-spam)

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
    return gData[userId] || { xp: 0, level: 0, totalXp: 0, messages: 0 };
}

function getLeaderboard(guildId, limit = 10) {
    const all = loadAll();
    const gData = all[guildId] || {};
    return Object.entries(gData)
        .map(([userId, data]) => ({ userId, ...data }))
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

/**
 * Traite l'attribution d'XP lors d'un message normal
 */
async function handleMessageXp(message, client) {
    if (!message?.guild || message.author?.bot) return;
    const guildId = message.guild.id;
    const config = getConfig(guildId) || {};
    if (config.levelsEnabled === false) return; // Actif par défaut si non désactivé

    const userId = message.author.id;
    const key = `${guildId}-${userId}`;
    const now = Date.now();
    const last = xpCooldowns.get(key) || 0;
    if (now - last < 60000) return; // 1 gain XP par minute max
    xpCooldowns.set(key, now);

    const all = loadAll();
    if (!all[guildId]) all[guildId] = {};
    if (!all[guildId][userId]) {
        all[guildId][userId] = { xp: 0, level: 0, totalXp: 0, messages: 0 };
    }

    const profile = all[guildId][userId];
    const gained = Math.floor(Math.random() * 11) + 15; // 15 - 25 XP
    profile.xp += gained;
    profile.totalXp = (profile.totalXp || 0) + gained;
    profile.messages = (profile.messages || 0) + 1;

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

        // Attribution automatique du rôle récompense si configuré pour ce niveau
        const rewards = config.levelRewards || {};
        const rewardRoleId = rewards[String(profile.level)];
        if (rewardRoleId && message.member) {
            const role = message.guild.roles.cache.get(rewardRoleId);
            const me = message.guild.members.me;
            if (role && me && me.roles.highest.position > role.position && !role.managed) {
                const granted = await message.member.roles.add(role, `[ShieldGuard Level] Récompense Niveau ${profile.level}`).then(() => true).catch(() => false);
                if (granted) {
                    rewardText = isEn
                        ? `\n🎁 **Unlocked Role :** ${role}`
                        : `\n🎁 **Rôle débloqué :** ${role}`;
                }
            }
        }

        const targetChannel = (config.levelChannel && message.guild.channels.cache.get(config.levelChannel)) || message.channel;
        if (targetChannel && targetChannel.isTextBased()) {
            const needed = xpNeededForLevel(profile.level);
            const { bar, percent } = progressBar(profile.xp, needed, 10);
            const embed = styledEmbed(client, {
                color: COLORS.GOLD,
                title: isEn ? '🎉 LEVEL UP!' : '🎉 NIVEAU SUPÉRIEUR !',
                description:
                    (isEn
                        ? `Congratulations ${message.author}! You just reached **Level ${profile.level}**! 🏆`
                        : `Félicitations ${message.author} ! Tu viens d'atteindre le **Niveau ${profile.level}** ! 🏆`) +
                    rewardText +
                    `\n\n${DIVIDER}\n` +
                    `✨ \`${bar}\` **${percent}%** • Total: \`${profile.totalXp.toLocaleString()} XP\``
            }).setThumbnail(message.author.displayAvatarURL({ dynamic: true }));

            const msg = await targetChannel.send({ embeds: [embed] }).catch(() => null);
            // Si envoyé dans le salon de discussion normal (pas un salon dédié), auto-suppression propre après 15s pour garder le chat clean
            if (msg && !config.levelChannel) {
                setTimeout(() => msg.delete().catch(() => {}), 15000);
            }
        }
    }
}

module.exports = {
    xpNeededForLevel,
    getUserProfile,
    getLeaderboard,
    getUserRank,
    resetUser,
    handleMessageXp
};
