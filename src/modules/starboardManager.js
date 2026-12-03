/**
 * @file starboardManager.js
 * @description Système Starboard / Hall of Fame automatique mettant en avant les meilleurs messages ⭐ du serveur.
 */

const fs = require('fs');
const path = require('path');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getConfig, atomicWriteJson } = require('./guildConfig');
const { getLanguage } = require('./i18n');
const { COLORS, styledEmbed } = require('./uiTheme');

const STORAGE_PATH = path.join(process.cwd(), 'data', 'starboard.json');
let cache = null;
const processingStars = new Set();

function loadStore() {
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

function saveStore(data) {
    try {
        cache = data;
        atomicWriteJson(STORAGE_PATH, data);
    } catch (e) {
        console.error('❌ Erreur save starboard:', e.message);
    }
}

async function handleStarReaction(reaction, user, client) {
    if (user?.bot) return;

    if (reaction.partial) {
        try { await reaction.fetch(); } catch { return; }
    }
    if (reaction.emoji.name !== '⭐') return;

    const message = reaction.message;
    if (message.partial) {
        try { await message.fetch(); } catch { return; }
    }

    const guild = message.guild;
    if (!guild || message.author?.bot || message.channel?.nsfw) return;

    const config = getConfig(guild.id) || {};
    const sbChannelId = config.starboardChannel;
    if (!sbChannelId || message.channel.id === sbChannelId) return;
    if (user?.id === message.author?.id && config.starboardSelfStar !== true) return;

    const threshold = config.starboardThreshold || 3;
    const starCount = reaction.count || 0;
    if (starCount < threshold) return;

    if (processingStars.has(message.id)) return;
    processingStars.add(message.id);
    try {
        const sbChannel = guild.channels.cache.get(sbChannelId);
        if (!sbChannel || !sbChannel.isTextBased()) return;

        const isEn = getLanguage(guild.id) === 'en';
        const store = loadStore();
        const existingSbMsgId = store[message.id];

        const embed = styledEmbed(client, {
            color: COLORS.GOLD,
            description: message.content ? message.content.slice(0, 3500) : (isEn ? '*[Media / Attachment]*' : '*[Média / Pièce jointe]*'),
            footer: `ShieldGuard Starboard • #${message.channel.name}`
        })
            .setAuthor({
                name: message.author.tag,
                iconURL: message.author.displayAvatarURL({ dynamic: true })
            });

        const firstImg = message.attachments?.find(a => a.contentType?.startsWith('image/')) || message.attachments?.first();
        if (firstImg?.url) embed.setImage(firstImg.url);

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setLabel(isEn ? 'Jump to Message' : 'Voir le message')
                .setEmoji('🔗')
                .setStyle(ButtonStyle.Link)
                .setURL(message.url)
        );

        const headerText = `⭐ **${starCount}** • <#${message.channel.id}>`;

        if (existingSbMsgId) {
            const sbMsg = await sbChannel.messages.fetch(existingSbMsgId).catch(() => null);
            if (sbMsg) {
                await sbMsg.edit({ content: headerText, embeds: [embed], components: [row] }).catch(() => {});
                return;
            }
        }

        const posted = await sbChannel.send({ content: headerText, embeds: [embed], components: [row] }).catch(() => null);
        if (posted) {
            store[message.id] = posted.id;
            saveStore(store);
        }
    } finally {
        processingStars.delete(message.id);
    }
}

module.exports = {
    handleStarReaction
};
