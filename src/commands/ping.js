/**
 * @file ping.js
 * @description Affiche la latence temps réel du bot, l'uptime et la mémoire.
 */

const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getLanguage } = require('../modules/i18n');
const { getWebBaseUrl } = require('../modules/webApi');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ping')
        .setDescription('📡 Latence en direct, uptime, RAM et état système ShieldGuard v10.0')
        .setDescriptionLocalizations({
            'en-US': '📡 Live latency, uptime, RAM & ShieldGuard v10.0 system status',
            'en-GB': '📡 Live latency, uptime, RAM & ShieldGuard v10.0 system status'
        }),

    async execute(interaction, client) {
        const isEn = getLanguage(interaction.guildId) === 'en';
        const wsPing = Math.max(1, Math.round(client.ws.ping || 0));
        const apiPing = Math.max(1, Date.now() - interaction.createdTimestamp);
        const ram = Math.round(process.memoryUsage().heapUsed / 1024 / 1024);
        const upSec = Math.floor((client.uptime || 0) / 1000);
        const d = Math.floor(upSec / 86400);
        const h = Math.floor((upSec % 86400) / 3600);
        const m = Math.floor((upSec % 3600) / 60);
        const uptimeStr = d > 0 ? `${d}j ${h}h ${m}m` : `${h}h ${m}m`;
        const dot = wsPing < 80 ? '🟢' : (wsPing < 160 ? '🟡' : '🔴');

        const embed = new EmbedBuilder()
            .setColor(wsPing < 120 ? 0x2ECC71 : (wsPing < 200 ? 0xF39C12 : 0xED4245))
            .setTitle(`${dot} ShieldGuard v10.0 — Télémétrie Live`)
            .addFields(
                { name: '📡 WebSocket', value: `\`${wsPing} ms\``, inline: true },
                { name: '⚡ API Discord', value: `\`${apiPing} ms\``, inline: true },
                { name: '⏱️ Uptime', value: `\`${uptimeStr}\``, inline: true },
                { name: '💾 Mémoire RAM', value: `\`${ram} MB\``, inline: true },
                { name: '🌐 Serveurs', value: `\`${client.guilds.cache.size}\``, inline: true },
                { name: '📦 Commandes', value: `\`${client.commands?.size || 52}\``, inline: true }
            )
            .setFooter({ text: isEn ? 'ShieldGuard v10.0 • 24/7 Live Engine' : 'ShieldGuard v10.0 • En ligne 24/7', iconURL: client.user.displayAvatarURL() })
            .setTimestamp();
        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setLabel(isEn ? 'Live Status & Web' : 'Statut Live & Site Web')
                .setEmoji('🌐')
                .setStyle(ButtonStyle.Link)
                .setURL(`${getWebBaseUrl()}/#status`)
        );
        await interaction.reply({ embeds: [embed], components: [row] });
    }
};
