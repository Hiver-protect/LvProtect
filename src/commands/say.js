/**
 * @file say.js
 * @description Faire parler le bot proprement dans le salon actuel (Admin, sans mention abusive).
 */

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('say')
        .setDescription('Envoyer un message texte propre via le bot dans ce salon.')
        .setDescriptionLocalizations({ 'en-US': 'Send a clean text message via the bot in this channel.', 'en-GB': 'Send a clean text message via the bot in this channel.' })
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
        .addStringOption(opt =>
            opt.setName('message')
                .setDescription('Texte à envoyer')
                .setDescriptionLocalizations({ 'en-US': 'Message text to send', 'en-GB': 'Message text to send' })
                .setMaxLength(1800)
                .setRequired(true)
        ),

    async execute(interaction) {
        const isEn = getLanguage(interaction.guildId) === 'en';
        const message = interaction.options.getString('message', true);
        await interaction.channel.send({ content: message, allowedMentions: { parse: [] } });
        await interaction.reply({ content: isEn ? '✅ Message sent!' : '✅ Message envoyé !', ephemeral: true });
    }
};
