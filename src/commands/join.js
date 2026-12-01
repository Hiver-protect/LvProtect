/**
 * @file join.js
 * @description Fait rejoindre ShieldGuard dans votre salon vocal en mode 24/7 (reste connecté en permanence).
 */

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getLanguage } = require('../modules/i18n');
const musicManager = require('../modules/musicManager');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('join')
        .setDescription('Faire rejoindre le bot dans votre salon vocal en mode 24/7 permanent.')
        .setDescriptionLocalizations({
            'en-US': 'Join your voice channel in permanent 24/7 stay mode.',
            'en-GB': 'Join your voice channel in permanent 24/7 stay mode.'
        }),

    async execute(interaction) {
        const isEn = getLanguage(interaction.guildId) === 'en';
        const voiceChannel = interaction.member?.voice?.channel;
        if (!voiceChannel) {
            return interaction.reply({
                content: isEn ? '❌ Join a voice channel first!' : '❌ Rejoignez d\'abord un salon vocal !',
                ephemeral: true
            });
        }

        await musicManager.joinChannel(interaction.guild, voiceChannel, true);

        const embed = new EmbedBuilder()
            .setColor(0x2ECC71)
            .setTitle(isEn ? '🎙️ Joined Voice Channel — 24/7 Mode ON' : '🎙️ Connecté en Vocal — Mode 24/7 ACTIF')
            .setDescription(isEn
                ? `Connected to **${voiceChannel.name}**.\nShieldGuard will stay connected **24/7**!\nUse \`/music playlist\` or the Web Dashboard to start a 24/7 radio.`
                : `Connecté dans **${voiceChannel.name}**.\nShieldGuard restera dans le salon **24/7** !\nUtilisez \`/music playlist\` ou le Dashboard Web pour lancer une playlist auto.`)
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
    }
};
