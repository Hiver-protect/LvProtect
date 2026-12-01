/**
 * @file serverStats.js
 * @description Compteurs de statistiques serveur en temps réel (Salons vocaux verrouillés auto-actualisés toutes les 10 minutes).
 */

const { ChannelType, PermissionsBitField } = require('discord.js');
const { getConfig, updateConfig } = require('./guildConfig');
const { getLanguage } = require('./i18n');

function formatNames(guild) {
    const isEn = getLanguage(guild.id) === 'en';
    const total = guild.memberCount || 0;
    const bots = guild.members.cache.filter(m => m.user.bot).size;
    const humans = Math.max(0, total - bots);
    const boosts = guild.premiumSubscriptionCount || 0;

    return {
        members: isEn ? `👥・Members: ${total}` : `👥・Membres : ${total}`,
        humans: isEn ? `👤・Humans: ${humans}` : `👤・Humains : ${humans}`,
        boosts: `🚀・Boosts : ${boosts}`
    };
}

async function setupStats(guild, client) {
    const isEn = getLanguage(guild.id) === 'en';
    const names = formatNames(guild);

    const overwrites = [
        {
            id: guild.roles.everyone.id,
            allow: [PermissionsBitField.Flags.ViewChannel],
            deny: [PermissionsBitField.Flags.Connect]
        },
        {
            id: client.user.id,
            allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.Connect, PermissionsBitField.Flags.ManageChannels]
        }
    ];

    const category = await guild.channels.create({
        name: isEn ? '📊・SERVER STATS' : '📊・STATISTIQUES',
        type: ChannelType.GuildCategory,
        position: 0,
        permissionOverwrites: overwrites,
        reason: '[ShieldGuard Stats] Création catégorie compteurs'
    });

    const chMembers = await guild.channels.create({
        name: names.members,
        type: ChannelType.GuildVoice,
        parent: category.id,
        permissionOverwrites: overwrites
    });
    const chHumans = await guild.channels.create({
        name: names.humans,
        type: ChannelType.GuildVoice,
        parent: category.id,
        permissionOverwrites: overwrites
    });
    const chBoosts = await guild.channels.create({
        name: names.boosts,
        type: ChannelType.GuildVoice,
        parent: category.id,
        permissionOverwrites: overwrites
    });

    const statsCfg = {
        categoryId: category.id,
        membersChannelId: chMembers.id,
        humansChannelId: chHumans.id,
        boostsChannelId: chBoosts.id
    };
    updateConfig(guild.id, 'serverStats', statsCfg);
    return statsCfg;
}

async function updateGuildStats(guild) {
    const config = getConfig(guild.id) || {};
    const stats = config.serverStats;
    if (!stats) return false;

    const names = formatNames(guild);
    const pairs = [
        [stats.membersChannelId, names.members],
        [stats.humansChannelId, names.humans],
        [stats.boostsChannelId, names.boosts]
    ];

    for (const [chId, desiredName] of pairs) {
        if (!chId) continue;
        const ch = guild.channels.cache.get(chId);
        if (ch && ch.name !== desiredName) {
            await ch.setName(desiredName, '[ShieldGuard Stats] Actualisation compteur').catch(() => {});
        }
    }
    return true;
}

async function disableStats(guild) {
    const config = getConfig(guild.id) || {};
    const stats = config.serverStats;
    if (!stats) return false;

    const ids = [stats.membersChannelId, stats.humansChannelId, stats.boostsChannelId, stats.categoryId];
    for (const id of ids) {
        if (!id) continue;
        const ch = guild.channels.cache.get(id);
        if (ch) await ch.delete('[ShieldGuard Stats] Désactivation compteurs').catch(() => {});
    }

    updateConfig(guild.id, 'serverStats', null);
    return true;
}

function startStatsWatcher(client) {
    // Respecte strictement le rate limit Discord (2 renommages / 10 min par salon)
    const timer = setInterval(async () => {
        for (const guild of client.guilds.cache.values()) {
            await updateGuildStats(guild).catch(() => {});
        }
    }, 10 * 60 * 1000);
    if (client?._intervals) client._intervals.add(timer);
    if (typeof timer.unref === 'function') timer.unref();
}

module.exports = {
    setupStats,
    updateGuildStats,
    disableStats,
    startStatsWatcher
};
