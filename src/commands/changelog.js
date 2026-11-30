const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const changelog = require('../modules/changelog');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('changelog')
        .setDescription('Consulter ou diffuser le journal officiel des mises à jour')
        .setDescriptionLocalizations({
            'en-US': 'View or broadcast official bot changelog updates',
            'en-GB': 'View or broadcast official bot changelog updates'
        })
        .addSubcommand(sub =>
            sub.setName('afficher')
                .setDescription('Afficher le journal des dernières nouveautés déployées')
                .setDescriptionLocalizations({
                    'en-US': 'Display the latest deployed updates and release notes',
                    'en-GB': 'Display the latest deployed updates and release notes'
                }))
        .addSubcommand(sub =>
            sub.setName('publier')
                .setDescription('Diffuser le changelog officiel dans le salon de veille')
                .setDescriptionLocalizations({
                    'en-US': 'Broadcast official changelog to dedicated updates channel',
                    'en-GB': 'Broadcast official changelog to dedicated updates channel'
                })),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = (getLanguage(guild?.id) === 'en');

        if (sub === 'afficher') {
            const commitInfo = await changelog.getLatestCommitDetails();
            const embed = changelog.buildChangelogEmbed(commitInfo, client);
            const buttons = changelog.getChangelogButtons();

            return interaction.reply({
                embeds: [embed],
                components: [buttons],
                ephemeral: true
            });
        }

        if (sub === 'publier') {
            if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
                return interaction.reply({
                    content: isEn 
                        ? "❌ You must be a server Administrator to broadcast the official changelog." 
                        : "❌ Tu dois être administrateur pour diffuser le changelog officiel.",
                    ephemeral: true
                });
            }

            await interaction.deferReply({ ephemeral: true });
            const res = await changelog.postChangelogToChannel(client, true);

            if (res.sent) {
                return interaction.editReply({
                    content: isEn
                        ? `✅ **Changelog successfully broadcasted!**\n• Channel: <#${changelog.CHANGELOG_CHANNEL_ID}>\n• Release: \`${res.commit}\``
                        : `✅ **Changelog diffusé avec succès !**\n• Salon : <#${changelog.CHANGELOG_CHANNEL_ID}>\n• Version : \`${res.commit}\``
                });
            } else {
                return interaction.editReply({
                    content: isEn
                        ? `❌ Broadcast failed: \`${res.reason || res.error}\`\nEnsure the bot has permission to write in <#${changelog.CHANGELOG_CHANNEL_ID}>.`
                        : `❌ Échec de la diffusion : \`${res.reason || res.error}\`\nVérifiez que le bot a accès au salon <#${changelog.CHANGELOG_CHANNEL_ID}>.`
                });
            }
        }
    }
};
