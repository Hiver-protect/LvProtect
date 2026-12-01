/**
 * @file slowmode.js
 * @description Régler rapidement le mode lent (slowmode) d'un salon textuel (0s à 6h).
 */

const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('slowmode')
        .setDescription('Régler rapidement le mode lent (slowmode) de ce salon (0 pour désactiver).')
        .setDescriptionLocalizations({
            'en-US': 'Quickly set slowmode for this channel (0 to disable).',
            'en-GB': 'Quickly set slowmode for this channel (0 to disable).'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
        .addIntegerOption(opt =>
            opt.setName('seconds')
                .setDescription('Délai en secondes entre chaque message (0 à 21600)')
                .setDescriptionLocalizations({
                    'en-US': 'Cooldown in seconds between messages (0 to 21600)',
                    'en-GB': 'Cooldown in seconds between messages (0 to 21600)'
                })
                .setMinValue(0)
                .setMaxValue(21600)
                .setRequired(true)
        ),

    async execute(interaction) {
        const isEn = getLanguage(interaction.guildId) === 'en';
        const seconds = interaction.options.getInteger('seconds', true);

        await interaction.channel.setRateLimitPerUser(seconds, `ShieldGuard /slowmode (${interaction.user.tag})`);

        const embed = new EmbedBuilder()
            .setColor(seconds === 0 ? 0x2ECC71 : 0xF39C12)
            .setTitle(isEn ? '⏱️ Slowmode Updated' : '⏱️ Mode Lent Mis à Jour')
            .setDescription(seconds === 0
                ? (isEn ? '✅ Slowmode **disabled** in this channel.' : '✅ Mode lent **désactivé** dans ce salon.')
                : (isEn ? `⏱️ Slowmode set to **${seconds} second(s)** in this channel.` : `⏱️ Mode lent réglé à **${seconds} seconde(s)** dans ce salon.`))
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
    }
};
