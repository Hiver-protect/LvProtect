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
    TextInputStyle,
    ContainerBuilder,
    SectionBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    MessageFlags
} = require('discord.js');

const { getConfig, updateConfig } = require('../modules/guildConfig');
const { setLanguage } = require('../modules/i18n');
const vEngine = require('../modules/verificationEngine');
const welcomeConfig = require('../modules/welcomeConfig');
const lockdownStore = require('../modules/lockdownStore');

const RED_ACCENT = 0xED4245;
const BOT_VERSION = 'ShieldGuard v7.0';

// Un token d'interaction Discord expire après 15 min : le panneau se ferme avant.
const PANEL_TIMEOUT = 14 * 60 * 1000;
const MODAL_TIMEOUT = 3 * 60 * 1000;

const TABS = ['general', 'arrivees', 'protection', 'moderation', 'utilitaires'];
const TIMEZONES = ['UTC+0', 'UTC+1 (Paris)', 'UTC+2', 'UTC-5 (EST)'];
const RAID_ACTIONS = ['timeout', 'kick', 'lockdown'];

/** Préréglage "Bouclier Global 100%" */
const SHIELD_PRESET = {
    antiRaid: true,
    antiBot: true,
    antiNuke: true,
    antiLink: true,
    antiSpam: true,
    antiMention: true,
    antiInvite: true,
    antiZalgo: true,
    antiMassEmoji: true,
    protectServer: true,
    raidThreshold: 4,
    nightMode: 'auto',
    warnTiers: 'strict',
    staffAlerts: true
};

/** Préréglage "Reset" */
const RESET_PRESET = {
    antiRaid: true,
    antiBot: true,
    antiNuke: true,
    antiLink: true,
    antiSpam: true,
    antiMention: true,
    raidThreshold: 6,
    raidAction: 'timeout',
    warnTiers: 'standard',
    nightMode: false
};

/** Boutons "Modifier" qui ouvrent / ferment un menu déroulant */
const PICKER_BUTTONS = {
    edit_role: 'role',
    edit_support_role: 'support_role',
    edit_bienvenue: 'bienvenue',
    edit_depart: 'depart',
    edit_logs: 'logs',
    edit_tickets: 'tickets',
    edit_deploy: 'deploy',
    edit_honeypot: 'honeypot'
};

/** Définition des menus déroulants */
const PICKERS = {
    role: {
        kind: 'role', customId: 'picker_role',
        fr: '🏷️ Sélectionner le rôle membre vérifié...', en: '🏷️ Select verified member role...'
    },
    support_role: {
        kind: 'role', customId: 'picker_support_role',
        fr: '👮 Sélectionner le rôle staff pour les tickets...', en: '👮 Select ticket staff support role...'
    },
    bienvenue: {
        kind: 'channel', customId: 'picker_bienvenue', types: [ChannelType.GuildText],
        fr: '👋 Sélectionner le salon de bienvenue...', en: '👋 Select welcome channel...'
    },
    depart: {
        kind: 'channel', customId: 'picker_depart', types: [ChannelType.GuildText],
        fr: '🚪 Sélectionner le salon des départs...', en: '🚪 Select leave channel...'
    },
    logs: {
        kind: 'channel', customId: 'picker_logs', types: [ChannelType.GuildText],
        fr: '📜 Sélectionner le salon de logs d\'audit...', en: '📜 Select audit logs channel...'
    },
    tickets: {
        kind: 'channel', customId: 'picker_tickets', types: [ChannelType.GuildCategory],
        fr: '🎫 Sélectionner la catégorie des tickets...', en: '🎫 Select ticket category...'
    },
    deploy: {
        kind: 'channel', customId: 'picker_deploy', types: [ChannelType.GuildText],
        fr: '🚀 Sélectionner où déployer le panneau Captcha...', en: '🚀 Select where to deploy verification...'
    },
    honeypot: {
        kind: 'channel', customId: 'picker_honeypot', types: [ChannelType.GuildText],
        fr: '🍯 Sélectionner le salon piège Pot de Miel...', en: '🍯 Select honeypot trap channel...'
    }
};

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

