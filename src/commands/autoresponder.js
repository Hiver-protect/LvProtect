const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const autoResponder = require('../modules/autoResponder');
const { getLanguage } = require('../modules/i18n');
const { COLORS, styledEmbed } = require('../modules/uiTheme');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('autoresponder')
        .setDescription('Créer des réponses automatiques personnalisées par mots-clés (ex: ip, site, règles)')
        .setDescriptionLocalizations({
            'en-US': 'Create custom automatic keyword replies (e.g. ip, website, rules)',
            'en-GB': 'Create custom automatic keyword replies (e.g. ip, website, rules)'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)

        .addSubcommand(sub =>
            sub.setName('add')
                .setDescription('Ajouter ou mettre à jour une réponse automatique')
                .setDescriptionLocalizations({
                    'en-US': 'Add or update an automatic keyword response',
                    'en-GB': 'Add or update an automatic keyword response'
                })
                .addStringOption(opt =>
                    opt.setName('declencheur')
                        .setDescription('Mot ou phrase déclencheur (ex: !ip ou site)')
                        .setDescriptionLocalizations({ 'en-US': 'Trigger word or phrase (e.g. !ip or website)', 'en-GB': 'Trigger word or phrase (e.g. !ip or website)' })
                        .setMaxLength(80)
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('reponse')
                        .setDescription('Réponse du bot (variables: {user}, {server}, {count})')
                        .setDescriptionLocalizations({ 'en-US': 'Bot reply (variables: {user}, {server}, {count})', 'en-GB': 'Bot reply (variables: {user}, {server}, {count})' })
                        .setMaxLength(1500)
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('mode')
                        .setDescription('Mode de détection du mot-clé (défaut: exact)')
                        .setDescriptionLocalizations({ 'en-US': 'Matching mode (default: exact)', 'en-GB': 'Matching mode (default: exact)' })
                        .addChoices(
                            { name: '🎯 Message exact / Exact match', value: 'exact' },
                            { name: '🔍 Contient le mot / Contains', value: 'contains' }
                        )
                        .setRequired(false)))

        .addSubcommand(sub =>
            sub.setName('remove')
                .setDescription('Supprimer une réponse automatique existante')
                .setDescriptionLocalizations({
                    'en-US': 'Remove an existing automatic response',
                    'en-GB': 'Remove an existing automatic response'
                })
                .addStringOption(opt =>
                    opt.setName('declencheur')
                        .setDescription('Mot-clé à supprimer')
                        .setDescriptionLocalizations({ 'en-US': 'Trigger to remove', 'en-GB': 'Trigger to remove' })
                        .setAutocomplete(true)
                        .setRequired(true)))

        .addSubcommand(sub =>
            sub.setName('list')
                .setDescription('Afficher toutes les réponses automatiques du serveur')
                .setDescriptionLocalizations({
                    'en-US': 'List all automatic responses configured on this server',
                    'en-GB': 'List all automatic responses configured on this server'
                }))

        .addSubcommand(sub =>
            sub.setName('clear')
                .setDescription('Effacer toutes les réponses automatiques du serveur')
                .setDescriptionLocalizations({
                    'en-US': 'Clear all automatic responses on this server',
                    'en-GB': 'Clear all automatic responses on this server'
                })),

    async autocomplete(interaction) {
        if (!interaction.guildId) return interaction.respond([]).catch(() => {});
        const focused = (interaction.options.getFocused() || '').toLowerCase();
        const list = autoResponder.listTriggers(interaction.guildId);
        const choices = list
            .filter(t => t.trigger.includes(focused))
            .slice(0, 25)
            .map(t => ({
                name: `🤖 ${t.trigger} (${t.mode}) → ${t.response}`.slice(0, 100),
                value: t.trigger
            }));
        return interaction.respond(choices).catch(() => {});
    },

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';

        if (sub === 'add') {
            const trigger = interaction.options.getString('declencheur');
            const response = interaction.options.getString('reponse');
            const mode = interaction.options.getString('mode') || 'exact';

            try {
                const entry = autoResponder.addTrigger(guild.id, trigger, response, mode);
                return interaction.reply({
                    embeds: [
                        styledEmbed(client, {
                            color: COLORS.SUCCESS,
                            title: isEn ? '🤖 Auto-Responder Saved!' : '🤖 Auto-Réponse Enregistrée !',
                            description:
                                `• **${isEn ? 'Trigger' : 'Déclencheur'} :** \`${entry.trigger}\` (\`${entry.mode}\`)\n` +
                                `• **${isEn ? 'Reply' : 'Réponse'} :** ${entry.response.slice(0, 300)}`
                        })
                    ],
                    ephemeral: true
                });
            } catch (err) {
                return interaction.reply({ content: `❌ ${err.message}`, ephemeral: true });
            }
        }

        if (sub === 'remove') {
            const trig = interaction.options.getString('declencheur');
            const ok = autoResponder.removeTrigger(guild.id, trig);
            return interaction.reply({
                content: ok
                    ? (isEn ? `🗑️ Auto-response \`${trig}\` removed.` : `🗑️ Auto-réponse \`${trig}\` supprimée.`)
                    : (isEn ? `❌ Trigger \`${trig}\` not found.` : `❌ Déclencheur \`${trig}\` introuvable.`),
                ephemeral: true
            });
        }

        if (sub === 'list') {
            const list = autoResponder.listTriggers(guild.id);
            if (!list.length) {
                return interaction.reply({ content: isEn ? '📭 No auto-responses configured yet.' : '📭 Aucune auto-réponse configurée.', ephemeral: true });
            }
            const lines = list.map(t => `• \`${t.trigger}\` *(${t.mode})* → ${t.response.slice(0, 80)}`);
            return interaction.reply({
                embeds: [styledEmbed(client, { title: isEn ? `🤖 Auto-Responses (${list.length})` : `🤖 Auto-Réponses (${list.length})`, description: lines.join('\n').slice(0, 3900) })],
                ephemeral: true
            });
        }

        if (sub === 'clear') {
            autoResponder.clearTriggers(guild.id);
            return interaction.reply({
                content: isEn ? '🧹 All auto-responses cleared.' : '🧹 Toutes les auto-réponses ont été supprimées.',
                ephemeral: true
            });
        }
    }
};
