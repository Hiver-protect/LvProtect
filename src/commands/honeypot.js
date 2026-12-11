const { 
    SlashCommandBuilder, 
    PermissionFlagsBits, 
    EmbedBuilder, 
    ChannelType,
    PermissionsBitField,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SeparatorSpacingSize,
    MessageFlags
} = require('discord.js');
const { getConfig, updateConfig } = require('../modules/guildConfig');
const { sendSecurityLog } = require('../modules/antiraid');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('honeypot')
        .setDescription('Configuration du salon piège anti-selfbots et raiders (Pot de Miel)')
        .setDescriptionLocalizations({
            'en-US': 'Configure honeypot trap channel against selfbots and raiders',
            'en-GB': 'Configure honeypot trap channel against selfbots and raiders'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)

        // 1. SET
        .addSubcommand(sub =>
            sub.setName('set')
                .setDescription('Définir un salon textuel comme pot de miel')
                .setDescriptionLocalizations({
                    'en-US': 'Assign an existing channel as a honeypot trap',
                    'en-GB': 'Assign an existing channel as a honeypot trap'
                })
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon textuel à utiliser comme piège')
                        .setDescriptionLocalizations({
                            'en-US': 'Text channel to use as a honeypot trap',
                            'en-GB': 'Text channel to use as a honeypot trap'
                        })
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('action')
                        .setDescription('Sanction immédiate lorsqu\'un intrus écrit dans le salon')
                        .setDescriptionLocalizations({
                            'en-US': 'Immediate sanction when an unauthorized message is posted',
                            'en-GB': 'Immediate sanction when an unauthorized message is posted'
                        })
                        .setRequired(false)
                        .addChoices(
                            { name: '🔨 Bannissement définitif (Recommandé)', value: 'ban' },
                            { name: '👢 Expulsion immédiate (Kick)', value: 'kick' },
                            { name: '⏳ Sourdine 7 jours (Timeout)', value: 'timeout' }
                        )))

        // 2. AUTO-SETUP
        .addSubcommand(sub =>
            sub.setName('auto-setup')
                .setDescription('Créer et configurer automatiquement un salon piège optimisé')
                .setDescriptionLocalizations({
                    'en-US': 'Automatically create and configure an optimized trap channel',
                    'en-GB': 'Automatically create and configure an optimized trap channel'
                }))

        // 3. DISABLE
        .addSubcommand(sub =>
            sub.setName('disable')
                .setDescription('Désactiver la surveillance du pot de miel')
                .setDescriptionLocalizations({
                    'en-US': 'Disable honeypot surveillance',
                    'en-GB': 'Disable honeypot surveillance'
                }))

        // 4. STATUS
        .addSubcommand(sub =>
            sub.setName('status')
                .setDescription('Afficher la configuration actuelle du pot de miel')
                .setDescriptionLocalizations({
                    'en-US': 'Display current honeypot status and configuration',
                    'en-GB': 'Display current honeypot status and configuration'
                })),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = (getLanguage(guild.id) === 'en');
        const config = getConfig(guild.id) || {};

        // ==========================================
        // 1. SET
        // ==========================================
        if (sub === 'set') {
            const channel = interaction.options.getChannel('salon');
            const action = interaction.options.getString('action') || 'ban';

            updateConfig(guild.id, 'honeypotChannel', channel.id);
            updateConfig(guild.id, 'honeypotAction', action);

            const actionLabels = {
                ban: isEn ? '🔨 Permanent Ban' : '🔨 Bannissement Définitif',
                kick: isEn ? '👢 Immediate Kick' : '👢 Expulsion Immédiate',
                timeout: isEn ? '⏳ 7 Days Timeout' : '⏳ Sourdine 7 Jours'
            };

            const embed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(isEn ? '🍯 Honeypot Activated Successfully!' : '🍯 Pot de Miel Configuré avec Succès !')
                .setDescription(
                    isEn
                        ? `Channel ${channel} is now active as a **Honeypot Trap Channel**.\n\n` +
                          `Any non-staff member who sends a message in this channel will be neutralized immediately.`
                        : `Le salon ${channel} est désormais sous surveillance active en tant que **Pot de Miel**.\n\n` +
                          `Tout utilisateur non-staff qui écrira un message dans ce salon sera sanctionné sur-le-champ.`
                )
                .addFields(
                    { name: isEn ? '📍 Trap Channel' : '📍 Salon Piège', value: `${channel} (\`${channel.id}\`)`, inline: true },
                    { name: isEn ? '⚖️ Sanction' : '⚖️ Sanction Automatique', value: `\`${actionLabels[action]}\``, inline: true },
                    { name: isEn ? '🛡️ Defense Mode' : '🛡️ Mode de Détection', value: isEn ? 'Real-time 24/7 (Instant Delete + Staff Alert)' : 'Temps réel 24/7 (Suppression + Alerte Staff)', inline: false }
                )
                .setFooter({ text: 'ShieldGuard Security Engine', iconURL: client.user.displayAvatarURL() })
                .setTimestamp();

            await interaction.reply({ embeds: [embed] });

            return sendSecurityLog(guild, new EmbedBuilder()
                .setColor(0x3498db)
                .setTitle(isEn ? '🍯 Configuration: Honeypot Updated' : '🍯 Configuration : Pot de Miel Mis à Jour')
                .setDescription(isEn ? `Configured by ${interaction.user.tag}` : `Configuré par ${interaction.user.tag}`)
                .addFields(
                    { name: isEn ? 'Channel' : 'Salon', value: `${channel}`, inline: true },
                    { name: isEn ? 'Action' : 'Action', value: action, inline: true }
                )
                .setTimestamp(), client);
        }

        // ==========================================
        // 2. AUTO-SETUP
        // ==========================================
        if (sub === 'auto-setup') {
            await interaction.deferReply();

            try {
                const chanName = isEn ? '🍯・do-not-type' : '🍯・ne-pas-écrire';
                const chanTopic = isEn
                    ? '⚠️ ShieldGuard Honeypot Security Channel. DO NOT TYPE HERE under penalty of instant permanent ban.'
                    : '⚠️ Salon de surveillance ShieldGuard Honeypot. NE POSTEZ RIEN ICI sous peine de ban automatique instantané.';

                const trapChannel = await guild.channels.create({
                    name: chanName,
                    type: ChannelType.GuildText,
                    topic: chanTopic,
                    permissionOverwrites: [
                        {
                            id: guild.roles.everyone.id,
                            allow: [
                                PermissionsBitField.Flags.ViewChannel,
                                PermissionsBitField.Flags.ReadMessageHistory,
                                PermissionsBitField.Flags.SendMessages
                            ]
                        },
                        {
                            id: client.user.id,
                            allow: [
                                PermissionsBitField.Flags.ViewChannel,
                                PermissionsBitField.Flags.SendMessages,
                                PermissionsBitField.Flags.ManageMessages,
                                PermissionsBitField.Flags.ManageChannels
                            ]
                        }
                    ]
                });

                const trapContainer = new ContainerBuilder()
                    .setAccentColor(0xEF4444)
                    .addTextDisplayComponents(
                        new TextDisplayBuilder().setContent(
                            isEn
                                ? '### 🍯 SECURITY HONEYPOT • ANTI-RAID TRAP\n-# ShieldGuard v10.0 • Automated Defense'
                                : '### 🍯 PIÈGE DE SÉCURITÉ • ANTI-RAID\n-# ShieldGuard v10.0 • Défense Automatisée'
                        )
                    )
                    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
                    .addTextDisplayComponents(
                        new TextDisplayBuilder().setContent(
                            isEn
                                ? '⛔ **WARNING:** This channel is an automated trap for selfbots, spam bots, and raiders.\n\n**ANY MESSAGE POSTED HERE RESULTS IN AN INSTANT PERMANENT BAN.**\n-# If you are a legitimate member, do not send anything here.'
                                : '⛔ **ATTENTION :** Ce salon est un piège automatisé contre les selfbots, bots de spam et raideurs.\n\n**TOUT MESSAGE ENVOYÉ ICI ENTRAÎNE UN BANNISSEMENT DÉFINITIF IMMÉDIAT.**\n-# Si vous êtes un membre légitime, n\'écrivez rien dans ce salon.'
                        )
                    );
                await trapChannel.send({ components: [trapContainer], flags: MessageFlags.IsComponentsV2 });

                updateConfig(guild.id, 'honeypotChannel', trapChannel.id);
                updateConfig(guild.id, 'honeypotAction', 'ban');

                const successEmbed = new EmbedBuilder()
                    .setColor(0x2ecc71)
                    .setTitle(isEn ? '🚀 Honeypot Automatically Created & Deployed!' : '🚀 Pot de Miel Déployé & Configuré Automatiquement !')
                    .setDescription(
                        isEn
                            ? `Trap channel ${trapChannel} has been deployed with optimal permissions.\n\n` +
                              `• **Channel :** ${trapChannel}\n` +
                              `• **Configured action :** \`🔨 Permanent Ban\`\n` +
                              `• **Response time :** Instant upon first message sent`
                            : `Le salon piège ${trapChannel} a été créé avec succès avec les permissions optimales.\n\n` +
                              `• **Salon :** ${trapChannel}\n` +
                              `• **Action configurée :** \`🔨 Bannissement définitif\`\n` +
                              `• **Détection :** Immédiate au 1er message envoyé`
                    )
                    .setFooter({ text: 'ShieldGuard Honeypot Core' })
                    .setTimestamp();

                return interaction.editReply({ embeds: [successEmbed] });
            } catch (err) {
                return interaction.editReply({
                    content: isEn 
                        ? `❌ Failed to create honeypot channel: ${err.message}. Ensure I have the \`Manage Channels\` permission.` 
                        : `❌ Impossible de créer le salon piège : ${err.message}. Vérifiez que j'ai la permission \`Gérer les salons\`.`
                });
            }
        }

        // ==========================================
        // 3. DISABLE
        // ==========================================
        if (sub === 'disable') {
            updateConfig(guild.id, 'honeypotChannel', null);

            return interaction.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(0xe67e22)
                        .setTitle(isEn ? '🍯 Honeypot Disabled' : '🍯 Pot de Miel Désactivé')
                        .setDescription(isEn 
                            ? 'Trap channel surveillance has been disabled successfully.' 
                            : 'La surveillance du salon piège a été désactivée avec succès.')
                        .setTimestamp()
                ]
            });
        }

        // ==========================================
        // 4. STATUS
        // ==========================================
        if (sub === 'status') {
            const hChan = config.honeypotChannel ? `<#${config.honeypotChannel}>` : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
            const hAction = config.honeypotAction || 'ban';
            const actionLabels = {
                ban: isEn ? '🔨 Permanent Ban' : '🔨 Bannissement Définitif',
                kick: isEn ? '👢 Immediate Kick' : '👢 Expulsion Immédiate',
                timeout: isEn ? '⏳ 7 Days Timeout' : '⏳ Sourdine 7 Jours'
            };

            const statusEmbed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(isEn ? '🍯 Honeypot System Status' : '🍯 État du Système Pot de Miel (Honeypot)')
                .setDescription(
                    isEn
                        ? 'The honeypot captures selfbots, spambots and blind raiders that spam every channel on the server.'
                        : 'Le pot de miel permet de capturer les selfbots, scripts de spam et raiders qui écrivent à l\'aveugle dans tous les salons du serveur.'
                )
                .addFields(
                    { name: isEn ? '📍 Active Trap Channel' : '📍 Salon Piège Actif', value: hChan, inline: true },
                    { name: isEn ? '⚖️ Configured Action' : '⚖️ Sanction Configurée', value: `\`${actionLabels[hAction] || hAction}\``, inline: true },
                    { name: isEn ? '⚡ Status' : '⚡ Statut', value: config.honeypotChannel ? (isEn ? '🟢 Armed & Watching' : '🟢 En Veille Active') : (isEn ? '🔴 Inactive' : '🔴 Inactif'), inline: true },
                    { 
                        name: isEn ? '💡 How does it work?' : '💡 Comment ça marche ?', 
                        value: isEn 
                            ? 'Regular users avoid typing in the trap channel, while automated raiders spray scam links into every channel and get permanently banned within milliseconds.' 
                            : 'Les membres normaux ignorent le salon piège, tandis que les bots automatisés de raid postent des liens de phishing dedans et se font bannir en une fraction de seconde.', 
                        inline: false 
                    }
                )
                .setFooter({ text: 'ShieldGuard Core Security', iconURL: client.user.displayAvatarURL() })
                .setTimestamp();

            return interaction.reply({ embeds: [statusEmbed], ephemeral: true });
        }
    }
};
