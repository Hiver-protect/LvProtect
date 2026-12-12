/**
 * @file banner.js
 * @description Affiche la bannière de profil HD d'un membre.
 */

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('banner')
        .setDescription('🎨 Afficher la bannière de profil HD d\'un membre')
        .setDescriptionLocalizations({
            'en-US': '🎨 Display a member\'s HD profile banner',
            'en-GB': '🎨 Display a member\'s HD profile banner'
        })
        .addUserOption(opt =>
            opt.setName('user')
                .setDescription('Membre ciblé (vous par défaut)')
                .setDescriptionLocalizations({ 'en-US': 'Target user (yourself by default)', 'en-GB': 'Target user (yourself by default)' })
                .setRequired(false)
        ),

    async execute(interaction) {
        const isEn = getLanguage(interaction.guildId) === 'en';
        const target = interaction.options.getUser('user') || interaction.user;
        const fetched = await target.fetch(true).catch(() => target);
        const bannerUrl = fetched.bannerURL({ size: 1024 });
        if (!bannerUrl) {
            return interaction.reply({
                content: isEn ? `❌ **${fetched.username}** does not have a profile banner.` : `❌ **${fetched.username}** n'a pas de bannière de profil.`,
                flags: 64
            });
        }
        const embed = new EmbedBuilder()
            .setColor(fetched.accentColor || 0xED4245)
            .setTitle(`🎨 ${isEn ? 'Banner of' : 'Bannière de'} ${fetched.username}`)
            .setImage(bannerUrl)
            .setTimestamp();
        await interaction.reply({ embeds: [embed] });
    }
};
