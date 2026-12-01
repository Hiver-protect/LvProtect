const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder,
    ChannelType,
    PermissionsBitField
} = require('discord.js');
const { getConfig, updateConfig } = require('../modules/guildConfig');
const { getLanguage } = require('../modules/i18n');
const { LOG_CATEGORIES } = require('../modules/advancedLogger');

const CATEGORY_META = {
    messages: { fr: '💬 Messages', en: '💬 Messages', chanFr: '💬・logs-messages', chanEn: '💬・logs-messages' },
    members: { fr: '👥 Membres', en: '👥 Members', chanFr: '👥・logs-membres', chanEn: '👥・logs-members' },
    voice: { fr: '🔊 Vocal', en: '🔊 Voice', chanFr: '🔊・logs-vocaux', chanEn: '🔊・logs-voice' },
    moderation: { fr: '🔨 Modération', en: '🔨 Moderation', chanFr: '🔨・logs-moderation', chanEn: '🔨・logs-moderation' },
    server: { fr: '🏰 Serveur', en: '🏰 Server', chanFr: '🏰・logs-serveur', chanEn: '🏰・logs-server' },
    security: { fr: '🛡️ Sécurité', en: '🛡️ Security', chanFr: '🛡️・logs-securite', chanEn: '🛡️・logs-security' }
};

