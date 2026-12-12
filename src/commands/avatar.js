/**
 * @file avatar.js
 * @description Affiche l'avatar HD d'un membre avec liens de téléchargement.
 */

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('avatar')
        .setDescription('🖼️ Afficher l\'avatar HD d\'un membre avec lien de téléchargement')
        .setDescriptionLocalizations({
            'en-US': '🖼️ Display a member\'s HD avatar with direct download link',
            'en-GB': '🖼️ Display a member\'s HD avatar with direct download link'
        })
        .addUserOption(opt =>
            opt.setName('user')
                .setDescription('Membre ciblé (vous par défaut)')
                .setDescriptionLocalizations({ 'en-US': 'Target user (yourself by default)', 'en-GB': 'Target user (yourself by default)' })
                .setRequired(false)
        ),

    async execute(interaction) {
        const isEn = getLanguage(interaction.guildId) === 'en';
        const user = interaction.options.getUser('user') || interaction.user;
        const url = user.displayAvatarURL({ size: 1024, extension: 'png' });
        const embed = new EmbedBuilder()
            .setColor(0xED4245)
            .setTitle(`🖼️ ${isEn ? 'Avatar of' : 'Avatar de'} ${user.username}`)
            .setImage(url)
            .setDescription(`[PNG](${user.displayAvatarURL({ size: 1024, extension: 'png' })}) • [JPG](${user.displayAvatarURL({ size: 1024, extension: 'jpg' })}) • [WEBP](${user.displayAvatarURL({ size: 1024, extension: 'webp' })})`)
            .setTimestamp();
        await interaction.reply({ embeds: [embed] });
    }
};
