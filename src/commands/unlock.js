/**
 * @file unlock.js
 * @description Déverrouille rapidement le salon textuel actuel pour @everyone.
 */

const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('unlock')
        .setDescription('🔓 Déverrouiller immédiatement ce salon textuel pour @everyone')
        .setDescriptionLocalizations({
            'en-US': '🔓 Immediately unlock this text channel for @everyone',
            'en-GB': '🔓 Immediately unlock this text channel for @everyone'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

    async execute(interaction) {
        const isEn = getLanguage(interaction.guildId) === 'en';
        await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: null }, { reason: `Unlock by ${interaction.user.tag}` });
        const embed = new EmbedBuilder()
            .setColor(0x2ECC71)
            .setTitle(isEn ? '🔓 Channel Unlocked' : '🔓 Salon Déverrouillé')
            .setDescription(isEn ? 'Members can send messages in this channel again.' : 'Les membres peuvent de nouveau écrire dans ce salon.')
            .setTimestamp();
        await interaction.reply({ embeds: [embed] });
    }
};
