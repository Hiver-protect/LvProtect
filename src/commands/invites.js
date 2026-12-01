const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const inviteTracker = require('../modules/inviteTracker');
const { getLanguage } = require('../modules/i18n');
const { COLORS, DIVIDER, styledEmbed } = require('../modules/uiTheme');

const MEDALS = ['🥇', '🥈', '🥉'];

module.exports = {
    data: new SlashCommandBuilder()
        .setName('invites')
        .setDescription('Suivi des invitations en direct, statistiques anti-fake et classement Top 10')
        .setDescriptionLocalizations({
            'en-US': 'Live invite tracker, anti-fake statistics and Top 10 inviter leaderboard',
            'en-GB': 'Live invite tracker, anti-fake statistics and Top 10 inviter leaderboard'
        })

        .addSubcommand(sub =>
            sub.setName('check')
                .setDescription('Consulter le compteur d\'invitations détaillé d\'un membre')
                .setDescriptionLocalizations({
                    'en-US': 'Check detailed invite statistics for a member',
                    'en-GB': 'Check detailed invite statistics for a member'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre à consulter (vous par défaut)')
                        .setDescriptionLocalizations({ 'en-US': 'Member to check (default: yourself)', 'en-GB': 'Member to check (default: yourself)' })
                        .setRequired(false)))

        .addSubcommand(sub =>
            sub.setName('leaderboard')
                .setDescription('Afficher le Top 10 des meilleurs recruteurs du serveur')
                .setDescriptionLocalizations({
                    'en-US': 'Display the Top 10 server inviters leaderboard',
                    'en-GB': 'Display the Top 10 server inviters leaderboard'
                }))

        .addSubcommand(sub =>
            sub.setName('reset')
                .setDescription('Réinitialiser les statistiques d\'invitations d\'un membre (Admin)')
                .setDescriptionLocalizations({
                    'en-US': 'Reset a member\'s invite statistics (Admin)',
                    'en-GB': 'Reset a member\'s invite statistics (Admin)'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre à réinitialiser')
                        .setDescriptionLocalizations({ 'en-US': 'Member to reset', 'en-GB': 'Member to reset' })
                        .setRequired(true))),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';

        if (sub === 'check') {
            const target = interaction.options.getUser('membre') || interaction.user;
            const stats = inviteTracker.getUserInvites(guild.id, target.id);

            const embed = styledEmbed(client, {
                color: COLORS.INFO,
                title: isEn ? `📨 Invite Stats • ${target.username}` : `📨 Invitations • ${target.username}`,
                description:
                    `### 🎯 ${isEn ? 'Net Total' : 'Total Net'} : **\`${stats.total}\`** ${isEn ? 'invite(s)' : 'invitation(s)'}\n\n` +
                    `${DIVIDER}\n` +
                    `✅ **${isEn ? 'Regular' : 'Valides'} :** \`${stats.regular}\`\n` +
                    `🚪 **${isEn ? 'Left' : 'Partis'} :** \`${stats.left}\`\n` +
                    `🤖 **${isEn ? 'Fake (< 3 days)' : 'Fakes (< 3 jours)'} :** \`${stats.fake}\``
            }).setThumbnail(target.displayAvatarURL({ dynamic: true }));

            return interaction.reply({ embeds: [embed] });
        }

        if (sub === 'leaderboard') {
            const top = inviteTracker.getLeaderboard(guild.id, 10);
            if (!top.length) {
                return interaction.reply({
                    content: isEn ? '📭 No invite activity tracked yet on this server.' : '📭 Aucune invitation enregistrée sur ce serveur pour le moment.',
                    ephemeral: true
                });
            }

            const lines = top.map((e, i) => {
                const medal = MEDALS[i] || `\`#${i + 1}\``;
                return `${medal} <@${e.userId}> — **\`${e.total}\`** ${isEn ? 'net' : 'net'} *(✅ ${e.regular} • 🚪 ${e.left} • 🤖 ${e.fake})*`;
            });

            return interaction.reply({
                embeds: [
                    styledEmbed(client, {
                        color: COLORS.GOLD,
                        title: isEn ? `🏆 ${guild.name} • Top 10 Inviters` : `🏆 ${guild.name} • Top 10 Invitations`,
                        description: `${DIVIDER}\n\n${lines.join('\n\n')}\n\n${DIVIDER}`
                    }).setThumbnail(guild.iconURL({ dynamic: true }))
                ]
            });
        }

        if (sub === 'reset') {
            if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
                return interaction.reply({ content: isEn ? '❌ Administrator permission required.' : '❌ Permission Administrateur requise.', ephemeral: true });
            }
            const target = interaction.options.getUser('membre');
            inviteTracker.resetUserInvites(guild.id, target.id);
            return interaction.reply({
                content: isEn ? `🧹 Invite stats reset for **${target.tag}**.` : `🧹 Statistiques d'invitations réinitialisées pour **${target.tag}**.`,
                ephemeral: true
            });
        }
    }
};
