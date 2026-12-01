const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ChannelSelectMenuBuilder,
    RoleSelectMenuBuilder,
    ChannelType,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} = require('discord.js');

const { getConfig, updateConfig } = require('../modules/guildConfig');
const { setLanguage } = require('../modules/i18n');
const vEngine = require('../modules/verificationEngine');
const welcomeConfig = require('../modules/welcomeConfig');
const lockdownStore = require('../modules/lockdownStore');

const RED_ACCENT = 0xED4245;
const BOT_VERSION = 'ShieldGuard v6.0';

/**
 * Construit l'Embed selon l'onglet actif et la langue configurée sur le serveur
 */
function buildTabEmbed(guild, activeTab, config, vConf, wConf, isLockdown) {
    const embed = new EmbedBuilder().setColor(RED_ACCENT);
    const isEn = (config.lang === 'en');

    if (activeTab === 'general') {
        const langLabel = isEn ? '🇬🇧 English · Server language active' : '🇫🇷 Français · Langue du serveur active';
        const nightModeLabel = config.nightMode === 'auto'
            ? (isEn ? '🌙 Automatic (11 PM - 7 AM)' : '🌙 Automatique (23h - 07h)')
            : (config.nightMode === true
                ? (isEn ? '🌙 Always Active (24/7)' : '🌙 Actif en permanence (24/7)')
                : (isEn ? '🔴 Disabled' : '🔴 Désactivé'));
        const tz = config.timezone || 'UTC+0';

        embed
            .setTitle('⚙️ Configuration')
            .setDescription(
                isEn
                    ? `**${BOT_VERSION}**\n\nSecurity settings for this server. Start with **Arrivals** (visual captcha, welcome) and **Protection** (anti-raid, honeypot).\nAll changes apply immediately.`
                    : `**${BOT_VERSION}**\n\nLes réglages de ShieldGuard pour ce serveur. Commencez par **Arrivées** (captcha visuel, bienvenue) et **Protection** (anti-raid, pot de miel).\nTout changement s'applique immédiatement.`
            )
            .addFields(
                { name: isEn ? '🔤 Language' : '🔤 Langue', value: `│ ${langLabel}`, inline: false },
                { name: isEn ? '🌙 Night Mode Watchdog' : '🌙 Mode Nuit (Vigilance 24/7)', value: `│ ${nightModeLabel}`, inline: false },
                { name: isEn ? '🔑 Permissions' : '🔑 Permissions', value: isEn ? '│ Integrations: native slash commands only (Administrator)' : '│ Intégrations : commandes slash natives (Administrateur)', inline: false },
                { name: isEn ? '🕒 Timezone' : '🕒 Fuseau horaire', value: `│ ${tz}`, inline: false }
            );
    }
    else if (activeTab === 'arrivees') {
        const captchaLabel = vConf?.enabled
            ? (isEn ? '🟢 Enabled · Visual PNG Captcha' : '🟢 Activé · Captcha Visuel PNG')
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const roleLabel = vConf?.roleId ? `<@&${vConf.roleId}>` : (isEn ? '🔴 No role configured' : '🔴 Aucun rôle configuré');
        const welcomeLabel = (wConf?.channelId && wConf.enabled !== false) ? `<#${wConf.channelId}>` : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const leaveChanId = wConf?.leaveChannelId || (wConf?.leaveEnabled !== false ? wConf?.channelId : null);
        const leaveLabel = (leaveChanId && wConf?.leaveEnabled !== false) ? `<#${leaveChanId}>` : (isEn ? '🔴 Disabled' : '🔴 Désactivé');

        embed
            .setTitle(isEn ? '⚙️ Configuration - Arrivals' : '⚙️ Configuration - Arrivées')
            .setDescription(
                isEn
                    ? `**${BOT_VERSION}**\n\nWelcome settings, visual captcha verification, and member screening.\nAll changes apply immediately.`
                    : `**${BOT_VERSION}**\n\nParamètres d'accueil, de vérification par captcha visuel et filtrage des nouveaux membres.\nTout changement s'applique immédiatement.`
            )
            .addFields(
                { name: isEn ? '🛡️ Captcha System' : '🛡️ Système Captcha', value: `│ ${captchaLabel}`, inline: false },
                { name: isEn ? '🏷️ Verified Role' : '🏷️ Rôle Membre Vérifié', value: `│ ${roleLabel}`, inline: false },
                { name: isEn ? '👋 Welcome Channel' : '👋 Salon de Bienvenue', value: `│ ${welcomeLabel}`, inline: false },
                { name: isEn ? '🚪 Leave Channel' : '🚪 Salon des Départs', value: `│ ${leaveLabel}`, inline: false }
            );
    }
    else if (activeTab === 'protection') {
        const antiRaidOn = config.antiRaid !== false;
        const thresh = config.raidThreshold || 6;
        const raidAction = config.raidAction || 'timeout';
        const raidLabel = antiRaidOn
            ? (isEn ? `🟢 Enabled · ${thresh} joins/15s (Action: \`${raidAction}\`)` : `🟢 Activé · ${thresh} arrivées/15s (Action : \`${raidAction}\`)`)
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const linkLabel = config.antiLink !== false
            ? (isEn ? '🟢 Enabled · Anti-invite, phishing & scam links' : '🟢 Activé · Anti-pub, phishing & liens suspects')
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const spamLabel = config.antiSpam !== false
            ? (isEn ? '🟢 Enabled · Anti-flood, Zalgo, Caps & Mass Mentions' : '🟢 Activé · Anti-flood, Zalgo, Majuscules & Mentions')
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const botLabel = (config.antiBot !== false && config.antiNuke !== false)
            ? (isEn ? '🟢 Enabled · Auto-kick rogue bots & Anti-Nuke' : '🟢 Activé · Expulsion faux bots & Anti-Nuke vérifié')
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const honeypotChan = config.honeypotChannel
            ? `<#${config.honeypotChannel}> (\`${config.honeypotAction || 'ban'}\`)`
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');

        embed
            .setTitle('⚙️ Configuration - Protection')
            .setDescription(
                isEn
                    ? `**${BOT_VERSION}**\n\nReal-time defense shields against raids, spam, phishing links, rogue bots, and traps.\nAll changes apply immediately.`
                    : `**${BOT_VERSION}**\n\nBoucliers de défense en temps réel contre les raids, spams, liens suspects, bots et pièges.\nTout changement s'applique immédiatement.`
            )
            .addFields(
                { name: isEn ? '🚨 24/7 Anti-Raid' : '🚨 Anti-Raid 24/7', value: `│ ${raidLabel}`, inline: false },
                { name: isEn ? '🔗 Anti-Invite & Phishing' : '🔗 Filtre Anti-Pub & Phishing', value: `│ ${linkLabel}`, inline: false },
                { name: isEn ? '📢 Anti-Spam & Zalgo' : '📢 Anti-Spam & Zalgo', value: `│ ${spamLabel}`, inline: false },
                { name: isEn ? '🤖 Anti-Bot Rogue & Nuke' : '🤖 Anti-Bot Rogue & Nuke', value: `│ ${botLabel}`, inline: false },
                { name: isEn ? '🍯 Honeypot Trap' : '🍯 Pot de Miel (Honeypot)', value: `│ ${honeypotChan}`, inline: false }
            );
    }
    else if (activeTab === 'moderation') {
        const logLabel = config.logChannel ? `<#${config.logChannel}>` : (isEn ? '🔴 No audit log channel configured' : '🔴 Aucun salon configuré');
        const warnLabel = config.warnTiers === 'strict'
            ? (isEn ? 'Strict (2 warns → 10m │ 3 → 1h │ 5 → Ban)' : 'Strict (2 warns → Mute 10m │ 3 → Mute 1h │ 5 → Ban)')
            : (isEn ? 'Standard (3 warns → 10m │ 5 → 1h │ 7 → Kick)' : 'Standard (3 warns → Mute 10m │ 5 → Mute 1h │ 7 → Kick)');
        const lockLabel = isLockdown
            ? (isEn ? '🔴 ACTIVE (All text channels locked)' : '🔴 ACTIF (Tous les salons texte sont fermés)')
            : (isEn ? '🟢 Normal access (Channels open)' : '🟢 Salons ouverts (Accès normal)');
        const alertsLabel = config.staffAlerts !== false
            ? (isEn ? '🟢 Enabled (Direct staff notifications)' : '🟢 Activées (Notifications en direct pour le staff)')
            : (isEn ? '🔴 Disabled' : '🔴 Désactivées');

        embed
            .setTitle(isEn ? '⚙️ Configuration - Moderation' : '⚙️ Configuration - Modération')
            .setDescription(
                isEn
                    ? `**${BOT_VERSION}**\n\nAudit tools, logging registry, progressive sanctions, and safe permission-preserving lockdown.\nAll changes apply immediately.`
                    : `**${BOT_VERSION}**\n\nOutils d'audit, registre des logs, sanctions progressives et confinement d'urgence avec restauration des permissions.\nTout changement s'applique immédiatement.`
            )
            .addFields(
                { name: isEn ? '📜 Audit Logs Channel' : '📜 Salon des Logs', value: `│ ${logLabel}`, inline: false },
                { name: isEn ? '⚠️ Warning Sanction Tiers' : '⚠️ Paliers de Sanctions (Warns)', value: `│ ${warnLabel}`, inline: false },
                { name: isEn ? '🔒 Emergency Lockdown' : '🔒 Confinement d\'urgence (Lockdown)', value: `│ ${lockLabel}`, inline: false },
                { name: isEn ? '🛡️ Staff Alerts' : '🛡️ Alertes Staff & Hiérarchie', value: `│ ${alertsLabel}`, inline: false }
            );
    }
    else if (activeTab === 'utilitaires') {
        const ticketLabel = config.ticketCategory ? `<#${config.ticketCategory}>` : (isEn ? '🔴 Not configured' : '🔴 Non configurée');
        const supportRoleLabel = config.supportRole ? `<@&${config.supportRole}>` : (isEn ? '⚪ Optional (Staff with Manage Channels)' : '⚪ Optionnel (Staff avec Gérer les salons)');
        const voiceHubLabel = config.voiceHubChannel ? `<#${config.voiceHubChannel}>` : (isEn ? '⚪ Off (`/voice setup`)' : '⚪ Inactif (`/voice setup`)');
        const guardLabel = config.protectServer ? (isEn ? '🟢 Active (`/protect`)' : '🟢 Actif (`/protect`)') : (isEn ? '⚪ Off (`/protect server`)' : '⚪ Inactif (`/protect server`)');
        const levelsLabel = config.levelsEnabled !== false ? (isEn ? '🟢 Enabled (`/level`)' : '🟢 Activé (`/level`)') : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const sbLabel = config.starboardChannel ? `<#${config.starboardChannel}>` : (isEn ? '⚪ Off (`/starboard`)' : '⚪ Inactif (`/starboard`)');

        embed
            .setTitle(isEn ? '⚙️ Configuration - Utilities' : '⚙️ Configuration - Utilitaires')
            .setDescription(
                isEn
                    ? `**${BOT_VERSION}**\n\nTicketing, Private Voice, ServerGuard, XP Levels, Starboard and 1-click security presets.\nAll changes apply immediately.`
                    : `**${BOT_VERSION}**\n\nTickets, Vocaux Privés, ServerGuard, Niveaux XP, Starboard et raccourcis de sécurité globale.\nTout changement s'applique immédiatement.`
            )
            .addFields(
                { name: isEn ? '🎫 Ticket Category' : '🎫 Catégorie Système de Tickets', value: `│ ${ticketLabel}`, inline: true },
                { name: isEn ? '👮 Ticket Support Role' : '👮 Rôle Staff Tickets', value: `│ ${supportRoleLabel}`, inline: true },
                { name: isEn ? '🔊 Private Voice Hub' : '🔊 Hub Vocaux Privés', value: `│ ${voiceHubLabel}`, inline: true },
                { name: isEn ? '🛡️ ServerGuard' : '🛡️ Protection Serveur', value: `│ ${guardLabel}`, inline: true },
                { name: isEn ? '🏆 XP & Levels' : '🏆 Niveaux XP', value: `│ ${levelsLabel}`, inline: true },
                { name: '⭐ Starboard', value: `│ ${sbLabel}`, inline: true },
                { name: isEn ? '⚡ 100% Full Shield' : '⚡ Bouclier Global 100%', value: isEn ? '│ Instantly activate all shields + ServerGuard at maximum security' : '│ Active instantanément tous les boucliers + ServerGuard au maximum', inline: false }
            );
    }

    return embed;
}

