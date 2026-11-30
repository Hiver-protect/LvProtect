const { 
    SlashCommandBuilder, 
    PermissionFlagsBits, 
    EmbedBuilder, 
    ChannelType,
    PermissionsBitField
} = require('discord.js');
const { getConfig, updateConfig } = require('../modules/guildConfig');
const { sendSecurityLog } = require('../modules/antiraid');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('honeypot')
        .setDescription('Configuration du piège Pot de Miel anti-raiders et selfbots / Honeypot System')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)

        // 1. SET
        .addSubcommand(sub =>
            sub.setName('set')
                .setDescription('Définir un salon comme pot de miel / Set honeypot trap channel')
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon textuel à utiliser comme piège')
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('action')
                        .setDescription('Sanction immédiate lorsqu\'un intrus écrit dans le salon')
                        .setRequired(false)
                        .addChoices(
                            { name: '🔨 Bannissement définitif (Recommandé)', value: 'ban' },
                            { name: '👢 Expulsion immédiate (Kick)', value: 'kick' },
                            { name: '⏳ Sourdine 7 jours (Timeout)', value: 'timeout' }
                        )))

        // 2. AUTO-SETUP
        .addSubcommand(sub =>
            sub.setName('auto-setup')
                .setDescription('Créer et configurer automatiquement un salon piège optimisé'))

        // 3. DISABLE
        .addSubcommand(sub =>
            sub.setName('disable')
                .setDescription('Désactiver le système de pot de miel'))

        // 4. STATUS
        .addSubcommand(sub =>
            sub.setName('status')
                .setDescription('Afficher la configuration actuelle du pot de miel')),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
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
                ban: '🔨 Bannissement Définitif',
                kick: '👢 Expulsion Immédiate',
                timeout: '⏳ Sourdine 7 Jours'
            };

            const embed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle('🍯 Pot de Miel Configuré avec Succès ! / Honeypot Activated')
                .setDescription(
                    `Le salon ${channel} est désormais sous surveillance active en tant que **Pot de Miel**.\n\n` +
                    `Tout utilisateur non-staff qui écrira un message dans ce salon sera sanctionné sur-le-champ.`
                )
                .addFields(
                    { name: '📍 Salon Piège', value: `${channel} (\`${channel.id}\`)`, inline: true },
                    { name: '⚖️ Sanction Automatique', value: `\`${actionLabels[action]}\``, inline: true },
                    { name: '🛡️ Mode de Détection', value: 'Temps réel 24/7 (Suppression + Alerte Staff)', inline: false }
                )
                .setFooter({ text: 'ShieldGuard Security Engine', iconURL: client.user.displayAvatarURL() })
                .setTimestamp();

            await interaction.reply({ embeds: [embed] });

            return sendSecurityLog(guild, new EmbedBuilder()
                .setColor(0x3498db)
                .setTitle('🍯 Configuration : Pot de Miel Mis à Jour')
                .setDescription(`Configuré par ${interaction.user.tag}`)
                .addFields(
                    { name: 'Salon', value: `${channel}`, inline: true },
                    { name: 'Action', value: action, inline: true }
                )
                .setTimestamp(), client);
        }

        // ==========================================
        // 2. AUTO-SETUP
        // ==========================================
        if (sub === 'auto-setup') {
            await interaction.deferReply();

            try {
                // Création du salon piège avec permissions spéciales
                const trapChannel = await guild.channels.create({
                    name: '🍯・ne-pas-écrire',
                    type: ChannelType.GuildText,
                    topic: '⚠️ Salon de surveillance ShieldGuard Honeypot. NE POSTEZ RIEN ICI sous peine de ban automatique instantané.',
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

                // Envoi d'un message d'avertissement permanent dans le salon
                await trapChannel.send({
                    embeds: [
                        new EmbedBuilder()
                            .setColor(0xED4245)
                            .setTitle('🍯 PIÈGE DE SÉCURITÉ / SECURITY HONEYPOT TRAP')
                            .setDescription(
                                '⛔ **ATTENTION / WARNING :**\n\n' +
                                'Ce salon est un piège automatisé de détection de bots et de raideurs.\n' +
                                '**Tout message envoyé dans ce salon entraîne un BANNISSEMENT DÉFINITIF IMMÉDIAT.**\n\n' +
                                '*Si vous êtes un être humain, quittez ce salon et ne postez aucun message.*'
                            )
                            .setFooter({ text: 'Système Anti-Raid Automatique ShieldGuard' })
                    ]
                });

                updateConfig(guild.id, 'honeypotChannel', trapChannel.id);
                updateConfig(guild.id, 'honeypotAction', 'ban');

                const successEmbed = new EmbedBuilder()
                    .setColor(0x2ecc71)
                    .setTitle('🚀 Pot de Miel Déployé & Configuré Automatiquement !')
                    .setDescription(
                        `Le salon piège ${trapChannel} a été créé avec succès avec les permissions optimales.\n\n` +
                        `• **Salon :** ${trapChannel}\n` +
                        `• **Action configurée :** \`🔨 Bannissement définitif\`\n` +
                        `• **Détection :** Immédiate au 1er message envoyé`
                    )
                    .setFooter({ text: 'ShieldGuard Honeypot Core' })
                    .setTimestamp();

                return interaction.editReply({ embeds: [successEmbed] });
            } catch (err) {
                return interaction.editReply({
                    content: `❌ Impossible de créer le salon piège : ${err.message}. Vérifiez que j'ai la permission \`Gérer les salons\`.`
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
                        .setTitle('🍯 Pot de Miel Désactivé')
                        .setDescription('La surveillance du salon piège a été désactivée avec succès.')
                        .setTimestamp()
                ]
            });
        }

        // ==========================================
        // 4. STATUS
        // ==========================================
        if (sub === 'status') {
            const hChan = config.honeypotChannel ? `<#${config.honeypotChannel}>` : '🔴 Désactivé';
            const hAction = config.honeypotAction || 'ban';
            const actionLabels = {
                ban: '🔨 Bannissement Définitif',
                kick: '👢 Expulsion Immédiate',
                timeout: '⏳ Sourdine 7 Jours'
            };

            const statusEmbed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle('🍯 État du Système Pot de Miel (Honeypot)')
                .setDescription(
                    `Le pot de miel permet de capturer les selfbots, scripts de spam et raiders qui écrivent à l'aveugle dans tous les salons du serveur.`
                )
                .addFields(
                    { name: '📍 Salon Piège Actif', value: hChan, inline: true },
                    { name: '⚖️ Sanction Configurée', value: `\`${actionLabels[hAction] || hAction}\``, inline: true },
                    { name: '⚡ Statut', value: config.honeypotChannel ? '🟢 En Veille Active' : '🔴 Inactif', inline: true },
                    { name: '💡 Comment ça marche ?', value: 'Les membres normaux ignorent le salon piège, tandis que les bots automatisés de raid postent des liens de phishing dedans et se font bannir en une fraction de seconde.', inline: false }
                )
                .setFooter({ text: 'ShieldGuard Core Security', iconURL: client.user.displayAvatarURL() })
                .setTimestamp();

            return interaction.reply({ embeds: [statusEmbed], ephemeral: true });
        }
    }
};
