const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const levelManager = require('../modules/levelManager');
const inviteTracker = require('../modules/inviteTracker');
const economyManager = require('../modules/economyManager');
const globalBanlist = require('../modules/globalBanlist');
const { getLanguage } = require('../modules/i18n');
const { COLORS, DIVIDER, progressBar, styledEmbed } = require('../modules/uiTheme');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('userinfo')
        .setDescription('Afficher la fiche complète v7.0 d\'un membre : sécurité, économie, niveau, rôles et invitations')
        .setDescriptionLocalizations({
            'en-US': 'Show a member\'s full v7.0 card: security, economy, level, roles and invites',
            'en-GB': 'Show a member\'s full v7.0 card: security, economy, level and invites'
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
        const gban = globalBanlist.isGloballyBanned(user.id);
        const risk = gban
            ? (isEn ? `🚨 **GLOBAL BANLIST** (${gban.category || 'raider'})` : `🚨 **GLOBAL BANLIST** (${gban.category || 'raider'})`)
            : ageDays < 1 ? (isEn ? '🔴 < 24h (High risk)' : '🔴 < 24h (Risque élevé)')
            : ageDays < 7 ? (isEn ? '🟡 < 7 days' : '🟡 < 7 jours')
            : (isEn ? '🟢 Established account' : '🟢 Compte établi');

        const lvl = levelManager.getUserProfile(guild.id, user.id);
        const rank = levelManager.getUserRank(guild.id, user.id);
        const inv = inviteTracker.getUserInvites(guild.id, user.id);
        const ecoConf = economyManager.getEcoConfig(guild.id);
        const ecoUser = economyManager.getWallet(guild.id, user.id);
        const totalCoins = (ecoUser.balance || 0) + (ecoUser.bank || 0);
        const { bar } = progressBar(lvl.xp || 0, levelManager.xpNeededForLevel((lvl.level || 0) + 1) || 1, 10);

        const badges = [];
        if (user.id === guild.ownerId) badges.push('👑 Propriétaire');
        if (member?.permissions.has(PermissionsBitField.Flags.Administrator)) badges.push('⚡ Admin');
        else if (member?.permissions.has(PermissionsBitField.Flags.ManageGuild)) badges.push('🛡️ Staff');
        if (member?.premiumSince) badges.push('💎 Booster');
        if (user.bot) badges.push('🤖 Bot');

        const roles = member
            ? member.roles.cache.filter(r => r.id !== guild.id).sort((a, b) => b.position - a.position).map(r => `${r}`).slice(0, 12).join(' ')
            : '';

        const voiceMins = Math.floor(Number(lvl.voiceMinutes || 0));
        const embed = styledEmbed(client, {
            guildId: guild.id,
            title: `${badges.length ? badges[0].split(' ')[0] : '👤'} ${user.globalName || user.username}`,
            description: `\`${user.tag}\` • \`${user.id}\`${badges.length ? `\n${badges.join(' • ')}` : ''}\n${DIVIDER}`,
            color: gban ? COLORS.DANGER : (member?.displayColor || COLORS.ACCENT)
        })
            .setThumbnail(user.displayAvatarURL({ size: 256 }))
            .addFields(
                { name: isEn ? '📅 Account & Security' : '📅 Compte & Sécurité', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:R>\n${risk}`, inline: true },
                { name: isEn ? '📥 Joined Server' : '📥 Arrivée Serveur', value: member?.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : (isEn ? 'Not in server' : 'Absent'), inline: true },
                { name: isEn ? '💰 Economy' : '💰 Économie', value: `**${totalCoins.toLocaleString()}** ${ecoConf.currencySymbol || '🪙'} ${ecoConf.currencyName || 'ShieldCoins'}`, inline: true },
                { name: isEn ? '🏆 Level & XP' : '🏆 Niveau & XP', value: `**Niv. ${lvl.level || 0}** ${rank ? `(#${rank})` : ''}\n\`${bar}\``, inline: true },
                { name: isEn ? '💬 Activity' : '💬 Activité', value: `💬 **${(lvl.messages || 0).toLocaleString()}** msgs\n🎙️ **${voiceMins}** min vocal`, inline: true },
                { name: isEn ? '📨 Invites' : '📨 Invitations', value: `✅ ${inv.total} • 🚪 ${inv.left} • ⚠️ ${inv.fake}`, inline: true },
                { name: isEn ? '🏷️ Roles' : '🏷️ Rôles', value: roles || (isEn ? '*None*' : '*Aucun*'), inline: false }
            );

        return interaction.reply({ embeds: [embed], ephemeral: true });
    }
};