/**
 * Construit la rangée des 5 onglets du haut
 */
function buildRowTabs(activeTab, isEn = false) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('tab_general')
            .setLabel(isEn ? '📁 General' : '📁 Général')
            .setStyle(activeTab === 'general' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId('tab_arrivees')
            .setLabel(isEn ? '📁 Arrivals' : '📁 Arrivées')
            .setStyle(activeTab === 'arrivees' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId('tab_protection')
            .setLabel('📁 Protection')
            .setStyle(activeTab === 'protection' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId('tab_moderation')
            .setLabel(isEn ? '📁 Moderation' : '📁 Modération')
            .setStyle(activeTab === 'moderation' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId('tab_utilitaires')
            .setLabel(isEn ? '📁 Utilities' : '📁 Utilitaires')
            .setStyle(activeTab === 'utilitaires' ? ButtonStyle.Primary : ButtonStyle.Secondary)
    );
}

/**
 * Construit la rangée des boutons "Modifier" selon l'onglet actif
 */
function buildRowModifier(activeTab, isEn = false) {
    const row = new ActionRowBuilder();
    const modLabel = isEn ? 'Edit' : 'Modifier';

    if (activeTab === 'general') {
        row.addComponents(
            new ButtonBuilder().setCustomId('edit_langue').setLabel(`🔤 ${modLabel}`).setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_nightmode').setLabel(isEn ? '🌙 Night Mode' : '🌙 Mode Nuit').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_perms').setLabel(`🔑 ${modLabel}`).setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_fuseau').setLabel(`🕒 ${modLabel}`).setStyle(ButtonStyle.Primary)
        );
    } else if (activeTab === 'arrivees') {
        row.addComponents(
            new ButtonBuilder().setCustomId('edit_captcha').setLabel(`🛡️ ${modLabel}`).setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_role').setLabel(`🏷️ ${modLabel}`).setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_bienvenue').setLabel(`👋 ${modLabel}`).setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_depart').setLabel(`🚪 ${modLabel}`).setStyle(ButtonStyle.Primary)
        );
    } else if (activeTab === 'protection') {
        row.addComponents(
            new ButtonBuilder().setCustomId('edit_antiraid').setLabel('🚨 Anti-Raid').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_antilink').setLabel(isEn ? '🔗 Links' : '🔗 Liens').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_antispam').setLabel('📢 Spam').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_antibot').setLabel('🤖 Bot/Nuke').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_honeypot').setLabel(isEn ? '🍯 Honeypot' : '🍯 Pot de Miel').setStyle(ButtonStyle.Primary)
        );
    } else if (activeTab === 'moderation') {
        row.addComponents(
            new ButtonBuilder().setCustomId('edit_logs').setLabel(`📜 ${modLabel}`).setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_warns').setLabel(`⚠️ ${modLabel}`).setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_lockdown').setLabel(`🔒 ${modLabel}`).setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_alerts').setLabel(`🛡️ ${modLabel}`).setStyle(ButtonStyle.Primary)
        );
    } else if (activeTab === 'utilitaires') {
        row.addComponents(
            new ButtonBuilder().setCustomId('edit_tickets').setLabel(isEn ? '🎫 Category' : '🎫 Catégorie').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_support_role').setLabel(isEn ? '👮 Staff Role' : '👮 Rôle Staff').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_shield').setLabel('⚡ 100% Shield').setStyle(ButtonStyle.Success),
            new ButtonBuilder().setCustomId('edit_deploy').setLabel(isEn ? '🚀 Captcha' : '🚀 Captcha').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_reset').setLabel('🔄 Reset').setStyle(ButtonStyle.Secondary)
        );
    }

    return row;
}

