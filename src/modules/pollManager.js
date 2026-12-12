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
const OPTION_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣'];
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

    const accentColor = poll.ended ? 0x2ecc71 : (Number.isInteger(poll.color) ? poll.color : 0x38BDF8);
    const descIntro = poll.description ? `${poll.description}\n\n` : '';

    return new EmbedBuilder()
        .setColor(accentColor)
        .setTitle(`📊 ${poll.question}`)
        .setDescription(
            `${descIntro}${lines.join('\n\n')}\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
            `🗳️ **${isEn ? 'Total Votes' : 'Total des votes'} :** \`${totalVotes}\` • ${footerEnd}\n` +
            `👤 **${isEn ? 'Created by' : 'Créé par'} :** <@${poll.authorId}>`
        )
        .setFooter({ text: `ShieldGuard Polls • ID: ${poll.id}` })
        .setTimestamp();
}

function buildPollRows(poll) {
    const rows = [];
    const perRow = poll.options.length > 4 ? 3 : 4;
    for (let i = 0; i < poll.options.length; i += perRow) {
        const row = new ActionRowBuilder();
        poll.options.slice(i, i + perRow).forEach((opt, offset) => {
            const idx = i + offset;
            row.addComponents(
                new ButtonBuilder()
                    .setCustomId(`poll_vote_${poll.id}_${idx}`)
                    .setLabel(opt.slice(0, 60))
                    .setEmoji(OPTION_EMOJIS[idx] || '🔹')
                    .setStyle(poll.ended ? ButtonStyle.Secondary : ButtonStyle.Primary)
                    .setDisabled(Boolean(poll.ended))
            );
        });
        rows.push(row);
    }
    return rows;
}

async function createPoll({ guild, channel, authorId, question, options, durationMs = null, description = '', color = null, mentionRoleId = null }) {
    const id = `PL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const isEn = getLanguage(guild.id) === 'en';
    const parsedColor = typeof color === 'string' && /^#?[0-9A-Fa-f]{6}$/.test(color.trim())
        ? parseInt(color.trim().replace('#', ''), 16)
        : (Number.isInteger(color) ? color : 0x38BDF8);
    const poll = {
        id,
        guildId: guild.id,
        channelId: channel.id,
        messageId: null,
        authorId,
        question,
        description: String(description || '').trim().slice(0, 600),
        color: parsedColor,
        options: options.slice(0, 6),
        votes: {},
        endsAt: durationMs ? Date.now() + durationMs : null,
        ended: false,
        createdAt: Date.now()
    };

    let content = undefined;
    let allowedMentions = { parse: [] };
    if (mentionRoleId === 'here') {
        content = '@here';
        allowedMentions = { parse: ['everyone'] };
    } else if (mentionRoleId && guild.roles.cache.has(mentionRoleId)) {
        content = `<@&${mentionRoleId}>`;
        allowedMentions = { roles: [mentionRoleId] };
    }

    const msg = await channel.send({
        content,
        embeds: [buildPollEmbed(poll, isEn)],
        components: buildPollRows(poll),
        allowedMentions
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
        return interaction.reply({ content: isEn ? '❌ Poll not found.' : '❌ Sondage introuvable.', flags: 64 });
    }
    if (poll.ended) {
        return interaction.reply({ content: isEn ? '🔒 This poll is closed.' : '🔒 Ce sondage est clôturé.', flags: 64 });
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
        components: buildPollRows(poll)
    }).catch(() => {});

    return interaction.reply({ content: feedback, flags: 64 });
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
                components: buildPollRows(poll)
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
