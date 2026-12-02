/**
 * @file botstats.js
 * @description Affiche les statistiques globales en temps réel de ShieldGuard v6.0.
 */

const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('botstats')
        .setDescription('Afficher les statistiques globales en direct de ShieldGuard v6.0.')
        .setDescriptionLocalizations({ 'en-US': 'Show live global statistics for ShieldGuard v6.0.', 'en-GB': 'Show live global statistics for ShieldGuard v6.0.' }),

    async execute(interaction, client) {
        const isEn = getLanguage(interaction.guildId) === 'en';
        const servers = client.guilds.cache.size;
        const members = client.guilds.cache.reduce((a, g) => a + (g.memberCount || 0), 0);
        const cmds = client.commands?.size || 53;
        const ping = Math.max(1, Math.round(client.ws.ping || 0));
        const ram = Math.round(process.memoryUsage().heapUsed / 1024 / 1024);

        const embed = new EmbedBuilder()
            .setColor(0xED4245)
            .setTitle('🛡️ ShieldGuard v6.0 — Live Global Stats')
            .setThumbnail(client.user.displayAvatarURL({ size: 256 }))
            .addFields(
                { name: isEn ? '🏰 Servers' : '🏰 Serveurs', value: `\`${servers}\``, inline: true },
                { name: isEn ? '👥 Members' : '👥 Membres', value: `\`${members.toLocaleString()}\``, inline: true },
                { name: isEn ? '📦 Commands' : '📦 Commandes', value: `\`${cmds}\``, inline: true },
                { name: '📡 Ping', value: `\`${ping} ms\``, inline: true },
                { name: '💾 RAM', value: `\`${ram} MB\``, inline: true },
                { name: '📻 Radios 24/7', value: '`105+ Live`', inline: true }
            )
            .setTimestamp();

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setLabel(isEn ? 'Open Web Dashboard' : 'Ouvrir le Panel Web')
                .setEmoji('🌐')
                .setStyle(ButtonStyle.Link)
                .setURL('https://shieldguard-wbsite.onrender.com')
        );

        await interaction.reply({ embeds: [embed], components: [row] });
    }
};