module.exports = {
    data: new SlashCommandBuilder()
        .setName('logs')
        .setDescription('Système de logs avancés multi-catégories (Messages, Membres, Vocal, Serveur, Sécurité)')
        .setDescriptionLocalizations({
            'en-US': 'Advanced multi-category logging system (Messages, Members, Voice, Server, Security)',
            'en-GB': 'Advanced multi-category logging system (Messages, Members, Voice, Server, Security)'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)

        // 1. AUTO-SETUP
        .addSubcommand(sub =>
            sub.setName('auto-setup')
                .setDescription('Créer automatiquement une catégorie privée avec les 6 salons de logs dédiés')
                .setDescriptionLocalizations({
                    'en-US': 'Automatically create a private staff category with all 6 dedicated log channels',
                    'en-GB': 'Automatically create a private staff category with all 6 dedicated log channels'
                }))

        // 2. SET
        .addSubcommand(sub =>
            sub.setName('set')
                .setDescription('Assigner un salon à une catégorie de logs ou à tous les logs')
                .setDescriptionLocalizations({
                    'en-US': 'Assign a channel to a specific log category or all logs',
                    'en-GB': 'Assign a channel to a specific log category or all logs'
                })
                .addStringOption(opt =>
                    opt.setName('type')
                        .setDescription('Catégorie de logs à configurer')
                        .setDescriptionLocalizations({
                            'en-US': 'Log category to configure',
                            'en-GB': 'Log category to configure'
                        })
                        .setRequired(true)
                        .addChoices(
                            { name: '🌐 Tous les logs (Global)', value: 'all' },
                            { name: '💬 Messages (Delete / Edit / Bulk)', value: 'messages' },
                            { name: '👥 Membres (Join / Leave / Rôles / Nick)', value: 'members' },
                            { name: '🔊 Vocal (Join / Leave / Switch / Mute)', value: 'voice' },
                            { name: '🔨 Modération (Ban / Unban / Warn / Mute)', value: 'moderation' },
                            { name: '🏰 Serveur (Salons / Rôles / Invites / Guild)', value: 'server' },
                            { name: '🛡️ Sécurité (Anti-Raid / Anti-Nuke / Guard)', value: 'security' }
                        ))
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon textuel de destination des logs')
                        .setDescriptionLocalizations({
                            'en-US': 'Destination text channel for logs',
                            'en-GB': 'Destination text channel for logs'
                        })
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(true)))

        // 3. TOGGLE
        .addSubcommand(sub =>
            sub.setName('toggle')
                .setDescription('Activer ou désactiver une catégorie de logs spécifique')
                .setDescriptionLocalizations({
                    'en-US': 'Enable or disable a specific log category',
                    'en-GB': 'Enable or disable a specific log category'
                })
                .addStringOption(opt =>
                    opt.setName('type')
                        .setDescription('Catégorie à activer/désactiver')
                        .setDescriptionLocalizations({
                            'en-US': 'Log category to toggle',
                            'en-GB': 'Log category to toggle'
                        })
                        .setRequired(true)
                        .addChoices(
                            { name: '💬 Messages', value: 'messages' },
                            { name: '👥 Membres', value: 'members' },
                            { name: '🔊 Vocal', value: 'voice' },
                            { name: '🔨 Modération', value: 'moderation' },
                            { name: '🏰 Serveur', value: 'server' },
                            { name: '🛡️ Sécurité', value: 'security' }
                        ))
                .addBooleanOption(opt =>
                    opt.setName('activer')
                        .setDescription('Activer (True) ou désactiver (False)')
                        .setDescriptionLocalizations({
                            'en-US': 'Enable (True) or disable (False)',
                            'en-GB': 'Enable (True) or disable (False)'
                        })
                        .setRequired(true)))

        // 4. STATUS
        .addSubcommand(sub =>
            sub.setName('status')
                .setDescription('Afficher le tableau de bord de tous les salons de logs configurés')
                .setDescriptionLocalizations({
                    'en-US': 'Display dashboard of all configured log channels',
                    'en-GB': 'Display dashboard of all configured log channels'
                })),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';
        const config = getConfig(guild.id) || {};

        // 1. AUTO-SETUP
        if (sub === 'auto-setup') {
            await interaction.deferReply({ ephemeral: true });

            try {
                const cat = await guild.channels.create({
                    name: '📜・LOGS SHIELDGUARD',
                    type: ChannelType.GuildCategory,
                    permissionOverwrites: [
                        { id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] },
                        {
                            id: client.user.id,
                            allow: [
                                PermissionsBitField.Flags.ViewChannel,
                                PermissionsBitField.Flags.SendMessages,
                                PermissionsBitField.Flags.EmbedLinks,
                                PermissionsBitField.Flags.AttachFiles
                            ]
                        }
                    ],
                    reason: '[ShieldGuard Logs] Auto-setup catégorie de logs privés'
                });

                const logsChannels = { ...(config.logsChannels || {}) };
                const createdLines = [];

                for (const key of LOG_CATEGORIES) {
                    const meta = CATEGORY_META[key];
                    const ch = await guild.channels.create({
                        name: isEn ? meta.chanEn : meta.chanFr,
                        type: ChannelType.GuildText,
                        parent: cat.id,
                        reason: `[ShieldGuard Logs] Salon dédié ${key}`
                    });
                    logsChannels[key] = ch.id;
                    createdLines.push(`• **${isEn ? meta.en : meta.fr}** → <#${ch.id}>`);
                }

                updateConfig(guild.id, 'logsChannels', logsChannels);
                updateConfig(guild.id, 'logChannel', logsChannels.security);
                updateConfig(guild.id, 'logsDisabled', {});

                const embed = new EmbedBuilder()
                    .setColor(0x2ecc71)
                    .setTitle(isEn ? '📜 Advanced Multi-Channel Logs Deployed!' : '📜 Système de Logs Avancés Déployé !')
                    .setDescription(
                        (isEn
                            ? 'A private staff-only category has been created with 6 dedicated real-time log channels:\n\n'
                            : 'Une catégorie privée réservée au staff a été créée avec les 6 salons de logs en temps réel :\n\n') +
                        createdLines.join('\n')
                    )
                    .setFooter({ text: 'ShieldGuard Advanced Logging Engine', iconURL: client.user.displayAvatarURL() })
                    .setTimestamp();

                return interaction.editReply({ embeds: [embed] });
            } catch (err) {
                return interaction.editReply({
                    content: isEn
                        ? `❌ Auto-setup failed: ${err.message}. Check \`Manage Channels\` permission.`
                        : `❌ Échec de la création automatique : ${err.message}. Vérifiez ma permission \`Gérer les salons\`.`
                });
            }
        }

        // 2. SET
        if (sub === 'set') {
            const type = interaction.options.getString('type');
            const channel = interaction.options.getChannel('salon');

            if (type === 'all') {
                updateConfig(guild.id, 'logChannel', channel.id);
                const logsChannels = {};
                for (const cat of LOG_CATEGORIES) logsChannels[cat] = channel.id;
                updateConfig(guild.id, 'logsChannels', logsChannels);
            } else {
                const logsChannels = { ...(config.logsChannels || {}) };
                logsChannels[type] = channel.id;
                updateConfig(guild.id, 'logsChannels', logsChannels);
                if (type === 'security' && !config.logChannel) {
                    updateConfig(guild.id, 'logChannel', channel.id);
                }
            }

            return interaction.reply({
                content: isEn
                    ? `✅ Log category **\`${type}\`** is now routed to ${channel}!`
                    : `✅ La catégorie de logs **\`${type}\`** est désormais redirigée vers ${channel} !`,
                ephemeral: true
            });
        }

        // 3. TOGGLE
        if (sub === 'toggle') {
            const type = interaction.options.getString('type');
            const enable = interaction.options.getBoolean('activer');
            const disabled = { ...(config.logsDisabled || {}) };
            disabled[type] = !enable;
            updateConfig(guild.id, 'logsDisabled', disabled);

            return interaction.reply({
                content: enable
                    ? (isEn ? `🟢 Log category **\`${type}\`** enabled.` : `🟢 Catégorie de logs **\`${type}\`** activée.`)
                    : (isEn ? `🔴 Log category **\`${type}\`** disabled.` : `🔴 Catégorie de logs **\`${type}\`** désactivée.`),
                ephemeral: true
            });
        }

        // 4. STATUS
        if (sub === 'status') {
            const logsChannels = config.logsChannels || {};
            const disabled = config.logsDisabled || {};
            const globalChan = config.logChannel;

            const lines = LOG_CATEGORIES.map(key => {
                const meta = CATEGORY_META[key];
                const isOff = disabled[key] === true;
                const chId = logsChannels[key] || globalChan;
                const statusIcon = isOff ? '🔴' : (chId ? '🟢' : '⚪');
                const target = chId ? `<#${chId}>` : (isEn ? '*Not configured*' : '*Non configuré*');
                return `${statusIcon} **${isEn ? meta.en : meta.fr}** : ${target}${isOff ? (isEn ? ' *(Disabled)*' : ' *(Désactivé)*') : ''}`;
            });

            const embed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(isEn ? '📜 Advanced Logs Configuration' : '📜 Configuration des Logs Avancés')
                .setDescription(lines.join('\n'))
                .addFields({
                    name: isEn ? '🌐 Global Fallback Channel' : '🌐 Salon Global par Défaut',
                    value: globalChan ? `<#${globalChan}>` : (isEn ? '*None*' : '*Aucun*'),
                    inline: false
                })
                .setFooter({ text: isEn ? 'Tip: Use /logs auto-setup for instant 6-channel setup' : 'Astuce : Utilisez /logs auto-setup pour créer automatiquement les 6 salons' })
                .setTimestamp();

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }
    }
};