function buildComponentsV2Container(guild, activeTab, config, vConf, wConf, isLockdown, pickerRow) {
    const isEn = config.language === 'en';
    const modLabel = isEn ? 'Edit' : 'Modifier';
    const container = new ContainerBuilder().setAccentColor(RED_ACCENT);

    container.addSectionComponents(
        new SectionBuilder()
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(`## ⚙️ Configuration\n-# ${BOT_VERSION}`)
            )
            .setButtonAccessory(
                new ButtonBuilder()
                    .setLabel('📖 Dashboard')
                    .setStyle(ButtonStyle.Link)
                    .setURL('https://shield-guard-wbsite.vercel.app')
            )
    );

    container.addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
            isEn
                ? 'ShieldGuard settings for this server. Start with **Arrivals** (captcha, anti-raid) and **Moderation** (logs, sanctions). All changes apply immediately.'
                : 'Les réglages de **ShieldGuard** pour ce serveur. Pour commencer, regardez **Arrivées** (captcha, anti-raid) et **Modération** (salon de logs, sanctions). Tout changement s\'applique immédiatement.'
        )
    );

    container.addActionRowComponents(buildRowTabs(activeTab, isEn));
    container.addSeparatorComponents(new SeparatorBuilder());

    const addRow = (title, desc, customId, label = modLabel, style = ButtonStyle.Primary) => {
        container.addSectionComponents(
            new SectionBuilder()
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(`**${title}**\n> ${desc}`)
                )
                .setButtonAccessory(
                    new ButtonBuilder().setCustomId(customId).setLabel(label).setStyle(style)
                )
        );
    };

    if (activeTab === 'general') {
        const langLabel = isEn ? 'English · Follow server language' : 'Français · Langue du serveur';
        const nightMode = config.nightMode === '24/7' ? (isEn ? '24/7 Active' : 'Actif 24/7') : config.nightMode === 'auto' ? (isEn ? 'Auto (23h-7h)' : 'Automatique (23h-7h)') : (isEn ? 'Disabled' : 'Désactivé');
        const tzLabel = config.timezone || 'UTC+1 (Paris)';
        addRow(isEn ? '🌐 Language' : '🌐 Langue', langLabel, 'edit_langue');
        addRow(isEn ? '🌙 Night Mode' : '🌙 Mode Nuit', nightMode, 'edit_nightmode');
        addRow(isEn ? '🔑 Permissions' : '🔑 Permissions', isEn ? 'Integrations: slash commands only' : 'Intégrations : commandes slash seules', 'edit_perms');
        addRow(isEn ? '🕒 Timezone' : '🕒 Fuseau horaire', tzLabel, 'edit_fuseau');
    } else if (activeTab === 'arrivees') {
        const captchaLabel = vConf?.enabled ? (isEn ? `Enabled (${vConf.difficulty || 'medium'})` : `Activé (${vConf.difficulty || 'medium'})`) : (isEn ? 'Disabled' : 'Désactivé');
        const roleLabel = vConf?.roleId ? `<@&${vConf.roleId}>` : (isEn ? 'Not configured' : 'Non configuré');
        const welcomeLabel = wConf?.channelId ? `<#${wConf.channelId}>` : (isEn ? 'Disabled' : 'Désactivé');
        const leaveLabel = wConf?.leaveChannelId ? `<#${wConf.leaveChannelId}>` : (isEn ? 'Disabled' : 'Désactivé');
        addRow(isEn ? '🛡️ Captcha System' : '🛡️ Système Captcha', captchaLabel, 'edit_captcha');
        addRow(isEn ? '🏷️ Verified Role' : '🏷️ Rôle Vérifié', roleLabel, 'edit_role');
        addRow(isEn ? '👋 Welcome Channel' : '👋 Salon Bienvenue', welcomeLabel, 'edit_bienvenue');
        addRow(isEn ? '🚪 Leave Channel' : '🚪 Salon Départs', leaveLabel, 'edit_depart');
    } else if (activeTab === 'protection') {
        const raidLabel = config.antiRaid !== false ? `🟢 ${config.raidThreshold || 6} joins/15s (\`${config.raidAction || 'timeout'}\`)` : '🔴 Désactivé';
        const linkLabel = config.antiLink !== false ? '🟢 Anti-pub, phishing & invites' : '🔴 Désactivé';
        const spamLabel = config.antiSpam !== false ? '🟢 Anti-flood, Zalgo, Caps & Webhooks' : '🔴 Désactivé';
        const botLabel = (config.antiBot !== false && config.antiNuke !== false) ? '🟢 Anti-Bot & Anti-Nuke actifs' : '🔴 Désactivé';
        const hpLabel = config.honeypotChannel ? `<#${config.honeypotChannel}> (\`${config.honeypotAction || 'ban'}\`)` : '🔴 Désactivé';
        addRow('🚨 Anti-Raid 24/7', raidLabel, 'edit_antiraid');
        addRow(isEn ? '🔗 Anti-Link & Phishing' : '🔗 Anti-Pub & Phishing', linkLabel, 'edit_antilink');
        addRow('📢 Anti-Spam & Webhooks', spamLabel, 'edit_antispam');
        addRow('🤖 Anti-Bot & Anti-Nuke', botLabel, 'edit_antibot');
        addRow('🍯 Honeypot', hpLabel, 'edit_honeypot');
    } else if (activeTab === 'moderation') {
        const logLabel = config.logChannel ? `<#${config.logChannel}>` : (isEn ? 'Auto-fallback (#logs)' : 'Auto-détection (#logs)');
        const warnLabel = config.warnTiers === 'strict' ? 'Strict (2→10m · 3→1h · 5→Ban)' : 'Standard (3→10m · 5→1h · 7→Kick)';
        const lockLabel = isLockdown ? '🔴 ACTIF (Salons fermés)' : '🟢 Salons ouverts';
        const alertsLabel = config.staffAlerts !== false ? '🟢 Activées' : '🔴 Désactivées';
        addRow(isEn ? '📜 Audit Logs' : '📜 Salon des Logs', logLabel, 'edit_logs');
        addRow(isEn ? '⚠️ Warn Tiers' : '⚠️ Paliers Sanctions', warnLabel, 'edit_warns');
        addRow('🔒 Lockdown', lockLabel, 'edit_lockdown');
        addRow(isEn ? '🛡️ Staff Alerts' : '🛡️ Alertes Staff', alertsLabel, 'edit_alerts', isEn ? 'Verify' : 'Vérifier', ButtonStyle.Secondary);
    } else if (activeTab === 'utilitaires') {
        const ticketLabel = config.ticketCategory ? `<#${config.ticketCategory}>` : (isEn ? 'Not configured' : 'Non configurée');
        const staffLabel = config.supportRole ? `<@&${config.supportRole}>` : (isEn ? 'Optional' : 'Optionnel');
        addRow(isEn ? '🎫 Ticket Category' : '🎫 Catégorie Tickets', ticketLabel, 'edit_tickets');
        addRow(isEn ? '👮 Staff Role' : '👮 Rôle Staff', staffLabel, 'edit_support_role');
        addRow('⚡ Full Shield 100%', isEn ? 'Enable all protections in 1 click' : 'Activer toutes les protections en 1 clic', 'edit_shield', 'Activer', ButtonStyle.Success);
        addRow('🚀 Captcha Panel', isEn ? 'Deploy verification panel' : 'Déployer le panneau de vérification', 'edit_deploy');
        addRow('🔄 Reset', isEn ? 'Restore default settings' : 'Réinitialiser la configuration', 'edit_reset', 'Reset', ButtonStyle.Secondary);
    }

    container.addSeparatorComponents(new SeparatorBuilder());
    container.addActionRowComponents(buildRowBottom(isEn));
    if (pickerRow) container.addActionRowComponents(pickerRow);

    return container;
}

