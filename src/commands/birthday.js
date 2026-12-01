const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    ChannelType
} = require('discord.js');
const birthdayManager = require('../modules/birthdayManager');
const { updateConfig } = require('../modules/guildConfig');
const { getLanguage } = require('../modules/i18n');
const { COLORS, DIVIDER, styledEmbed } = require('../modules/uiTheme');

const MONTHS_FR = ['', 'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const MONTHS_EN = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function formatDate(day, month, isEn) {
    const d = String(day).padStart(2, '0');
    return isEn ? `${MONTHS_EN[month]} ${d}` : `${d} ${MONTHS_FR[month]}`;
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('birthday')
        .setDescription('Gérer les anniversaires du serveur et les célébrations automatiques')
        .setDescriptionLocalizations({
            'en-US': 'Manage server birthdays and automatic birthday celebrations',
            'en-GB': 'Manage server birthdays and automatic birthday celebrations'
        })

        // 1. SET
        .addSubcommand(sub =>
            sub.setName('set')
                .setDescription('Enregistrer votre date d\'anniversaire')
                .setDescriptionLocalizations({
                    'en-US': 'Register your birthday date',
                    'en-GB': 'Register your birthday date'
                })
                .addIntegerOption(opt =>
                    opt.setName('jour')
                        .setDescription('Jour de naissance (1 à 31)')
                        .setDescriptionLocalizations({ 'en-US': 'Day of birth (1 to 31)', 'en-GB': 'Day of birth (1 to 31)' })
                        .setMinValue(1)
                        .setMaxValue(31)
                        .setRequired(true))
                .addIntegerOption(opt =>
                    opt.setName('mois')
                        .setDescription('Mois de naissance (1 à 12)')
                        .setDescriptionLocalizations({ 'en-US': 'Month of birth (1 to 12)', 'en-GB': 'Month of birth (1 to 12)' })
                        .setMinValue(1)
                        .setMaxValue(12)
                        .setRequired(true)))

        // 2. REMOVE
        .addSubcommand(sub =>
            sub.setName('remove')
                .setDescription('Supprimer votre date d\'anniversaire enregistrée')
                .setDescriptionLocalizations({
                    'en-US': 'Remove your saved birthday date',
                    'en-GB': 'Remove your saved birthday date'
                }))

        // 3. UPCOMING
        .addSubcommand(sub =>
            sub.setName('upcoming')
                .setDescription('Voir les 10 prochains anniversaires du serveur')
                .setDescriptionLocalizations({
                    'en-US': 'View the next 10 upcoming server birthdays',
                    'en-GB': 'View the next 10 upcoming server birthdays'
                }))

        // 4. CHANNEL
        .addSubcommand(sub =>
            sub.setName('channel')
                .setDescription('Définir le salon d\'annonces d\'anniversaires (Admin)')
                .setDescriptionLocalizations({
                    'en-US': 'Set the birthday announcement channel (Admin)',
                    'en-GB': 'Set the birthday announcement channel (Admin)'
                })
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon où souhaiter les anniversaires')
                        .setDescriptionLocalizations({ 'en-US': 'Channel for birthday wishes', 'en-GB': 'Channel for birthday wishes' })
                        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                        .setRequired(true))),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';

        if (sub === 'set') {
            const day = interaction.options.getInteger('jour');
            const month = interaction.options.getInteger('mois');
            const res = birthdayManager.setBirthday(guild.id, interaction.user.id, day, month);

            if (!res.ok) {
                return interaction.reply({
                    content: isEn ? '❌ Invalid calendar date. Please verify the day and month.' : '❌ Date invalide. Veuillez vérifier le jour et le mois.',
                    ephemeral: true
                });
            }

            const embed = styledEmbed(client, {
                title: isEn ? '🎂 Birthday Saved' : '🎂 Anniversaire Enregistré',
                description: isEn
                    ? `Your birthday has been set to **${formatDate(day, month, true)}**!`
                    : `Votre date d'anniversaire a été enregistrée au **${formatDate(day, month, false)}** !`,
                color: COLORS.SUCCESS
            });
            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        if (sub === 'remove') {
            const removed = birthdayManager.removeBirthday(guild.id, interaction.user.id);
            return interaction.reply({
                content: removed
                    ? (isEn ? '✅ Your birthday has been removed.' : '✅ Votre anniversaire a bien été supprimé.')
                    : (isEn ? 'ℹ️ You did not have a birthday registered.' : 'ℹ️ Vous n\'aviez aucun anniversaire enregistré.'),
                ephemeral: true
            });
        }

        if (sub === 'upcoming') {
            const list = birthdayManager.getUpcomingBirthdays(guild.id, 10);
            if (!list.length) {
                return interaction.reply({
                    content: isEn
                        ? '🎂 No birthdays registered yet. Use `/birthday set` to add yours!'
                        : '🎂 Aucun anniversaire enregistré pour le moment. Utilisez `/birthday set` pour ajouter le vôtre !',
                    ephemeral: true
                });
            }

            const lines = list.map((item, idx) => {
                const when = item.daysUntil === 0
                    ? (isEn ? '🎉 **TODAY!**' : '🎉 **AUJOURD\'HUI !**')
                    : (isEn ? `in **${item.daysUntil}d**` : `dans **${item.daysUntil}j**`);
                return `\`#${idx + 1}\` <@${item.userId}> — **${formatDate(item.day, item.month, isEn)}** (${when})`;
            });

            const embed = styledEmbed(client, {
                title: isEn ? `🎂 Upcoming Birthdays — ${guild.name}` : `🎂 Prochains Anniversaires — ${guild.name}`,
                description: `${DIVIDER}\n${lines.join('\n')}`,
                color: COLORS.GOLD
            });
            return interaction.reply({ embeds: [embed] });
        }

        if (sub === 'channel') {
            if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
                return interaction.reply({
                    content: isEn ? '❌ Administrator permission required.' : '❌ Permission Administrateur requise.',
                    ephemeral: true
                });
            }
            const channel = interaction.options.getChannel('salon');
            updateConfig(guild.id, 'birthdayChannel', channel.id);

            const embed = styledEmbed(client, {
                title: isEn ? '🎂 Birthday Channel Configured' : '🎂 Salon d\'Anniversaires Configuré',
                description: isEn
                    ? `Birthday celebrations will now be announced automatically in ${channel}.`
                    : `Les anniversaires seront désormais souhaités automatiquement dans ${channel}.`,
                color: COLORS.SUCCESS
            });
            return interaction.reply({ embeds: [embed], ephemeral: true });
        }
    }
};
