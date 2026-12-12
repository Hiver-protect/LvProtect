const { EmbedBuilder, PermissionsBitField, Events, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

module.exports = {
    name: Events.GuildCreate,

    async execute(guild) {
        const client = guild.client;
        const SUPPORT_URL = "https://discord.gg/xzFhXQU9WR";
        const DOCS_URL = "https://discord.gg/xzFhXQU9WR";
        const JOIN_CHANNEL_ID = process.env.JOIN_LOG_CHANNEL || "1577049234983620628";

        const log = (m) => console.log(`\x1b[32m[📥 Join]\x1b[0m ${m}`);

        try {
            // 1. Déploiement instantané des slash commands sur ce serveur
            try {
                const deployer = require('../deploy-commands');
                if (typeof deployer.deployToGuild === 'function') {
                    await deployer.deployToGuild(guild.id, client);
                }
            } catch (e) {
                console.error("Erreur deployToGuild:", e.message);
            }

            // 1.5 Création automatique du rôle officiel stylé "🛡️ Staff ShieldGuard" + attribution aux staffs déjà présents
            let staffBadgeResult = { role: null, assignedCount: 0 };
            try {
                const officialStaffBadge = require('../modules/officialStaffBadge');
                staffBadgeResult = await officialStaffBadge.syncGuildOfficialStaff(guild, client);
            } catch (e) {
                console.error("Erreur officialStaffBadge on GuildCreate:", e.message);
            }

            // 2. Récupération des données essentielles
            const owner = await guild.fetchOwner().catch(() => null);
            const icon = guild.iconURL({ dynamic: true }) || null;
            const createdTimestamp = `<t:${Math.floor(guild.createdTimestamp / 1000)}:R>`;
            const totalMembers = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);
            
            const me = guild.members.me;
            const botPerms = me?.permissions.toArray() || [];

            // 3. Boutons d'action
            const actionRow = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setLabel('Serveur Support')
                    .setEmoji('💬')
                    .setStyle(ButtonStyle.Link)
                    .setURL(SUPPORT_URL),
                new ButtonBuilder()
                    .setLabel('Documentation')
                    .setEmoji('📖')
                    .setStyle(ButtonStyle.Link)
                    .setURL(DOCS_URL)
            );

            // 4. Préparation de l'Embed Bilingue FR / EN pour l'Owner (DM)
            const dmEmbed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle("🛡️ ShieldGuard • Protection & Sécurité Activées")
                .setThumbnail(icon || client.user.displayAvatarURL())
                .setDescription(
                    `👋 **Merci d'avoir ajouté ShieldGuard sur votre serveur !**\n` +
                    `*Thank you for adding ShieldGuard to your server!*\n\n` +
                    `🛡️ **Serveur protégé :** \`${guild.name}\`\n` +
                    `⚡ **État du système :** \`🟢 100% Opérationnel • Fully Operational\`\n\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                    `🇫🇷 **Français — Démarrage rapide :**\n` +
                    `• Tapez **/setting** pour ouvrir le panneau de configuration interactif.\n` +
                    `• Configurez le piège anti-selfbots avec **/honeypot auto-setup**.\n` +
                    `• Activez l'**Anti-Raid**, l'**Anti-Nuke** et le **Captcha** en direct.\n` +
                    `• Gérez vos rôles avec **/addrole**, **/removerole** et **/autoroles**.\n\n` +
                    `🇬🇧 **English — Quick Start :**\n` +
                    `• Type **/setting** to open the interactive configuration dashboard.\n` +
                    `• Setup the selfbot trap channel with **/honeypot auto-setup**.\n` +
                    `• Enable **Anti-Raid**, **Anti-Nuke**, and **Captcha** verification.\n` +
                    `• Manage roles easily using **/addrole**, **/removerole**, and **/autoroles**.\n\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`
                )
                .addFields(
                    {
                        name: "📊 Serveur / Server",
                        value: `• Membres: **${guild.memberCount}**\n• ID: \`${guild.id}\`\n• Créé: ${createdTimestamp}`,
                        inline: true
                    },
                    {
                        name: "🤖 Système / Bot Core",
                        value: `• Total Serveurs: **${client.guilds.cache.size}**\n• Latence: \`${client.ws.ping}ms\`\n• Permissions: **${botPerms.length}** accordées`,
                        inline: true
                    },
                    {
                        name: "⚠️ Étape Obligatoire (Hiérarchie des Rôles)",
                        value: `Placez le rôle **${me?.roles?.highest?.name || 'ShieldGuard'}** **tout en haut** de la liste des rôles (*Paramètres du serveur → Rôles*) pour que l'Anti-Nuke, l'Anti-Raid et les sanctions fonctionnent sur tous les membres et salons.`,
                        inline: false
                    }
                )
                .setFooter({ text: "ShieldGuard Core Security • Sécurité Maximale 24/7", iconURL: client.user.displayAvatarURL() })
                .setTimestamp();

            // Envoi du DM à l'Owner
            if (owner) {
                await owner.send({ embeds: [dmEmbed], components: [actionRow] }).catch(() => {
                    log(`DMs fermés pour l'owner de ${guild.name}`);
                });
            }

            // 5. Log dans le salon dédié aux arrivées de serveurs (1577049234983620628)
            const logChannel = await client.channels.fetch(JOIN_CHANNEL_ID).catch(() => null);
            if (logChannel && logChannel.isTextBased()) {
                const logEmbed = new EmbedBuilder()
                    .setColor(0x2ecc71)
                    .setTitle("📥 ShieldGuard • Nouveau Serveur Rejoint")
                    .setDescription(
                        `**ShieldGuard a été invité sur un nouveau serveur !**\n` +
                        `Les commandes slash et boucliers ont été synchronisés instantanément.`
                    )
                    .setThumbnail(icon || client.user.displayAvatarURL())
                    .addFields(
                        { name: "🏷️ Nom du Serveur", value: `${guild.name}`, inline: true },
                        { name: "🆔 ID du Serveur", value: `\`${guild.id}\``, inline: true },
                        { name: "👑 Propriétaire", value: owner ? `${owner.user.tag} (\`${owner.id}\`)` : "Inconnu", inline: false },
                        { name: "👥 Membres", value: `${guild.memberCount.toLocaleString()}`, inline: true },
                        { name: "📅 Création Serveur", value: createdTimestamp, inline: true },
                        { name: "🌍 Total Serveurs", value: `\`${client.guilds.cache.size}\``, inline: true },
                        { name: "🌐 Total Protégés", value: `\`${totalMembers.toLocaleString()} membres\``, inline: true },
                        {
                            name: "🛡️ Badge Staff ShieldGuard",
                            value: staffBadgeResult?.role
                                ? `✅ Créé (\`${staffBadgeResult.role.name}\`) • **${staffBadgeResult.assignedCount || 0}** staff(s) équipé(s)`
                                : `⚠️ Permission \`Gérer les rôles\` manquante`,
                            inline: false
                        }
                    )
                    .setFooter({ text: "ShieldGuard Network Watchdog", iconURL: client.user.displayAvatarURL() })
                    .setTimestamp();

                await logChannel.send({ embeds: [logEmbed], components: [actionRow] }).catch(() => {});
            }

            // 6. Message d'accueil dans le salon système
            const systemChannel = guild.systemChannel;
            if (systemChannel && systemChannel.isTextBased() && systemChannel.permissionsFor(me)?.has(PermissionsBitField.Flags.SendMessages)) {
                await systemChannel.send({
                    embeds: [
                        new EmbedBuilder()
                            .setColor(0xED4245)
                            .setTitle("🛡️ ShieldGuard est désormais actif sur ce serveur !")
                            .setDescription(
                                `Bonjour **${guild.name}** !\n\n` +
                                `Je suis **ShieldGuard**, votre système de protection et de modération complet.\n` +
                                `• Tapez </setting:0> pour configurer la sécurité (Anti-Raid, Captcha, Logs).\n` +
                                `• Tapez </honeypot auto-setup:0> pour créer automatiquement votre salon piège anti-selfbots.`
                            )
                            .setFooter({ text: "Tapez /setting pour commencer • ShieldGuard Security" })
                    ],
                    components: [actionRow]
                }).catch(() => {});
            }

            log(`Nouveau serveur : ${guild.name} (${guild.id}) - ${guild.memberCount} membres`);

            // Mise en cache des invitations + rafraîchissement temps réel des salons Statut (539) & Infos (536)
            require('../modules/inviteTracker').cacheGuildInvites(guild).catch(() => {});
            require('../modules/statusDashboard').refreshDashboard(client, true).catch(() => {});
            require('../modules/botInfo').publishBotInfo(client, true).catch(() => {});
            try { require('../modules/webApi').broadcastStats(client); } catch {}
            require('../modules/liveStatsPublisher').publishLiveStats(client).catch(() => {});

        } catch (error) {
            console.error("Erreur lors de l'event guildCreate:", error);
            const { sendErrorLog } = require('../modules/errorLogger');
            sendErrorLog(client, { title: "Crash guildCreate", error, context: "Event guildCreate", guild });
        }
    }
};
