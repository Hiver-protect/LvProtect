const {
    SlashCommandBuilder,
    EmbedBuilder,
    ChannelType
} = require('discord.js');
const { getConfig } = require('../modules/guildConfig');
const { getLanguage } = require('../modules/i18n');
const { calculateSecurityScore } = require('../modules/antiraid');
const backupManager = require('../modules/backupManager');
const tempVoice = require('../modules/tempVoice');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('serverinfo')
        .setDescription('Afficher les statistiques complètes et l\'état de sécurité ShieldGuard du serveur')
        .setDescriptionLocalizations({
            'en-US': 'Display complete server statistics and ShieldGuard security posture',
            'en-GB': 'Display complete server statistics and ShieldGuard security posture'
        }),

    async execute(interaction, client) {
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';
        const config = getConfig(guild.id) || {};

        const owner = await guild.fetchOwner().catch(() => null);
        const createdStamp = Math.floor(guild.createdTimestamp / 1000);

        const textCount = guild.channels.cache.filter(c => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement).size;
        const voiceCount = guild.channels.cache.filter(c => c.type === ChannelType.GuildVoice || c.type === ChannelType.GuildStageVoice).size;
        const catCount = guild.channels.cache.filter(c => c.type === ChannelType.GuildCategory).size;
        const botCount = guild.members.cache.filter(m => m.user.bot).size;
        const humanCount = Math.max(0, guild.memberCount - botCount);

        const audit = calculateSecurityScore(guild);
        const backupsCount = backupManager.listBackups(guild.id).length;
        const activeRooms = tempVoice.getActiveRoomCount(guild.id);
        const protChans = (Array.isArray(config.protectedChannels) ? config.protectedChannels : []).length;
        const protCats = (Array.isArray(config.protectedCategories) ? config.protectedCategories : []).length;
        const logsBound = Object.keys(config.logsChannels || {}).length || (config.logChannel ? 1 : 0);

        const embed = new EmbedBuilder()
            .setColor(0xED4245)
            .setTitle(`🏰 ${guild.name} • ${isEn ? 'Server Overview' : 'Aperçu du Serveur'}`)
            .setThumbnail(guild.iconURL({ dynamic: true, size: 512 }) || client.user.displayAvatarURL())
            .addFields(
                {
                    name: isEn ? '📋 General Info' : '📋 Informations Générales',
                    value:
                        `• **ID :** \`${guild.id}\`\n` +
                        `• **${isEn ? 'Owner' : 'Propriétaire'} :** ${owner ? `${owner.user.tag}` : `<@${guild.ownerId}>`}\n` +
                        `• **${isEn ? 'Created' : 'Créé le'} :** <t:${createdStamp}:D> (<t:${createdStamp}:R>)\n` +
                        `• **Boosts :** \`${guild.premiumSubscriptionCount || 0}\` (Tier ${guild.premiumTier})`,
                    inline: false
                },
                {
                    name: isEn ? '👥 Members' : '👥 Membres',
                    value:
                        `• **Total :** \`${guild.memberCount.toLocaleString()}\`\n` +
                        `• **${isEn ? 'Humans' : 'Humains'} :** \`${humanCount.toLocaleString()}\`\n` +
                        `• **Bots :** \`${botCount.toLocaleString()}\``,
                    inline: true
                },
                {
                    name: isEn ? '📁 Structure' : '📁 Structure',
                    value:
                        `• **${isEn ? 'Categories' : 'Catégories'} :** \`${catCount}\`\n` +
                        `• **${isEn ? 'Text' : 'Textuels'} :** \`${textCount}\`\n` +
                        `• **${isEn ? 'Voice' : 'Vocaux'} :** \`${voiceCount}\`\n` +
                        `• **${isEn ? 'Roles' : 'Rôles'} :** \`${guild.roles.cache.size}\``,
                    inline: true
                },
                {
                    name: isEn ? '🛡️ ShieldGuard v3.0 Defense Posture' : '🛡️ Posture de Sécurité ShieldGuard v3.0',
                    value:
                        `• **${isEn ? 'Security Score' : 'Score Sécurité'} :** \`${audit.score}/100\` (**Grade ${audit.grade}**)\n` +
                        `• **ServerGuard (\`/protect\`) :** ${config.protectServer ? '🟢 Active' : '⚪ Off'} (\`${protCats}\` cat, \`${protChans}\` salons)\n` +
                        `• **${isEn ? 'Saved Backups' : 'Sauvegardes'} (\`/backup\`) :** \`${backupsCount}\`\n` +
                        `• **TempVoice (\`/voice\`) :** ${config.voiceHubChannel ? `🟢 Active (\`${activeRooms}\` rooms)` : '⚪ Off'}\n` +
                        `• **${isEn ? 'Advanced Logs' : 'Logs Avancés'} (\`/logs\`) :** \`${logsBound}\` ${isEn ? 'channel(s) active' : 'flux actif(s)'}`,
                    inline: false
                }
            )
            .setFooter({ text: 'ShieldGuard v3.0 Core Security', iconURL: client.user.displayAvatarURL() })
            .setTimestamp();

        if (guild.bannerURL()) {
            embed.setImage(guild.bannerURL({ size: 1024 }));
        }

        return interaction.reply({ embeds: [embed] });
    }
};
