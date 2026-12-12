const {
    SlashCommandBuilder,
    PermissionFlagsBits,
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
const antiraid = require('../modules/antiraid');
const cyberSecurity = require('../modules/cyberSecurity');
const database = require('../modules/database');
const webApi = require('../modules/webApi');
const liveStatsPublisher = require('../modules/liveStatsPublisher');

const CYAN_ACCENT = 0x38BDF8;
const RED_ACCENT = 0xEF4444;
const GREEN_ACCENT = 0x10B981;
const BOT_VERSION = 'ShieldGuard v10.0';
const SUPPORT_URL = 'https://discord.gg/xzFhXQU9WR';

// Un token d'interaction Discord expire après 15 min : le panneau se ferme avant.
const PANEL_TIMEOUT = 14 * 60 * 1000;
const MODAL_TIMEOUT = 3 * 60 * 1000;

const TABS = ['general', 'arrivees', 'protection', 'moderation', 'utilitaires'];
const TIMEZONES = ['UTC-5 (EST)', 'UTC+0', 'UTC+1 (Paris)', 'UTC+2'];
const RAID_ACTIONS = ['timeout', 'quarantine', 'kick', 'ban', 'lockdown'];

/** Préréglage "Bouclier Global 100%" */
const SHIELD_PRESET = {
    antiRaid: true,
    antiBot: true,
    antiNuke: true,
    antiNukeAction: 'ban',
    antiLink: true,
    antiSpam: true,
    antiMention: true,
    antiInvite: true,
    antiZalgo: true,
    antiMassEmoji: true,
    antiAltEnabled: true,
    antiAltThreshold: 60,
    protectServer: true,
    raidThreshold: 4,
    raidAction: 'quarantine',
    nightMode: 'auto',
    warnTiers: 'strict',
    staffAlerts: true,
    aiModEnabled: true
};

/** Préréglage "Reset" */
const RESET_PRESET = {
    antiRaid: true,
    antiBot: true,
    antiNuke: true,
    antiNukeAction: 'strip',
    antiLink: true,
    antiSpam: true,
    antiMention: true,
    antiAltEnabled: false,
    raidThreshold: 6,
    raidAction: 'timeout',
    warnTiers: 'standard',
    nightMode: false
};

/** Boutons "Modifier" qui ouvrent / ferment un menu déroulant */
const PICKER_BUTTONS = {
    edit_role: 'role',
    edit_support_role: 'support_role',
    edit_quarantine_role: 'quarantine_role',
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
    quarantine_role: {
        kind: 'role', customId: 'picker_quarantine_role',
        fr: '☣️ Sélectionner le rôle de quarantaine...', en: '☣️ Select quarantine role...'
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
 * Déclenche une synchronisation immédiate Discord -> Site Web (SSE + Vercel Push)
 */
function notifyWebSync(guildId) {
    try {
        if (typeof webApi.broadcastEvent === 'function') {
            webApi.broadcastEvent('guild_updated', { guildId, source: 'discord', ts: Date.now() });
        }
    } catch {}
    try {
        if (typeof liveStatsPublisher.triggerFastSync === 'function') {
            liveStatsPublisher.triggerFastSync();
        }
    } catch {}
}

function getGuildDashboardUrl(guildId) {
    const base = typeof webApi.getWebBaseUrl === 'function'
        ? webApi.getWebBaseUrl()
        : 'https://shield-guard-wbsite.vercel.app';
    return `${base}/#dashboard/${guildId}`;
}

/**
 * Construit la rangée des 5 onglets du haut
 */
function buildRowTabs(activeTab, isEn = false) {
    const style = (tab) => (activeTab === tab ? ButtonStyle.Primary : ButtonStyle.Secondary);
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('tab_general').setLabel(isEn ? '⚙️ General' : '⚙️ Général').setStyle(style('general')),
        new ButtonBuilder().setCustomId('tab_arrivees').setLabel(isEn ? '👋 Arrivals' : '👋 Arrivées').setStyle(style('arrivees')),
        new ButtonBuilder().setCustomId('tab_protection').setLabel('🛡️ Protection').setStyle(style('protection')),
        new ButtonBuilder().setCustomId('tab_moderation').setLabel(isEn ? '⚖️ Moderation' : '⚖️ Modération').setStyle(style('moderation')),
        new ButtonBuilder().setCustomId('tab_utilitaires').setLabel(isEn ? '⚡ Utilities' : '⚡ Utilitaires').setStyle(style('utilitaires'))
    );
}

/**
 * Construit la rangée du bas (Dashboard Serveur, Sync Web Live, Personnaliser, Support)
 */
function buildRowBottom(guildId, isEn = false) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('personnaliser')
            .setLabel(isEn ? '✦ Advanced Modal' : '✦ Personnaliser')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId('sync_web_now')
            .setLabel(isEn ? '🔄 Sync Web' : '🔄 Sync Web')
            .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
            .setLabel(isEn ? '🌐 Web Dashboard' : '🌐 Dashboard Web')
            .setStyle(ButtonStyle.Link)
            .setURL(getGuildDashboardUrl(guildId)),
        new ButtonBuilder()
            .setLabel('💬 Support')
            .setStyle(ButtonStyle.Link)
            .setURL(SUPPORT_URL)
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

/**
 * Construit le conteneur Components V2 ultra-complet avec télémétrie temps réel & Sync Web
 */
function buildComponentsV2Container(guild, activeTab, config, vConf, wConf, isLockdown, pickerRow) {
    const isEn = config.lang === 'en';
    const modLabel = isEn ? 'Edit' : 'Modifier';

    const secScore = typeof antiraid.calculateSecurityScore === 'function'
        ? antiraid.calculateSecurityScore(guild)
        : { score: 80, grade: 'A' };
    const raidTel = typeof antiraid.getAntiRaidTelemetry === 'function'
        ? antiraid.getAntiRaidTelemetry(guild.id)
        : { raidActive: false, wavesBlocked: 0, raidersNeutralized: 0, chatRaidsBlocked: 0 };
    const cyberTel = typeof cyberSecurity.getCyberStats === 'function'
        ? cyberSecurity.getCyberStats(guild.id)
        : { totalBlocked: 0 };
    const dbStatus = typeof database.getStatus === 'function' ? database.getStatus() : { connected: false };

    const accentColor = (isLockdown || raidTel.raidActive)
        ? RED_ACCENT
        : (secScore.score >= 80 ? GREEN_ACCENT : CYAN_ACCENT);

    const container = new ContainerBuilder().setAccentColor(accentColor);

    const statusLine = [
        `🛡️ **${secScore.score}/100** (\`${secScore.grade}\`)`,
        raidTel.raidActive
            ? (isEn ? `🚨 **RAID ACTIVE (${raidTel.remainingSeconds}s)**` : `🚨 **RAID ACTIF (${raidTel.remainingSeconds}s)**`)
            : (isEn ? `🟢 Shield 24/7` : `🟢 Bouclier 24/7`),
        `🔐 Cyber: **${cyberTel.totalBlocked}**`,
        `🌐 Web Sync: **1.2s**`,
        dbStatus.connected ? `🗄️ MySQL` : `💾 JSON`
    ].join(' • ');

    container.addSectionComponents(
        new SectionBuilder()
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `## ⚙️ ${BOT_VERSION} • ${guild.name}\n` +
                    `-# ${statusLine}`
                )
            )
            .setButtonAccessory(
                new ButtonBuilder()
                    .setLabel(isEn ? '🌐 Open Dashboard' : '🌐 Ouvrir Dashboard')
                    .setStyle(ButtonStyle.Link)
                    .setURL(getGuildDashboardUrl(guild.id))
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
        const langLabel = isEn ? '🇬🇧 English · Server language active' : '🇫🇷 Français · Langue du serveur active';
        const nightMode = config.nightMode === true || config.nightMode === '24/7'
            ? (isEn ? '🌙 Active 24/7 (Max Vigilance)' : '🌙 Actif 24/7 (Vigilance Maximale)')
            : config.nightMode === 'auto'
                ? (isEn ? '🌙 Automatic (11 PM - 7 AM)' : '🌙 Automatique (23h - 07h)')
                : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const tzLabel = config.timezone || 'UTC-5 (EST)';
        const minAge = Number(config.minAccountAgeDays || 0);
        const ageLabel = minAge > 0
            ? (isEn ? `🟢 ${minAge} day(s) minimum` : `🟢 ${minAge} jour(s) minimum`)
            : (isEn ? '⚪ Disabled (0 days)' : '⚪ Désactivé (0 jour)');

        addRow(isEn ? '🌐 Server Language' : '🌐 Langue du Serveur', langLabel, 'edit_langue', isEn ? 'FR / EN' : 'FR / EN');
        addRow(isEn ? '🌙 Night Mode Watchdog' : '🌙 Mode Nuit (Vigilance)', nightMode, 'edit_nightmode', isEn ? 'Cycle' : 'Changer');
        addRow(isEn ? '🕒 Timezone' : '🕒 Fuseau Horaire', tzLabel, 'edit_fuseau', isEn ? 'Cycle' : 'Changer');
        addRow(isEn ? '⏳ Min Account Age' : '⏳ Âge Minimum Compte', ageLabel, 'edit_minage', isEn ? 'Cycle' : 'Changer');
        addRow(
            isEn ? '🔄 Live Web & DB Sync' : '🔄 Synchro Web & BDD Live',
            isEn
                ? `Bidirectional 1.2s sync active • Storage: ${dbStatus.connected ? 'MySQL Cloud + JSON' : 'Local JSON'}`
                : `Synchro bidirectionnelle 1.2s active • Stockage : ${dbStatus.connected ? 'MySQL Cloud + JSON' : 'JSON Local'}`,
            'edit_perms',
            isEn ? 'Info' : 'Infos',
            ButtonStyle.Secondary
        );
    } else if (activeTab === 'arrivees') {
        const captchaLabel = vConf?.enabled
            ? (isEn ? `🟢 Enabled (${vConf.difficulty || 'medium'} PNG)` : `🟢 Activé (PNG ${vConf.difficulty || 'medium'})`)
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const roleLabel = vConf?.roleId ? `<@&${vConf.roleId}>` : (isEn ? '🔴 Not configured' : '🔴 Non configuré');
        const welcomeLabel = (wConf?.channelId && wConf.enabled !== false) ? `<#${wConf.channelId}>` : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const leaveLabel = (wConf?.leaveChannelId && wConf.leaveEnabled !== false) ? `<#${wConf.leaveChannelId}>` : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const altLabel = config.antiAltEnabled
            ? (isEn ? `🟢 Active · Threshold ${config.antiAltThreshold || 60}/100` : `🟢 Actif · Seuil ${config.antiAltThreshold || 60}/100`)
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');

        addRow(isEn ? '🛡️ Visual Captcha' : '🛡️ Captcha Visuel PNG', captchaLabel, 'edit_captcha', vConf?.enabled ? 'ON' : 'OFF', vConf?.enabled ? ButtonStyle.Success : ButtonStyle.Secondary);
        addRow(isEn ? '🏷️ Verified Role' : '🏷️ Rôle Membre Vérifié', roleLabel, 'edit_role');
        addRow(isEn ? '👋 Welcome Channel' : '👋 Salon Bienvenue', welcomeLabel, 'edit_bienvenue');
        addRow(isEn ? '🚪 Leave Channel' : '🚪 Salon Départs', leaveLabel, 'edit_depart');
        addRow(isEn ? '🕵️ Anti-Alt & Ban Evasion' : '🕵️ Anti-Alt & Double Compte', altLabel, 'edit_antialt', isEn ? 'Cycle' : 'Changer', config.antiAltEnabled ? ButtonStyle.Success : ButtonStyle.Secondary);
    } else if (activeTab === 'protection') {
        const antiRaidOn = config.antiRaid !== false;
        const raidLabel = antiRaidOn
            ? `🟢 ${config.raidThreshold || 6}/15s • Action: \`${config.raidAction || 'timeout'}\` • Clones & Chat Raid`
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const linkLabel = config.antiLink !== false
            ? (isEn ? '🟢 Anti-Invite, Phishing, IP-Logger & Punycode' : '🟢 Anti-Pub, Phishing, IP-Logger & Punycode')
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const spamLabel = config.antiSpam !== false
            ? (isEn ? '🟢 Anti-Flood, DLP Secrets, Malware & Webhooks' : '🟢 Anti-Flood, DLP Secrets, Malware & Webhooks')
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const nukeAct = config.antiNukeAction || 'strip';
        const botLabel = (config.antiBot !== false && config.antiNuke !== false)
            ? (isEn ? `🟢 Active • Anti-Nuke sanction: \`${nukeAct}\`` : `🟢 Actif • Sanction Anti-Nuke : \`${nukeAct}\``)
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const hpLabel = config.honeypotChannel
            ? `🟢 <#${config.honeypotChannel}> (\`${config.honeypotAction || 'ban'}\`)`
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');

        addRow('🚨 Anti-Raid Pro 24/7', raidLabel, 'edit_antiraid', isEn ? 'Threshold' : 'Seuil', antiRaidOn ? ButtonStyle.Success : ButtonStyle.Secondary);
        addRow(isEn ? '🔗 Anti-Link & Cyber' : '🔗 Anti-Pub & Cyber', linkLabel, 'edit_antilink', config.antiLink !== false ? 'ON' : 'OFF', config.antiLink !== false ? ButtonStyle.Success : ButtonStyle.Secondary);
        addRow(isEn ? '📢 Anti-Spam & DLP' : '📢 Anti-Spam & DLP', spamLabel, 'edit_antispam', config.antiSpam !== false ? 'ON' : 'OFF', config.antiSpam !== false ? ButtonStyle.Success : ButtonStyle.Secondary);
        addRow('🤖 Anti-Bot & Anti-Nuke', botLabel, 'edit_antibot', isEn ? 'Mode' : 'Mode', (config.antiBot !== false && config.antiNuke !== false) ? ButtonStyle.Success : ButtonStyle.Secondary);
        addRow('🍯 Honeypot Trap', hpLabel, 'edit_honeypot');
    } else if (activeTab === 'moderation') {
        const logLabel = config.logChannel ? `<#${config.logChannel}>` : (isEn ? '⚪ Auto-detect (#logs)' : '⚪ Auto-détection (#logs)');
        const qRoleLabel = config.quarantineRole ? `<@&${config.quarantineRole}>` : (isEn ? '🔴 Not configured' : '🔴 Non configuré');
        const warnLabel = config.warnTiers === 'strict'
            ? 'Strict (2→10m · 3→1h · 5→Ban)'
            : 'Standard (3→10m · 5→1h · 7→Kick)';
        const lockLabel = isLockdown
            ? (isEn ? '🔴 ACTIVE (All channels locked)' : '🔴 ACTIF (Tous les salons fermés)')
            : (isEn ? '🟢 Normal access' : '🟢 Salons ouverts');
        const aiAlertLabel = (config.aiModEnabled !== false && config.staffAlerts !== false)
            ? (isEn ? '🟢 AI Auto-Mod & Staff Alerts ON' : '🟢 Auto-Mod IA & Alertes Staff ON')
            : (isEn ? '🟡 Partial / Off' : '🟡 Partiel / Désactivé');

        addRow(isEn ? '📜 Audit Logs Channel' : '📜 Salon des Logs', logLabel, 'edit_logs');
        addRow(isEn ? '☣️ Quarantine Role' : '☣️ Rôle Quarantaine', qRoleLabel, 'edit_quarantine_role');
        addRow(isEn ? '⚠️ Warn Tiers' : '⚠️ Paliers Sanctions', warnLabel, 'edit_warns', config.warnTiers === 'strict' ? 'Strict' : 'Standard');
        addRow(isEn ? '🔒 Emergency Lockdown' : '🔒 Lockdown Urgence', lockLabel, 'edit_lockdown', isLockdown ? (isEn ? 'Unlock' : 'Déverrouiller') : 'Lock', isLockdown ? ButtonStyle.Danger : ButtonStyle.Secondary);
        addRow(isEn ? '🧠 AI Auto-Mod & Alerts' : '🧠 Auto-Mod IA & Alertes', aiAlertLabel, 'edit_alerts', (config.aiModEnabled !== false && config.staffAlerts !== false) ? 'ON' : 'OFF', (config.aiModEnabled !== false && config.staffAlerts !== false) ? ButtonStyle.Success : ButtonStyle.Secondary);
    } else if (activeTab === 'utilitaires') {
        const ticketLabel = config.ticketCategory ? `<#${config.ticketCategory}>` : (isEn ? '🔴 Not configured' : '🔴 Non configurée');
        const staffLabel = config.supportRole ? `<@&${config.supportRole}>` : (isEn ? '⚪ Optional' : '⚪ Optionnel');
        const raidActionLabel = `\`${config.raidAction || 'timeout'}\` (${RAID_ACTIONS.join(' / ')})`;

        addRow(isEn ? '🎫 Ticket Category' : '🎫 Catégorie Tickets', ticketLabel, 'edit_tickets');
        addRow(isEn ? '👮 Ticket Staff Role' : '👮 Rôle Staff Tickets', staffLabel, 'edit_support_role');
        addRow(isEn ? '⚔️ Anti-Raid Action' : '⚔️ Sanction Anti-Raid', raidActionLabel, 'edit_raid_action', isEn ? 'Cycle' : 'Changer');
        addRow('⚡ Full Shield 100%', isEn ? 'Max security + Anti-Alt + ServerGuard + Web Sync' : 'Sécurité Max + Anti-Alt + ServerGuard + Sync Web', 'edit_shield', isEn ? 'Activate' : 'Activer', ButtonStyle.Success);
        addRow('🚀 Captcha Panel / 🔄 Reset', isEn ? 'Deploy visual captcha panel or reset defaults' : 'Déployer le panneau Captcha visuel sur un salon', 'edit_deploy', isEn ? 'Deploy' : 'Déployer', ButtonStyle.Primary);
    }

    container.addSeparatorComponents(new SeparatorBuilder());
    container.addActionRowComponents(buildRowBottom(guild.id, isEn));
    if (pickerRow) container.addActionRowComponents(pickerRow);

    return container;
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setting')
        .setDescription('Panneau de configuration avancé ShieldGuard synchronisé en temps réel avec le site web')
        .setDescriptionLocalizations({
            'en-US': 'Advanced ShieldGuard configuration studio synced live with the Web Dashboard',
            'en-GB': 'Advanced ShieldGuard configuration studio synced live with the Web Dashboard'
        })
        .addStringOption(opt =>
            opt.setName('onglet')
                .setDescription('Ouvrir directement un onglet précis')
                .setRequired(false)
                .addChoices(
                    { name: '⚙️ Général', value: 'general' },
                    { name: '👋 Arrivées & Captcha', value: 'arrivees' },
                    { name: '🛡️ Protection & Anti-Raid', value: 'protection' },
                    { name: '⚖️ Modération & Quarantaine', value: 'moderation' },
                    { name: '⚡ Utilitaires & Presets', value: 'utilitaires' }
                )
        )
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        if (!interaction.inGuild() || !interaction.guild) {
            return interaction.reply({
                content: '❌ Cette commande est utilisable uniquement dans un serveur. / This command can only be used in a server.',
                flags: 64
            }).catch(() => {});
        }

        const guild = interaction.guild;
        const requestedTab = interaction.options.getString('onglet');
        let activeTab = TABS.includes(requestedTab) ? requestedTab : 'general';
        let currentPicker = null;

        const getCfg = () => getConfig(guild.id) || {};
        const set = async (key, value) => {
            const res = updateConfig(guild.id, key, value);
            notifyWebSync(guild.id);
            return res;
        };
        const applyPreset = async (preset) => {
            for (const [key, value] of Object.entries(preset)) {
                updateConfig(guild.id, key, value);
            }
            notifyWebSync(guild.id);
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
                    flags: 64
                };
                try {
                    if (i.replied || i.deferred) await i.followUp(payload);
                    else await i.reply(payload);
                } catch {}
            }
        };

        const checkRoleUsable = (roleId, isEn) => {
            const role = guild.roles.cache.get(roleId);
            const me = guild.members.me;
            if (!role) return null;
            if (role.id === guild.id) {
                return isEn ? '⚠️ @everyone cannot be used for this role.' : '⚠️ @everyone ne peut pas être utilisé pour ce rôle.';
            }
            if (role.managed) {
                return isEn ? `⚠️ ${role} is managed by an integration and cannot be assigned.` : `⚠️ ${role} est géré par une intégration et ne peut pas être attribué.`;
            }
            if (me && role.comparePositionTo(me.roles.highest) >= 0) {
                return isEn
                    ? `⚠️ ${role} is above (or equal to) my highest role: move my role higher so I can assign it.`
                    : `⚠️ ${role} est au-dessus (ou au même niveau) de mon plus haut rôle : placez mon rôle plus haut.`;
            }
            return null;
        };

        const handlePicker = async (id, value, isEn) => {
            switch (id) {
                case 'picker_role': {
                    await set('verifiedRole', value);
                    await vEngine.saveConfig(guild.id, { roleId: value, enabled: true });
                    notifyWebSync(guild.id);
                    return checkRoleUsable(value, isEn);
                }
                case 'picker_support_role':
                    await set('supportRole', value);
                    return null;
                case 'picker_quarantine_role':
                    await set('quarantineRole', value);
                    return checkRoleUsable(value, isEn);
                case 'picker_bienvenue': {
                    const existing = welcomeConfig.get(guild.id) || {};
                    await welcomeConfig.set(guild.id, { ...existing, channelId: value, enabled: true });
                    notifyWebSync(guild.id);
                    return null;
                }
                case 'picker_depart': {
                    const existing = welcomeConfig.get(guild.id) || {};
                    await welcomeConfig.set(guild.id, { ...existing, leaveChannelId: value, leaveEnabled: true });
                    notifyWebSync(guild.id);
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

        const handleCustomize = async (i) => {
            const config = getCfg();
            const wConf = welcomeConfig.get(guild.id) || {};
            const isEn = (config.lang === 'en');

            const modal = new ModalBuilder()
                .setCustomId('modal_personnaliser')
                .setTitle(isEn ? '✦ ShieldGuard Advanced Settings' : '✦ Paramètres Avancés ShieldGuard');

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
                .setLabel(isEn ? 'Anti-Raid Threshold (2-30 joins / 15s)' : 'Seuil Anti-Raid (2-30 arrivées / 15s)')
                .setStyle(TextInputStyle.Short)
                .setPlaceholder('6')
                .setMaxLength(2)
                .setValue(String(config.raidThreshold || 6))
                .setRequired(false);

            const inputRaidAction = new TextInputBuilder()
                .setCustomId('modal_raid_action')
                .setLabel(isEn ? 'Raid Action (timeout/quarantine/kick/ban/lockdown)' : 'Action Raid (timeout/quarantine/kick/ban/lockdown)')
                .setStyle(TextInputStyle.Short)
                .setPlaceholder('timeout')
                .setMaxLength(12)
                .setValue(String(config.raidAction || 'timeout'))
                .setRequired(false);

            const inputMinAge = new TextInputBuilder()
                .setCustomId('modal_min_age')
                .setLabel(isEn ? 'Minimum Account Age in Days (0-30)' : 'Âge Minimum Compte en Jours (0-30)')
                .setStyle(TextInputStyle.Short)
                .setPlaceholder('0')
                .setMaxLength(2)
                .setValue(String(config.minAccountAgeDays || 0))
                .setRequired(false);

            modal.addComponents(
                new ActionRowBuilder().addComponents(inputWelcome),
                new ActionRowBuilder().addComponents(inputLeave),
                new ActionRowBuilder().addComponents(inputRaid),
                new ActionRowBuilder().addComponents(inputRaidAction),
                new ActionRowBuilder().addComponents(inputMinAge)
            );

            await i.showModal(modal);

            let submitted;
            try {
                submitted = await i.awaitModalSubmit({
                    filter: (m) => m.customId === 'modal_personnaliser' && m.user.id === interaction.user.id,
                    time: MODAL_TIMEOUT
                });
            } catch {
                return;
            }

            const warnings = [];
            const newW = submitted.fields.getTextInputValue('modal_welcome').trim();
            const newL = submitted.fields.getTextInputValue('modal_leave').trim();
            const rawRaid = submitted.fields.getTextInputValue('modal_raid').trim();
            const newR = parseInt(rawRaid, 10);
            const newAction = submitted.fields.getTextInputValue('modal_raid_action').trim().toLowerCase();
            const rawAge = submitted.fields.getTextInputValue('modal_min_age').trim();
            const newAge = parseInt(rawAge, 10);

            const currW = welcomeConfig.get(guild.id) || {};
            await welcomeConfig.set(guild.id, {
                ...currW,
                message: newW || currW.message,
                leaveMessage: newL || currW.leaveMessage
            });

            if (rawRaid) {
                if (!isNaN(newR) && newR >= 2 && newR <= 30) {
                    updateConfig(guild.id, 'raidThreshold', newR);
                } else {
                    warnings.push(isEn ? '⚠️ Threshold ignored (must be 2-30).' : '⚠️ Seuil ignoré (doit être entre 2 et 30).');
                }
            }
            if (newAction) {
                if (RAID_ACTIONS.includes(newAction)) {
                    updateConfig(guild.id, 'raidAction', newAction);
                } else {
                    warnings.push(isEn ? `⚠️ Action ignored (${RAID_ACTIONS.join('/')}).` : `⚠️ Action ignorée (${RAID_ACTIONS.join('/')}).`);
                }
            }
            if (rawAge !== '') {
                if (!isNaN(newAge) && newAge >= 0 && newAge <= 30) {
                    updateConfig(guild.id, 'minAccountAgeDays', newAge);
                } else {
                    warnings.push(isEn ? '⚠️ Min age ignored (must be 0-30).' : '⚠️ Âge min ignoré (doit être entre 0 et 30).');
                }
            }

            notifyWebSync(guild.id);

            const nextView = await renderView();
            const confirmation = [
                isEn ? '✅ Advanced settings saved & synced live with Web Dashboard!' : '✅ Paramètres avancés sauvegardés et synchronisés en direct avec le site web !',
                ...warnings
            ].join('\n');

            if (submitted.isFromMessage?.()) {
                await submitted.update(nextView);
                await submitted.followUp({ content: confirmation, flags: 64 });
            } else {
                await submitted.reply({ content: confirmation, flags: 64 });
                await interaction.editReply(nextView).catch(() => {});
            }
        };

        const handleComponent = async (i) => {
            const id = i.customId;
            const isEnNow = getCfg().lang === 'en';

            if (id === 'edit_perms') {
                const dbSt = typeof database.getStatus === 'function' ? database.getStatus() : { connected: false };
                return await i.reply({
                    content: isEnNow
                        ? `🔄 **ShieldGuard Live Web Sync**\n• **Dashboard URL:** ${getGuildDashboardUrl(guild.id)}\n• **Sync Engine:** Bidirectional 1.2s (Discord ↔ Website)\n• **Database:** ${dbSt.connected ? '🟢 MySQL Cloud + Local JSON' : '💾 Local JSON'}\n• Every change made here appears live on the Web Dashboard.`
                        : `🔄 **Synchronisation Web Live ShieldGuard**\n• **Lien Dashboard :** ${getGuildDashboardUrl(guild.id)}\n• **Moteur Sync :** Bidirectionnel 1.2s (Discord ↔ Site Web)\n• **Base de données :** ${dbSt.connected ? '🟢 MySQL Cloud + JSON Local' : '💾 JSON Local'}\n• Chaque réglage modifié ici se met à jour instantanément sur le Dashboard Web.`,
                    flags: 64
                });
            }

            await i.deferUpdate();
            let notice = null;

            if (id === 'sync_web_now') {
                notifyWebSync(guild.id);
                if (typeof liveStatsPublisher.pushToRender === 'function') {
                    await liveStatsPublisher.pushToRender(interaction.client, true).catch(() => {});
                }
                notice = isEnNow
                    ? `🔄 **Live Sync Completed!** Your server settings are now up to date on ${getGuildDashboardUrl(guild.id)}.`
                    : `🔄 **Synchronisation Web effectuée !** Tes paramètres sont à jour en direct sur ${getGuildDashboardUrl(guild.id)}.`;
            }

            // 1. ONGLETS
            else if (id.startsWith('tab_')) {
                const tab = id.replace('tab_', '');
                if (TABS.includes(tab)) activeTab = tab;
                currentPicker = null;
            }

            // 2. BOUTONS PICKER
            else if (PICKER_BUTTONS[id]) {
                const key = PICKER_BUTTONS[id];
                currentPicker = currentPicker === key ? null : key;
            }

            // 3. ONGLET GÉNÉRAL
            else if (id === 'edit_langue') {
                const nextLang = getCfg().lang === 'en' ? 'fr' : 'en';
                await setLanguage(guild.id, nextLang);
                notifyWebSync(guild.id);
                currentPicker = null;
            } else if (id === 'edit_nightmode') {
                const current = getCfg().nightMode;
                const nextMode = !current ? 'auto' : (current === 'auto' ? true : false);
                await set('nightMode', nextMode);
                currentPicker = null;
            } else if (id === 'edit_fuseau') {
                const idx = TIMEZONES.indexOf(getCfg().timezone || 'UTC-5 (EST)');
                await set('timezone', TIMEZONES[(idx + 1) % TIMEZONES.length]);
                currentPicker = null;
            } else if (id === 'edit_minage') {
                const steps = [0, 1, 3, 7, 14];
                const cur = Number(getCfg().minAccountAgeDays || 0);
                const next = steps[(steps.indexOf(cur) + 1) % steps.length];
                await set('minAccountAgeDays', next);
                currentPicker = null;
            }

            // 4. ONGLET ARRIVÉES
            else if (id === 'edit_captcha') {
                const v = (await vEngine.getConfig(guild.id)) || {};
                await vEngine.saveConfig(guild.id, { enabled: !v.enabled });
                notifyWebSync(guild.id);
                if (!v.enabled && !v.roleId) {
                    notice = isEnNow
                        ? '⚠️ Captcha enabled, but no verified role is configured yet.'
                        : '⚠️ Captcha activé, mais aucun rôle vérifié n\'est encore configuré.';
                }
                currentPicker = null;
            } else if (id === 'edit_antialt') {
                const cfg = getCfg();
                if (!cfg.antiAltEnabled) {
                    await set('antiAltEnabled', true);
                    await set('antiAltThreshold', 60);
                } else if ((cfg.antiAltThreshold || 60) === 60) {
                    await set('antiAltThreshold', 40);
                } else {
                    await set('antiAltEnabled', false);
                }
                currentPicker = null;
            }

            // 5. ONGLET PROTECTION
            else if (id === 'edit_antiraid') {
                const current = getCfg().raidThreshold || 6;
                const steps = [2, 4, 6, 8];
                const next = steps[(steps.indexOf(current) + 1) % steps.length];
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
                const isOn = cfg.antiBot !== false && cfg.antiNuke !== false;
                const curAct = cfg.antiNukeAction || 'strip';
                if (!isOn) {
                    await set('antiBot', true);
                    await set('antiNuke', true);
                    await set('antiNukeAction', 'strip');
                } else if (curAct === 'strip') {
                    await set('antiNukeAction', 'kick');
                } else if (curAct === 'kick') {
                    await set('antiNukeAction', 'ban');
                } else {
                    await set('antiBot', false);
                    await set('antiNuke', false);
                }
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
                notifyWebSync(guild.id);
                currentPicker = null;
            } else if (id === 'edit_alerts') {
                const cur = getCfg();
                const nextOn = !(cur.aiModEnabled !== false && cur.staffAlerts !== false);
                await set('aiModEnabled', nextOn);
                await set('staffAlerts', nextOn);
                currentPicker = null;
            }

            // 7. ONGLET UTILITAIRES
            else if (id === 'edit_raid_action') {
                const cur = getCfg().raidAction || 'timeout';
                const next = RAID_ACTIONS[(RAID_ACTIONS.indexOf(cur) + 1) % RAID_ACTIONS.length];
                await set('raidAction', next);
                currentPicker = null;
            } else if (id === 'edit_shield') {
                await applyPreset(SHIELD_PRESET);
                const v = (await vEngine.getConfig(guild.id)) || {};
                if (v.roleId) {
                    await vEngine.saveConfig(guild.id, { enabled: true });
                }
                notice = isEnNow
                    ? '⚡ **Full Shield 100% Activated** & synced live with the Web Dashboard!'
                    : '⚡ **Bouclier Global 100% activé** et synchronisé en direct avec le site web !';
                currentPicker = null;
            } else if (id === 'edit_reset') {
                await applyPreset(RESET_PRESET);
                currentPicker = null;
            }

            // 8. PICKERS
            else if (id.startsWith('picker_') && i.values?.length) {
                notice = await handlePicker(id, i.values[0], isEnNow);
                currentPicker = null;
            }

            await i.editReply(await renderView());

            if (notice) {
                await i.followUp({ content: notice, flags: 64 }).catch(() => {});
            }
        };

        const reply = await interaction.fetchReply();
        const collector = reply.createMessageComponentCollector({ time: PANEL_TIMEOUT });
        let queue = Promise.resolve();

        collector.on('collect', (i) => {
            if (i.user.id !== interaction.user.id) {
                const isEn = getCfg().lang === 'en';
                return void i.reply({
                    content: isEn
                        ? '❌ Only the administrator who opened this panel can interact with it.'
                        : '❌ Seul l\'administrateur ayant ouvert ce panneau peut l\'utiliser.',
                    flags: 64
                }).catch(() => {});
            }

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
