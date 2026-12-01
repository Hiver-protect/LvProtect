const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder,
    ChannelType,
    PermissionsBitField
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

        // 1. SETUP (Crée catégorie + interface texte permanente + hub vocal)
        .addSubcommand(sub =>
            sub.setName('setup')
                .setDescription('Créer automatiquement le Hub vocal, la catégorie et le salon d\'interface')
                .setDescriptionLocalizations({
                    'en-US': 'Auto-create the Voice Hub, category and permanent control interface',
                    'en-GB': 'Auto-create the Voice Hub, category and permanent control interface'
                })
                .addChannelOption(opt =>
                    opt.setName('categorie')
                        .setDescription('Catégorie où créer les salons privés (créée auto si vide)')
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

        // 2. SET (Lier un salon vocal existant comme Hub !)
        .addSubcommand(sub =>
            sub.setName('set')
                .setDescription('Définir un salon vocal existant comme générateur (Join-to-Create)')
                .setDescriptionLocalizations({
                    'en-US': 'Assign an existing voice channel as the Join-to-Create Hub',
                    'en-GB': 'Assign an existing voice channel as the Join-to-Create Hub'
                })
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon vocal existant qui créera les salons privés')
                        .setDescriptionLocalizations({
                            'en-US': 'Existing voice channel to use as Hub',
                            'en-GB': 'Existing voice channel to use as Hub'
                        })
                        .addChannelTypes(ChannelType.GuildVoice)
                        .setRequired(true))
                .addChannelOption(opt =>
                    opt.setName('categorie')
                        .setDescription('Catégorie de destination des salons créés (optionnel)')
                        .setDescriptionLocalizations({
                            'en-US': 'Destination category for created rooms (optional)',
                            'en-GB': 'Destination category for created rooms (optional)'
                        })
                        .addChannelTypes(ChannelType.GuildCategory)
                        .setRequired(false)))

        // 3. PANEL (Déployer le panneau de contrôle vocal permanent dans un salon texte)
        .addSubcommand(sub =>
            sub.setName('panel')
                .setDescription('Envoyer le panneau interactif de gestion vocale dans un salon texte')
                .setDescriptionLocalizations({
                    'en-US': 'Send the permanent interactive voice control panel in a text channel',
                    'en-GB': 'Send the permanent interactive voice control panel in a text channel'
                })
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon texte cible (salon actuel par défaut)')
                        .setDescriptionLocalizations({
                            'en-US': 'Target text channel (default: current)',
                            'en-GB': 'Target text channel (default: current)'
                        })
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(false)))

        // 4. DISABLE
        .addSubcommand(sub =>
            sub.setName('disable')
                .setDescription('Désactiver la création automatique de salons vocaux privés')
                .setDescriptionLocalizations({
                    'en-US': 'Disable automatic private voice channel creation',
                    'en-GB': 'Disable automatic private voice channel creation'
                }))

        // 5. STATUS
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

        // 1. SETUP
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

                // Salon d'interface texte permanent (en lecture seule pour les membres, boutons actifs)
                const interfaceChannel = await guild.channels.create({
                    name: isEn ? '🎛️・voice-interface' : '🎛️・interface-vocale',
                    type: ChannelType.GuildText,
                    parent: category.id,
                    permissionOverwrites: [
                        {
                            id: guild.roles.everyone.id,
                            allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.ReadMessageHistory],
                            deny: [PermissionsBitField.Flags.SendMessages]
                        },
                        {
                            id: client.user.id,
                            allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.EmbedLinks]
                        }
                    ],
                    reason: '[ShieldGuard TempVoice] Interface de contrôle permanente'
                });

                const panelPayload = tempVoice.buildVoiceControlPanel(null, isEn);
                await interfaceChannel.send(panelPayload);

                const hubName = interaction.options.getString('nom_hub') || (isEn ? '➕・Create Voice' : '➕・Créer un Vocal');
                const hubChannel = await guild.channels.create({
                    name: hubName,
                    type: ChannelType.GuildVoice,
                    parent: category.id,
                    reason: '[ShieldGuard TempVoice] Création salon Hub Join-to-Create'
                });

                updateConfig(guild.id, 'voiceCategory', category.id);
                updateConfig(guild.id, 'voiceHubChannel', hubChannel.id);
                updateConfig(guild.id, 'voiceInterfaceChannel', interfaceChannel.id);

                const embed = new EmbedBuilder()
                    .setColor(0x2ecc71)
                    .setTitle(isEn ? '🔊 Private Voice System Deployed!' : '🔊 Salons Vocaux Privés Automatiques Activés !')
                    .setDescription(
                        isEn
                            ? `Rejoin ${hubChannel} to immediately spawn your own private voice room and get moved into it!\nUse ${interfaceChannel} or the voice chat to control your room (Lock, Hide, Rename, Limit, Permit, Kick, Transfer, Claim).`
                            : `Rejoignez ${hubChannel} pour créer immédiatement votre salon vocal privé et y être déplacé automatiquement !\nUtilisez ${interfaceChannel} (ou le chat du vocal) pour gérer votre salon (Verrouiller, Cacher, Renommer, Limite, Autoriser, Expulser, Transférer, Claim).`
                    )
                    .addFields(
                        { name: isEn ? '📁 Category' : '📁 Catégorie', value: `**${category.name}**`, inline: true },
                        { name: isEn ? '➕ Hub Channel' : '➕ Salon Hub', value: `${hubChannel}`, inline: true },
                        { name: isEn ? '🎛️ Control Panel' : '🎛️ Interface', value: `${interfaceChannel}`, inline: true }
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

        // 2. SET (Lier un salon vocal existant)
        if (sub === 'set') {
            const hubChannel = interaction.options.getChannel('salon');
            const category = interaction.options.getChannel('categorie') || (hubChannel.parentId ? guild.channels.cache.get(hubChannel.parentId) : null);

            updateConfig(guild.id, 'voiceHubChannel', hubChannel.id);
            updateConfig(guild.id, 'voiceCategory', category ? category.id : null);

            return interaction.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(0x2ecc71)
                        .setTitle(isEn ? '✅ Voice Hub Configured!' : '✅ Salon Hub Vocal Configuré !')
                        .setDescription(
                            isEn
                                ? `${hubChannel} is now your active Join-to-Create Hub!\nEvery user joining it will get a private voice room created automatically and be moved into it.\n\n*Tip: Use \`/voice panel\` to deploy a permanent control panel in any text channel.*`
                                : `${hubChannel} est désormais votre salon Hub *Join-to-Create* actif !\nTout membre qui le rejoint aura son salon vocal privé créé et y sera déplacé instantanément.\n\n*Astuce : Utilisez \`/voice panel\` pour envoyer le panneau de contrôle permanent dans un salon texte.*`
                        )
                        .addFields(
                            { name: isEn ? '➕ Hub Channel' : '➕ Salon Hub', value: `${hubChannel}`, inline: true },
                            { name: isEn ? '📁 Category' : '📁 Catégorie', value: category ? `**${category.name}**` : (isEn ? '*Same as Hub*' : '*Même que le Hub*'), inline: true }
                        )
                        .setTimestamp()
                ],
                ephemeral: true
            });
        }

        // 3. PANEL
        if (sub === 'panel') {
            const targetChannel = interaction.options.getChannel('salon') || interaction.channel;
            const panelPayload = tempVoice.buildVoiceControlPanel(null, isEn);
            await targetChannel.send(panelPayload);
            updateConfig(guild.id, 'voiceInterfaceChannel', targetChannel.id);

            return interaction.reply({
                content: isEn
                    ? `🎛️ Permanent Voice Control Panel deployed in ${targetChannel}!`
                    : `🎛️ Panneau permanent de contrôle vocal envoyé dans ${targetChannel} !`,
                ephemeral: true
            });
        }

        // 4. DISABLE
        if (sub === 'disable') {
            updateConfig(guild.id, 'voiceHubChannel', null);
            updateConfig(guild.id, 'voiceCategory', null);
            updateConfig(guild.id, 'voiceInterfaceChannel', null);
            return interaction.reply({
                content: isEn
                    ? '🔇 Automatic Private Voice system has been disabled.'
                    : '🔇 Le système de salons vocaux privés automatiques a été désactivé.',
                ephemeral: true
            });
        }

        // 5. STATUS
        if (sub === 'status') {
            const activeRooms = tempVoice.getActiveRoomCount(guild.id);
            const hubDisplay = config.voiceHubChannel ? `<#${config.voiceHubChannel}>` : (isEn ? '🔴 Not configured' : '🔴 Non configuré');
            const catDisplay = config.voiceCategory ? `<#${config.voiceCategory}>` : (isEn ? '🔴 Not configured' : '🔴 Non configurée');
            const ifaceDisplay = config.voiceInterfaceChannel ? `<#${config.voiceInterfaceChannel}>` : (isEn ? '⚪ Optional (`/voice panel`)' : '⚪ Optionnel (`/voice panel`)');

            const embed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(isEn ? '🔊 Private Voice System Status' : '🔊 État des Salons Vocaux Privés')
                .addFields(
                    { name: isEn ? '➕ Hub Channel' : '➕ Salon Hub', value: hubDisplay, inline: true },
                    { name: isEn ? '📁 Category' : '📁 Catégorie', value: catDisplay, inline: true },
                    { name: isEn ? '🎛️ Interface Panel' : '🎛️ Salon Interface', value: ifaceDisplay, inline: true },
                    { name: isEn ? '🎙️ Active Temp Rooms' : '🎙️ Salons Actifs', value: `\`${activeRooms}\``, inline: true }
                )
                .setFooter({ text: 'ShieldGuard TempVoice Core' })
                .setTimestamp();

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }
    }
};
