const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder,
    ChannelType
} = require('discord.js');
const { getLanguage } = require('../modules/i18n');
const { parseHexColor, isValidUrl } = require('../modules/ticketConfig');
const { COLORS } = require('../modules/uiTheme');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('embed')
        .setDescription('Créer et publier un embed Discord entièrement personnalisé')
        .setDescriptionLocalizations({
            'en-US': 'Create and publish a fully customized Discord embed',
            'en-GB': 'Create and publish a fully customized Discord embed'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
        .addStringOption(opt =>
            opt.setName('titre')
                .setDescription('Titre de l\'embed')
                .setDescriptionLocalizations({ 'en-US': 'Embed title', 'en-GB': 'Embed title' })
                .setMaxLength(256)
                .setRequired(true))
        .addStringOption(opt =>
            opt.setName('description')
                .setDescription('Texte principal (utilisez \\n pour saut de ligne)')
                .setDescriptionLocalizations({ 'en-US': 'Main text (use \\n for new lines)', 'en-GB': 'Main text (use \\n for new lines)' })
                .setMaxLength(3500)
                .setRequired(true))
        .addStringOption(opt =>
            opt.setName('couleur')
                .setDescription('Couleur hexadécimale (ex: #ED4245, #5865F2, #2ECC71)')
                .setDescriptionLocalizations({ 'en-US': 'Hex color (e.g. #ED4245, #5865F2, #2ECC71)', 'en-GB': 'Hex color (e.g. #ED4245, #5865F2, #2ECC71)' })
                .setMaxLength(10)
                .setRequired(false))
        .addChannelOption(opt =>
            opt.setName('salon')
                .setDescription('Salon cible (salon actuel par défaut)')
                .setDescriptionLocalizations({ 'en-US': 'Target channel (defaults to current)', 'en-GB': 'Target channel (defaults to current)' })
                .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                .setRequired(false))
        .addStringOption(opt =>
            opt.setName('image')
                .setDescription('URL d\'image bannière (https://...)')
                .setDescriptionLocalizations({ 'en-US': 'Banner image URL (https://...)', 'en-GB': 'Banner image URL (https://...)' })
                .setMaxLength(300)
                .setRequired(false))
        .addStringOption(opt =>
            opt.setName('miniature')
                .setDescription('URL d\'image miniature (https://...)')
                .setDescriptionLocalizations({ 'en-US': 'Thumbnail image URL (https://...)', 'en-GB': 'Thumbnail image URL (https://...)' })
                .setMaxLength(300)
                .setRequired(false))
        .addStringOption(opt =>
            opt.setName('footer')
                .setDescription('Texte du pied de page (footer)')
                .setDescriptionLocalizations({ 'en-US': 'Footer text', 'en-GB': 'Footer text' })
                .setMaxLength(120)
                .setRequired(false)),

    async execute(interaction, client) {
        const isEn = getLanguage(interaction.guild.id) === 'en';
        const title = interaction.options.getString('titre');
        const desc = interaction.options.getString('description').replace(/\\n/g, '\n');
        const color = parseHexColor(interaction.options.getString('couleur'), COLORS.ACCENT);
        const target = interaction.options.getChannel('salon') || interaction.channel;
        const image = interaction.options.getString('image');
        const thumb = interaction.options.getString('miniature');
        const footer = interaction.options.getString('footer');

        const embed = new EmbedBuilder()
            .setColor(color)
            .setTitle(title)
            .setDescription(desc)
            .setFooter({
                text: footer || `${interaction.guild.name} • ShieldGuard`,
                iconURL: interaction.guild.iconURL({ dynamic: true }) || client.user.displayAvatarURL()
            })
            .setTimestamp();

        if (image && isValidUrl(image)) embed.setImage(image);
        if (thumb && isValidUrl(thumb)) embed.setThumbnail(thumb);

        await target.send({ embeds: [embed] });
        return interaction.reply({
            content: isEn ? `✅ Custom embed published in ${target}!` : `✅ Embed personnalisé publié dans ${target} !`,
            ephemeral: true
        });
    }
};
