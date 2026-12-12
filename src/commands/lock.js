/**
 * @file lock.js
 * @description Verrouille rapidement le salon textuel actuel pour @everyone.
 */

const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('lock')
        .setDescription('🔒 Verrouiller immédiatement ce salon textuel pour @everyone')
        .setDescriptionLocalizations({
            'en-US': '🔒 Immediately lock this text channel for @everyone',
            'en-GB': '🔒 Immediately lock this text channel for @everyone'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
        .addStringOption(opt =>
            opt.setName('reason')
                .setDescription('Raison du verrouillage (optionnel)')
                .setDescriptionLocalizations({ 'en-US': 'Lock reason (optional)', 'en-GB': 'Lock reason (optional)' })
                .setRequired(false)
        ),

    async execute(interaction) {
        const isEn = getLanguage(interaction.guildId) === 'en';
        const reason = interaction.options.getString('reason') || (isEn ? 'Channel locked by staff' : 'Salon verrouillé par le staff');
        await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: false }, { reason });
        const embed = new EmbedBuilder()
            .setColor(0xED4245)
            .setTitle(isEn ? '🔒 Channel Locked' : '🔒 Salon Verrouillé')
            .setDescription(isEn ? `This channel has been locked.\n**Reason:** ${reason}` : `Ce salon a été verrouillé pour \`@everyone\`.\n**Raison :** ${reason}`)
            .setTimestamp();
        await interaction.reply({ embeds: [embed] });
    }
};
