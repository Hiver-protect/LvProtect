/**
 * @file guildDelete.js
 * @description Notification en temps réel lorsqu'un serveur retire le bot (Salon : 1577049234983620629)
 */

const { EmbedBuilder } = require('discord.js');

module.exports = {
    name: 'guildDelete',

    async execute(guild, client) {
        const LEAVE_CHANNEL_ID = process.env.LEAVE_LOG_CHANNEL || "1577049234983620629";

        try {
            const channel = await client.channels.fetch(LEAVE_CHANNEL_ID).catch(() => null);
            if (!channel || !channel.isTextBased()) return;

            const icon = guild.iconURL({ dynamic: true }) || null;
            const totalMembers = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);

            const embed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle("📤 ShieldGuard • Retiré d’un Serveur")
                .setDescription(
                    `ShieldGuard a été retiré d'un serveur ou le serveur a été supprimé.\n` +
                    `Les clés et sessions locales pour ce serveur ont été archivées.`
                )
                .addFields(
                    { name: "🏷️ Serveur", value: `${guild.name || "Inconnu"}`, inline: true },
                    { name: "🆔 ID du Serveur", value: `\`${guild.id}\``, inline: true },
                    { name: "👥 Membres au départ", value: `${guild.memberCount || "N/A"}`, inline: true },
                    { name: "🌍 Total Serveurs Restants", value: `\`${client.guilds.cache.size}\``, inline: true },
                    { name: "🌐 Total Membres Surveillés", value: `\`${totalMembers.toLocaleString()}\``, inline: true }
                )
                .setThumbnail(icon)
                .setTimestamp()
                .setFooter({ text: "ShieldGuard Network Watchdog", iconURL: client.user.displayAvatarURL() });

            await channel.send({ embeds: [embed] }).catch(() => {});

            console.log(`\x1b[31m[📤 Leave]\x1b[0m Retiré du serveur : ${guild.name} (${guild.id})`);

            // Mise à jour instantanée en temps réel des salons Statut (539) & Infos (536)
            require('../modules/statusDashboard').refreshDashboard(client, true).catch(() => {});
            require('../modules/botInfo').publishBotInfo(client, true).catch(() => {});
            try { require('../modules/webApi').broadcastStats(client); } catch {}
            require('../modules/liveStatsPublisher').publishLiveStats(client).catch(() => {});
        } catch (err) {
            console.error("Erreur guildDelete:", err.message);
        }
    }
};
