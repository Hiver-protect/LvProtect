const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    ChannelType
} = require('discord.js');
const ticketManager = require('../modules/ticketManager');
const ticketConfig = require('../modules/ticketConfig');
const { getLanguage } = require('../modules/i18n');
const { COLORS, DIVIDER, styledEmbed } = require('../modules/uiTheme');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ticket')
        .setDescription('Système complet de tickets Pro : auto-setup, studio custom, catégories et gestion')
        .setDescriptionLocalizations({
            'en-US': 'Pro ticketing system: auto-setup, custom panel studio, categories and management',
            'en-GB': 'Pro ticketing system: auto-setup, custom panel studio, categories and management'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)

        // 1. AUTO-SETUP
        .addSubcommand(sub =>
            sub.setName('auto-setup')
                .setDescription('Créer automatiquement catégorie, panel, logs, rôle support et déployer le panneau')
                .setDescriptionLocalizations({
                    'en-US': 'Auto-create category, panel channel, logs, support role and deploy panel',
                    'en-GB': 'Auto-create category, panel channel, logs, support role and deploy panel'
                })
                .addRoleOption(opt =>
                    opt.setName('role_support')
                        .setDescription('Rôle staff à utiliser (créé automatiquement si omis)')
                        .setDescriptionLocalizations({
                            'en-US': 'Staff role to use (auto-created if omitted)',
                            'en-GB': 'Staff role to use (auto-created if omitted)'
                        })
                        .setRequired(false)))

        // 2. SETUP MANUEL
        .addSubcommand(sub =>
            sub.setName('setup')
                .setDescription('Configurer manuellement catégorie, rôle support, logs et limite de tickets')
                .setDescriptionLocalizations({
                    'en-US': 'Manually configure ticket category, support role, logs and max limit',
                    'en-GB': 'Manually configure ticket category, support role, logs and max limit'
                })
                .addChannelOption(opt =>
                    opt.setName('categorie')
                        .setDescription('Catégorie où créer les salons de tickets')
                        .setDescriptionLocalizations({ 'en-US': 'Category where ticket channels are created', 'en-GB': 'Category where ticket channels are created' })
                        .addChannelTypes(ChannelType.GuildCategory)
                        .setRequired(false))
                .addRoleOption(opt =>
                    opt.setName('role_support')
                        .setDescription('Rôle support principal notifié sur chaque ticket')
                        .setDescriptionLocalizations({ 'en-US': 'Primary support role pinged on tickets', 'en-GB': 'Primary support role pinged on tickets' })
                        .setRequired(false))
                .addChannelOption(opt =>
                    opt.setName('salon_logs')
                        .setDescription('Salon des logs et transcriptions de tickets')
                        .setDescriptionLocalizations({ 'en-US': 'Channel for ticket logs and transcripts', 'en-GB': 'Channel for ticket logs and transcripts' })
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(false))
                .addIntegerOption(opt =>
                    opt.setName('max_tickets')
                        .setDescription('Nombre max de tickets simultanés par membre (1 à 5)')
                        .setDescriptionLocalizations({ 'en-US': 'Max simultaneous tickets per member (1-5)', 'en-GB': 'Max simultaneous tickets per member (1-5)' })
                        .setMinValue(1)
                        .setMaxValue(5)
                        .setRequired(false)))

        // 3. CUSTOM (STUDIO INTERACTIF)
        .addSubcommand(sub =>
            sub.setName('custom')
                .setDescription('Ouvrir le studio interactif de personnalisation du panel avec aperçu en direct')
                .setDescriptionLocalizations({
                    'en-US': 'Open the interactive panel customization studio with live preview',
                    'en-GB': 'Open the interactive panel customization studio with live preview'
                }))

        // 4. PANEL
        .addSubcommand(sub =>
            sub.setName('panel')
                .setDescription('Déployer le panneau interactif stylisé d\'ouverture de tickets')
                .setDescriptionLocalizations({
                    'en-US': 'Deploy the styled interactive ticket creation panel',
                    'en-GB': 'Deploy the styled interactive ticket creation panel'
                })
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon où envoyer le panneau (salon actuel par défaut)')
                        .setDescriptionLocalizations({ 'en-US': 'Target channel (defaults to current)', 'en-GB': 'Target channel (defaults to current)' })
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('style')
                        .setDescription('Mode d\'ouverture : Menu Déroulant ou Boutons')
                        .setDescriptionLocalizations({ 'en-US': 'Opening mode: Dropdown Menu or Buttons', 'en-GB': 'Opening mode: Dropdown Menu or Buttons' })
                        .addChoices(
                            { name: '📋 Menu Déroulant / Dropdown Menu', value: 'menu' },
                            { name: '🔘 Boutons / Buttons (max 5)', value: 'buttons' }
                        )
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('titre')
                        .setDescription('Titre personnalisé du panneau')
                        .setDescriptionLocalizations({ 'en-US': 'Custom panel title', 'en-GB': 'Custom panel title' })
                        .setMaxLength(120)
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('description')
                        .setDescription('Description personnalisée (utilisez \\n pour saut de ligne)')
                        .setDescriptionLocalizations({ 'en-US': 'Custom description (use \\n for newlines)', 'en-GB': 'Custom description (use \\n for newlines)' })
                        .setMaxLength(1500)
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('couleur')
                        .setDescription('Couleur hexadécimale (ex: #ED4245, #5865F2, #2ECC71)')
                        .setDescriptionLocalizations({ 'en-US': 'Hex color (e.g. #ED4245, #5865F2, #2ECC71)', 'en-GB': 'Hex color (e.g. #ED4245, #5865F2, #2ECC71)' })
                        .setMaxLength(10)
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('banniere')
                        .setDescription('URL d\'image bannière (https://...)')
                        .setDescriptionLocalizations({ 'en-US': 'Banner image URL (https://...)', 'en-GB': 'Banner image URL (https://...)' })
                        .setMaxLength(300)
                        .setRequired(false)))

        // 5. CATEGORY-ADD
        .addSubcommand(sub =>
            sub.setName('category-add')
                .setDescription('Ajouter une catégorie personnalisée au panneau de tickets (max 10)')
                .setDescriptionLocalizations({
                    'en-US': 'Add a custom category to the ticket panel (max 10)',
                    'en-GB': 'Add a custom category to the ticket panel (max 10)'
                })
                .addStringOption(opt =>
                    opt.setName('nom')
                        .setDescription('Nom de la catégorie (ex: Boutique, Recrutement, Bug)')
                        .setDescriptionLocalizations({ 'en-US': 'Category name (e.g. Shop, Staff App, Bug)', 'en-GB': 'Category name (e.g. Shop, Staff App, Bug)' })
                        .setMaxLength(40)
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('description')
                        .setDescription('Courte description affichée sur le panneau')
                        .setDescriptionLocalizations({ 'en-US': 'Short description displayed on the panel', 'en-GB': 'Short description displayed on the panel' })
                        .setMaxLength(90)
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('emoji')
                        .setDescription('Emoji de la catégorie (ex: 💎, 🐛, 🛒)')
                        .setDescriptionLocalizations({ 'en-US': 'Category emoji (e.g. 💎, 🐛, 🛒)', 'en-GB': 'Category emoji (e.g. 💎, 🐛, 🛒)' })
                        .setMaxLength(32)
                        .setRequired(false))
                .addRoleOption(opt =>
                    opt.setName('role')
                        .setDescription('Rôle staff spécifique à notifier pour cette catégorie')
                        .setDescriptionLocalizations({ 'en-US': 'Specific staff role to ping for this category', 'en-GB': 'Specific staff role to ping for this category' })
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('couleur')
                        .setDescription('Couleur hex du ticket (ex: #9B59B6)')
                        .setDescriptionLocalizations({ 'en-US': 'Ticket embed hex color (e.g. #9B59B6)', 'en-GB': 'Ticket embed hex color (e.g. #9B59B6)' })
                        .setMaxLength(10)
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('prefixe')
                        .setDescription('Préfixe du salon créé (ex: shop -> shop-0001-pseudo)')
                        .setDescriptionLocalizations({ 'en-US': 'Channel prefix (e.g. shop -> shop-0001-user)', 'en-GB': 'Channel prefix (e.g. shop -> shop-0001-user)' })
                        .setMaxLength(14)
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('style_bouton')
                        .setDescription('Couleur du bouton en mode Boutons')
                        .setDescriptionLocalizations({ 'en-US': 'Button color in Buttons mode', 'en-GB': 'Button color in Buttons mode' })
                        .addChoices(
                            { name: '🔵 Bleu / Primary', value: 'Primary' },
                            { name: '🟢 Vert / Success', value: 'Success' },
                            { name: '🔴 Rouge / Danger', value: 'Danger' },
                            { name: '⚪ Gris / Secondary', value: 'Secondary' }
                        )
                        .setRequired(false)))

        // 6. CATEGORY-REMOVE
        .addSubcommand(sub =>
            sub.setName('category-remove')
                .setDescription('Supprimer une catégorie personnalisée du panneau')
                .setDescriptionLocalizations({
                    'en-US': 'Remove a custom category from the ticket panel',
                    'en-GB': 'Remove a custom category from the ticket panel'
                })
                .addStringOption(opt =>
                    opt.setName('categorie')
                        .setDescription('Catégorie à supprimer')
                        .setDescriptionLocalizations({ 'en-US': 'Category to remove', 'en-GB': 'Category to remove' })
                        .setAutocomplete(true)
                        .setRequired(true)))

        // 7. CATEGORY-LIST
        .addSubcommand(sub =>
            sub.setName('category-list')
                .setDescription('Afficher toutes les catégories de tickets configurées')
                .setDescriptionLocalizations({
                    'en-US': 'List all configured ticket categories',
                    'en-GB': 'List all configured ticket categories'
                }))

        // 8. CATEGORY-RESET
        .addSubcommand(sub =>
            sub.setName('category-reset')
                .setDescription('Réinitialiser les 4 catégories de tickets par défaut')
                .setDescriptionLocalizations({
                    'en-US': 'Reset to the 4 default ticket categories',
                    'en-GB': 'Reset to the 4 default ticket categories'
                }))

        // 9. STATS
        .addSubcommand(sub =>
            sub.setName('stats')
                .setDescription('Afficher l\'état complet et les statistiques du système de tickets')
                .setDescriptionLocalizations({
                    'en-US': 'View complete ticket system status and statistics',
                    'en-GB': 'View complete ticket system status and statistics'
                }))

        // 10. CLOSE
        .addSubcommand(sub =>
            sub.setName('close')
                .setDescription('Fermer le ticket actuel avec confirmation et transcription')
                .setDescriptionLocalizations({
                    'en-US': 'Close current ticket with confirmation and transcript',
                    'en-GB': 'Close current ticket with confirmation and transcript'
                }))

        // 11. ADD
        .addSubcommand(sub =>
            sub.setName('add')
                .setDescription('Ajouter un membre dans le salon privé du ticket')
                .setDescriptionLocalizations({
                    'en-US': 'Add a member to the private ticket channel',
                    'en-GB': 'Add a member to the private ticket channel'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre à inviter dans le ticket')
                        .setDescriptionLocalizations({ 'en-US': 'Member to grant access to the ticket', 'en-GB': 'Member to grant access to the ticket' })
                        .setRequired(true)))

        // 12. REMOVE
        .addSubcommand(sub =>
            sub.setName('remove')
                .setDescription('Retirer un membre du salon privé du ticket')
                .setDescriptionLocalizations({
                    'en-US': 'Remove a member from the private ticket channel',
                    'en-GB': 'Remove a member from the private ticket channel'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre à retirer du ticket')
                        .setDescriptionLocalizations({ 'en-US': 'Member to revoke access from', 'en-GB': 'Member to revoke access from' })
                        .setRequired(true)))

        // 13. RENAME
        .addSubcommand(sub =>
            sub.setName('rename')
                .setDescription('Renommer le salon privé du ticket actuel')
                .setDescriptionLocalizations({
                    'en-US': 'Rename the current private ticket channel',
                    'en-GB': 'Rename the current private ticket channel'
                })
                .addStringOption(opt =>
                    opt.setName('nom')
                        .setDescription('Nouveau nom du ticket (ex: partenariat-vip)')
                        .setDescriptionLocalizations({ 'en-US': 'New ticket name (e.g. partnership-vip)', 'en-GB': 'New ticket name (e.g. partnership-vip)' })
                        .setMaxLength(40)
                        .setRequired(true))),

    async autocomplete(interaction) {
        const focused = interaction.options.getFocused().toLowerCase();
        const conf = ticketConfig.getTicketConfig(interaction.guild.id);
        const choices = conf.categories
            .filter(c => c.label.toLowerCase().includes(focused) || c.id.toLowerCase().includes(focused))
            .slice(0, 25)
            .map(c => ({
                name: `${c.emoji || '🎫'} ${c.label} (${c.id})`.slice(0, 100),
                value: c.id
            }));
        await interaction.respond(choices).catch(() => {});
    },

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const channel = interaction.channel;
        const isEn = getLanguage(guild.id) === 'en';

        // 1. AUTO-SETUP
        if (sub === 'auto-setup') {
            if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
                return interaction.reply({
                    content: isEn ? '❌ Administrator permission required for Auto-Setup.' : '❌ Permission Administrateur requise pour l\'Auto-Setup.',
                    ephemeral: true
                });
            }
            await interaction.deferReply({ ephemeral: true });

            try {
                const role = interaction.options.getRole('role_support');
                const { category, panelChannel, logChannel, supportRole } = await ticketManager.autoSetup(guild, client, role);

                const embed = styledEmbed(client, {
                    title: isEn ? '🚀 Ticket System Auto-Setup Complete!' : '🚀 Auto-Setup du Système Tickets Terminé !',
                    description: (isEn
                        ? `Your complete ticket system is ready and live!\n${DIVIDER}`
                        : `Votre système de tickets complet est prêt et déployé !\n${DIVIDER}`),
                    color: COLORS.SUCCESS
                }).addFields(
                    { name: isEn ? '📁 Category' : '📁 Catégorie', value: `**${category.name}**`, inline: true },
                    { name: isEn ? '📩 Live Panel' : '📩 Panel Déployé', value: `${panelChannel}`, inline: true },
                    { name: isEn ? '📜 Ticket Logs' : '📜 Logs Tickets', value: `${logChannel}`, inline: true },
                    { name: isEn ? '🛡️ Support Role' : '🛡️ Rôle Support', value: supportRole ? `${supportRole}` : (isEn ? '*None*' : '*Aucun*'), inline: true },
                    {
                        name: isEn ? '🎨 Customize Next' : '🎨 Personnalisation',
                        value: isEn
                            ? 'Use `/ticket custom` to edit colors, banner, texts, mode (Menu/Buttons) and `/ticket category-add` to add custom categories!'
                            : 'Utilisez `/ticket custom` pour modifier couleurs, bannière, textes, mode (Menu/Boutons) et `/ticket category-add` pour ajouter vos catégories !',
                        inline: false
                    }
                );

                return interaction.editReply({ embeds: [embed] });
            } catch (err) {
                return interaction.editReply({
                    content: isEn
                        ? `❌ Auto-setup failed: \`${err.message}\``
                        : `❌ Échec de l'auto-setup : \`${err.message}\``
                });
            }
        }

        // 2. SETUP MANUEL
        if (sub === 'setup') {
            const cat = interaction.options.getChannel('categorie');
            const role = interaction.options.getRole('role_support');
            const logs = interaction.options.getChannel('salon_logs');
            const maxT = interaction.options.getInteger('max_tickets');

            const patch = {};
            if (cat) patch.categoryId = cat.id;
            if (role) patch.supportRoleId = role.id;
            if (logs) patch.logChannelId = logs.id;
            if (maxT) patch.maxTicketsPerUser = maxT;

            if (Object.keys(patch).length === 0) {
                return interaction.reply({
                    content: isEn
                        ? 'ℹ️ Please specify at least one option (`categorie`, `role_support`, `salon_logs`, or `max_tickets`), or run `/ticket auto-setup`.'
                        : 'ℹ️ Indiquez au moins une option (`categorie`, `role_support`, `salon_logs` ou `max_tickets`), ou utilisez `/ticket auto-setup`.',
                    ephemeral: true
                });
            }

            const updated = ticketConfig.updateTicketConfig(guild.id, patch);
            await ticketConfig.syncLivePanel(guild, client).catch(() => {});

            const embed = styledEmbed(client, {
                title: isEn ? '⚙️ Ticket Configuration Updated' : '⚙️ Configuration Tickets Mise à Jour',
                color: COLORS.SUCCESS
            }).addFields(
                { name: isEn ? '📁 Category' : '📁 Catégorie', value: updated.categoryId ? `<#${updated.categoryId}>` : '`—`', inline: true },
                { name: isEn ? '🛡️ Support Role' : '🛡️ Rôle Support', value: updated.supportRoleId ? `<@&${updated.supportRoleId}>` : '`—`', inline: true },
                { name: isEn ? '📜 Logs Channel' : '📜 Salon Logs', value: updated.logChannelId ? `<#${updated.logChannelId}>` : '`—`', inline: true },
                { name: isEn ? '🔢 Max / User' : '🔢 Max / Membre', value: `\`${updated.maxTicketsPerUser}\``, inline: true }
            );
            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        // 3. CUSTOM (STUDIO LIVE)
        if (sub === 'custom') {
            const view = ticketConfig.buildCustomizerView(guild, client);
            return interaction.reply({ ...view, ephemeral: true });
        }

        // 4. PANEL
        if (sub === 'panel') {
            const targetChannel = interaction.options.getChannel('salon') || channel;
            const style = interaction.options.getString('style');
            const title = interaction.options.getString('titre');
            const desc = interaction.options.getString('description');
            const color = interaction.options.getString('couleur');
            const banner = interaction.options.getString('banniere');

            const patch = {};
            if (style) patch.panelStyle = style;
            if (title) patch.panelTitle = title;
            if (desc) patch.panelDescription = desc;
            if (color) patch.panelColor = ticketConfig.formatHexColor(color);
            if (banner && ticketConfig.isValidUrl(banner)) patch.panelBanner = banner;

            if (Object.keys(patch).length > 0) {
                ticketConfig.updateTicketConfig(guild.id, patch);
            }

            const panelPayload = ticketConfig.buildTicketPanel(guild, client);
            const sentMsg = await targetChannel.send(panelPayload);
            ticketConfig.updateTicketConfig(guild.id, {
                panelChannelId: targetChannel.id,
                panelMessageId: sentMsg.id
            });

            return interaction.reply({
                content: isEn
                    ? `✅ Styled ticket panel deployed in ${targetChannel}! Use \`/ticket custom\` anytime to edit it live.`
                    : `✅ Panneau de tickets stylisé déployé dans ${targetChannel} ! Utilise \`/ticket custom\` pour le personnaliser en direct.`,
                ephemeral: true
            });
        }

        // 5. CATEGORY-ADD
        if (sub === 'category-add') {
            const label = interaction.options.getString('nom');
            const description = interaction.options.getString('description');
            const emoji = interaction.options.getString('emoji') || '🎫';
            const role = interaction.options.getRole('role');
            const color = interaction.options.getString('couleur') || '#ED4245';
            const prefix = interaction.options.getString('prefixe');
            const buttonStyle = interaction.options.getString('style_bouton') || 'Primary';

            const res = ticketConfig.addCategory(guild.id, {
                label,
                description,
                emoji,
                roleId: role?.id || null,
                color,
                prefix,
                buttonStyle
            });

            if (!res.ok) {
                return interaction.reply({
                    content: isEn ? '❌ Maximum limit of 10 categories reached.' : '❌ Limite maximale de 10 catégories atteinte.',
                    ephemeral: true
                });
            }

            const synced = await ticketConfig.syncLivePanel(guild, client).catch(() => false);
            const embed = styledEmbed(client, {
                title: isEn ? '✅ Ticket Category Added' : '✅ Catégorie de Ticket Ajoutée',
                description: `${ticketConfig.safeEmoji(res.category.emoji)} **${res.category.label}** (\`${res.category.id}\`)\n> ${res.category.description}\n\n` +
                    `• ${isEn ? 'Prefix' : 'Préfixe'} : \`${res.category.prefix}-XXXX\`\n` +
                    `• ${isEn ? 'Color' : 'Couleur'} : \`${res.category.color}\`\n` +
                    `• ${isEn ? 'Role Ping' : 'Rôle Notifié'} : ${role ? `${role}` : (isEn ? '*Default support*' : '*Support par défaut*')}` +
                    (synced ? (isEn ? '\n\n🔄 *Live panel updated automatically!*' : '\n\n🔄 *Panneau en direct mis à jour automatiquement !*') : ''),
                color: ticketConfig.parseHexColor(res.category.color, COLORS.SUCCESS)
            });
            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        // 6. CATEGORY-REMOVE
        if (sub === 'category-remove') {
            const catId = interaction.options.getString('categorie');
            const res = ticketConfig.removeCategory(guild.id, catId);
            if (!res.ok) {
                const msg = res.error === 'LAST_CATEGORY'
                    ? (isEn ? '❌ You must keep at least 1 ticket category.' : '❌ Vous devez conserver au moins 1 catégorie de ticket.')
                    : (isEn ? '❌ Category not found.' : '❌ Catégorie introuvable.');
                return interaction.reply({ content: msg, ephemeral: true });
            }

            const synced = await ticketConfig.syncLivePanel(guild, client).catch(() => false);
            return interaction.reply({
                content: isEn
                    ? `🗑️ Category \`${catId}\` removed.${synced ? ' Live panel synced!' : ''}`
                    : `🗑️ Catégorie \`${catId}\` supprimée.${synced ? ' Panneau en direct mis à jour !' : ''}`,
                ephemeral: true
            });
        }

        // 7. CATEGORY-LIST
        if (sub === 'category-list') {
            const conf = ticketConfig.getTicketConfig(guild.id);
            const lines = conf.categories.map((c, idx) =>
                `\`#${idx + 1}\` ${ticketConfig.safeEmoji(c.emoji)} **${c.label}** (\`${c.id}\`)\n> ${c.description || '—'} • \`${c.prefix}-\` • \`${c.color}\`${c.roleId ? ` • <@&${c.roleId}>` : ''}`
            );

            const embed = styledEmbed(client, {
                title: isEn ? `📂 Ticket Categories (${conf.categories.length}/10)` : `📂 Catégories de Tickets (${conf.categories.length}/10)`,
                description: `${DIVIDER}\n${lines.join('\n\n')}`,
                color: ticketConfig.parseHexColor(conf.panelColor, COLORS.ACCENT)
            });
            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        // 8. CATEGORY-RESET
        if (sub === 'category-reset') {
            ticketConfig.resetCategories(guild.id);
            const synced = await ticketConfig.syncLivePanel(guild, client).catch(() => false);
            return interaction.reply({
                content: isEn
                    ? `🔄 Default ticket categories restored.${synced ? ' Live panel synced!' : ''}`
                    : `🔄 Les 4 catégories de tickets par défaut ont été restaurées.${synced ? ' Panneau en direct synchronisé !' : ''}`,
                ephemeral: true
            });
        }

        // 9. STATS
        if (sub === 'stats') {
            const conf = ticketConfig.getTicketConfig(guild.id);
            const activeTickets = guild.channels.cache.filter(c => ticketManager.isTicketChannel(c));

            const embed = styledEmbed(client, {
                title: isEn ? `📊 Ticket System Dashboard — ${guild.name}` : `📊 Tableau de Bord Tickets — ${guild.name}`,
                description: `${DIVIDER}`,
                color: ticketConfig.parseHexColor(conf.panelColor, COLORS.ACCENT)
            }).addFields(
                { name: isEn ? '🎫 Total Created' : '🎫 Total Créés', value: `**\`${conf.ticketCounter}\`**`, inline: true },
                { name: isEn ? '🟢 Currently Open' : '🟢 Ouverts Actuellement', value: `**\`${activeTickets.size}\`**`, inline: true },
                { name: isEn ? '📂 Categories' : '📂 Catégories', value: `**\`${conf.categories.length}/10\`**`, inline: true },
                { name: isEn ? '📁 Ticket Category' : '📁 Catégorie', value: conf.categoryId ? `<#${conf.categoryId}>` : '🔴 `Non définie`', inline: true },
                { name: isEn ? '📩 Live Panel' : '📩 Panel Déployé', value: conf.panelChannelId ? `<#${conf.panelChannelId}>` : '`—`', inline: true },
                { name: isEn ? '📜 Logs Channel' : '📜 Salon Logs', value: conf.logChannelId ? `<#${conf.logChannelId}>` : '`—`', inline: true },
                { name: isEn ? '🛡️ Support Role' : '🛡️ Rôle Support', value: conf.supportRoleId ? `<@&${conf.supportRoleId}>` : '`—`', inline: true },
                { name: isEn ? '⚙️ Panel Style' : '⚙️ Style Panel', value: conf.panelStyle === 'buttons' ? '🔘 `Boutons`' : '📋 `Menu`', inline: true },
                { name: isEn ? '🔢 Max / User' : '🔢 Max / Membre', value: `\`${conf.maxTicketsPerUser}\``, inline: true }
            );
            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        // 10. CLOSE
        if (sub === 'close') {
            if (!ticketManager.isTicketChannel(channel)) {
                return interaction.reply({
                    content: isEn
                        ? '❌ This command can only be executed inside a ticket channel.'
                        : '❌ Cette commande peut uniquement être utilisée dans un salon de ticket.',
                    ephemeral: true
                });
            }
            return ticketManager.closeTicket(interaction, client);
        }

        // 11. ADD
        if (sub === 'add') {
            if (!ticketManager.isTicketChannel(channel)) {
                return interaction.reply({
                    content: isEn
                        ? '❌ This command can only be executed inside a ticket channel.'
                        : '❌ Cette commande peut uniquement être utilisée dans un salon de ticket.',
                    ephemeral: true
                });
            }

            const targetUser = interaction.options.getUser('membre');
            await channel.permissionOverwrites.edit(targetUser.id, {
                ViewChannel: true,
                SendMessages: true,
                ReadMessageHistory: true,
                AttachFiles: true,
                EmbedLinks: true
            });

            return interaction.reply({
                content: isEn
                    ? `✅ ${targetUser} has been granted access to this ticket.`
                    : `✅ ${targetUser} a été ajouté au ticket avec succès.`
            });
        }

        // 12. REMOVE
        if (sub === 'remove') {
            if (!ticketManager.isTicketChannel(channel)) {
                return interaction.reply({
                    content: isEn
                        ? '❌ This command can only be executed inside a ticket channel.'
                        : '❌ Cette commande peut uniquement être utilisée dans un salon de ticket.',
                    ephemeral: true
                });
            }

            const targetUser = interaction.options.getUser('membre');
            await channel.permissionOverwrites.delete(targetUser.id).catch(() => {});

            return interaction.reply({
                content: isEn
                    ? `✅ ${targetUser} has been removed from this ticket.`
                    : `✅ ${targetUser} a été retiré du ticket.`
            });
        }

        // 13. RENAME
        if (sub === 'rename') {
            if (!ticketManager.isTicketChannel(channel)) {
                return interaction.reply({
                    content: isEn
                        ? '❌ This command can only be executed inside a ticket channel.'
                        : '❌ Cette commande peut uniquement être utilisée dans un salon de ticket.',
                    ephemeral: true
                });
            }

            const rawName = interaction.options.getString('nom').toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
            const finalName = rawName || 'ticket';
            await channel.setName(finalName).catch(() => {});

            return interaction.reply({
                content: isEn
                    ? `✏️ Ticket channel renamed to **\`${finalName}\`**!`
                    : `✏️ Salon du ticket renommé en **\`${finalName}\`** !`
            });
        }
    }
};