/**
 * Construit la rangée du bas (Liens support, docs et personnalisation)
 */
function buildRowBottom(isEn = false) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setLabel(isEn ? 'Support Server' : 'Serveur Support')
            .setStyle(ButtonStyle.Link)
            .setURL('https://discord.gg/xzFhXQU9WR'),
        new ButtonBuilder()
            .setLabel('Documentation')
            .setStyle(ButtonStyle.Link)
            .setURL('https://discord.gg/xzFhXQU9WR'),
        new ButtonBuilder()
            .setCustomId('personnaliser')
            .setLabel(isEn ? '✦ Customize' : '✦ Personnaliser')
            .setStyle(ButtonStyle.Primary)
    );
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setting')
        .setDescription('Panneau de configuration interactif de ShieldGuard')
        .setDescriptionLocalizations({
            'en-US': 'Interactive ShieldGuard configuration dashboard',
            'en-GB': 'Interactive ShieldGuard configuration dashboard'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        const guild = interaction.guild;
        let activeTab = 'general';
        let currentPicker = null;

        const loadState = async () => {
            const config = getConfig(guild.id) || {};
            const vConf = await vEngine.getConfig(guild.id);
            const wConf = welcomeConfig.get(guild.id) || {};
            const isLockdown = lockdownStore.isLocked(guild.id);
            return { config, vConf, wConf, isLockdown };
        };

        const renderView = async () => {
            const { config, vConf, wConf, isLockdown } = await loadState();
            const isEn = (config.lang === 'en');

            const embed = buildTabEmbed(guild, activeTab, config, vConf, wConf, isLockdown);
            const rowTabs = buildRowTabs(activeTab, isEn);
            const rowModifier = buildRowModifier(activeTab, isEn);
            const rowBottom = buildRowBottom(isEn);

            const components = [rowTabs, rowModifier, rowBottom];

            if (currentPicker === 'role') {
                components.push(new ActionRowBuilder().addComponents(
                    new RoleSelectMenuBuilder()
                        .setCustomId('picker_role')
                        .setPlaceholder(isEn ? '🏷️ Select verified member role...' : '🏷️ Sélectionner le rôle membre vérifié...')
                ));
            } else if (currentPicker === 'support_role') {
                components.push(new ActionRowBuilder().addComponents(
                    new RoleSelectMenuBuilder()
                        .setCustomId('picker_support_role')
                        .setPlaceholder(isEn ? '👮 Select ticket staff support role...' : '👮 Sélectionner le rôle staff pour les tickets...')
                ));
            } else if (currentPicker === 'bienvenue') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_bienvenue')
                        .setPlaceholder(isEn ? '👋 Select welcome channel...' : '👋 Sélectionner le salon de bienvenue...')
                        .setChannelTypes(ChannelType.GuildText)
                ));
            } else if (currentPicker === 'depart') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_depart')
                        .setPlaceholder(isEn ? '🚪 Select leave channel...' : '🚪 Sélectionner le salon des départs...')
                        .setChannelTypes(ChannelType.GuildText)
                ));
            } else if (currentPicker === 'logs') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_logs')
                        .setPlaceholder(isEn ? '📜 Select audit logs channel...' : '📜 Sélectionner le salon de logs d\'audit...')
                        .setChannelTypes(ChannelType.GuildText)
                ));
            } else if (currentPicker === 'tickets') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_tickets')
                        .setPlaceholder(isEn ? '🎫 Select ticket category...' : '🎫 Sélectionner la catégorie des tickets...')
                        .setChannelTypes(ChannelType.GuildCategory)
                ));
            } else if (currentPicker === 'deploy') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_deploy')
                        .setPlaceholder(isEn ? '🚀 Select where to deploy verification...' : '🚀 Sélectionner où déployer le panneau Captcha...')
                        .setChannelTypes(ChannelType.GuildText)
                ));
            } else if (currentPicker === 'honeypot') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_honeypot')
                        .setPlaceholder(isEn ? '🍯 Select honeypot trap channel...' : '🍯 Sélectionner le salon piège Pot de Miel...')
                        .setChannelTypes(ChannelType.GuildText)
                ));
            }

            return { embeds: [embed], components, ephemeral: true };
        };

        const initialView = await renderView();
        const reply = await interaction.reply(initialView);

        const collector = reply.createMessageComponentCollector({
            time: 30 * 60 * 1000
        });

        collector.on('collect', async (i) => {
            if (i.user.id !== interaction.user.id) {
                const cfg = getConfig(guild.id) || {};
                const isEn = cfg.lang === 'en';
                return i.reply({
                    content: isEn
                        ? "❌ Only the administrator who opened this panel can interact with it."
                        : "❌ Seul l'administrateur ayant ouvert ce panneau peut l'utiliser.",
                    ephemeral: true
                }).catch(() => { });
            }

            const id = i.customId;

            // 1. CHANGEMENT D'ONGLETS DU HAUT
            if (id.startsWith('tab_')) {
                activeTab = id.replace('tab_', '');
                currentPicker = null;
                const nextView = await renderView();
                return await i.update(nextView).catch(() => { });
            }

            // 2. BOUTON PERSONNALISER (MODAL)
            if (id === 'personnaliser') {
                const config = getConfig(guild.id) || {};
                const wConf = welcomeConfig.get(guild.id) || {};
                const isEn = (config.lang === 'en');

                const modal = new ModalBuilder()
                    .setCustomId('modal_personnaliser')
                    .setTitle(isEn ? '✦ ShieldGuard Customization' : '✦ Personnalisation ShieldGuard');

                const inputWelcome = new TextInputBuilder()
                    .setCustomId('modal_welcome')
                    .setLabel(isEn ? 'Custom Welcome Message' : 'Message de Bienvenue')
                    .setStyle(TextInputStyle.Paragraph)
                    .setPlaceholder('Bienvenue {user} sur {server} !')
                    .setValue((wConf.message || '').slice(0, 500))
                    .setRequired(false);

                const inputLeave = new TextInputBuilder()
                    .setCustomId('modal_leave')
                    .setLabel(isEn ? 'Custom Leave Message' : 'Message de Départ')
                    .setStyle(TextInputStyle.Paragraph)
                    .setPlaceholder('Au revoir {user}...')
                    .setValue((wConf.leaveMessage || '').slice(0, 500))
                    .setRequired(false);

                const inputRaid = new TextInputBuilder()
                    .setCustomId('modal_raid')
                    .setLabel(isEn ? 'Anti-Raid Threshold (Joins in 15s)' : 'Seuil Anti-Raid (Arrivées en 15s)')
                    .setStyle(TextInputStyle.Short)
                    .setPlaceholder('6')
                    .setValue(String(config.raidThreshold || 6))
                    .setRequired(false);

                const inputRaidAction = new TextInputBuilder()
                    .setCustomId('modal_raid_action')
                    .setLabel(isEn ? 'Anti-Raid Action (timeout / kick / lockdown)' : 'Action Anti-Raid (timeout / kick / lockdown)')
                    .setStyle(TextInputStyle.Short)
                    .setPlaceholder('timeout')
                    .setValue(String(config.raidAction || 'timeout'))
                    .setRequired(false);

                modal.addComponents(
                    new ActionRowBuilder().addComponents(inputWelcome),
                    new ActionRowBuilder().addComponents(inputLeave),
                    new ActionRowBuilder().addComponents(inputRaid),
                    new ActionRowBuilder().addComponents(inputRaidAction)
                );

                await i.showModal(modal);

                try {
                    const submitted = await i.awaitModalSubmit({
                        filter: (m) => m.customId === 'modal_personnaliser' && m.user.id === interaction.user.id,
                        time: 3 * 60 * 1000
                    });

                    const newW = submitted.fields.getTextInputValue('modal_welcome').trim();
                    const newL = submitted.fields.getTextInputValue('modal_leave').trim();
                    const newR = parseInt(submitted.fields.getTextInputValue('modal_raid').trim(), 10);
                    const newAction = submitted.fields.getTextInputValue('modal_raid_action').trim().toLowerCase();

                    const currW = welcomeConfig.get(guild.id) || {};
                    welcomeConfig.set(guild.id, {
                        ...currW,
                        message: newW || currW.message,
                        leaveMessage: newL || currW.leaveMessage
                    });

                    if (!isNaN(newR) && newR >= 2 && newR <= 30) {
                        updateConfig(guild.id, 'raidThreshold', newR);
                    }
                    if (['timeout', 'kick', 'lockdown'].includes(newAction)) {
                        updateConfig(guild.id, 'raidAction', newAction);
                    }

                    const nextView = await renderView();
                    await submitted.reply({
                        content: isEn ? '✅ Custom parameters saved successfully!' : '✅ Paramètres personnalisés sauvegardés avec succès !',
                        ephemeral: true
                    }).catch(() => { });

                    return await interaction.editReply(nextView).catch(() => { });
                } catch {
                    return;
                }
            }

            // 3. BOUTONS MODIFIER - ONGLET GÉNÉRAL
            if (id === 'edit_langue') {
                const cfg = getConfig(guild.id) || {};
                const nextLang = cfg.lang === 'en' ? 'fr' : 'en';
                setLanguage(guild.id, nextLang);
                currentPicker = null;
            } else if (id === 'edit_nightmode') {
                const cfg = getConfig(guild.id) || {};
                const nextMode = !cfg.nightMode ? 'auto' : (cfg.nightMode === 'auto' ? true : false);
                updateConfig(guild.id, 'nightMode', nextMode);
                currentPicker = null;
            } else if (id === 'edit_perms') {
                const cfg = getConfig(guild.id) || {};
                const isEn = (cfg.lang === 'en');
                return await i.reply({
                    content: isEn
                        ? '🔑 **ShieldGuard Permissions:**\n• Only server Administrators have access to this dashboard.\n• All operations are secured via Discord native Slash Commands.'
                        : '🔑 **Permissions ShieldGuard :**\n• Seuls les administrateurs ont accès au panneau de commande.\n• Toutes les interactions sont gérées par les Slash Commands sécurisées de Discord.',
                    ephemeral: true
                }).catch(() => { });
            } else if (id === 'edit_fuseau') {
                const list = ['UTC+0', 'UTC+1 (Paris)', 'UTC+2', 'UTC-5 (EST)'];
                const cfg = getConfig(guild.id);
                const idx = list.indexOf(cfg.timezone || 'UTC+0');
                updateConfig(guild.id, 'timezone', list[(idx + 1) % list.length]);
                currentPicker = null;
            }

            // 4. BOUTONS MODIFIER - ONGLET ARRIVÉES
            else if (id === 'edit_captcha') {
                const v = await vEngine.getConfig(guild.id);
                await vEngine.saveConfig(guild.id, { enabled: !v.enabled });
                currentPicker = null;
            } else if (id === 'edit_role') {
                currentPicker = currentPicker === 'role' ? null : 'role';
            } else if (id === 'edit_bienvenue') {
                currentPicker = currentPicker === 'bienvenue' ? null : 'bienvenue';
            } else if (id === 'edit_depart') {
                currentPicker = currentPicker === 'depart' ? null : 'depart';
            }

            // 5. BOUTONS MODIFIER - ONGLET PROTECTION
            else if (id === 'edit_antiraid') {
                const cfg = getConfig(guild.id);
                const current = cfg.raidThreshold || 6;
                const next = current === 6 ? 4 : (current === 4 ? 2 : 6);
                updateConfig(guild.id, 'raidThreshold', next);
                updateConfig(guild.id, 'antiRaid', true);
                currentPicker = null;
            } else if (id === 'edit_antilink') {
                const cfg = getConfig(guild.id);
                updateConfig(guild.id, 'antiLink', cfg.antiLink === false);
                currentPicker = null;
            } else if (id === 'edit_antispam') {
                const cfg = getConfig(guild.id);
                const n = cfg.antiSpam === false;
                updateConfig(guild.id, 'antiSpam', n);
                updateConfig(guild.id, 'antiMention', n);
                currentPicker = null;
            } else if (id === 'edit_antibot') {
                const cfg = getConfig(guild.id);
                const n = (cfg.antiBot === false || cfg.antiNuke === false);
                updateConfig(guild.id, 'antiBot', n);
                updateConfig(guild.id, 'antiNuke', n);
                currentPicker = null;
            } else if (id === 'edit_honeypot') {
                currentPicker = currentPicker === 'honeypot' ? null : 'honeypot';
            }

            // 6. BOUTONS MODIFIER - ONGLET MODÉRATION
            else if (id === 'edit_logs') {
                currentPicker = currentPicker === 'logs' ? null : 'logs';
            } else if (id === 'edit_warns') {
                const cfg = getConfig(guild.id);
                updateConfig(guild.id, 'warnTiers', cfg.warnTiers === 'strict' ? 'standard' : 'strict');
                currentPicker = null;
            } else if (id === 'edit_lockdown') {
                if (lockdownStore.isLocked(guild.id)) {
                    await lockdownStore.unlockGuild(guild);
                } else {
                    await lockdownStore.lockGuild(guild);
                }
                currentPicker = null;
            } else if (id === 'edit_alerts') {
                const cfg = getConfig(guild.id);
                updateConfig(guild.id, 'staffAlerts', cfg.staffAlerts === false);
                currentPicker = null;
            }

            // 7. BOUTONS MODIFIER - ONGLET UTILITAIRES
            else if (id === 'edit_tickets') {
                currentPicker = currentPicker === 'tickets' ? null : 'tickets';
            } else if (id === 'edit_support_role') {
                currentPicker = currentPicker === 'support_role' ? null : 'support_role';
            } else if (id === 'edit_shield') {
                updateConfig(guild.id, 'antiRaid', true);
                updateConfig(guild.id, 'antiBot', true);
                updateConfig(guild.id, 'antiNuke', true);
                updateConfig(guild.id, 'antiLink', true);
                updateConfig(guild.id, 'antiSpam', true);
                updateConfig(guild.id, 'antiMention', true);
                updateConfig(guild.id, 'protectServer', true);
                updateConfig(guild.id, 'raidThreshold', 4);
                updateConfig(guild.id, 'nightMode', 'auto');
                updateConfig(guild.id, 'warnTiers', 'strict');
                updateConfig(guild.id, 'staffAlerts', true);

                const v = await vEngine.getConfig(guild.id);
                if (v.roleId) {
                    await vEngine.saveConfig(guild.id, { enabled: true });
                }
                currentPicker = null;
            } else if (id === 'edit_deploy') {
                currentPicker = currentPicker === 'deploy' ? null : 'deploy';
            } else if (id === 'edit_reset') {
                updateConfig(guild.id, 'antiRaid', true);
                updateConfig(guild.id, 'antiBot', true);
                updateConfig(guild.id, 'antiNuke', true);
                updateConfig(guild.id, 'antiLink', true);
                updateConfig(guild.id, 'antiSpam', true);
                updateConfig(guild.id, 'antiMention', true);
                updateConfig(guild.id, 'raidThreshold', 6);
                updateConfig(guild.id, 'raidAction', 'timeout');
                updateConfig(guild.id, 'warnTiers', 'standard');
                updateConfig(guild.id, 'nightMode', false);
                currentPicker = null;
            }

            // 8. SÉLECTION DANS LES MENUS DÉROULANTS (PICKERS)
            else if (id === 'picker_role' && i.values?.length) {
                updateConfig(guild.id, 'verifiedRole', i.values[0]);
                await vEngine.saveConfig(guild.id, { roleId: i.values[0], enabled: true });
                currentPicker = null;
            } else if (id === 'picker_support_role' && i.values?.length) {
                updateConfig(guild.id, 'supportRole', i.values[0]);
                currentPicker = null;
            } else if (id === 'picker_bienvenue' && i.values?.length) {
                const existing = welcomeConfig.get(guild.id) || {};
                welcomeConfig.set(guild.id, { ...existing, channelId: i.values[0], enabled: true });
                currentPicker = null;
            } else if (id === 'picker_depart' && i.values?.length) {
                const existing = welcomeConfig.get(guild.id) || {};
                welcomeConfig.set(guild.id, { ...existing, leaveChannelId: i.values[0], leaveEnabled: true });
                currentPicker = null;
            } else if (id === 'picker_logs' && i.values?.length) {
                updateConfig(guild.id, 'logChannel', i.values[0]);
                currentPicker = null;
            } else if (id === 'picker_tickets' && i.values?.length) {
                updateConfig(guild.id, 'ticketCategory', i.values[0]);
                currentPicker = null;
            } else if (id === 'picker_deploy' && i.values?.length) {
                const ch = guild.channels.cache.get(i.values[0]);
                if (ch && ch.isTextBased()) {
                    await vEngine.sendVerificationPanel(ch);
                }
                currentPicker = null;
            } else if (id === 'picker_honeypot' && i.values?.length) {
                updateConfig(guild.id, 'honeypotChannel', i.values[0]);
                updateConfig(guild.id, 'honeypotAction', 'ban');
                currentPicker = null;
            }

            const nextView = await renderView();
            return await i.update(nextView).catch(() => { });
        });
    }
};
