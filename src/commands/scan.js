/**
 * @file scan.js
 * @description Scanner de vulnérabilités Discord : détecte les rôles dangereux, permissions @everyone et hiérarchie du bot.
 */

const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { getConfig } = require('../modules/guildConfig');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('scan')
        .setDescription('Scanner complet des vulnérabilités du serveur (rôles admin, @everyone, hiérarchie).')
        .setDescriptionLocalizations({
            'en-US': 'Full server vulnerability scanner (admin roles, @everyone perms, bot hierarchy).',
            'en-GB': 'Full server vulnerability scanner (admin roles, @everyone perms, bot hierarchy).'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

    async execute(interaction) {
        const guild = interaction.guild;
        if (!guild) return;
        const isEn = getLanguage(guild.id) === 'en';
        const c = getConfig(guild.id) || {};

        const adminRoles = guild.roles.cache.filter(r => !r.managed && r.id !== guild.id && r.permissions.has(PermissionFlagsBits.Administrator));
        const everyonePerms = guild.roles.everyone.permissions;
        const everyoneDanger = [];
        if (everyonePerms.has(PermissionFlagsBits.MentionEveryone)) everyoneDanger.push('@everyone ping');
        if (everyonePerms.has(PermissionFlagsBits.ManageWebhooks)) everyoneDanger.push('ManageWebhooks');
        if (everyonePerms.has(PermissionFlagsBits.ManageChannels)) everyoneDanger.push('ManageChannels');
        if (everyonePerms.has(PermissionFlagsBits.Administrator)) everyoneDanger.push('Administrator');

        const me = guild.members.me;
        const highestRole = guild.roles.cache.sort((a, b) => b.position - a.position).first();
        const botAtTop = me && highestRole && (me.roles.highest.position >= highestRole.position - 2);

        const issues = [];
        if (everyoneDanger.length) issues.push(isEn ? `⚠️ \`@everyone\` has risky permissions: **${everyoneDanger.join(', ')}**` : `⚠️ \`@everyone\` possède des permissions risquées : **${everyoneDanger.join(', ')}**`);
        if (adminRoles.size > 4) issues.push(isEn ? `⚠️ **${adminRoles.size}** roles have \`Administrator\` (recommended: ≤ 4)` : `⚠️ **${adminRoles.size}** rôles ont \`Administrateur\` (recommandé : ≤ 4)`);
        if (!botAtTop) issues.push(isEn ? '⚠️ ShieldGuard role is not near the top of the role hierarchy' : '⚠️ Le rôle ShieldGuard n\'est pas placé tout en haut de la hiérarchie');
        if (!c.antiRaid || !c.antiNuke) issues.push(isEn ? '⚠️ Anti-Raid or Anti-Nuke is OFF — run `/antiraid max`' : '⚠️ Anti-Raid ou Anti-Nuke désactivé — lancez `/antiraid max`');
        if (!c.logChannel) issues.push(isEn ? '⚠️ No log channel configured — run `/logs auto-setup`' : '⚠️ Aucun salon de logs configuré — lancez `/logs auto-setup`');

        const score = Math.max(10, 100 - issues.length * 18);
        const color = score >= 80 ? 0x2ECC71 : (score >= 50 ? 0xF39C12 : 0xED4245);

        const embed = new EmbedBuilder()
            .setColor(color)
            .setTitle(isEn ? `🔍 Security Vulnerability Scan — ${score}/100` : `🔍 Scan de Vulnérabilités — ${score}/100`)
            .setDescription(issues.length
                ? issues.join('\n')
                : (isEn ? '✅ **No critical vulnerabilities detected!** Your server is hardened.' : '✅ **Aucune vulnérabilité critique détectée !** Votre serveur est bien protégé.'))
            .addFields(
                { name: isEn ? '👑 Admin Roles' : '👑 Rôles Admin', value: `\`${adminRoles.size}\``, inline: true },
                { name: isEn ? '🤖 Bot Hierarchy' : '🤖 Hiérarchie Bot', value: botAtTop ? '🟢 Optimal' : '🟡 À monter', inline: true },
                { name: isEn ? '🛡️ Shields' : '🛡️ Boucliers', value: (c.antiRaid && c.antiNuke) ? '🟢 MAX' : '🔴 Partiel', inline: true }
            )
            .setFooter({ text: `ShieldGuard v10.0 • ${guild.name}` })
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
    }
};
