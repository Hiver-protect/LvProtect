const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder,
    ChannelType
} = require('discord.js');
const { getConfig, updateConfig } = require('../modules/guildConfig');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('protect')
        .setDescription('Protection avancée des salons, catégories, rôles et paramètres du serveur')
        .setDescriptionLocalizations({
            'en-US': 'Advanced protection for channels, categories, roles and server settings',
            'en-GB': 'Advanced protection for channels, categories, roles and server settings'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)

        // 1. SERVER
        .addSubcommand(sub =>
            sub.setName('server')
                .setDescription('Activer ou désactiver le bouclier global du serveur (anti-rename, anti-webhook, anti-escalade)')
                .setDescriptionLocalizations({
                    'en-US': 'Toggle global server guard (anti-rename, anti-webhook, anti-escalation)',
                    'en-GB': 'Toggle global server guard (anti-rename, anti-webhook, anti-escalation)'
                })
                .addBooleanOption(opt =>
                    opt.setName('activer')
                        .setDescription('Activer (True) ou désactiver (False) la protection serveur')
                        .setDescriptionLocalizations({
                            'en-US': 'Enable (True) or disable (False) server guard',
                            'en-GB': 'Enable (True) or disable (False) server guard'
                        })
                        .setRequired(true)))

        // 2. CHANNEL
        .addSubcommand(sub =>
            sub.setName('channel')
                .setDescription('Protéger un salon spécifique contre la suppression ou modification non autorisée')
                .setDescriptionLocalizations({
                    'en-US': 'Protect a specific channel against unauthorized deletion or edits',
                    'en-GB': 'Protect a specific channel against unauthorized deletion or edits'
                })
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon à protéger ou déprotéger')
                        .setDescriptionLocalizations({
                            'en-US': 'Channel to protect or unprotect',
                            'en-GB': 'Channel to protect or unprotect'
                        })
                        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildVoice, ChannelType.GuildAnnouncement, ChannelType.GuildForum)
                        .setRequired(true))
                .addBooleanOption(opt =>
                    opt.setName('activer')
                        .setDescription('Activer (True) ou retirer (False) la protection (Défaut: True)')
                        .setDescriptionLocalizations({
                            'en-US': 'Enable (True) or remove (False) protection (Default: True)',
                            'en-GB': 'Enable (True) or remove (False) protection (Default: True)'
                        })
                        .setRequired(false)))

        // 3. CATEGORY
        .addSubcommand(sub =>
            sub.setName('category')
                .setDescription('Protéger une catégorie entière et tous ses salons enfants')
                .setDescriptionLocalizations({
                    'en-US': 'Protect an entire category and all channels inside it',
                    'en-GB': 'Protect an entire category and all channels inside it'
                })
                .addChannelOption(opt =>
                    opt.setName('categorie')
                        .setDescription('Catégorie à verrouiller sous bouclier')
                        .setDescriptionLocalizations({
                            'en-US': 'Category to place under shield protection',
                            'en-GB': 'Category to place under shield protection'
                        })
                        .addChannelTypes(ChannelType.GuildCategory)
                        .setRequired(true))
                .addBooleanOption(opt =>
                    opt.setName('activer')
                        .setDescription('Activer (True) ou retirer (False) la protection (Défaut: True)')
                        .setDescriptionLocalizations({
                            'en-US': 'Enable (True) or remove (False) protection (Default: True)',
                            'en-GB': 'Enable (True) or remove (False) protection (Default: True)'
                        })
                        .setRequired(false)))

        // 4. WHITELIST
        .addSubcommand(sub =>
            sub.setName('whitelist')
                .setDescription('Gérer la liste blanche des administrateurs de confiance (Owner uniquement)')
                .setDescriptionLocalizations({
                    'en-US': 'Manage trusted administrators whitelist (Owner only)',
                    'en-GB': 'Manage trusted administrators whitelist (Owner only)'
                })
                .addStringOption(opt =>
                    opt.setName('action')
                        .setDescription('Action à effectuer sur la liste blanche')
                        .setDescriptionLocalizations({
                            'en-US': 'Action to perform on whitelist',
                            'en-GB': 'Action to perform on whitelist'
                        })
                        .setRequired(true)
                        .addChoices(
                            { name: '➕ Ajouter / Add', value: 'add' },
                            { name: '➖ Retirer / Remove', value: 'remove' },
                            { name: '📋 Liste / List', value: 'list' }
                        ))
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Utilisateur à ajouter ou retirer')
                        .setDescriptionLocalizations({
                            'en-US': 'User to add or remove',
                            'en-GB': 'User to add or remove'
                        })
                        .setRequired(false)))

        // 5. STATUS
        .addSubcommand(sub =>
            sub.setName('status')
                .setDescription('Afficher l\'état complet des protections serveur, catégories et salons')
                .setDescriptionLocalizations({
                    'en-US': 'Display full status of server, category and channel protections',
                    'en-GB': 'Display full status of server, category and channel protections'
                })),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';
        const config = getConfig(guild.id) || {};

        // 1. SERVER GUARD
        if (sub === 'server') {
            const enable = interaction.options.getBoolean('activer');
            updateConfig(guild.id, 'protectServer', enable);

            const embed = new EmbedBuilder()
                .setColor(enable ? 0x2ecc71 : 0xe67e22)
                .setTitle(enable
                    ? (isEn ? '🛡️ Server Guard Activated' : '🛡️ Bouclier Serveur Activé')
                    : (isEn ? '⚠️ Server Guard Disabled' : '⚠️ Bouclier Serveur Désactivé'))
                .setDescription(
                    enable
                        ? (isEn
                            ? 'The server is now under maximum real-time guard:\n• **Anti-Server Rename & Settings Rollback**\n• **Anti-Role Privilege Escalation**\n• **Anti-Webhook Nuke**\n• **Anti-Mass Channel Creation**\n\n*Only the Server Owner and `/protect whitelist` users can perform critical changes.*'
                            : 'Le serveur est désormais sous bouclier maximal en temps réel :\n• **Anti-Modification Nom & Paramètres Serveur**\n• **Anti-Escalade de Permissions Rôles**\n• **Anti-Webhook Malveillant**\n• **Anti-Création Massive de Salons**\n\n*Seuls le Propriétaire et les utilisateurs `/protect whitelist` peuvent modifier ces paramètres.*')
                        : (isEn ? 'Global Server Guard has been disabled.' : 'La protection globale du serveur a été désactivée.')
                )
                .setFooter({ text: 'ShieldGuard ServerGuard Core', iconURL: client.user.displayAvatarURL() })
                .setTimestamp();

            return interaction.reply({ embeds: [embed] });
        }

        // 2. CHANNEL PROTECTION
        if (sub === 'channel') {
            const channel = interaction.options.getChannel('salon');
            const enable = interaction.options.getBoolean('activer') ?? true;
            let list = Array.isArray(config.protectedChannels) ? [...config.protectedChannels] : [];

            if (enable) {
                if (!list.includes(channel.id)) list.push(channel.id);
            } else {
                list = list.filter(id => id !== channel.id);
            }
            updateConfig(guild.id, 'protectedChannels', list);

            const embed = new EmbedBuilder()
                .setColor(enable ? 0x2ecc71 : 0xe67e22)
                .setTitle(enable
                    ? (isEn ? '🔒 Channel Protected' : '🔒 Salon Protégé')
                    : (isEn ? '🔓 Channel Protection Removed' : '🔓 Protection du Salon Retirée'))
                .setDescription(
                    enable
                        ? (isEn
                            ? `${channel} is now protected against unauthorized edits and deletions (instant auto-restore enabled).`
                            : `${channel} est désormais protégé contre toute modification ou suppression non autorisée (restauration automatique active).`)
                        : (isEn
                            ? `${channel} is no longer under channel lock protection.`
                            : `${channel} n'est plus verrouillé sous protection.`)
                )
                .setTimestamp();

            return interaction.reply({ embeds: [embed] });
        }

        // 3. CATEGORY PROTECTION
        if (sub === 'category') {
            const category = interaction.options.getChannel('categorie');
            const enable = interaction.options.getBoolean('activer') ?? true;
            let list = Array.isArray(config.protectedCategories) ? [...config.protectedCategories] : [];

            if (enable) {
                if (!list.includes(category.id)) list.push(category.id);
            } else {
                list = list.filter(id => id !== category.id);
            }
            updateConfig(guild.id, 'protectedCategories', list);

            const childCount = guild.channels.cache.filter(c => c.parentId === category.id).size;
            const embed = new EmbedBuilder()
                .setColor(enable ? 0x2ecc71 : 0xe67e22)
                .setTitle(enable
                    ? (isEn ? '🔒 Category Protected' : '🔒 Catégorie Protégée')
                    : (isEn ? '🔓 Category Protection Removed' : '🔓 Protection Catégorie Retirée'))
                .setDescription(
                    enable
                        ? (isEn
                            ? `Category **${category.name}** and its **${childCount} child channel(s)** are now locked under real-time auto-recovery protection.`
                            : `La catégorie **${category.name}** ainsi que ses **${childCount} salon(s) enfant(s)** sont désormais protégés avec restauration automatique en temps réel.`)
                        : (isEn
                            ? `Category **${category.name}** is no longer under protection.`
                            : `La catégorie **${category.name}** n'est plus sous protection.`)
                )
                .setTimestamp();

            return interaction.reply({ embeds: [embed] });
        }

        // 4. WHITELIST
        if (sub === 'whitelist') {
            const action = interaction.options.getString('action');
            const target = interaction.options.getUser('membre');
            let wl = Array.isArray(config.protectWhitelist) ? [...config.protectWhitelist] : [];

            if (action === 'list') {
                const display = wl.length
                    ? wl.map(id => `• <@${id}> (\`${id}\`)`).join('\n')
                    : (isEn ? '*Only the Server Owner is currently exempt.*' : '*Seul le propriétaire du serveur est actuellement exempté.*');

                return interaction.reply({
                    embeds: [
                        new EmbedBuilder()
                            .setColor(0xED4245)
                            .setTitle(isEn ? '🛡️ ServerGuard Trusted Whitelist' : '🛡️ Liste Blanche ServerGuard')
                            .setDescription(display)
                            .setTimestamp()
                    ],
                    ephemeral: true
                });
            }

            if (interaction.user.id !== guild.ownerId) {
                return interaction.reply({
                    content: isEn
                        ? '❌ Only the **Server Owner** can add or remove users from the Security Whitelist.'
                        : '❌ Seul le **Propriétaire du serveur** peut ajouter ou retirer des membres de la liste blanche de sécurité.',
                    ephemeral: true
                });
            }

            if (!target) {
                return interaction.reply({
                    content: isEn ? '❌ Please specify a member.' : '❌ Veuillez spécifier un membre.',
                    ephemeral: true
                });
            }

            if (action === 'add') {
                if (!wl.includes(target.id)) wl.push(target.id);
                updateConfig(guild.id, 'protectWhitelist', wl);
                return interaction.reply({
                    content: isEn
                        ? `✅ **${target.tag}** has been added to the ServerGuard Whitelist.`
                        : `✅ **${target.tag}** a été ajouté à la liste blanche ServerGuard.`,
                    ephemeral: true
                });
            }

            if (action === 'remove') {
                wl = wl.filter(id => id !== target.id);
                updateConfig(guild.id, 'protectWhitelist', wl);
                return interaction.reply({
                    content: isEn
                        ? `🗑️ **${target.tag}** has been removed from the ServerGuard Whitelist.`
                        : `🗑️ **${target.tag}** a été retiré de la liste blanche ServerGuard.`,
                    ephemeral: true
                });
            }
        }

        // 5. STATUS
        if (sub === 'status') {
            const protChans = (Array.isArray(config.protectedChannels) ? config.protectedChannels : [])
                .filter(id => guild.channels.cache.has(id));
            const protCats = (Array.isArray(config.protectedCategories) ? config.protectedCategories : [])
                .filter(id => guild.channels.cache.has(id));
            const wl = Array.isArray(config.protectWhitelist) ? config.protectWhitelist : [];

            const embed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(isEn ? '🛡️ ShieldGuard • ServerGuard Status' : '🛡️ ShieldGuard • État des Protections')
                .addFields(
                    {
                        name: isEn ? '🏰 Global Server Guard' : '🏰 Bouclier Global Serveur',
                        value: config.protectServer ? (isEn ? '🟢 **ACTIVE** (Anti-Rename, Anti-Webhook, Anti-Escalation)' : '🟢 **ACTIF** (Anti-Rename, Anti-Webhook, Anti-Escalade)') : (isEn ? '🔴 Disabled (`/protect server`)' : '🔴 Désactivé (`/protect server`)'),
                        inline: false
                    },
                    {
                        name: isEn ? `📁 Protected Categories (${protCats.length})` : `📁 Catégories Protégées (${protCats.length})`,
                        value: protCats.length ? protCats.map(id => `• **${guild.channels.cache.get(id)?.name}** (\`${id}\`)`).join('\n').slice(0, 1000) : (isEn ? '*None*' : '*Aucune*'),
                        inline: true
                    },
                    {
                        name: isEn ? `🔒 Protected Channels (${protChans.length})` : `🔒 Salons Protégés (${protChans.length})`,
                        value: protChans.length ? protChans.map(id => `• <#${id}>`).join('\n').slice(0, 1000) : (isEn ? '*None*' : '*Aucun*'),
                        inline: true
                    },
                    {
                        name: isEn ? `👑 Whitelisted Users (${wl.length})` : `👑 Liste Blanche (${wl.length})`,
                        value: wl.length ? wl.map(id => `<@${id}>`).join(', ').slice(0, 1000) : (isEn ? '*Server Owner only*' : '*Propriétaire uniquement*'),
                        inline: false
                    }
                )
                .setFooter({ text: 'ShieldGuard ServerGuard Engine', iconURL: client.user.displayAvatarURL() })
                .setTimestamp();

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }
    }
};
