const { SlashCommandBuilder } = require('discord.js');
const reminderManager = require('../modules/reminderManager');
const { parseDurationMs } = require('../modules/giveawayManager');
const { getLanguage } = require('../modules/i18n');
const { COLORS, styledEmbed } = require('../modules/uiTheme');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('remind')
        .setDescription('Programmer et gérer des rappels personnels automatiques')
        .setDescriptionLocalizations({
            'en-US': 'Schedule and manage personal automatic reminders',
            'en-GB': 'Schedule and manage personal automatic reminders'
        })

        .addSubcommand(sub =>
            sub.setName('set')
                .setDescription('Créer un nouveau rappel personnel')
                .setDescriptionLocalizations({
                    'en-US': 'Create a new personal reminder',
                    'en-GB': 'Create a new personal reminder'
                })
                .addStringOption(opt =>
                    opt.setName('duree')
                        .setDescription('Dans combien de temps (ex: 10m, 2h, 1j)')
                        .setDescriptionLocalizations({ 'en-US': 'Delay (e.g. 10m, 2h, 1d)', 'en-GB': 'Delay (e.g. 10m, 2h, 1d)' })
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('message')
                        .setDescription('Contenu de votre rappel')
                        .setDescriptionLocalizations({ 'en-US': 'Reminder message', 'en-GB': 'Reminder message' })
                        .setMaxLength(500)
                        .setRequired(true)))

        .addSubcommand(sub =>
            sub.setName('list')
                .setDescription('Afficher tous vos rappels actifs')
                .setDescriptionLocalizations({
                    'en-US': 'List all your active reminders',
                    'en-GB': 'List all your active reminders'
                }))

        .addSubcommand(sub =>
            sub.setName('cancel')
                .setDescription('Annuler un rappel programmé')
                .setDescriptionLocalizations({
                    'en-US': 'Cancel a scheduled reminder',
                    'en-GB': 'Cancel a scheduled reminder'
                })
                .addStringOption(opt =>
                    opt.setName('id')
                        .setDescription('ID du rappel à annuler')
                        .setDescriptionLocalizations({ 'en-US': 'Reminder ID to cancel', 'en-GB': 'Reminder ID to cancel' })
                        .setAutocomplete(true)
                        .setRequired(true))),

    async autocomplete(interaction) {
        const focused = (interaction.options.getFocused() || '').toLowerCase();
        const list = reminderManager.listUserReminders(interaction.user.id);
        const choices = list
            .filter(r => r.id.toLowerCase().includes(focused) || r.message.toLowerCase().includes(focused))
            .slice(0, 25)
            .map(r => ({
                name: `⏰ ${r.id} — ${r.message}`.slice(0, 100),
                value: r.id
            }));
        return interaction.respond(choices).catch(() => {});
    },

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const isEn = getLanguage(interaction.guildId) === 'en';

        if (sub === 'set') {
            const rawDur = interaction.options.getString('duree');
            const msg = interaction.options.getString('message').trim();
            const durationMs = parseDurationMs(rawDur);

            if (!durationMs) {
                return interaction.reply({
                    content: isEn
                        ? '❌ Invalid duration! Use formats like `30s`, `15m`, `2h`, `1d`.'
                        : '❌ Durée invalide ! Utilisez un format comme `30s`, `15m`, `2h`, `1j`.',
                    ephemeral: true
                });
            }

            try {
                const rem = reminderManager.createReminder({
                    userId: interaction.user.id,
                    guildId: interaction.guildId,
                    channelId: interaction.channelId,
                    message: msg,
                    durationMs
                });
                const ts = Math.floor(rem.remindAt / 1000);
                return interaction.reply({
                    embeds: [
                        styledEmbed(client, {
                            color: COLORS.SUCCESS,
                            title: isEn ? '⏰ Reminder Scheduled!' : '⏰ Rappel Programmé !',
                            description:
                                `> ${msg}\n\n` +
                                `⏳ **${isEn ? 'Triggers' : 'Déclenchement'} :** <t:${ts}:R> (<t:${ts}:F>)\n` +
                                `🆔 **ID :** \`${rem.id}\``
                        })
                    ],
                    ephemeral: true
                });
            } catch (err) {
                return interaction.reply({ content: `❌ ${err.message}`, ephemeral: true });
            }
        }

        if (sub === 'list') {
            const list = reminderManager.listUserReminders(interaction.user.id);
            if (!list.length) {
                return interaction.reply({
                    content: isEn ? '📭 You have no active reminders.' : '📭 Vous n\'avez aucun rappel actif.',
                    ephemeral: true
                });
            }

            const lines = list.map(r => `• **\`${r.id}\`** — <t:${Math.floor(r.remindAt / 1000)}:R>\n  └ ${r.message.slice(0, 120)}`);
            return interaction.reply({
                embeds: [styledEmbed(client, { title: isEn ? '⏰ Your Active Reminders' : '⏰ Vos Rappels Actifs', description: lines.join('\n\n') })],
                ephemeral: true
            });
        }

        if (sub === 'cancel') {
            const id = interaction.options.getString('id').trim().toUpperCase();
            const ok = reminderManager.cancelReminder(interaction.user.id, id);
            return interaction.reply({
                content: ok
                    ? (isEn ? `🗑️ Reminder \`${id}\` cancelled.` : `🗑️ Rappel \`${id}\` annulé.`)
                    : (isEn ? `❌ Reminder \`${id}\` not found.` : `❌ Rappel \`${id}\` introuvable.`),
                ephemeral: true
            });
        }
    }
};
