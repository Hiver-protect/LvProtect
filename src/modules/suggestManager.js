/**
 * @file suggestManager.js
 * @description Système persistant de suggestions communautaires avec votes en direct, fil de discussion auto et validation staff (Approuvé / Refusé).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { atomicWriteJson } = require('./guildConfig');
const { getLanguage } = require('./i18n');
const { COLORS, DIVIDER, progressBar, styledEmbed } = require('./uiTheme');

const STORAGE_PATH = path.join(process.cwd(), 'data', 'suggestions.json');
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
        console.error('❌ Erreur save suggestions:', e.message);
    }
}

function buildSuggestionEmbed(sug, client, isEn = false) {
    const upCount = (sug.upvotes || []).length;
    const downCount = (sug.downvotes || []).length;
    const total = upCount + downCount;
    const { bar, percent } = progressBar(upCount, total || 1, 10);

    let color = COLORS.ACCENT;
    let statusBadge = isEn ? '🟡 `PENDING REVIEW`' : '🟡 `EN ATTENTE`';
    if (sug.status === 'approved') {
        color = COLORS.SUCCESS;
        statusBadge = isEn ? '🟢 `APPROVED`' : '🟢 `APPROUVÉE`';
    } else if (sug.status === 'rejected') {
        color = COLORS.DANGER;
        statusBadge = isEn ? '🔴 `REJECTED`' : '🔴 `REFUSÉE`';
    }

    const embed = styledEmbed(client, {
        color,
        title: `💡 ${isEn ? 'Suggestion' : 'Suggestion'} • ${sug.id}`,
        description:
            `> ${sug.content}\n\n` +
            `${DIVIDER}\n` +
            `📌 **${isEn ? 'Status' : 'Statut'} :** ${statusBadge}\n` +
            `👤 **${isEn ? 'Author' : 'Auteur'} :** <@${sug.authorId}>\n` +
            `📊 **${isEn ? 'Community Vote' : 'Vote Communauté'} :** 👍 \`${upCount}\` • 👎 \`${downCount}\` (\`${total ? `${percent}%` : '—'}\`)\n` +
            `\`${bar}\``,
        footer: `ShieldGuard Suggestions • ID: ${sug.id}`
    });

    if (sug.authorAvatar) embed.setThumbnail(sug.authorAvatar);

    if (sug.staffComment) {
        embed.addFields({
            name: isEn ? `👮 Staff Response (${sug.reviewedBy || 'Staff'})` : `👮 Réponse Staff (${sug.reviewedBy || 'Staff'})`,
            value: sug.staffComment.slice(0, 1000),
            inline: false
        });
    }

    return embed;
}

function buildSuggestionRow(sug, isEn = false) {
    const disabled = sug.status !== 'pending';
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`sug_up_${sug.id}`)
            .setLabel(`${isEn ? 'Upvote' : 'Pour'} (${(sug.upvotes || []).length})`)
            .setEmoji('👍')
            .setStyle(ButtonStyle.Success)
            .setDisabled(disabled),
        new ButtonBuilder()
            .setCustomId(`sug_down_${sug.id}`)
            .setLabel(`${isEn ? 'Downvote' : 'Contre'} (${(sug.downvotes || []).length})`)
            .setEmoji('👎')
            .setStyle(ButtonStyle.Danger)
            .setDisabled(disabled)
    );
}

async function createSuggestion({ guild, channel, author, content, client }) {
    const id = `SG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const isEn = getLanguage(guild.id) === 'en';
    const sug = {
        id,
        guildId: guild.id,
        channelId: channel.id,
        messageId: null,
        authorId: author.id,
        authorAvatar: author.displayAvatarURL({ dynamic: true }),
        content,
        status: 'pending',
        upvotes: [author.id],
        downvotes: [],
        staffComment: null,
        reviewedBy: null,
        createdAt: Date.now()
    };

    const msg = await channel.send({
        embeds: [buildSuggestionEmbed(sug, client, isEn)],
        components: [buildSuggestionRow(sug, isEn)]
    });
    sug.messageId = msg.id;

    // Création automatique d'un fil de discussion propre
    await msg.startThread({
        name: `💬 ${sug.id} — ${content.slice(0, 60)}`,
        autoArchiveDuration: 1440
    }).catch(() => {});

    const all = loadAll();
    all[id] = sug;
    saveAll(all);
    return sug;
}

async function handleVoteButton(interaction, client) {
    const id = interaction.customId;
    const isUp = id.startsWith('sug_up_');
    const sugId = id.replace(isUp ? 'sug_up_' : 'sug_down_', '');
    const isEn = getLanguage(interaction.guildId) === 'en';

    const all = loadAll();
    const sug = all[sugId];
    if (!sug) {
        return interaction.reply({ content: isEn ? '❌ Suggestion not found.' : '❌ Suggestion introuvable.', ephemeral: true });
    }
    if (sug.status !== 'pending') {
        return interaction.reply({ content: isEn ? '🔒 Voting on this suggestion is closed.' : '🔒 Les votes pour cette suggestion sont clos.', ephemeral: true });
    }

    const uid = interaction.user.id;
    if (isUp) {
        sug.downvotes = sug.downvotes.filter(x => x !== uid);
        if (sug.upvotes.includes(uid)) {
            sug.upvotes = sug.upvotes.filter(x => x !== uid);
        } else {
            sug.upvotes.push(uid);
        }
    } else {
        sug.upvotes = sug.upvotes.filter(x => x !== uid);
        if (sug.downvotes.includes(uid)) {
            sug.downvotes = sug.downvotes.filter(x => x !== uid);
        } else {
            sug.downvotes.push(uid);
        }
    }

    saveAll(all);

    return interaction.update({
        embeds: [buildSuggestionEmbed(sug, client, isEn)],
        components: [buildSuggestionRow(sug, isEn)]
    }).catch(() => {});
}

async function reviewSuggestion({ client, guild, sugId, decision, comment, reviewerTag }) {
    const all = loadAll();
    const sug = all[sugId];
    if (!sug || sug.guildId !== guild.id) return null;

    sug.status = decision; // 'approved' | 'rejected'
    sug.staffComment = comment || null;
    sug.reviewedBy = reviewerTag;
    saveAll(all);

    const isEn = getLanguage(guild.id) === 'en';
    const channel = await client.channels.fetch(sug.channelId).catch(() => null);
    if (channel && channel.isTextBased() && sug.messageId) {
        const msg = await channel.messages.fetch(sug.messageId).catch(() => null);
        if (msg) {
            await msg.edit({
                embeds: [buildSuggestionEmbed(sug, client, isEn)],
                components: [buildSuggestionRow(sug, isEn)]
            }).catch(() => {});
        }
    }

    // Notification MP à l'auteur de la suggestion
    const authorUser = await client.users.fetch(sug.authorId).catch(() => null);
    if (authorUser) {
        const dmEmbed = styledEmbed(client, {
            color: decision === 'approved' ? COLORS.SUCCESS : COLORS.DANGER,
            title: decision === 'approved'
                ? (isEn ? `✅ Your suggestion ${sug.id} was APPROVED!` : `✅ Ta suggestion ${sug.id} a été APPROUVÉE !`)
                : (isEn ? `❌ Your suggestion ${sug.id} was rejected` : `❌ Ta suggestion ${sug.id} a été refusée`),
            description: `**${guild.name}**\n\n> ${sug.content.slice(0, 300)}` + (comment ? `\n\n👮 **Staff :** ${comment}` : '')
        });
        await authorUser.send({ embeds: [dmEmbed] }).catch(() => {});
    }

    return sug;
}

function listGuildSuggestions(guildId) {
    const all = loadAll();
    return Object.values(all)
        .filter(s => s.guildId === guildId)
        .sort((a, b) => b.createdAt - a.createdAt);
}

module.exports = {
    createSuggestion,
    handleVoteButton,
    reviewSuggestion,
    listGuildSuggestions
};
