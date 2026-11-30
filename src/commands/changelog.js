const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const changelog = require('../modules/changelog');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('changelog')
        .setDescription('Afficher ou diffuser les dernières nouveautés du bot')
        .addSubcommand(sub =>
            sub.setName('afficher')
                .setDescription('Afficher le journal des modifications en français et anglais'))
        .addSubcommand(sub =>
            sub.setName('publier')
                .setDescription('Diffuser le changelog en direct dans le salon officiel')),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();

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
                    content: "❌ Tu dois être administrateur pour diffuser le changelog officiel.",
                    ephemeral: true
                });
            }

            await interaction.deferReply({ ephemeral: true });
            const res = await changelog.postChangelogToChannel(client, true);

            if (res.sent) {
                return interaction.editReply({
                    content: `✅ **Changelog diffusé avec succès !**\n• Salon : <#${changelog.CHANGELOG_CHANNEL_ID}>\n• Version : \`${res.commit}\``
                });
            } else {
                return interaction.editReply({
                    content: `❌ Échec de la diffusion : \`${res.reason || res.error}\`\nVérifiez que le bot a accès au salon <#${changelog.CHANGELOG_CHANNEL_ID}>.`
                });
            }
        }
    }
};
