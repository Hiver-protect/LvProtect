const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder,
    ChannelType
} = require('discord.js');
const { getConfig, updateConfig } = require('../modules/guildConfig');
const { getLanguage } = require('../modules/i18n');
const tempVoice = require('../modules/tempVoice');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('voice')
        .setDescription('Configuration des salons vocaux privés automatiques (Join-to-Create)')
        .setDescriptionLocalizations({
            'en-US': 'Configure automatic private voice rooms (Join-to-Create)',
            'en-GB': 'Configure automatic private voice rooms (Join-to-Create)'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)

        // 1. SETUP
        .addSubcommand(sub =>
            sub.setName('setup')
                .setDescription('Créer et activer automatiquement le salon vocal Hub (Join-to-Create)')
                .setDescriptionLocalizations({
                    'en-US': 'Automatically create and enable the Join-to-Create voice hub',
                    'en-GB': 'Automatically create and enable the Join-to-Create voice hub'
                })
                .addChannelOption(opt =>
                    opt.setName('categorie')
                        .setDescription('Catégorie où créer les salons vocaux privés (créée automatiquement si vide)')
                        .setDescriptionLocalizations({
                            'en-US': 'Category for private voice rooms (auto-created if omitted)',
                            'en-GB': 'Category for private voice rooms (auto-created if omitted)'
                        })
                        .addChannelTypes(ChannelType.GuildCategory)
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('nom_hub')
                        .setDescription('Nom du salon vocal générateur (ex: ➕・Créer un Vocal)')
                        .setDescriptionLocalizations({
                            'en-US': 'Name of the Join-to-Create hub voice channel',
                            'en-GB': 'Name of the Join-to-Create hub voice channel'
                        })
                        .setRequired(false)))

        // 2. DISABLE
        .addSubcommand(sub =>
            sub.setName('disable')
                .setDescription('Désactiver la création automatique de salons vocaux privés')
                .setDescriptionLocalizations({
                    'en-US': 'Disable automatic private voice channel creation',
                    'en-GB': 'Disable automatic private voice channel creation'
                }))

        // 3. STATUS
        .addSubcommand(sub =>
            sub.setName('status')
                .setDescription('Afficher la configuration et les salons vocaux privés actifs')
                .setDescriptionLocalizations({
                    'en-US': 'Display TempVoice configuration and active private rooms',
                    'en-GB': 'Display TempVoice configuration and active private rooms'
                })),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';
        const config = getConfig(guild.id) || {};

        if (sub === 'setup') {
            await interaction.deferReply({ ephemeral: true });

            try {
                let category = interaction.options.getChannel('categorie');
                if (!category) {
                    category = await guild.channels.create({
                        name: isEn ? '🔊・PRIVATE VOICE' : '🔊・VOCAUX PRIVÉS',
                        type: ChannelType.GuildCategory,
                        reason: '[ShieldGuard TempVoice] Auto-setup catégorie vocale'
                    });
                }

                const hubName = interaction.options.getString('nom_hub') || (isEn ? '➕・Create Voice' : '➕・Créer un Vocal');
                const hubChannel = await guild.channels.create({
                    name: hubName,
                    type: ChannelType.GuildVoice,
                    parent: category.id,
                    reason: '[ShieldGuard TempVoice] Création salon Hub Join-to-Create'
                });

                updateConfig(guild.id, 'voiceCategory', category.id);
                updateConfig(guild.id, 'voiceHubChannel', hubChannel.id);

                const embed = new EmbedBuilder()
                    .setColor(0x2ecc71)
                    .setTitle(isEn ? '🔊 Private Voice System Deployed!' : '🔊 Salons Vocaux Privés Automatiques Activés !')
                    .setDescription(
                        isEn
                            ? `Members who join ${hubChannel} will automatically get their own private voice room with a full control panel (Lock, Hide, Rename, Limit, Permit, Kick, Claim)!\n\nEmpty rooms are deleted automatically.`
                            : `Chaque membre rejoignant ${hubChannel} obtiendra automatiquement son propre salon vocal privé équipé d'un panneau de contrôle interactif (Verrouiller, Cacher, Renommer, Limite, Autoriser, Expulser, Claim) !\n\nLes salons vides sont supprimés automatiquement.`
                    )
                    .addFields(
                        { name: isEn ? '📁 Category' : '📁 Catégorie', value: `**${category.name}**`, inline: true },
                        { name: isEn ? '➕ Hub Channel' : '➕ Salon Hub', value: `${hubChannel}`, inline: true }
                    )
                    .setFooter({ text: 'ShieldGuard TempVoice Core', iconURL: client.user.displayAvatarURL() })
                    .setTimestamp();

                return interaction.editReply({ embeds: [embed] });
            } catch (err) {
                return interaction.editReply({
                    content: isEn
                        ? `❌ Setup failed: ${err.message}. Check that I have \`Manage Channels\` & \`Move Members\` permissions.`
                        : `❌ Échec de la configuration : ${err.message}. Vérifiez mes permissions \`Gérer les salons\` et \`Déplacer les membres\`.`
                });
            }
        }

        if (sub === 'disable') {
            updateConfig(guild.id, 'voiceHubChannel', null);
            updateConfig(guild.id, 'voiceCategory', null);
            return interaction.reply({
                content: isEn
                    ? '🔇 Automatic Private Voice system has been disabled.'
                    : '🔇 Le système de salons vocaux privés automatiques a été désactivé.',
                ephemeral: true
            });
        }

        if (sub === 'status') {
            const activeRooms = tempVoice.getActiveRoomCount(guild.id);
            const hubDisplay = config.voiceHubChannel ? `<#${config.voiceHubChannel}>` : (isEn ? '🔴 Not configured' : '🔴 Non configuré');
            const catDisplay = config.voiceCategory ? `<#${config.voiceCategory}>` : (isEn ? '🔴 Not configured' : '🔴 Non configurée');

            const embed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(isEn ? '🔊 Private Voice System Status' : '🔊 État des Salons Vocaux Privés')
                .addFields(
                    { name: isEn ? '➕ Hub Channel' : '➕ Salon Hub', value: hubDisplay, inline: true },
                    { name: isEn ? '📁 Category' : '📁 Catégorie', value: catDisplay, inline: true },
                    { name: isEn ? '🎙️ Active Temp Rooms' : '🎙️ Salons Actifs', value: `\`${activeRooms}\``, inline: true }
                )
                .setFooter({ text: 'ShieldGuard TempVoice Core' })
                .setTimestamp();

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }
    }
};
