const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder
} = require('discord.js');
const serverStats = require('../modules/serverStats');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('stats')
        .setDescription('Compteurs de statistiques serveur en direct (Membres, Humains, Boosts)')
        .setDescriptionLocalizations({
            'en-US': 'Live server statistics voice counters (Members, Humans, Boosts)',
            'en-GB': 'Live server statistics voice counters (Members, Humans, Boosts)'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)

        .addSubcommand(sub =>
            sub.setName('setup')
                .setDescription('Créer automatiquement la catégorie 📊 Statistiques avec les 3 compteurs en direct')
                .setDescriptionLocalizations({
                    'en-US': 'Automatically create the 📊 Server Stats category with 3 live counters',
                    'en-GB': 'Automatically create the 📊 Server Stats category with 3 live counters'
                }))

        .addSubcommand(sub =>
            sub.setName('refresh')
                .setDescription('Forcer l\'actualisation immédiate des compteurs du serveur')
                .setDescriptionLocalizations({
                    'en-US': 'Force an immediate refresh of the server counters',
                    'en-GB': 'Force an immediate refresh of the server counters'
                }))

        .addSubcommand(sub =>
            sub.setName('disable')
                .setDescription('Supprimer les salons compteurs et désactiver l\'actualisation automatique')
                .setDescriptionLocalizations({
                    'en-US': 'Remove stat counter channels and disable auto-refresh',
                    'en-GB': 'Remove stat counter channels and disable auto-refresh'
                })),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';

        if (sub === 'setup') {
            await interaction.deferReply({ ephemeral: true });
            try {
                await serverStats.setupStats(guild, client);
                return interaction.editReply({
                    embeds: [
                        new EmbedBuilder()
                            .setColor(0x2ecc71)
                            .setTitle(isEn ? '📊 Live Server Stats Deployed!' : '📊 Compteurs Statistiques Déployés !')
                            .setDescription(
                                isEn
                                    ? '3 locked voice counters (**Members**, **Humans**, **Boosts**) have been created at the top of your server.\nThey automatically update every 10 minutes.'
                                    : '3 salons compteurs verrouillés (**Membres**, **Humains**, **Boosts**) ont été créés en haut du serveur.\nIls s\'actualisent automatiquement toutes les 10 minutes.'
                            )
                            .setTimestamp()
                    ]
                });
            } catch (err) {
                return interaction.editReply({
                    content: isEn ? `❌ Setup failed: ${err.message}` : `❌ Échec de la création : ${err.message}`
                });
            }
        }

        if (sub === 'refresh') {
            await interaction.deferReply({ ephemeral: true });
            const ok = await serverStats.updateGuildStats(guild);
            return interaction.editReply({
                content: ok
                    ? (isEn ? '✅ Server stat counters refreshed!' : '✅ Compteurs du serveur actualisés !')
                    : (isEn ? '⚠️ Server stats are not set up yet (`/stats setup`).' : '⚠️ Les compteurs ne sont pas encore configurés (`/stats setup`).')
            });
        }

        if (sub === 'disable') {
            await interaction.deferReply({ ephemeral: true });
            const ok = await serverStats.disableStats(guild);
            return interaction.editReply({
                content: ok
                    ? (isEn ? '🗑️ Server stat counters removed and disabled.' : '🗑️ Compteurs statistiques supprimés et désactivés.')
                    : (isEn ? '⚠️ No server stats counters were active.' : '⚠️ Aucun compteur statistique n\'était actif.')
            });
        }
    }
};
