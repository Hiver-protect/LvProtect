const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    ChannelType
} = require('discord.js');
const { getConfig, updateConfig } = require('../modules/guildConfig');
const { getLanguage } = require('../modules/i18n');
const suggestManager = require('../modules/suggestManager');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('suggest')
        .setDescription('Système de suggestions communautaires avec votes interactifs et validation staff')
        .setDescriptionLocalizations({
            'en-US': 'Community suggestions system with live voting and staff approval',
            'en-GB': 'Community suggestions system with live voting and staff approval'
        })

        // 1. SEND
        .addSubcommand(sub =>
            sub.setName('send')
                .setDescription('Soumettre une nouvelle idée ou suggestion au serveur')
                .setDescriptionLocalizations({
                    'en-US': 'Submit a new idea or suggestion to the server',
                    'en-GB': 'Submit a new idea or suggestion to the server'
                })
                .addStringOption(opt =>
                    opt.setName('idee')
                        .setDescription('Décrivez votre suggestion clairement')
                        .setDescriptionLocalizations({ 'en-US': 'Describe your suggestion clearly', 'en-GB': 'Describe your suggestion clearly' })
                        .setMaxLength(1000)
                        .setRequired(true)))

        // 2. SETUP (Admin)
        .addSubcommand(sub =>
            sub.setName('setup')
                .setDescription('Définir le salon dédié aux suggestions du serveur (Admin)')
                .setDescriptionLocalizations({
                    'en-US': 'Set the dedicated server suggestions channel (Admin)',
                    'en-GB': 'Set the dedicated server suggestions channel (Admin)'
                })
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon où publier les suggestions')
                        .setDescriptionLocalizations({ 'en-US': 'Channel for publishing suggestions', 'en-GB': 'Channel for publishing suggestions' })
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(true)))

        // 3. APPROVE (Staff)
        .addSubcommand(sub =>
            sub.setName('approve')
                .setDescription('Approuver une suggestion et notifier son auteur (Staff)')
                .setDescriptionLocalizations({
                    'en-US': 'Approve a suggestion and notify its author (Staff)',
                    'en-GB': 'Approve a suggestion and notify its author (Staff)'
                })
                .addStringOption(opt =>
                    opt.setName('id')
                        .setDescription('ID de la suggestion (ex: SG-A1B2C3)')
                        .setDescriptionLocalizations({ 'en-US': 'Suggestion ID (e.g. SG-A1B2C3)', 'en-GB': 'Suggestion ID (e.g. SG-A1B2C3)' })
                        .setAutocomplete(true)
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('commentaire')
                        .setDescription('Commentaire optionnel du staff')
                        .setDescriptionLocalizations({ 'en-US': 'Optional staff comment', 'en-GB': 'Optional staff comment' })
                        .setRequired(false)))

        // 4. REJECT (Staff)
        .addSubcommand(sub =>
            sub.setName('reject')
                .setDescription('Refuser une suggestion avec une raison (Staff)')
                .setDescriptionLocalizations({
                    'en-US': 'Reject a suggestion with an optional reason (Staff)',
                    'en-GB': 'Reject a suggestion with an optional reason (Staff)'
                })
                .addStringOption(opt =>
                    opt.setName('id')
                        .setDescription('ID de la suggestion (ex: SG-A1B2C3)')
                        .setDescriptionLocalizations({ 'en-US': 'Suggestion ID (e.g. SG-A1B2C3)', 'en-GB': 'Suggestion ID (e.g. SG-A1B2C3)' })
                        .setAutocomplete(true)
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('commentaire')
                        .setDescription('Motif du refus (optionnel)')
                        .setDescriptionLocalizations({ 'en-US': 'Reason for rejection (optional)', 'en-GB': 'Reason for rejection (optional)' })
                        .setRequired(false))),

    async autocomplete(interaction) {
        if (!interaction.guildId) return interaction.respond([]).catch(() => {});
        const focused = (interaction.options.getFocused() || '').toLowerCase();
        const list = suggestManager.listGuildSuggestions(interaction.guildId).filter(s => s.status === 'pending');
        const choices = list
            .filter(s => s.id.toLowerCase().includes(focused) || s.content.toLowerCase().includes(focused))
            .slice(0, 25)
            .map(s => ({
                name: `💡 ${s.id} — ${s.content}`.slice(0, 100),
                value: s.id
            }));
        return interaction.respond(choices).catch(() => {});
    },

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';
        const config = getConfig(guild.id) || {};

        if (sub === 'setup') {
            if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
                return interaction.reply({ content: isEn ? '❌ Administrator permission required.' : '❌ Permission Administrateur requise.', ephemeral: true });
            }
            const channel = interaction.options.getChannel('salon');
            updateConfig(guild.id, 'suggestChannel', channel.id);
            return interaction.reply({
                content: isEn ? `✅ Suggestions channel set to ${channel}!` : `✅ Le salon de suggestions a été défini sur ${channel} !`,
                ephemeral: true
            });
        }

        if (sub === 'send') {
            const chId = config.suggestChannel;
            const channel = chId ? guild.channels.cache.get(chId) : null;
            if (!channel || !channel.isTextBased()) {
                return interaction.reply({
                    content: isEn
                        ? '❌ No suggestions channel configured yet. An administrator must run `/suggest setup`.'
                        : '❌ Aucun salon de suggestions n\'est configuré. Un administrateur doit utiliser `/suggest setup`.',
                    ephemeral: true
                });
            }

            const idea = interaction.options.getString('idee').trim();
            const sug = await suggestManager.createSuggestion({
                guild,
                channel,
                author: interaction.user,
                content: idea,
                client
            });

            return interaction.reply({
                content: isEn
                    ? `💡 Your suggestion **\`${sug.id}\`** has been published in ${channel}!`
                    : `💡 Votre suggestion **\`${sug.id}\`** a été publiée dans ${channel} !`,
                ephemeral: true
            });
        }

        if (sub === 'approve' || sub === 'reject') {
            if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
                return interaction.reply({ content: isEn ? '❌ Manage Server permission required.' : '❌ Permission Gérer le serveur requise.', ephemeral: true });
            }

            const id = interaction.options.getString('id').trim().toUpperCase();
            const comment = interaction.options.getString('commentaire')?.trim() || null;
            const decision = sub === 'approve' ? 'approved' : 'rejected';

            const res = await suggestManager.reviewSuggestion({
                client,
                guild,
                sugId: id,
                decision,
                comment,
                reviewerTag: interaction.user.tag
            });

            if (!res) {
                return interaction.reply({
                    content: isEn ? `❌ Suggestion \`${id}\` not found.` : `❌ Suggestion \`${id}\` introuvable.`,
                    ephemeral: true
                });
            }

            return interaction.reply({
                content: decision === 'approved'
                    ? (isEn ? `✅ Suggestion \`${id}\` approved and author notified!` : `✅ Suggestion \`${id}\` approuvée et auteur notifié !`)
                    : (isEn ? `🔴 Suggestion \`${id}\` rejected and author notified.` : `🔴 Suggestion \`${id}\` refusée et auteur notifié.`),
                ephemeral: true
            });
        }
    }
};
