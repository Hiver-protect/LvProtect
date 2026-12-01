const {
    SlashCommandBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    PermissionFlagsBits
} = require('discord.js');
const { getConfig } = require('../modules/guildConfig');
const ticketConfig = require('../modules/ticketConfig');
const { getLanguage } = require('../modules/i18n');
const { COLORS, DIVIDER, progressBar, styledEmbed } = require('../modules/uiTheme');

const WEB_BASE_URL = (process.env.WEB_URL || process.env.WEBSITE_SYNC_URL || 'https://shieldguard-wbsite.onrender.com').replace(/\/+$/, '');
const SUPPORT_URL = 'https://discord.gg/xzFhXQU9WR';

module.exports = {
    data: new SlashCommandBuilder()
        .setName('dashboard')
        .setDescription('Ouvrir le panel web temps réel synchronisé pour gérer ce serveur')
        .setDescriptionLocalizations({
            'en-US': 'Open the real-time synced web dashboard to manage this server',
            'en-GB': 'Open the real-time synced web dashboard to manage this server'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

    async execute(interaction, client) {
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';
        const gConf = getConfig(guild.id) || {};
        const tConf = ticketConfig.getTicketConfig(guild.id);

        const checks = [
            Boolean(gConf.antiRaid) ? 15 : 0,
            Boolean(gConf.antiNuke) ? 15 : 0,
            Boolean(gConf.antiBot) ? 10 : 0,
            Boolean(gConf.antiLink) ? 10 : 0,
            Boolean(gConf.antiSpam) ? 10 : 0,
            Boolean(gConf.protectServer) ? 15 : 0,
            Boolean(gConf.honeypotChannel) ? 10 : 0,
            Boolean(gConf.logChannel || (gConf.advancedLogs && Object.values(gConf.advancedLogs).some(Boolean))) ? 15 : 0
        ];
        const score = checks.reduce((a, b) => a + b, 0);
        const { bar } = progressBar(score, 100, 12);
        const dashUrl = `${WEB_BASE_URL}/#dashboard/${guild.id}`;

        const embed = styledEmbed(client, {
            title: isEn ? `🌐 Web Dashboard — ${guild.name}` : `🌐 Panel Web Temps Réel — ${guild.name}`,
            description: isEn
                ? `Manage every module of **${guild.name}** from your browser with **real-time bidirectional sync** with Discord.\n${DIVIDER}`
                : `Gérez tous les modules de **${guild.name}** depuis votre navigateur avec **synchronisation bidirectionnelle en temps réel** avec Discord.\n${DIVIDER}`,
            color: score >= 80 ? COLORS.SUCCESS : (score >= 50 ? COLORS.WARNING : COLORS.ACCENT)
        })
            .setThumbnail(guild.iconURL({ dynamic: true, size: 256 }) || client.user.displayAvatarURL())
            .addFields(
                {
                    name: isEn ? '🛡️ Security Audit Score' : '🛡️ Score d\'Audit Sécurité',
                    value: `\`${bar}\` **${score}/100**`,
                    inline: false
                },
                {
                    name: isEn ? '🔄 Sync Status' : '🔄 Synchronisation',
                    value: isEn ? '🟢 `Bidirectional Live (3s)`' : '🟢 `Bidirectionnelle Live (3s)`',
                    inline: true
                },
                {
                    name: isEn ? '🎫 Tickets Pro' : '🎫 Tickets Pro',
                    value: tConf.categoryId ? `🟢 \`${tConf.categories.length} cat.\`` : (isEn ? '⚪ `Not configured`' : '⚪ `Non configuré`'),
                    inline: true
                },
                {
                    name: isEn ? '⚙️ Synced Modules' : '⚙️ Modules Synchronisés',
                    value: isEn
                        ? '• Security, Anti-Raid, Anti-Nuke & ServerGuard\n• Auto-Mod, Tickets Pro Studio, TempVoice & 6 Logs\n• Welcome, Auto-Roles, Auto-Responder, Quarantine & Backups'
                        : '• Sécurité, Anti-Raid, Anti-Nuke & ServerGuard\n• Auto-Mod, Studio Tickets Pro, Vocaux Privés & 6 Logs\n• Bienvenue, Auto-Rôles, Auto-Responder, Quarantaine & Backups',
                    inline: false
                }
            );

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setLabel(isEn ? 'Open Web Dashboard' : 'Ouvrir le Panel Web')
                .setEmoji('🌐')
                .setStyle(ButtonStyle.Link)
                .setURL(dashUrl),
            new ButtonBuilder()
                .setLabel(isEn ? 'Support Server' : 'Serveur Support')
                .setEmoji('💬')
                .setStyle(ButtonStyle.Link)
                .setURL(SUPPORT_URL)
        );

        return interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
    }
};
