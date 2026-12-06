const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ChannelType
} = require('discord.js');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('rolepanel')
        .setDescription('Créer des panneaux de rôles interactifs (Reaction Roles par boutons)')
        .setDescriptionLocalizations({
            'en-US': 'Create interactive self-assignable role button panels (Reaction Roles)',
            'en-GB': 'Create interactive self-assignable role button panels (Reaction Roles)'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)

        .addSubcommand(sub =>
            sub.setName('create')
                .setDescription('Déployer un panneau interactif où les membres choisissent leurs rôles')
                .setDescriptionLocalizations({
                    'en-US': 'Deploy an interactive panel where members toggle their roles',
                    'en-GB': 'Deploy an interactive panel where members toggle their roles'
                })
                .addStringOption(opt =>
                    opt.setName('titre')
                        .setDescription('Titre du panneau de rôles')
                        .setDescriptionLocalizations({ 'en-US': 'Title of the role panel', 'en-GB': 'Title of the role panel' })
                        .setRequired(true))
                .addRoleOption(opt =>
                    opt.setName('role1')
                        .setDescription('Rôle #1 sélectionnable')
                        .setDescriptionLocalizations({ 'en-US': 'Selectable Role #1', 'en-GB': 'Selectable Role #1' })
                        .setRequired(true))
                .addRoleOption(opt =>
                    opt.setName('role2')
                        .setDescription('Rôle #2 sélectionnable (optionnel)')
                        .setDescriptionLocalizations({ 'en-US': 'Selectable Role #2 (optional)', 'en-GB': 'Selectable Role #2 (optional)' })
                        .setRequired(false))
                .addRoleOption(opt =>
                    opt.setName('role3')
                        .setDescription('Rôle #3 sélectionnable (optionnel)')
                        .setDescriptionLocalizations({ 'en-US': 'Selectable Role #3 (optional)', 'en-GB': 'Selectable Role #3 (optional)' })
                        .setRequired(false))
                .addRoleOption(opt =>
                    opt.setName('role4')
                        .setDescription('Rôle #4 sélectionnable (optionnel)')
                        .setDescriptionLocalizations({ 'en-US': 'Selectable Role #4 (optional)', 'en-GB': 'Selectable Role #4 (optional)' })
                        .setRequired(false))
                .addRoleOption(opt =>
                    opt.setName('role5')
                        .setDescription('Rôle #5 sélectionnable (optionnel)')
                        .setDescriptionLocalizations({ 'en-US': 'Selectable Role #5 (optional)', 'en-GB': 'Selectable Role #5 (optional)' })
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('description')
                        .setDescription('Description personnalisée du panneau')
                        .setDescriptionLocalizations({ 'en-US': 'Custom description for the panel', 'en-GB': 'Custom description for the panel' })
                        .setRequired(false))
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon où envoyer le panneau (salon actuel par défaut)')
                        .setDescriptionLocalizations({ 'en-US': 'Channel to send the panel to (default: current)', 'en-GB': 'Channel to send the panel to (default: current)' })
                        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                        .setRequired(false))),

    async execute(interaction, client) {
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';
        const me = guild.members.me;

        const title = interaction.options.getString('titre').trim();
        const customDesc = interaction.options.getString('description');
        const targetChannel = interaction.options.getChannel('salon') || interaction.channel;

        const rawRoles = [
            interaction.options.getRole('role1'),
            interaction.options.getRole('role2'),
            interaction.options.getRole('role3'),
            interaction.options.getRole('role4'),
            interaction.options.getRole('role5')
        ].filter(Boolean);

        // Déduplication et vérification hiérarchie + permissions dangereuses
        const roles = [];
        const seen = new Set();
        for (const r of rawRoles) {
            if (seen.has(r.id)) continue;
            seen.add(r.id);

            if (r.id === guild.id || r.managed) {
                return interaction.reply({
                    content: isEn ? `❌ Role ${r} cannot be self-assigned.` : `❌ Le rôle ${r} ne peut pas être auto-attribué.`,
                    ephemeral: true
                });
            }
            if (r.position >= me.roles.highest.position) {
                return interaction.reply({
                    content: isEn ? `❌ Role ${r} is above my highest role.` : `❌ Le rôle ${r} est au-dessus de mon rôle le plus élevé.`,
                    ephemeral: true
                });
            }
            const DANGEROUS_PERMISSIONS = [
                PermissionFlagsBits.Administrator,
                PermissionFlagsBits.ManageGuild,
                PermissionFlagsBits.ManageRoles,
                PermissionFlagsBits.ManageChannels,
                PermissionFlagsBits.ManageWebhooks,
                PermissionFlagsBits.BanMembers,
                PermissionFlagsBits.KickMembers,
                PermissionFlagsBits.ModerateMembers,
                PermissionFlagsBits.ManageMessages,
                PermissionFlagsBits.MentionEveryone
            ];
            if (r.permissions.any(DANGEROUS_PERMISSIONS)) {
                return interaction.reply({
                    content: isEn
                        ? `🚨 Security block: Role ${r} has dangerous staff permissions and cannot be put on a public self-role panel!`
                        : `🚨 Blocage sécurité : Le rôle ${r} possède des permissions administratives dangereuses et ne peut pas être placé sur un panneau public !`,
                    ephemeral: true
                });
            }
            roles.push(r);
        }

        const roleLines = roles.map(r => `• ${r}`).join('\n');
        const embed = new EmbedBuilder()
            .setColor(0xED4245)
            .setTitle(`🎭 ${title}`)
            .setDescription(
                (customDesc || (isEn
                    ? 'Click any button below to **add** or **remove** the corresponding role instantaneously!'
                    : 'Cliquez sur un bouton ci-dessous pour **obtenir** ou **retirer** le rôle correspondant instantanément !')) +
                `\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                `**${isEn ? 'Available Roles' : 'Rôles Disponibles'} :**\n${roleLines}`
            )
            .setThumbnail(guild.iconURL({ dynamic: true }))
            .setFooter({ text: 'ShieldGuard v7.0 • Self-Roles Engine', iconURL: client.user.displayAvatarURL() })
            .setTimestamp();

        const row = new ActionRowBuilder().addComponents(
            roles.map(r =>
                new ButtonBuilder()
                    .setCustomId(`selfrole_${r.id}`)
                    .setLabel(r.name.slice(0, 70))
                    .setEmoji('🏷️')
                    .setStyle(ButtonStyle.Primary)
            )
        );

        await targetChannel.send({ embeds: [embed], components: [row] });

        return interaction.reply({
            content: isEn
                ? `✅ Interactive role panel deployed in ${targetChannel} (${roles.length} role(s))!`
                : `✅ Panneau de rôles interactif déployé dans ${targetChannel} (${roles.length} rôle(s)) !`,
            ephemeral: true
        });
    }
};
