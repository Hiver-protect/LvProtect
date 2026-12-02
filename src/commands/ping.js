/**
 * @file ping.js
 * @description Affiche la latence temps réel du bot, l'uptime et la mémoire.
 */

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ping')
        .setDescription('Afficher la latence en direct, l\'uptime et l\'état de ShieldGuard.')
        .setDescriptionLocalizations({ 'en-US': 'Show live latency, uptime and ShieldGuard status.', 'en-GB': 'Show live latency, uptime and ShieldGuard status.' }),

    async execute(interaction, client) {
        const isEn = getLanguage(interaction.guildId) === 'en';
        const wsPing = Math.max(1, Math.round(client.ws.ping || 0));
        const ram = Math.round(process.memoryUsage().heapUsed / 1024 / 1024);
        const upSec = Math.floor((client.uptime || 0) / 1000);
        const h = Math.floor(upSec / 3600);
        const m = Math.floor((upSec % 3600) / 60);

        const embed = new EmbedBuilder()
            .setColor(wsPing < 120 ? 0x2ECC71 : 0xF39C12)
            .setTitle('🏓 ShieldGuard — Pong!')
            .addFields(
                { name: '📡 WebSocket', value: `\`${wsPing} ms\``, inline: true },
                { name: '⏱️ Uptime', value: `\`${h}h ${m}m\``, inline: true },
                { name: '💾 RAM', value: `\`${ram} MB\``, inline: true }
            )
            .setFooter({ text: isEn ? 'ShieldGuard v6.0 • 24/7 Live' : 'ShieldGuard v6.0 • En ligne 24/7' })
            .setTimestamp();
        await interaction.reply({ embeds: [embed] });
    }
};
