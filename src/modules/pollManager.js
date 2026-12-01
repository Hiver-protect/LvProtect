/**
 * @file pollManager.js
 * @description Moteur persistant de sondages interactifs en direct avec barres de progression et clôture automatique.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { atomicWriteJson } = require('./guildConfig');
const { getLanguage } = require('./i18n');

const STORAGE_PATH = path.join(process.cwd(), 'data', 'polls.json');
const OPTION_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣'];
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
        console.error('❌ Erreur save polls:', e.message);
    }
}

function progressBar(percent) {
    const size = 10;
    const filled = Math.min(size, Math.max(0, Math.round((size * percent) / 100)));
    return `${'▰'.repeat(filled)}${'▱'.repeat(size - filled)}`;
}

function buildPollEmbed(poll, isEn = false) {
    const votesByUser = poll.votes || {};
    const totalVotes = Object.keys(votesByUser).length;

    const counts = poll.options.map((_, idx) =>
        Object.values(votesByUser).filter(v => v === idx).length
    );

    const lines = poll.options.map((opt, idx) => {
        const c = counts[idx];
        const pct = totalVotes > 0 ? Math.round((c / totalVotes) * 100) : 0;
        return `${OPTION_EMOJIS[idx]} **${opt}**\n\`${progressBar(pct)}\` **${pct}%** (\`${c}\` ${isEn ? 'vote(s)' : 'vote(s)'})`;
    });

    const footerEnd = poll.endsAt
        ? (poll.ended
            ? (isEn ? '🔒 Poll Closed' : '🔒 Sondage Clôturé')
            : `${isEn ? '⏳ Closes' : '⏳ Fin'} <t:${Math.floor(poll.endsAt / 1000)}:R>`)
        : (poll.ended ? (isEn ? '🔒 Poll Closed' : '🔒 Sondage Clôturé') : (isEn ? '🟢 Open Poll' : '🟢 Sondage Ouvert'));

    return new EmbedBuilder()
        .setColor(poll.ended ? 0x2ecc71 : 0xED4245)
        .setTitle(`📊 ${poll.question}`)
        .setDescription(
            `${lines.join('\n\n')}\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
            `🗳️ **${isEn ? 'Total Votes' : 'Total des votes'} :** \`${totalVotes}\` • ${footerEnd}\n` +
            `👤 **${isEn ? 'Created by' : 'Créé par'} :** <@${poll.authorId}>`
        )
        .setFooter({ text: `ShieldGuard Polls • ID: ${poll.id}` })
        .setTimestamp();
}

function buildPollRow(poll) {
    const row = new ActionRowBuilder();
    poll.options.forEach((opt, idx) => {
        row.addComponents(
            new ButtonBuilder()
                .setCustomId(`poll_vote_${poll.id}_${idx}`)
                .setLabel(opt.slice(0, 60))
                .setEmoji(OPTION_EMOJIS[idx])
                .setStyle(poll.ended ? ButtonStyle.Secondary : ButtonStyle.Primary)
                .setDisabled(Boolean(poll.ended))
        );
    });
    return row;
}

async function createPoll({ guild, channel, authorId, question, options, durationMs = null }) {
    const id = `PL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const isEn = getLanguage(guild.id) === 'en';
    const poll = {
        id,
        guildId: guild.id,
        channelId: channel.id,
        messageId: null,
        authorId,
        question,
        options,
        votes: {},
        endsAt: durationMs ? Date.now() + durationMs : null,
        ended: false,
        createdAt: Date.now()
    };

    const msg = await channel.send({
        embeds: [buildPollEmbed(poll, isEn)],
        components: [buildPollRow(poll)]
    });
    poll.messageId = msg.id;

    const all = loadAll();
    all[id] = poll;
    saveAll(all);
    return poll;
}

async function handleVoteButton(interaction) {
    const parts = interaction.customId.replace('poll_vote_', '').split('_');
    const pollId = parts[0];
    const optIdx = parseInt(parts[1], 10);

    const all = loadAll();
    const poll = all[pollId];
    const isEn = getLanguage(interaction.guildId) === 'en';

    if (!poll) {
        return interaction.reply({ content: isEn ? '❌ Poll not found.' : '❌ Sondage introuvable.', ephemeral: true });
    }
    if (poll.ended) {
        return interaction.reply({ content: isEn ? '🔒 This poll is closed.' : '🔒 Ce sondage est clôturé.', ephemeral: true });
    }
    if (isNaN(optIdx) || optIdx < 0 || optIdx >= poll.options.length) return;

    const uid = interaction.user.id;
    let feedback = '';
    if (poll.votes[uid] === optIdx) {
        delete poll.votes[uid];
        feedback = isEn ? '🗑️ Your vote has been removed.' : '🗑️ Votre vote a été retiré.';
    } else {
        poll.votes[uid] = optIdx;
        feedback = isEn
            ? `✅ Voted for **${poll.options[optIdx]}**!`
            : `✅ Vote enregistré pour **${poll.options[optIdx]}** !`;
    }
    saveAll(all);

    await interaction.message.edit({
        embeds: [buildPollEmbed(poll, isEn)],
        components: [buildPollRow(poll)]
    }).catch(() => {});

    return interaction.reply({ content: feedback, ephemeral: true });
}

async function endPoll(client, pollId) {
    const all = loadAll();
    const poll = all[pollId];
    if (!poll || poll.ended) return null;

    poll.ended = true;
    saveAll(all);

    const isEn = getLanguage(poll.guildId) === 'en';
    const channel = await client.channels.fetch(poll.channelId).catch(() => null);
    if (channel && channel.isTextBased() && poll.messageId) {
        const msg = await channel.messages.fetch(poll.messageId).catch(() => null);
        if (msg) {
            await msg.edit({
                embeds: [buildPollEmbed(poll, isEn)],
                components: [buildPollRow(poll)]
            }).catch(() => {});
        }
    }
    return poll;
}

function listGuildPolls(guildId) {
    const all = loadAll();
    return Object.values(all)
        .filter(p => p.guildId === guildId)
        .sort((a, b) => b.createdAt - a.createdAt);
}

function startPollWatcher(client) {
    const timer = setInterval(async () => {
        const all = loadAll();
        const now = Date.now();
        for (const poll of Object.values(all)) {
            if (!poll.ended && poll.endsAt && now >= poll.endsAt) {
                await endPoll(client, poll.id).catch(() => {});
            }
        }
    }, 15000);
    if (client?._intervals) client._intervals.add(timer);
    if (typeof timer.unref === 'function') timer.unref();
}

module.exports = {
    createPoll,
    handleVoteButton,
    endPoll,
    listGuildPolls,
    startPollWatcher
};
