const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder,
    ChannelType
} = require('discord.js');
const { getLanguage } = require('../modules/i18n');

const COLOR_PRESETS = {
    red: 0xED4245,
    green: 0x2ecc71,
    blue: 0x5865F2,
    gold: 0xf1c40f,
    purple: 0x9b59b6
};

module.exports = {
    data: new SlashCommandBuilder()
        .setName('announce')
        .setDescription('Publier des annonces officielles soignées (Embed personnalisé ou message direct)')
        .setDescriptionLocalizations({
            'en-US': 'Publish polished official announcements (Custom Embed or direct message)',
            'en-GB': 'Publish polished official announcements (Custom Embed or direct message)'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)

        // 1. EMBED
        .addSubcommand(sub =>
            sub.setName('embed')
                .setDescription('Envoyer une annonce officielle dans un bel Embed personnalisé')
                .setDescriptionLocalizations({
                    'en-US': 'Send an official announcement inside a custom styled Embed',
                    'en-GB': 'Send an official announcement inside a custom styled Embed'
                })
                .addStringOption(opt =>
                    opt.setName('titre')
                        .setDescription('Titre de l\'annonce')
                        .setDescriptionLocalizations({ 'en-US': 'Announcement title', 'en-GB': 'Announcement title' })
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('message')
                        .setDescription('Contenu de l\'annonce (utilisez \\n pour sauter une ligne)')
                        .setDescriptionLocalizations({ 'en-US': 'Announcement body (use \\n for line breaks)', 'en-GB': 'Announcement body (use \\n for line breaks)' })
                        .setRequired(true))
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon cible (salon actuel par défaut)')
                        .setDescriptionLocalizations({ 'en-US': 'Target channel (default: current)', 'en-GB': 'Target channel (default: current)' })
                        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('couleur')
                        .setDescription('Couleur de l\'Embed')
                        .setDescriptionLocalizations({ 'en-US': 'Embed accent color', 'en-GB': 'Embed accent color' })
                        .addChoices(
                            { name: '🔴 Rouge ShieldGuard (Défaut)', value: 'red' },
                            { name: '🟢 Vert Succès', value: 'green' },
                            { name: '🔵 Bleu Discord', value: 'blue' },
                            { name: '🟡 Or / Événement', value: 'gold' },
                            { name: '🟣 Violet Premium', value: 'purple' }
                        )
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('mention')
                        .setDescription('Mention à inclure avec l\'annonce')
                        .setDescriptionLocalizations({ 'en-US': 'Optional ping mention', 'en-GB': 'Optional ping mention' })
                        .addChoices(
                            { name: 'Aucune / None', value: 'none' },
                            { name: '@here', value: 'here' },
                            { name: '@everyone', value: 'everyone' }
                        )
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('image')
                        .setDescription('URL d\'une bannière / image à afficher (optionnel)')
                        .setDescriptionLocalizations({ 'en-US': 'Optional banner image URL', 'en-GB': 'Optional banner image URL' })
                        .setRequired(false)))

        // 2. SAY
        .addSubcommand(sub =>
            sub.setName('say')
                .setDescription('Envoyer un message texte propre via le bot dans un salon')
                .setDescriptionLocalizations({
                    'en-US': 'Send a clean plain-text message via the bot',
                    'en-GB': 'Send a clean plain-text message via the bot'
                })
                .addStringOption(opt =>
                    opt.setName('message')
                        .setDescription('Message à envoyer')
                        .setDescriptionLocalizations({ 'en-US': 'Message to send', 'en-GB': 'Message to send' })
                        .setRequired(true))
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon cible (salon actuel par défaut)')
                        .setDescriptionLocalizations({ 'en-US': 'Target channel (default: current)', 'en-GB': 'Target channel (default: current)' })
                        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                        .setRequired(false))),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';

        if (sub === 'embed') {
            const title = interaction.options.getString('titre').trim();
            const body = interaction.options.getString('message').replace(/\\n/g, '\n');
            const channel = interaction.options.getChannel('salon') || interaction.channel;
            const colorKey = interaction.options.getString('couleur') || 'red';
            const mention = interaction.options.getString('mention') || 'none';
            const imageUrl = interaction.options.getString('image')?.trim();

            const embed = new EmbedBuilder()
                .setColor(COLOR_PRESETS[colorKey] || 0xED4245)
                .setTitle(`📣 ${title}`)
                .setDescription(body.slice(0, 4000))
                .setThumbnail(guild.iconURL({ dynamic: true }))
                .setFooter({
                    text: `${guild.name} • ${isEn ? 'Published by' : 'Publié par'} ${interaction.user.tag}`,
                    iconURL: interaction.user.displayAvatarURL({ dynamic: true })
                })
                .setTimestamp();

            if (imageUrl && /^https?:\/\//i.test(imageUrl)) {
                embed.setImage(imageUrl);
            }

            const canPingEveryone = interaction.member.permissions.has(PermissionFlagsBits.MentionEveryone);
            let content = undefined;
            let allowedMentions = { parse: [] };

            if (mention === 'everyone' && canPingEveryone) {
                content = '@everyone';
                allowedMentions = { parse: ['everyone'] };
            } else if (mention === 'here' && canPingEveryone) {
                content = '@here';
                allowedMentions = { parse: ['everyone'] };
            }

            await channel.send({ content, embeds: [embed], allowedMentions });
            return interaction.reply({
                content: isEn ? `✅ Announcement published in ${channel}!` : `✅ Annonce publiée dans ${channel} !`,
                ephemeral: true
            });
        }

        if (sub === 'say') {
            const msg = interaction.options.getString('message').replace(/\\n/g, '\n').slice(0, 1950);
            const channel = interaction.options.getChannel('salon') || interaction.channel;

            await channel.send({ content: msg, allowedMentions: { parse: [] } });
            return interaction.reply({
                content: isEn ? `✅ Message sent to ${channel}!` : `✅ Message envoyé dans ${channel} !`,
                ephemeral: true
            });
        }
    }
};
