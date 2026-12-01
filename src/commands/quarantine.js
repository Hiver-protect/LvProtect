const {
    SlashCommandBuilder,
    PermissionFlagsBits
} = require('discord.js');
const quarantineManager = require('../modules/quarantineManager');
const { sendCategoryLog } = require('../modules/advancedLogger');
const { getLanguage } = require('../modules/i18n');
const { COLORS, styledEmbed } = require('../modules/uiTheme');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('quarantine')
        .setDescription('Isoler temporairement un membre suspect et restaurer ses rôles à la libération')
        .setDescriptionLocalizations({
            'en-US': 'Temporarily isolate a suspicious member and restore their roles on release',
            'en-GB': 'Temporarily isolate a suspicious member and restore their roles on release'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)

        // 1. SETUP
        .addSubcommand(sub =>
            sub.setName('setup')
                .setDescription('Créer automatiquement le rôle 🔒 Quarantaine et le salon d\'isolement (Admin)')
                .setDescriptionLocalizations({
                    'en-US': 'Automatically create the 🔒 Quarantine role and isolation channel (Admin)',
                    'en-GB': 'Automatically create the 🔒 Quarantine role and isolation channel (Admin)'
                }))

        // 2. ADD
        .addSubcommand(sub =>
            sub.setName('add')
                .setDescription('Placer un membre en quarantaine (sauvegarde automatique de ses rôles)')
                .setDescriptionLocalizations({
                    'en-US': 'Place a member in quarantine (automatically backs up their roles)',
                    'en-GB': 'Place a member in quarantine (automatically backs up their roles)'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre à isoler en quarantaine')
                        .setDescriptionLocalizations({ 'en-US': 'Member to quarantine', 'en-GB': 'Member to quarantine' })
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('raison')
                        .setDescription('Raison de la mise en quarantaine')
                        .setDescriptionLocalizations({ 'en-US': 'Reason for quarantine', 'en-GB': 'Reason for quarantine' })
                        .setRequired(false)))

        // 3. RELEASE
        .addSubcommand(sub =>
            sub.setName('release')
                .setDescription('Libérer un membre de quarantaine et restaurer tous ses rôles d\'origine')
                .setDescriptionLocalizations({
                    'en-US': 'Release a member from quarantine and restore all original roles',
                    'en-GB': 'Release a member from quarantine and restore all original roles'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre à libérer')
                        .setDescriptionLocalizations({ 'en-US': 'Member to release', 'en-GB': 'Member to release' })
                        .setRequired(true)))

        // 4. LIST
        .addSubcommand(sub =>
            sub.setName('list')
                .setDescription('Afficher tous les membres actuellement placés en quarantaine')
                .setDescriptionLocalizations({
                    'en-US': 'List all members currently isolated in quarantine',
                    'en-GB': 'List all members currently isolated in quarantine'
                })),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';

        if (sub === 'setup') {
            if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
                return interaction.reply({ content: isEn ? '❌ Administrator permission required.' : '❌ Permission Administrateur requise.', ephemeral: true });
            }
            await interaction.deferReply({ ephemeral: true });
            try {
                const res = await quarantineManager.setupQuarantine(guild, client);
                return interaction.editReply({
                    embeds: [
                        styledEmbed(client, {
                            color: COLORS.SUCCESS,
                            title: isEn ? '🔒 Quarantine System Deployed!' : '🔒 Système de Quarantaine Déployé !',
                            description: isEn
                                ? `• **Role :** ${res.role}\n• **Isolation Channel :** ${res.channel}\n• **Channels Protected :** \`${res.channelsUpdated}\``
                                : `• **Rôle :** ${res.role}\n• **Salon d'isolement :** ${res.channel}\n• **Salons verrouillés :** \`${res.channelsUpdated}\``
                        })
                    ]
                });
            } catch (err) {
                return interaction.editReply({ content: `❌ ${err.message}` });
            }
        }

        if (sub === 'add') {
            const targetUser = interaction.options.getUser('membre');
            const reason = interaction.options.getString('raison') || (isEn ? 'Suspicious activity / Staff review' : 'Activité suspecte / Vérification staff');
            const member = await guild.members.fetch(targetUser.id).catch(() => null);

            if (!member) return interaction.reply({ content: isEn ? '❌ Member not found.' : '❌ Membre introuvable.', ephemeral: true });
            if (member.id === guild.ownerId || (interaction.user.id !== guild.ownerId && member.roles.highest.position >= interaction.member.roles.highest.position)) {
                return interaction.reply({ content: isEn ? '❌ Cannot quarantine a member with an equal or higher role.' : '❌ Impossible d\'isoler un membre ayant un rôle supérieur ou égal au vôtre.', ephemeral: true });
            }

            await interaction.deferReply({ ephemeral: true });
            try {
                const res = await quarantineManager.quarantineMember(guild, member, interaction.user.tag, reason);
                await interaction.editReply({
                    embeds: [
                        styledEmbed(client, {
                            color: COLORS.DANGER,
                            title: isEn ? '🔒 Member Quarantined' : '🔒 Membre Placé en Quarantaine',
                            description: isEn
                                ? `**${targetUser.tag}** has been isolated (\`${res.savedRoles.length}\` role(s) safely backed up).\n📝 **Reason :** ${reason}`
                                : `**${targetUser.tag}** a été isolé (\`${res.savedRoles.length}\` rôle(s) sauvegardé(s)).\n📝 **Raison :** ${reason}`
                        })
                    ]
                });

                return sendCategoryLog(guild, 'moderation', styledEmbed(client, {
                    color: COLORS.DANGER,
                    title: isEn ? '🔒 Moderation: Quarantine' : '🔒 Modération : Mise en Quarantaine',
                    description: `👤 **${targetUser.tag}** (\`${targetUser.id}\`)\n👮 **Staff :** ${interaction.user.tag}\n📝 **${isEn ? 'Reason' : 'Raison'} :** ${reason}`
                }), client);
            } catch (err) {
                return interaction.editReply({ content: `❌ ${err.message}` });
            }
        }

        if (sub === 'release') {
            const targetUser = interaction.options.getUser('membre');
            const member = await guild.members.fetch(targetUser.id).catch(() => null);
            if (!member) return interaction.reply({ content: isEn ? '❌ Member not found.' : '❌ Membre introuvable.', ephemeral: true });

            await interaction.deferReply({ ephemeral: true });
            const res = await quarantineManager.releaseMember(guild, member, interaction.user.tag);

            await interaction.editReply({
                embeds: [
                    styledEmbed(client, {
                        color: COLORS.SUCCESS,
                        title: isEn ? '🔓 Member Released from Quarantine' : '🔓 Membre Libéré de Quarantaine',
                        description: isEn
                            ? `**${targetUser.tag}** has been released and **${res.restoredCount}** original role(s) restored!`
                            : `**${targetUser.tag}** a été libéré et **${res.restoredCount}** rôle(s) d'origine restauré(s) !`
                    })
                ]
            });

            return sendCategoryLog(guild, 'moderation', styledEmbed(client, {
                color: COLORS.SUCCESS,
                title: isEn ? '🔓 Moderation: Quarantine Released' : '🔓 Modération : Fin de Quarantaine',
                description: `👤 **${targetUser.tag}** (\`${targetUser.id}\`)\n👮 **Staff :** ${interaction.user.tag}\n♻️ **${isEn ? 'Restored Roles' : 'Rôles restaurés'} :** \`${res.restoredCount}\``
            }), client);
        }

        if (sub === 'list') {
            const list = quarantineManager.listQuarantined(guild.id);
            if (!list.length) {
                return interaction.reply({ content: isEn ? '✅ No members are currently quarantined.' : '✅ Aucun membre n\'est actuellement en quarantaine.', ephemeral: true });
            }
            const lines = list.map(q => `• <@${q.userId}> (\`${q.userTag}\`) — <t:${Math.floor(q.since / 1000)}:R>\n  └ 📝 ${q.reason}`);
            return interaction.reply({
                embeds: [styledEmbed(client, { color: COLORS.WARNING, title: isEn ? `🔒 Quarantined Members (${list.length})` : `🔒 Membres en Quarantaine (${list.length})`, description: lines.join('\n\n').slice(0, 3900) })],
                ephemeral: true
            });
        }
    }
};
