const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    ChannelType
} = require('discord.js');
const pollManager = require('../modules/pollManager');
const { parseDurationMs } = require('../modules/giveawayManager');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('poll')
        .setDescription('Créer des sondages interactifs en direct avec barres de progression')
        .setDescriptionLocalizations({
            'en-US': 'Create live interactive polls with real-time progress bars',
            'en-GB': 'Create live interactive polls with real-time progress bars'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)

        // 1. CREATE
        .addSubcommand(sub =>
            sub.setName('create')
                .setDescription('Publier un nouveau sondage interactif avec boutons de vote')
                .setDescriptionLocalizations({
                    'en-US': 'Publish a new interactive poll with voting buttons',
                    'en-GB': 'Publish a new interactive poll with voting buttons'
                })
                .addStringOption(opt =>
                    opt.setName('question')
                        .setDescription('Question du sondage')
                        .setDescriptionLocalizations({ 'en-US': 'Poll question', 'en-GB': 'Poll question' })
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('option1')
                        .setDescription('Choix #1')
                        .setDescriptionLocalizations({ 'en-US': 'Option #1', 'en-GB': 'Option #1' })
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('option2')
                        .setDescription('Choix #2')
                        .setDescriptionLocalizations({ 'en-US': 'Option #2', 'en-GB': 'Option #2' })
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('option3')
                        .setDescription('Choix #3 (optionnel)')
                        .setDescriptionLocalizations({ 'en-US': 'Option #3 (optional)', 'en-GB': 'Option #3 (optional)' })
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('option4')
                        .setDescription('Choix #4 (optionnel)')
                        .setDescriptionLocalizations({ 'en-US': 'Option #4 (optional)', 'en-GB': 'Option #4 (optional)' })
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('duree')
                        .setDescription('Durée avant clôture auto (ex: 30m, 2h, 1j — optionnel)')
                        .setDescriptionLocalizations({ 'en-US': 'Auto-close duration (e.g. 30m, 2h, 1d — optional)', 'en-GB': 'Auto-close duration (e.g. 30m, 2h, 1d — optional)' })
                        .setRequired(false))
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon cible (salon actuel par défaut)')
                        .setDescriptionLocalizations({ 'en-US': 'Target channel (default: current)', 'en-GB': 'Target channel (default: current)' })
                        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                        .setRequired(false)))

        // 2. END
        .addSubcommand(sub =>
            sub.setName('end')
                .setDescription('Clôturer manuellement un sondage en cours')
                .setDescriptionLocalizations({
                    'en-US': 'Manually close an active poll',
                    'en-GB': 'Manually close an active poll'
                })
                .addStringOption(opt =>
                    opt.setName('id')
                        .setDescription('ID du sondage (ex: PL-A1B2C3)')
                        .setDescriptionLocalizations({ 'en-US': 'Poll ID (e.g. PL-A1B2C3)', 'en-GB': 'Poll ID (e.g. PL-A1B2C3)' })
                        .setAutocomplete(true)
                        .setRequired(true))),

    async autocomplete(interaction) {
        if (!interaction.guildId) return interaction.respond([]).catch(() => {});
        const focused = (interaction.options.getFocused() || '').toLowerCase();
        const polls = pollManager.listGuildPolls(interaction.guildId).filter(p => !p.ended);
        const choices = polls
            .filter(p => p.id.toLowerCase().includes(focused) || p.question.toLowerCase().includes(focused))
            .slice(0, 25)
            .map(p => ({
                name: `📊 ${p.id} — ${p.question}`.slice(0, 100),
                value: p.id
            }));
        return interaction.respond(choices).catch(() => {});
    },

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';

        if (sub === 'create') {
            const question = interaction.options.getString('question').trim();
            const options = [
                interaction.options.getString('option1'),
                interaction.options.getString('option2'),
                interaction.options.getString('option3'),
                interaction.options.getString('option4')
            ].filter(Boolean).map(s => s.trim()).filter(Boolean);

            const rawDur = interaction.options.getString('duree');
            let durationMs = null;
            if (rawDur) {
                durationMs = parseDurationMs(rawDur);
                if (!durationMs) {
                    return interaction.reply({
                        content: isEn ? '❌ Invalid duration (use e.g. `30m`, `2h`, `1d`).' : '❌ Durée invalide (ex: `30m`, `2h`, `1j`).',
                        ephemeral: true
                    });
                }
            }

            const channel = interaction.options.getChannel('salon') || interaction.channel;
            const poll = await pollManager.createPoll({
                guild,
                channel,
                authorId: interaction.user.id,
                question,
                options,
                durationMs
            });

            return interaction.reply({
                content: isEn
                    ? `📊 Live poll **\`${poll.id}\`** posted in ${channel}!`
                    : `📊 Sondage en direct **\`${poll.id}\`** publié dans ${channel} !`,
                ephemeral: true
            });
        }

        if (sub === 'end') {
            const id = interaction.options.getString('id').trim().toUpperCase();
            const closed = await pollManager.endPoll(client, id);
            if (!closed) {
                return interaction.reply({
                    content: isEn ? `❌ Active poll \`${id}\` not found.` : `❌ Sondage actif \`${id}\` introuvable.`,
                    ephemeral: true
                });
            }
            return interaction.reply({
                content: isEn ? `🔒 Poll \`${id}\` has been closed.` : `🔒 Le sondage \`${id}\` a été clôturé.`,
                ephemeral: true
            });
        }
    }
};