/**
 * Construit la rangée des 5 onglets du haut
 */
function buildRowTabs(activeTab, isEn = false) {
    const style = (tab) => (activeTab === tab ? ButtonStyle.Primary : ButtonStyle.Secondary);
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('tab_general').setLabel(isEn ? '📁 General' : '📁 Général').setStyle(style('general')),
        new ButtonBuilder().setCustomId('tab_arrivees').setLabel(isEn ? '📁 Arrivals' : '📁 Arrivées').setStyle(style('arrivees')),
        new ButtonBuilder().setCustomId('tab_protection').setLabel('📁 Protection').setStyle(style('protection')),
        new ButtonBuilder().setCustomId('tab_moderation').setLabel(isEn ? '📁 Moderation' : '📁 Modération').setStyle(style('moderation')),
        new ButtonBuilder().setCustomId('tab_utilitaires').setLabel(isEn ? '📁 Utilities' : '📁 Utilitaires').setStyle(style('utilitaires'))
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
            new ButtonBuilder().setCustomId('edit_deploy').setLabel('🚀 Captcha').setStyle(ButtonStyle.Primary),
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

/**
 * Construit la rangée du menu déroulant actif (rôle ou salon)
 */
function buildPickerRow(key, isEn) {
    const def = PICKERS[key];
    if (!def) return null;

    const placeholder = isEn ? def.en : def.fr;
    const menu = def.kind === 'role'
        ? new RoleSelectMenuBuilder().setCustomId(def.customId).setPlaceholder(placeholder)
        : new ChannelSelectMenuBuilder().setCustomId(def.customId).setPlaceholder(placeholder).setChannelTypes(...def.types);

    return new ActionRowBuilder().addComponents(menu);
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
        if (!interaction.inGuild() || !interaction.guild) {
            return interaction.reply({
                content: '❌ Cette commande est utilisable uniquement dans un serveur. / This command can only be used in a server.',
                ephemeral: true
            }).catch(() => { });
        }

        const guild = interaction.guild;
        let activeTab = 'general';
        let currentPicker = null;

        const getCfg = () => getConfig(guild.id) || {};
        const set = async (key, value) => updateConfig(guild.id, key, value);
        const applyPreset = async (preset) => {
            for (const [key, value] of Object.entries(preset)) {
                await set(key, value);
            }
        };

        const loadState = async () => {
            const config = getCfg();
            const vConf = (await vEngine.getConfig(guild.id)) || {};
            const wConf = welcomeConfig.get(guild.id) || {};
            const isLockdown = lockdownStore.isLocked(guild.id);
            return { config, vConf, wConf, isLockdown };
        };

        const renderView = async () => {
            const { config, vConf, wConf, isLockdown } = await loadState();
            const isEn = (config.lang === 'en');

            const pickerRow = currentPicker ? buildPickerRow(currentPicker, isEn) : null;
            const container = buildComponentsV2Container(guild, activeTab, config, vConf, wConf, isLockdown, pickerRow);

            return { embeds: [], components: [container], flags: MessageFlags.IsComponentsV2 };
        };

        await interaction.reply({ ...(await renderView()), flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });

        /**
         * Exécute un handler en capturant toute erreur pour informer l'administrateur
         */
        const safe = async (i, fn) => {
            try {
                await fn();
            } catch (error) {
                console.error('❌ Erreur dans le panneau /setting :', error);
                const isEn = getCfg().lang === 'en';
                const payload = {
                    content: isEn
                        ? '❌ This setting could not be applied. Please try again.'
                        : '❌ Ce réglage n’a pas pu être appliqué. Réessayez.',
                    ephemeral: true
                };
                try {
                    if (i.replied || i.deferred) await i.followUp(payload);
                    else await i.reply(payload);
                } catch (replyError) {
                    console.error('❌ Impossible d’afficher l’erreur du panneau /setting :', replyError);
                }
            }
        };

        /**
         * Vérifie que le rôle choisi est utilisable par le bot (sinon la vérification échouera)
         */
        const checkRoleUsable = (roleId, isEn) => {
            const role = guild.roles.cache.get(roleId);
            const me = guild.members.me;
            if (!role) return null;
            if (role.id === guild.id) {
                return isEn ? '⚠️ @everyone cannot be used as a verified role.' : '⚠️ @everyone ne peut pas servir de rôle vérifié.';
            }
            if (role.managed) {
                return isEn ? `⚠️ ${role} is managed by an integration and cannot be assigned.` : `⚠️ ${role} est géré par une intégration et ne peut pas être attribué.`;
            }
            if (me && role.comparePositionTo(me.roles.highest) >= 0) {
                return isEn
                    ? `⚠️ ${role} is above (or equal to) my highest role: I won't be able to assign it. Move my role higher.`
                    : `⚠️ ${role} est au-dessus (ou au même niveau) de mon plus haut rôle : je ne pourrai pas l'attribuer. Placez mon rôle plus haut.`;
            }
            return null;
        };

        /**
         * Gestion des menus déroulants (pickers). Retourne éventuellement un message d'avertissement.
         */
        const handlePicker = async (id, value, isEn) => {
            switch (id) {
                case 'picker_role': {
                    await set('verifiedRole', value);
                    await vEngine.saveConfig(guild.id, { roleId: value, enabled: true });
                    return checkRoleUsable(value, isEn);
                }
                case 'picker_support_role':
                    await set('supportRole', value);
                    return null;
                case 'picker_bienvenue': {
                    const existing = welcomeConfig.get(guild.id) || {};
                    await welcomeConfig.set(guild.id, { ...existing, channelId: value, enabled: true });
                    return null;
                }
                case 'picker_depart': {
                    const existing = welcomeConfig.get(guild.id) || {};
                    await welcomeConfig.set(guild.id, { ...existing, leaveChannelId: value, leaveEnabled: true });
                    return null;
                }
                case 'picker_logs':
                    await set('logChannel', value);
                    return null;
                case 'picker_tickets':
                    await set('ticketCategory', value);
                    return null;
                case 'picker_deploy': {
                    const ch = guild.channels.cache.get(value);
                    if (!ch || !ch.isTextBased()) {
                        return isEn ? '⚠️ Invalid channel.' : '⚠️ Salon invalide.';
                    }
                    try {
                        await vEngine.sendVerificationPanel(ch);
                        return isEn ? `✅ Captcha panel deployed in ${ch}.` : `✅ Panneau Captcha déployé dans ${ch}.`;
                    } catch (error) {
                        console.error('❌ Déploiement du panneau Captcha impossible :', error);
                        return isEn
                            ? `⚠️ Could not post in ${ch}. Check my permissions (View Channel, Send Messages, Embed Links, Attach Files).`
                            : `⚠️ Impossible d'envoyer dans ${ch}. Vérifiez mes permissions (Voir le salon, Envoyer des messages, Intégrer des liens, Joindre des fichiers).`;
                    }
                }
                case 'picker_honeypot':
                    await set('honeypotChannel', value);
                    await set('honeypotAction', 'ban');
                    return null;
                default:
                    return null;
            }
        };

        /**
         * Gestion de la modale "Personnaliser"
         */
        const handleCustomize = async (i) => {
            const config = getCfg();
            const wConf = welcomeConfig.get(guild.id) || {};
            const isEn = (config.lang === 'en');

            const modal = new ModalBuilder()
                .setCustomId('modal_personnaliser')
                .setTitle(isEn ? '✦ ShieldGuard Customization' : '✦ Personnalisation ShieldGuard');

            const inputWelcome = new TextInputBuilder()
                .setCustomId('modal_welcome')
                .setLabel(isEn ? 'Custom Welcome Message' : 'Message de Bienvenue')
                .setStyle(TextInputStyle.Paragraph)
                .setPlaceholder(isEn ? 'Welcome {user} to {server}!' : 'Bienvenue {user} sur {server} !')
                .setMaxLength(500)
                .setRequired(false);
            if (wConf.message) inputWelcome.setValue(String(wConf.message).slice(0, 500));

            const inputLeave = new TextInputBuilder()
                .setCustomId('modal_leave')
                .setLabel(isEn ? 'Custom Leave Message' : 'Message de Départ')
                .setStyle(TextInputStyle.Paragraph)
                .setPlaceholder(isEn ? 'Goodbye {user}...' : 'Au revoir {user}...')
                .setMaxLength(500)
                .setRequired(false);
            if (wConf.leaveMessage) inputLeave.setValue(String(wConf.leaveMessage).slice(0, 500));

            const inputRaid = new TextInputBuilder()
                .setCustomId('modal_raid')
                .setLabel(isEn ? 'Anti-Raid Threshold (Joins in 15s)' : 'Seuil Anti-Raid (Arrivées en 15s)')
                .setStyle(TextInputStyle.Short)
                .setPlaceholder('6')
                .setMaxLength(2)
                .setValue(String(config.raidThreshold || 6))
                .setRequired(false);

            const inputRaidAction = new TextInputBuilder()
                .setCustomId('modal_raid_action')
                .setLabel(isEn ? 'Anti-Raid Action (timeout / kick / lockdown)' : 'Action Anti-Raid (timeout / kick / lockdown)')
                .setStyle(TextInputStyle.Short)
                .setPlaceholder('timeout')
                .setMaxLength(10)
                .setValue(String(config.raidAction || 'timeout'))
                .setRequired(false);

            modal.addComponents(
                new ActionRowBuilder().addComponents(inputWelcome),
                new ActionRowBuilder().addComponents(inputLeave),
                new ActionRowBuilder().addComponents(inputRaid),
                new ActionRowBuilder().addComponents(inputRaidAction)
            );

            await i.showModal(modal);

            let submitted;
            try {
                submitted = await i.awaitModalSubmit({
                    filter: (m) => m.customId === 'modal_personnaliser' && m.user.id === interaction.user.id,
                    time: MODAL_TIMEOUT
                });
            } catch {
                return; // Modale fermée ou expirée sans validation
            }

            const warnings = [];
            const newW = submitted.fields.getTextInputValue('modal_welcome').trim();
            const newL = submitted.fields.getTextInputValue('modal_leave').trim();
            const rawRaid = submitted.fields.getTextInputValue('modal_raid').trim();
            const newR = parseInt(rawRaid, 10);
            const newAction = submitted.fields.getTextInputValue('modal_raid_action').trim().toLowerCase();

            // Un champ vide conserve la valeur actuelle
            const currW = welcomeConfig.get(guild.id) || {};
            await welcomeConfig.set(guild.id, {
                ...currW,
                message: newW || currW.message,
                leaveMessage: newL || currW.leaveMessage
            });

            if (rawRaid) {
                if (!isNaN(newR) && newR >= 2 && newR <= 30) {
                    await set('raidThreshold', newR);
                } else {
                    warnings.push(isEn ? '⚠️ Threshold ignored (must be between 2 and 30).' : '⚠️ Seuil ignoré (doit être compris entre 2 et 30).');
                }
            }
            if (newAction) {
                if (RAID_ACTIONS.includes(newAction)) {
                    await set('raidAction', newAction);
                } else {
                    warnings.push(isEn ? '⚠️ Action ignored (timeout / kick / lockdown).' : '⚠️ Action ignorée (timeout / kick / lockdown).');
                }
            }

            const nextView = await renderView();
            const confirmation = [
                isEn ? '✅ Custom parameters saved successfully!' : '✅ Paramètres personnalisés sauvegardés avec succès !',
                ...warnings
            ].join('\n');

            // La modale venant d'un bouton du panneau, on met à jour le panneau avec le token frais de la modale
            if (submitted.isFromMessage?.()) {
                await submitted.update(nextView);
                await submitted.followUp({ content: confirmation, ephemeral: true });
            } else {
                await submitted.reply({ content: confirmation, ephemeral: true });
                await interaction.editReply(nextView).catch(() => { });
            }
        };

        /**
         * Gestion de tous les autres composants (onglets, boutons, menus)
         */
        const handleComponent = async (i) => {
            const id = i.customId;
            const isEnNow = getCfg().lang === 'en';

            // Réponse immédiate dédiée (pas de mise à jour du panneau)
            if (id === 'edit_perms') {
                return await i.reply({
                    content: isEnNow
                        ? '🔑 **ShieldGuard Permissions:**\n• Only server Administrators have access to this dashboard.\n• All operations are secured via Discord native Slash Commands.'
                        : '🔑 **Permissions ShieldGuard :**\n• Seuls les administrateurs ont accès au panneau de commande.\n• Toutes les interactions sont gérées par les Slash Commands sécurisées de Discord.',
                    ephemeral: true
                });
            }

            // Accusé de réception immédiat : évite l'expiration des 3 secondes (lockdown, BDD...)
            await i.deferUpdate();

            let notice = null;

            // 1. ONGLETS
            if (id.startsWith('tab_')) {
                const tab = id.replace('tab_', '');
                if (TABS.includes(tab)) activeTab = tab;
                currentPicker = null;
            }

            // 2. BOUTONS QUI OUVRENT / FERMENT UN MENU DÉROULANT
            else if (PICKER_BUTTONS[id]) {
                const key = PICKER_BUTTONS[id];
                currentPicker = currentPicker === key ? null : key;
            }

            // 3. ONGLET GÉNÉRAL
            else if (id === 'edit_langue') {
                const nextLang = getCfg().lang === 'en' ? 'fr' : 'en';
                await setLanguage(guild.id, nextLang);
                currentPicker = null;
            } else if (id === 'edit_nightmode') {
                const current = getCfg().nightMode;
                const nextMode = !current ? 'auto' : (current === 'auto' ? true : false);
                await set('nightMode', nextMode);
                currentPicker = null;
            } else if (id === 'edit_fuseau') {
                const idx = TIMEZONES.indexOf(getCfg().timezone || 'UTC+0');
                await set('timezone', TIMEZONES[(idx + 1) % TIMEZONES.length]);
                currentPicker = null;
            }

            // 4. ONGLET ARRIVÉES
            else if (id === 'edit_captcha') {
                const v = (await vEngine.getConfig(guild.id)) || {};
                await vEngine.saveConfig(guild.id, { enabled: !v.enabled });
                if (!v.enabled && !v.roleId) {
                    notice = isEnNow
                        ? '⚠️ Captcha enabled, but no verified role is configured yet.'
                        : '⚠️ Captcha activé, mais aucun rôle vérifié n\'est encore configuré.';
                }
                currentPicker = null;
            }

            // 5. ONGLET PROTECTION
            else if (id === 'edit_antiraid') {
                const current = getCfg().raidThreshold || 6;
                const next = current === 6 ? 4 : (current === 4 ? 2 : 6);
                await set('raidThreshold', next);
                await set('antiRaid', true);
                currentPicker = null;
            } else if (id === 'edit_antilink') {
                await set('antiLink', getCfg().antiLink === false);
                currentPicker = null;
            } else if (id === 'edit_antispam') {
                const n = getCfg().antiSpam === false;
                await set('antiSpam', n);
                await set('antiMention', n);
                currentPicker = null;
            } else if (id === 'edit_antibot') {
                const cfg = getCfg();
                const n = (cfg.antiBot === false || cfg.antiNuke === false);
                await set('antiBot', n);
                await set('antiNuke', n);
                currentPicker = null;
            }

            // 6. ONGLET MODÉRATION
            else if (id === 'edit_warns') {
                await set('warnTiers', getCfg().warnTiers === 'strict' ? 'standard' : 'strict');
                currentPicker = null;
            } else if (id === 'edit_lockdown') {
                if (lockdownStore.isLocked(guild.id)) {
                    await lockdownStore.unlockGuild(guild);
                } else {
                    await lockdownStore.lockGuild(guild);
                }
                currentPicker = null;
            } else if (id === 'edit_alerts') {
                await set('staffAlerts', getCfg().staffAlerts === false);
                currentPicker = null;
            }

            // 7. ONGLET UTILITAIRES (PRÉRÉGLAGES)
            else if (id === 'edit_shield') {
                await applyPreset(SHIELD_PRESET);
                const v = (await vEngine.getConfig(guild.id)) || {};
                if (v.roleId) {
                    await vEngine.saveConfig(guild.id, { enabled: true });
                }
                currentPicker = null;
            } else if (id === 'edit_reset') {
                await applyPreset(RESET_PRESET);
                currentPicker = null;
            }

            // 8. MENUS DÉROULANTS (PICKERS)
            else if (id.startsWith('picker_') && i.values?.length) {
                notice = await handlePicker(id, i.values[0], isEnNow);
                currentPicker = null;
            }

            await i.editReply(await renderView());

            if (notice) {
                await i.followUp({ content: notice, ephemeral: true }).catch(() => { });
            }
        };

        const reply = await interaction.fetchReply();
        const collector = reply.createMessageComponentCollector({ time: PANEL_TIMEOUT });

        // File d'attente : évite les conflits si l'administrateur clique très vite
        let queue = Promise.resolve();

        collector.on('collect', (i) => {
            if (i.user.id !== interaction.user.id) {
                const isEn = getCfg().lang === 'en';
                return void i.reply({
                    content: isEn
                        ? "❌ Only the administrator who opened this panel can interact with it."
                        : "❌ Seul l'administrateur ayant ouvert ce panneau peut l'utiliser.",
                    ephemeral: true
                }).catch(() => { });
            }

            // La modale attend l'utilisateur : on ne bloque pas la file d'attente
            if (i.customId === 'personnaliser') {
                return void safe(i, () => handleCustomize(i));
            }

            queue = queue.then(() => safe(i, () => handleComponent(i)));
        });

        collector.once('end', async (_collected, reason) => {
            if (reason !== 'time') return;
            try {
                await interaction.deleteReply();
            } catch (error) {
                if (error?.code !== 10008 && error?.code !== 50027) {
                    console.error('❌ Impossible de fermer le panneau /setting expiré :', error);
                }
            }
        });
    }
};