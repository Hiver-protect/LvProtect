/**
 * @file giveawayManager.js
 * @description Moteur persistant de Giveaways (concours) avec tirage automatique, rôle requis, reroll et survie aux redémarrages.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { atomicWriteJson } = require('./guildConfig');
const { getLanguage } = require('./i18n');

const STORAGE_PATH = path.join(process.cwd(), 'data', 'giveaways.json');
let cache = null;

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
        console.error('❌ Erreur save giveaways:', e.message);
    }
}

/**
 * Parse une durée texte (ex: 30s, 15m, 2h, 3d, 3j, 1w) en millisecondes
 */
function parseDurationMs(str) {
    if (!str || typeof str !== 'string') return null;
    const match = str.trim().toLowerCase().match(/^(\d+)\s*(s|m|min|h|d|j|w|sem)$/);
    if (!match) return null;
    const val = parseInt(match[1], 10);
    const unit = match[2];
    if (val <= 0) return null;

    const multipliers = {
        s: 1000,
        m: 60 * 1000,
        min: 60 * 1000,
        h: 60 * 60 * 1000,
        d: 24 * 60 * 60 * 1000,
        j: 24 * 60 * 60 * 1000,
        w: 7 * 24 * 60 * 60 * 1000,
        sem: 7 * 24 * 60 * 60 * 1000
    };

    const ms = val * multipliers[unit];
    if (ms < 10000 || ms > 30 * 24 * 60 * 60 * 1000) return null; // min 10s, max 30j
    return ms;
}

function pickRandomWinners(participants, count) {
    const pool = [...new Set(participants)];
    const winners = [];
    while (winners.length < count && pool.length > 0) {
        const idx = crypto.randomInt(0, pool.length);
        winners.push(pool.splice(idx, 1)[0]);
    }
    return winners;
}

function buildGiveawayEmbed(gw, isEn = false) {
    const endsStamp = Math.floor(gw.endsAt / 1000);
    const count = gw.participants.length;

    if (gw.ended) {
        const winnerDisplay = gw.winners && gw.winners.length
            ? gw.winners.map(id => `<@${id}>`).join(', ')
            : (isEn ? '*No valid participants*' : '*Aucun participant valide*');

        return new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle(`🎉 ${gw.prize}`)
            .setDescription(
                isEn
                    ? `**GIVEAWAY ENDED!**\n\n` +
                      `🏆 **Winner(s) :** ${winnerDisplay}\n` +
                      `👥 **Participants :** \`${count}\`\n` +
                      `🎁 **Hosted by :** <@${gw.hostId}>`
                    : `**GIVEAWAY TERMINÉ !**\n\n` +
                      `🏆 **Gagnant(s) :** ${winnerDisplay}\n` +
                      `👥 **Participants :** \`${count}\`\n` +
                      `🎁 **Organisé par :** <@${gw.hostId}>`
            )
            .setFooter({ text: `ShieldGuard Giveaways • ID: ${gw.id}` })
            .setTimestamp(gw.endsAt);
    }

    return new EmbedBuilder()
        .setColor(0xED4245)
        .setTitle(`🎉 ${gw.prize}`)
        .setDescription(
            (isEn
                ? `Click the **🎉 Join Giveaway** button below to enter!\n\n` +
                  `⏳ **Ends :** <t:${endsStamp}:R> (<t:${endsStamp}:F>)\n` +
                  `🏆 **Winners :** \`${gw.winnerCount}\`\n` +
                  `👥 **Participants :** \`${count}\`\n` +
                  `🎁 **Hosted by :** <@${gw.hostId}>`
                : `Cliquez sur le bouton **🎉 Participer** ci-dessous pour tenter votre chance !\n\n` +
                  `⏳ **Fin :** <t:${endsStamp}:R> (<t:${endsStamp}:F>)\n` +
                  `🏆 **Gagnant(s) :** \`${gw.winnerCount}\`\n` +
                  `👥 **Participants :** \`${count}\`\n` +
                  `🎁 **Organisé par :** <@${gw.hostId}>`) +
            (gw.requiredRoleId ? `\n🔒 **${isEn ? 'Required Role' : 'Rôle requis'} :** <@&${gw.requiredRoleId}>` : '')
        )
        .setFooter({ text: `ShieldGuard Giveaways • ID: ${gw.id}` })
        .setTimestamp(gw.endsAt);
}

function buildGiveawayRow(gw, isEn = false) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`gw_join_${gw.id}`)
            .setLabel(gw.ended
                ? (isEn ? 'Giveaway Ended' : 'Concours Terminé')
                : (isEn ? `Join Giveaway (${gw.participants.length})` : `Participer (${gw.participants.length})`))
            .setEmoji('🎉')
            .setStyle(gw.ended ? ButtonStyle.Secondary : ButtonStyle.Primary)
            .setDisabled(Boolean(gw.ended))
    );
}

