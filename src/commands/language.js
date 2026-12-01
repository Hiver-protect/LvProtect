const { 
    SlashCommandBuilder, 
    PermissionFlagsBits, 
    EmbedBuilder, 
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle 
} = require('discord.js');

const { getLanguage, setLanguage, t } = require('../modules/i18n');

function buildLanguageEmbed(guild) {
    const lang = getLanguage(guild.id);
    const isFr = lang === 'fr';

    const embed = new EmbedBuilder()
        .setColor(0xED4245)
        .setTitle(isFr ? "🌐 Configuration de la Langue • Language Settings" : "🌐 Language Settings • Configuration de la Langue")
        .setDescription(
            isFr 
                ? `**ShieldGuard prend en charge le Français et l'Anglais.**\n` +
                  `Tout changement s'applique immédiatement à l'ensemble des modules du serveur (panel \`/setting\`, alertes anti-raid, tickets et modération).\n\n` +
                  `• **Langue actuelle :** 🇫🇷 \`Français\`\n\n` +
                  `*Cliquez sur un bouton ci-dessous pour changer la langue.*`
                : `**ShieldGuard supports English and French.**\n` +
                  `Any modification applies instantly to all modules across this server (\`/setting\` panel, anti-raid alerts, tickets, and moderation).\n\n` +
                  `• **Current Language :** 🇬🇧 \`English\`\n\n` +
                  `*Click a button below to switch the language.*`
        )
        .setFooter({ text: "ShieldGuard Internationalization Core • i18n" })
        .setTimestamp();

    return embed;
}

function buildLanguageButtons(guild) {
    const lang = getLanguage(guild.id);

    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('btn_lang_fr')
            .setLabel('Français (FR)')
            .setEmoji('🇫🇷')
            .setStyle(lang === 'fr' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId('btn_lang_en')
            .setLabel('English (EN)')
            .setEmoji('🇬🇧')
            .setStyle(lang === 'en' ? ButtonStyle.Primary : ButtonStyle.Secondary)
    );
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('language')
        .setDescription('Définir ou afficher la langue de ShieldGuard sur ce serveur')
        .setDescriptionLocalizations({
            'en-US': 'Set or display ShieldGuard language on this server',
            'en-GB': 'Set or display ShieldGuard language on this server'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)

        // 1. SET
        .addSubcommand(sub =>
            sub.setName('set')
                .setDescription('Définir la langue principale du serveur')
                .setDescriptionLocalizations({
                    'en-US': 'Set server primary language',
                    'en-GB': 'Set server primary language'
                })
                .addStringOption(opt =>
                    opt.setName('choix')
                        .setDescription('Choisissez la langue souhaitée')
                        .setDescriptionLocalizations({
                            'en-US': 'Choose desired language',
                            'en-GB': 'Choose desired language'
                        })
                        .setRequired(true)
                        .addChoices(
                            { name: '🇫🇷 Français', value: 'fr' },
                            { name: '🇬🇧 English', value: 'en' }
                        )))

        // 2. CURRENT
        .addSubcommand(sub =>
            sub.setName('current')
                .setDescription('Afficher la langue actuellement active sur le serveur')
                .setDescriptionLocalizations({
                    'en-US': 'Display currently active server language',
                    'en-GB': 'Display currently active server language'
                })),

    async execute(interaction, client) {
        const guild = interaction.guild;
        const sub = interaction.options.getSubcommand(false);

        // --- SUBCOMMAND: SET ---
        if (sub === 'set') {
            const chosen = interaction.options.getString('choix');
            setLanguage(guild.id, chosen);

            const isFr = chosen === 'fr';
            return interaction.reply({
                content: isFr 
                    ? "✅ **Langue définie sur Français !** Tous les menus et systèmes s'affichent désormais en français."
                    : "✅ **Language set to English!** All panels, alerts, and commands will now display in English.",
                ephemeral: true
            });
        }

        // --- SUBCOMMAND: CURRENT ou SANS SOUS-COMMANDE -> PANEL INTERACTIF ---
        const embed = buildLanguageEmbed(guild);
        const row = buildLanguageButtons(guild);

        const reply = await interaction.reply({
            embeds: [embed],
            components: [row],
            ephemeral: true
        });

        const collector = reply.createMessageComponentCollector({
            time: 10 * 60 * 1000
        });

        collector.on('collect', async (i) => {
            if (i.user.id !== interaction.user.id) {
                return i.reply({ content: "❌ Seul l'administrateur peut modifier la langue.", ephemeral: true }).catch(() => {});
            }

            if (i.customId === 'btn_lang_fr') {
                setLanguage(guild.id, 'fr');
            } else if (i.customId === 'btn_lang_en') {
                setLanguage(guild.id, 'en');
            }

            const updatedEmbed = buildLanguageEmbed(guild);
            const updatedRow = buildLanguageButtons(guild);

            await i.update({
                embeds: [updatedEmbed],
                components: [updatedRow]
            }).catch(() => {});
        });
    },

    buildLanguageEmbed,
    buildLanguageButtons
};
