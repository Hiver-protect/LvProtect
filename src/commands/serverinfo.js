/**
 * @file serverinfo.js
 * @description Affiche les informations complètes du serveur Discord et son score de sécurité ShieldGuard.
 */

const { SlashCommandBuilder, EmbedBuilder, ChannelType } = require('discord.js');
const { getLanguage } = require('../modules/i18n');
const antiraid = require('../modules/antiraid');
const subManager = require('../modules/subscriptionManager');
const { progressBar, tierBadge } = require('../modules/uiTheme');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('serverinfo')
        .setDescription('Affiche les statistiques complètes du serveur et son statut ShieldGuard.')
        .setDescriptionLocalizations({
            'en-US': 'Display complete server statistics and ShieldGuard status.',
            'en-GB': 'Display complete server statistics and ShieldGuard status.'
        }),

    async execute(interaction) {
        const guild = interaction.guild;
        if (!guild) return;
        const isEn = getLanguage(guild.id) === 'en';

        const owner = await guild.fetchOwner().catch(() => null);
        const textCount = guild.channels.cache.filter(c => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement).size;
        const voiceCount = guild.channels.cache.filter(c => c.type === ChannelType.GuildVoice || c.type === ChannelType.GuildStageVoice).size;
        const catCount = guild.channels.cache.filter(c => c.type === ChannelType.GuildCategory).size;
        const bots = guild.members.cache.filter(m => m.user.bot).size;
        const humans = Math.max(0, guild.memberCount - bots);
        const createdTs = Math.floor(guild.createdTimestamp / 1000);

        const secAudit = antiraid.calculateSecurityScore(guild);
        const sub = subManager.getGuildSubscription(guild.id);
        const { bar } = progressBar(secAudit.score || 0, 100, 10);

        const embed = new EmbedBuilder()
            .setColor(secAudit.color || 0xED4245)
            .setTitle(`🏰 ${guild.name}`)
            .setDescription(`🛡️ **${isEn ? 'Security Score' : 'Score de Sécurité'} :** \`${bar}\` **${secAudit.score}/100** (${secAudit.grade}) • ${tierBadge(sub.tier)}`)
            .setThumbnail(guild.iconURL({ dynamic: true, size: 256 }))
            .addFields(
                { name: isEn ? '👑 Owner' : '👑 Propriétaire', value: owner ? `<@${owner.id}>` : '`N/A`', inline: true },
                { name: isEn ? '📅 Created' : '📅 Création', value: `<t:${createdTs}:D> (<t:${createdTs}:R>)`, inline: true },
                { name: isEn ? '🆔 Server ID' : '🆔 ID Serveur', value: `\`${guild.id}\``, inline: true },
                { name: isEn ? '👥 Members' : '👥 Membres', value: `**${guild.memberCount}** (${humans} 👤 • ${bots} 🤖)`, inline: true },
                { name: isEn ? '💬 Channels' : '💬 Salons', value: `💬 ${textCount} • 🔊 ${voiceCount} • 📁 ${catCount}`, inline: true },
                { name: isEn ? '🏷️ Roles & Boosts' : '🏷️ Rôles & Boosts', value: `🏷️ ${guild.roles.cache.size} • 🚀 Niv. ${guild.premiumTier} (${guild.premiumSubscriptionCount || 0})`, inline: true }
            )
            .setFooter({ text: `ShieldGuard v10.0 • ${isEn ? 'Server Overview' : 'Aperçu du Serveur'}` })
            .setTimestamp();

        if (guild.bannerURL()) {
            embed.setImage(guild.bannerURL({ size: 1024 }));
        }

        await interaction.reply({ embeds: [embed] });
    }
};
