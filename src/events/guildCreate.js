const { EmbedBuilder, PermissionsBitField, Events, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

module.exports = {
    name: Events.GuildCreate,

    async execute(guild) {
        const client = guild.client;
        const SUPPORT_URL = "https://discord.gg/MtdhG6JAf8";
        const DOCS_URL = "https://discord.gg/MtdhG6JAf8";
        const LOG_CHANNEL_ID = "1497097465466454128";

        const log = (m) => console.log(`[📥 Join] ${m}`);

        try {
            // 1. Récupération des données essentielles
            const owner = await guild.fetchOwner().catch(() => null);
            const icon = guild.iconURL({ dynamic: true }) || null;
            const createdTimestamp = `<t:${Math.floor(guild.createdTimestamp / 1000)}:R>`;
            
            const me = guild.members.me;
            const botPerms = me?.permissions.toArray() || [];

            // 2. Boutons d'action pour le DM et message système
            const actionRow = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setLabel('Serveur Support / Support Server')
                    .setEmoji('💬')
                    .setStyle(ButtonStyle.Link)
                    .setURL(SUPPORT_URL),
                new ButtonBuilder()
                    .setLabel('Documentation')
                    .setEmoji('📖')
                    .setStyle(ButtonStyle.Link)
                    .setURL(DOCS_URL)
            );

            // 3. Préparation de l'Embed Bilingue FR / EN pour l'Owner (DM)
            const dmEmbed = new EmbedBuilder()
                .setColor(0x5865F2)
                .setTitle("🛡️ Protection & Sécurité • Activation Réussie / Activated")
                .setThumbnail(icon || client.user.displayAvatarURL())
                .setDescription(
                    `👋 **Merci d'avoir ajouté ${client.user.username} sur votre serveur !**\n` +
                    `*Thank you for adding ${client.user.username} to your server!*\n\n` +
                    `🛡️ **Serveur protégé / Protected Server :** \`${guild.name}\`\n` +
                    `⚡ **État du système / Status :** \`🟢 Opérationnel • Fully Operational\`\n\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                    `🇫🇷 **Français — Démarrage rapide :**\n` +
                    `• Tapez **/setting** pour ouvrir le panneau de configuration interactif.\n` +
                    `• Activez l'**Anti-Raid**, l'**Anti-Nuke** et le **Captcha** en direct.\n` +
                    `• Gérez vos rôles avec **/addrole**, **/removerole** et **/autoroles**.\n\n` +
                    `🇬🇧 **English — Quick Start :**\n` +
                    `• Type **/setting** to open the interactive configuration dashboard.\n` +
                    `• Enable **Anti-Raid**, **Anti-Nuke**, and **Captcha** verification.\n` +
                    `• Manage roles easily using **/addrole**, **/removerole**, and **/autoroles**.\n\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`
                )
                .addFields(
                    {
                        name: "📊 Serveur / Server",
                        value: `• Membres / Members: **${guild.memberCount}**\n• ID: \`${guild.id}\`\n• Créé / Created: ${createdTimestamp}`,
                        inline: true
                    },
                    {
                        name: "🤖 Système / Bot Core",
                        value: `• Serveurs / Guilds: **${client.guilds.cache.size}**\n• Latence / Ping: \`${client.ws.ping}ms\`\n• Permissions: **${botPerms.length}** accordées`,
                        inline: true
                    }
                )
                .setFooter({ text: "Système de Sécurité & Protection • Security Core v3.6.1", iconURL: client.user.displayAvatarURL() })
                .setTimestamp();

            // Envoi du DM à l'Owner
            if (owner) {
                await owner.send({ embeds: [dmEmbed], components: [actionRow] }).catch(() => {
                    log(`DMs fermés pour l'owner de ${guild.name}`);
                });
            }

            // 4. Log interne (Serveur de logs)
            const logChannel = await client.channels.fetch(LOG_CHANNEL_ID).catch(() => null);
            if (logChannel && logChannel.isTextBased()) {
                const logEmbed = new EmbedBuilder()
                    .setColor(0x2ecc71)
                    .setTitle("📥 Nouveau serveur rejoint")
                    .setThumbnail(icon)
                    .addFields(
                        { name: "🏷️ Nom", value: `${guild.name}`, inline: true },
                        { name: "🆔 ID", value: `\`${guild.id}\``, inline: true },
                        { name: "👑 Owner", value: owner ? `${owner.user.tag} (\`${owner.id}\`)` : "Inconnu", inline: false },
                        { name: "👥 Membres", value: `${guild.memberCount}`, inline: true },
                        { name: "🌍 Total Serveurs", value: `${client.guilds.cache.size}`, inline: true }
                    )
                    .setTimestamp();

                await logChannel.send({ embeds: [logEmbed] }).catch(() => {});
            }

            // 5. Message de bienvenue dans le salon système du serveur
            const systemChannel = guild.systemChannel;
            if (systemChannel) {
                const canSend = systemChannel.permissionsFor(me)?.has([
                    PermissionsBitField.Flags.SendMessages,
                    PermissionsBitField.Flags.EmbedLinks
                ]);

                if (canSend) {
                    const welcomeEmbed = new EmbedBuilder()
                        .setColor(0x5865F2)
                        .setTitle("🛡️ Protection & Sécurité • Prêt / Ready")
                        .setDescription(
                            `👋 **Merci d'avoir invité ${client.user.username} !** / *Thank you for inviting ${client.user.username}!* \n\n` +
                            `🇫🇷 Tapez **/setting** pour configurer la sécurité, le captcha et les options.\n` +
                            `🇬🇧 Type **/setting** to configure security, captcha and server settings.\n\n` +
                            `🔧 **Commandes utiles / Useful commands :**\n` +
                            `• **/setting** • Panneau de configuration / Configuration panel\n` +
                            `• **/moderation** • Outils de modération / Moderation tools\n` +
                            `• **/addrole** & **/removerole** • Gestion des rôles / Role manager\n` +
                            `• **/autoroles** • Rôles automatiques à l'arrivée / Auto-roles`
                        )
                        .setFooter({ text: "Système de Sécurité & Protection • Security Core v3.6.1", iconURL: client.user.displayAvatarURL() })
                        .setTimestamp();

                    await systemChannel.send({ embeds: [welcomeEmbed], components: [actionRow] }).catch(() => {});
                }
            }

            // 6. Nettoyage anti-doublon des commandes
            try {
                const CLIENT_ID = process.env.CLIENT_ID || client.application?.id;
                const TOKEN = process.env.DISCORD_TOKEN;
                const GUILD_ID = process.env.GUILD_ID;
                if (!GUILD_ID && CLIENT_ID && TOKEN) {
                    const { REST, Routes } = require('discord.js');
                    const rest = new REST({ version: '10' }).setToken(TOKEN);
                    await rest.put(Routes.applicationGuildCommands(CLIENT_ID, guild.id), { body: [] }).catch(() => {});
                }
            } catch (e) {
                log(`Erreur sync anti-doublon: ${e.message}`);
            }

            log(`Serveur rejoint: ${guild.name} (${guild.id})`);

        } catch (err) {
            log(`Erreur critique dans guildCreate: ${err.message}`);
        }
    }
};
