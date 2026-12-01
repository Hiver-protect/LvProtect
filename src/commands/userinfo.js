const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const levelManager = require('../modules/levelManager');
const inviteTracker = require('../modules/inviteTracker');
const { getLanguage } = require('../modules/i18n');
const { COLORS, DIVIDER, progressBar, styledEmbed } = require('../modules/uiTheme');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('userinfo')
        .setDescription('Afficher la fiche complète d\'un membre : compte, rôles, niveau et invitations')
        .setDescriptionLocalizations({
            'en-US': 'Show a member\'s full card: account, roles, level and invites',
            'en-GB': 'Show a member\'s full card: account, roles, level and invites'
        })
        .addUserOption(opt =>
            opt.setName('membre')
                .setDescription('Membre ciblé (vous par défaut)')
                .setDescriptionLocalizations({ 'en-US': 'Target member (default: yourself)', 'en-GB': 'Target member (default: yourself)' })
                .setRequired(false)),

    async execute(interaction, client) {
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';
        const user = interaction.options.getUser('membre') || interaction.user;
        const member = guild.members.cache.get(user.id) || await guild.members.fetch(user.id).catch(() => null);

        const ageDays = Math.floor((Date.now() - user.createdTimestamp) / 86400000);
        const risk = ageDays < 1 ? (isEn ? '🔴 < 24h (High risk)' : '🔴 < 24h (Risque élevé)')
            : ageDays < 7 ? (isEn ? '🟡 < 7 days' : '🟡 < 7 jours')
            : (isEn ? '🟢 Established account' : '🟢 Compte établi');

        const lvl = levelManager.getUserProfile(guild.id, user.id);
        const rank = levelManager.getUserRank(guild.id, user.id);
        const inv = inviteTracker.getUserInvites(guild.id, user.id);
        const { bar } = progressBar(lvl.xp || 0, levelManager.xpNeededForLevel((lvl.level || 0) + 1) || 1, 10);

        const roles = member
            ? member.roles.cache.filter(r => r.id !== guild.id).sort((a, b) => b.position - a.position).map(r => `${r}`).slice(0, 10).join(' ')
            : '';
        const isStaff = member?.permissions.has(PermissionsBitField.Flags.ManageGuild);

        const embed = styledEmbed(client, {
            title: `${isStaff ? '🛡️' : '👤'} ${user.globalName || user.username}`,
            description: `\`${user.tag}\` • \`${user.id}\`\n${DIVIDER}`,
            color: member?.displayColor || COLORS.ACCENT
        })
            .setThumbnail(user.displayAvatarURL({ size: 256 }))
            .addFields(
                { name: isEn ? '📅 Account created' : '📅 Compte créé', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:R>\n${risk}`, inline: true },
                { name: isEn ? '📥 Joined server' : '📥 A rejoint', value: member?.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : (isEn ? 'Not in server' : 'Absent du serveur'), inline: true },
                { name: isEn ? '💎 Boosting' : '💎 Boost', value: member?.premiumSince ? `<t:${Math.floor(member.premiumSinceTimestamp / 1000)}:R>` : (isEn ? 'No' : 'Non'), inline: true },
                { name: isEn ? '🏆 Level' : '🏆 Niveau', value: `**${lvl.level || 0}** ${rank ? `• #${rank}` : ''}\n\`${bar}\``, inline: true },
                { name: isEn ? '💬 Messages' : '💬 Messages', value: `**${(lvl.messages || 0).toLocaleString()}**`, inline: true },
                { name: isEn ? '📨 Invites' : '📨 Invitations', value: `✅ ${inv.total} • 🚪 ${inv.left} • ⚠️ ${inv.fake}`, inline: true },
                { name: isEn ? '🏷️ Roles' : '🏷️ Rôles', value: roles || (isEn ? '*None*' : '*Aucun*'), inline: false }
            );

        return interaction.reply({ embeds: [embed], ephemeral: true });
    }
};
