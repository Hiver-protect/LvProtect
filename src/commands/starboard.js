const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    ChannelType
} = require('discord.js');
const { getConfig, updateConfig } = require('../modules/guildConfig');
const { getLanguage } = require('../modules/i18n');
const { COLORS, statusBadge, styledEmbed } = require('../modules/uiTheme');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('starboard')
        .setDescription('Configurer le Starboard (Hall of Fame automatique des messages ⭐)')
        .setDescriptionLocalizations({
            'en-US': 'Configure automatic Starboard Hall of Fame for ⭐ starred messages',
            'en-GB': 'Configure automatic Starboard Hall of Fame for ⭐ starred messages'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)

        .addSubcommand(sub =>
            sub.setName('setup')
                .setDescription('Activer et configurer le salon Starboard et le nombre d\'étoiles requis')
                .setDescriptionLocalizations({
                    'en-US': 'Enable and configure the Starboard channel and required star count',
                    'en-GB': 'Enable and configure the Starboard channel and required star count'
                })
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon où afficher les meilleurs messages ⭐')
                        .setDescriptionLocalizations({ 'en-US': 'Channel to post starred messages in', 'en-GB': 'Channel to post starred messages in' })
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(true))
                .addIntegerOption(opt =>
                    opt.setName('seuil')
                        .setDescription('Nombre de ⭐ requis (défaut: 3)')
                        .setDescriptionLocalizations({ 'en-US': 'Minimum ⭐ count required (default: 3)', 'en-GB': 'Minimum ⭐ count required (default: 3)' })
                        .setMinValue(1)
                        .setMaxValue(50)
                        .setRequired(false)))

        .addSubcommand(sub =>
            sub.setName('disable')
                .setDescription('Désactiver le Starboard sur ce serveur')
                .setDescriptionLocalizations({
                    'en-US': 'Disable Starboard on this server',
                    'en-GB': 'Disable Starboard on this server'
                }))

        .addSubcommand(sub =>
            sub.setName('status')
                .setDescription('Afficher l\'état actuel du Starboard')
                .setDescriptionLocalizations({
                    'en-US': 'Display current Starboard configuration',
                    'en-GB': 'Display current Starboard configuration'
                })),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';
        const config = getConfig(guild.id) || {};

        if (sub === 'setup') {
            const channel = interaction.options.getChannel('salon');
            const threshold = interaction.options.getInteger('seuil') || 3;

            updateConfig(guild.id, 'starboardChannel', channel.id);
            updateConfig(guild.id, 'starboardThreshold', threshold);

            return interaction.reply({
                embeds: [
                    styledEmbed(client, {
                        color: COLORS.GOLD,
                        title: isEn ? '⭐ Starboard Activated!' : '⭐ Starboard Activé !',
                        description: isEn
                            ? `Messages receiving **${threshold}+ ⭐** reactions will automatically be featured in ${channel}!`
                            : `Les messages recevant **${threshold}+ ⭐** réactions seront automatiquement affichés dans ${channel} !`
                    })
                ],
                ephemeral: true
            });
        }

        if (sub === 'disable') {
            updateConfig(guild.id, 'starboardChannel', null);
            return interaction.reply({
                content: isEn ? '⚪ Starboard disabled.' : '⚪ Starboard désactivé.',
                ephemeral: true
            });
        }

        if (sub === 'status') {
            const active = Boolean(config.starboardChannel);
            return interaction.reply({
                embeds: [
                    styledEmbed(client, {
                        color: COLORS.GOLD,
                        title: isEn ? '⭐ Starboard Status' : '⭐ État du Starboard',
                        description:
                            `• **${isEn ? 'Status' : 'Statut'} :** ${statusBadge(active, isEn)}\n` +
                            `• **${isEn ? 'Channel' : 'Salon'} :** ${active ? `<#${config.starboardChannel}>` : (isEn ? '*None*' : '*Aucun*')}\n` +
                            `• **${isEn ? 'Threshold' : 'Seuil'} :** \`${config.starboardThreshold || 3} ⭐\``
                    })
                ],
                ephemeral: true
            });
        }
    }
};