async function startGiveaway({ guild, channel, hostId, prize, durationMs, winnerCount = 1, requiredRoleId = null }) {
    const id = `GW-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const isEn = getLanguage(guild.id) === 'en';
    const gw = {
        id,
        guildId: guild.id,
        channelId: channel.id,
        messageId: null,
        hostId,
        prize,
        winnerCount,
        requiredRoleId,
        endsAt: Date.now() + durationMs,
        ended: false,
        participants: [],
        winners: []
    };

    const msg = await channel.send({
        embeds: [buildGiveawayEmbed(gw, isEn)],
        components: [buildGiveawayRow(gw, isEn)]
    });
    gw.messageId = msg.id;

    const all = loadAll();
    all[id] = gw;
    saveAll(all);
    return gw;
}

async function handleJoinButton(interaction) {
    const gwId = interaction.customId.replace('gw_join_', '');
    const all = loadAll();
    const gw = all[gwId];
    const isEn = getLanguage(interaction.guildId) === 'en';

    if (!gw) {
        return interaction.reply({ content: isEn ? '❌ Giveaway not found.' : '❌ Giveaway introuvable.', ephemeral: true });
    }
    if (gw.ended) {
        return interaction.reply({ content: isEn ? '⏱️ This giveaway has already ended.' : '⏱️ Ce giveaway est déjà terminé.', ephemeral: true });
    }

    if (gw.requiredRoleId && !interaction.member.roles.cache.has(gw.requiredRoleId)) {
        return interaction.reply({
            content: isEn
                ? `🔒 You must have the <@&${gw.requiredRoleId}> role to enter this giveaway.`
                : `🔒 Vous devez posséder le rôle <@&${gw.requiredRoleId}> pour participer à ce concours.`,
            ephemeral: true
        });
    }

    const userId = interaction.user.id;
    const alreadyIn = gw.participants.includes(userId);
    if (alreadyIn) {
        gw.participants = gw.participants.filter(id => id !== userId);
    } else {
        gw.participants.push(userId);
    }
    saveAll(all);

    await interaction.message.edit({
        embeds: [buildGiveawayEmbed(gw, isEn)],
        components: [buildGiveawayRow(gw, isEn)]
    }).catch(() => {});

    return interaction.reply({
        content: alreadyIn
            ? (isEn ? '👋 You left this giveaway.' : '👋 Vous vous êtes retiré de ce concours.')
            : (isEn ? `🎉 You are now entered in **${gw.prize}**! Good luck!` : `🎉 Votre participation pour **${gw.prize}** est validée ! Bonne chance !`),
        ephemeral: true
    });
}

async function endGiveaway(client, gwId) {
    const all = loadAll();
    const gw = all[gwId];
    if (!gw || gw.ended) return null;

    gw.ended = true;
    gw.winners = pickRandomWinners(gw.participants, gw.winnerCount);
    saveAll(all);

    const isEn = getLanguage(gw.guildId) === 'en';
    const channel = await client.channels.fetch(gw.channelId).catch(() => null);
    if (channel && channel.isTextBased()) {
        if (gw.messageId) {
            const msg = await channel.messages.fetch(gw.messageId).catch(() => null);
            if (msg) {
                await msg.edit({
                    embeds: [buildGiveawayEmbed(gw, isEn)],
                    components: [buildGiveawayRow(gw, isEn)]
                }).catch(() => {});
            }
        }

        if (gw.winners.length > 0) {
            const mentions = gw.winners.map(id => `<@${id}>`).join(', ');
            await channel.send({
                content: isEn
                    ? `🎉 Congratulations ${mentions}! You won **${gw.prize}**! 🏆`
                    : `🎉 Félicitations ${mentions} ! Vous avez gagné **${gw.prize}** ! 🏆`,
                allowedMentions: { users: gw.winners }
            }).catch(() => {});
        } else {
            await channel.send({
                content: isEn
                    ? `😢 Giveaway **${gw.prize}** ended with no valid participants.`
                    : `😢 Le giveaway **${gw.prize}** s'est terminé sans aucun participant.`
            }).catch(() => {});
        }
    }

    return gw;
}

async function rerollGiveaway(client, gwId) {
    const all = loadAll();
    const gw = all[gwId];
    if (!gw || !gw.ended) return null;

    const newWinners = pickRandomWinners(gw.participants, 1);
    if (!newWinners.length) return { gw, winner: null };

    const winner = newWinners[0];
    const isEn = getLanguage(gw.guildId) === 'en';
    const channel = await client.channels.fetch(gw.channelId).catch(() => null);
    if (channel && channel.isTextBased()) {
        await channel.send({
            content: isEn
                ? `🔄 **Giveaway Reroll!** New winner for **${gw.prize}**: <@${winner}>! 🎉`
                : `🔄 **Nouveau tirage (Reroll) !** Le nouveau gagnant pour **${gw.prize}** est : <@${winner}> ! 🎉`,
            allowedMentions: { users: [winner] }
        }).catch(() => {});
    }

    return { gw, winner };
}

function listGuildGiveaways(guildId) {
    const all = loadAll();
    return Object.values(all)
        .filter(g => g.guildId === guildId)
        .sort((a, b) => b.endsAt - a.endsAt);
}

function startGiveawayWatcher(client) {
    const timer = setInterval(async () => {
        const all = loadAll();
        const now = Date.now();
        for (const gw of Object.values(all)) {
            if (!gw.ended && now >= gw.endsAt) {
                await endGiveaway(client, gw.id).catch(() => {});
            }
        }
    }, 10000);
    if (client?._intervals) client._intervals.add(timer);
    if (typeof timer.unref === 'function') timer.unref();
}

module.exports = {
    parseDurationMs,
    startGiveaway,
    handleJoinButton,
    endGiveaway,
    rerollGiveaway,
    listGuildGiveaways,
    startGiveawayWatcher
};
