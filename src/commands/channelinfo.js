/**
 * @file channelinfo.js
 * @description Affiche les informations complètes d'un salon Discord.
 */

const { SlashCommandBuilder } = require('discord.js');
const { styledEmbed } = require('../modules/uiTheme');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('channelinfo')
        .setDescription('📋 Afficher les détails complets d\'un salon Discord')
        .setDescriptionLocalizations({
            'en-US': '📋 Display detailed information about a Discord channel',
            'en-GB': '📋 Display detailed information about a Discord channel'
        })
        .addChannelOption(opt =>
            opt.setName('channel')
                .setDescription('Salon à inspecter (salon actuel par défaut)')
                .setDescriptionLocalizations({ 'en-US': 'Channel to inspect (current by default)', 'en-GB': 'Channel to inspect (current by default)' })
                .setRequired(false)
        ),

    async execute(interaction) {
        const isEn = getLanguage(interaction.guildId) === 'en';
        const ch = interaction.options.getChannel('channel') || interaction.channel;
        const embed = styledEmbed(interaction.client, {
            guildId: interaction.guildId,
            color: 0xED4245,
            title: `💬 #${ch.name}`
        })
            .addFields(
                { name: '🆔 ID', value: `\`${ch.id}\``, inline: true },
                { name: isEn ? '📁 Category' : '📁 Catégorie', value: ch.parent ? `\`${ch.parent.name}\`` : '`Aucune`', inline: true },
                { name: '⏱️ Slowmode', value: `\`${ch.rateLimitPerUser || 0}s\``, inline: true },
                { name: '🔞 NSFW', value: ch.nsfw ? 'Oui' : 'Non', inline: true },
                { name: isEn ? '📅 Created' : '📅 Création', value: ch.createdTimestamp ? `<t:${Math.floor(ch.createdTimestamp / 1000)}:D>` : '`N/A`', inline: true }
            )
            .setTimestamp();
        await interaction.reply({ embeds: [embed] });
    }
};
