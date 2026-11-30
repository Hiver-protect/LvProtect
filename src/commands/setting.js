const { 
    SlashCommandBuilder, 
    PermissionFlagsBits, 
    EmbedBuilder, 
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle,
    StringSelectMenuBuilder,
    StringSelectMenuOptionBuilder,
    ChannelSelectMenuBuilder,
    RoleSelectMenuBuilder,
    ChannelType,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} = require('discord.js');

const { getConfig, updateConfig } = require('../modules/guildConfig');
const vEngine = require('../modules/verificationEngine');
const welcomeConfig = require('../modules/welcomeConfig');
const lockdownStore = require('../modules/lockdownStore');

const THEME_BLUE = '#5865F2';
const SUPPORT_URL = "https://discord.gg/MtdhG6JAf8";
const DOCS_URL = "https://discord.gg/MtdhG6JAf8";

/**
 * Construit l'embed avec une structure complète, propre et en temps réel
 */
async function buildSettingsEmbed(guild, tab, client) {
    const config = getConfig(guild.id) || {};
    const vConf = await vEngine.getConfig(guild.id);
    const wConf = welcomeConfig.get(guild.id);
    const isLockdown = Boolean(lockdownStore.load()[guild.id]);

    const header = 
        `Protection v3.6.1\n\n` +
        `Les réglages de protection pour ce serveur. Pour commencer, regardez **Arrivées** (captcha, anti-raid) et **Modération** (salon de logs, sanctions).\n` +
        `Tout changement s'applique immédiatement.\n\n`;

    const embed = new EmbedBuilder()
        .setColor(THEME_BLUE)
        .setTitle("⚙️ Configuration");

    if (tab === 'general') {
        const logText = config.logChannel ? `<#${config.logChannel}>` : "Désactivé";
        const alertsText = config.staffAlerts !== false ? "Activé · Suivre les alertes du serveur" : "Désactivé";

        embed.setDescription(
            header +
            `⚡ **Configuration Rapide**\n` +
            `│ Profil recommandé disponible en 1 clic via le menu ci-dessous\n\n` +
            `📜 **Salon de logs**\n` +
            `│ ${logText}\n\n` +
            `🔔 **Alertes Staff**\n` +
            `│ ${alertsText}\n\n` +
            `🔑 **Permissions**\n` +
            `│ Intégrations : commandes slash seules\n\n` +
            `🕒 **Fuseau horaire**\n` +
            `│ UTC+1 · Europe/Paris (Automatique)`
        );
    } else if (tab === 'arrivals') {
        const captchaText = vConf.enabled ? "Activé · Bouton interactif" : "Désactivé";
        const roleText = vConf.roleId ? `<@&${vConf.roleId}>` : "Non configuré";
        const welcomeText = wConf?.channelId && wConf.enabled !== false ? `<#${wConf.channelId}> · ${wConf.message ? 'Personnalisé' : 'Standard'}` : "Désactivé";
        const leaveChannel = wConf?.leaveChannelId || (wConf?.leaveEnabled !== false ? wConf?.channelId : null);
        const leaveText = leaveChannel && wConf?.leaveEnabled !== false ? `<#${leaveChannel}> · ${wConf.leaveMessage ? 'Personnalisé' : 'Standard'}` : "Désactivé";
        const minAgeDays = config.minAccountAgeDays || 0;
        const minAgeAction = config.minAgeAction === 'kick' ? 'Expulsion' : 'Sourdine 24h';
        const minAgeText = minAgeDays > 0 ? `${minAgeDays} jour(s) · Action: ${minAgeAction}` : "Désactivé · Aucun délai requis";
        const autoroles = config.autoroles || {};
        const memberAutos = (autoroles.members || []).map(id => `<@&${id}>`).join(', ');
        const autoText = memberAutos.length > 0 ? memberAutos : "Désactivé · Configurable via /autoroles";

        embed.setDescription(
            header +
            `🛡️ **Captcha à l'arrivée**\n` +
            `│ ${captchaText}\n\n` +
            `✅ **Rôle vérifié**\n` +
            `│ ${roleText}\n\n` +
            `🏷️ **Rôles automatiques (Auto-Roles)**\n` +
            `│ ${autoText}\n\n` +
            `👋 **Message de bienvenue**\n` +
            `│ ${welcomeText}\n\n` +
            `🚪 **Message de départ (Au revoir)**\n` +
            `│ ${leaveText}\n\n` +
            `⏳ **Âge minimum du compte**\n` +
            `│ ${minAgeText}`
        );
    } else if (tab === 'protection') {
        const raidThreshold = config.raidThreshold || 6;
        const raidActionNames = {
            timeout: 'Sourdine arrivants',
            lockdown: 'Confinement automatique',
            kick: 'Expulsion préventive',
            log_only: 'Alerte seule'
        };
        const raidAction = raidActionNames[config.raidAction || 'timeout'];
        const raidText = config.antiRaid !== false ? `Activé · Seuil ${raidThreshold} arrivées / 15s (${raidAction})` : "Désactivé";
        const botText = config.antiBot !== false ? "Activé · Expulsion automatique des bots non autorisés" : "Désactivé";
        const nukeText = config.antiNuke !== false ? "Activé · Détection suppression massive salons/rôles/bans" : "Désactivé";
        const linkText = config.antiLink !== false ? "Activé · Suppression automatique des invitations" : "Désactivé";
        const mentionText = config.antiSpam !== false ? "Activé · Anti-flood, anti-token leak, anti-phishing" : "Désactivé";
        const nightText = config.nightMode ? (config.nightMode === true ? 'Activé (Permanent 24/7)' : 'Activé (Mode Automatique 23h-07h)') : 'Désactivé';

        embed.setDescription(
            header +
            `🚨 **Mode Anti-Raid**\n` +
            `│ ${raidText}\n\n` +
            `🌙 **Protection Nocturne 24/7**\n` +
            `│ ${nightText}\n\n` +
            `🤖 **Anti-Bot Rogue**\n` +
            `│ ${botText}\n\n` +
            `🛡️ **Anti-Nuke Salons & Rôles**\n` +
            `│ ${nukeText}\n\n` +
            `🔗 **Anti-Pub & Phishing**\n` +
            `│ ${linkText}\n\n` +
            `📢 **Anti-Mass Mentions & Spam**\n` +
            `│ ${mentionText}`
        );
    } else if (tab === 'moderation') {
        const lockText = isLockdown ? "🔴 Confinement actif · Salons verrouillés" : "🟢 Accessible · Salons ouverts";
        const tierDesc = config.warnTiers === 'strict' 
            ? "2 warns ➔ 10m · 3 warns ➔ 1h · 5 warns ➔ Ban" 
            : "3 warns ➔ 10m · 5 warns ➔ 1h · 7 warns ➔ Expulsion";

        embed.setDescription(
            header +
            `⚠️ **Paliers de sanctions**\n` +
            `│ ${tierDesc}\n\n` +
            `🔒 **Confinement d'urgence**\n` +
            `│ ${lockText}\n\n` +
            `🧹 **Suppression de messages**\n` +
            `│ Commande : /moderation purge [nombre] [utilisateur]\n\n` +
            `🛡️ **Protection hiérarchie**\n` +
            `│ Activée · Immunité du personnel`
        );
    } else if (tab === 'utils') {
        const ticketText = config.ticketCategory ? `📁 <#${config.ticketCategory}>` : "Non configurée";

        embed.setDescription(
            header +
            `🎫 **Catégorie des tickets**\n` +
            `│ ${ticketText}\n\n` +
            `📊 **Statut du système**\n` +
            `│ Opérationnel · Ping WebSocket : ${client.ws.ping}ms\n\n` +
            `⏱️ **Disponibilité (Uptime)**\n` +
            `│ En ligne depuis <t:${Math.floor(client.readyTimestamp / 1000)}:R>\n\n` +
            `⚡ **Mises à jour en continu**\n` +
            `│ Activé · Synchronisation GitHub 30s`
        );
    }

    return embed;
}

/**
 * Rangée 1 : Navigation par onglets boutons
 */
function buildTabsRow(activeTab) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('set_tab_general')
            .setLabel('Général')
            .setEmoji('📁')
            .setStyle(activeTab === 'general' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId('set_tab_arrivals')
            .setLabel('Arrivées')
            .setEmoji('📁')
            .setStyle(activeTab === 'arrivals' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId('set_tab_protection')
            .setLabel('Protection')
            .setEmoji('📁')
            .setStyle(activeTab === 'protection' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId('set_tab_moderation')
            .setLabel('Modération')
            .setEmoji('📁')
            .setStyle(activeTab === 'moderation' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId('set_tab_utils')
            .setLabel('Utilitaires')
            .setEmoji('📁')
            .setStyle(activeTab === 'utils' ? ButtonStyle.Primary : ButtonStyle.Secondary)
    );
}

/**
 * Rangée 2 : Menu déroulant riche (Select Menu) contextuel avec options propres
 */
function buildCategorySelectMenu(tab, config, vConf, isLockdown) {
    const select = new StringSelectMenuBuilder()
        .setCustomId('category_action_select')
        .setPlaceholder('⚙️ Choisir un réglage à modifier...');

    if (tab === 'general') {
        select.addOptions([
            new StringSelectMenuOptionBuilder()
                .setLabel('⚡ Configuration Recommandée en 1 Clic')
                .setValue('opt_gen_quick_setup')
                .setDescription('Active instantanément la protection optimale recommandée')
                .setEmoji('⚡'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Définir le salon de logs')
                .setValue('opt_gen_logs')
                .setDescription('Choisir le salon de réception des alertes de sécurité')
                .setEmoji('📜'),
            new StringSelectMenuOptionBuilder()
                .setLabel(config.staffAlerts !== false ? 'Désactiver les alertes Staff' : 'Activer les alertes Staff')
                .setValue('opt_gen_alerts')
                .setDescription('Notification aux modérateurs lors d\'événements suspects')
                .setEmoji('🔔'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Aide permissions & sécurité')
                .setValue('opt_gen_perms')
                .setDescription('Informations sur les autorisations du bot')
                .setEmoji('🔑'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Fuseau horaire du serveur')
                .setValue('opt_gen_tz')
                .setDescription('Configuration actuelle : Europe/Paris (UTC+1)')
                .setEmoji('🕒')
        ]);
    } else if (tab === 'arrivals') {
        select.addOptions([
            new StringSelectMenuOptionBuilder()
                .setLabel(vConf.enabled ? 'Désactiver le Captcha' : 'Activer le Captcha (Bouton interactif)')
                .setValue('opt_arr_captcha')
                .setDescription('Vérification obligatoire à l\'arrivée des nouveaux membres')
                .setEmoji('🛡️'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Définir le rôle vérifié')
                .setValue('opt_arr_role')
                .setDescription('Rôle attribué automatiquement après passage du captcha')
                .setEmoji('✅'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Déployer le panneau de vérification dans un salon')
                .setValue('opt_arr_send_verify_panel')
                .setDescription('Envoie l\'embed avec bouton de vérification dans un salon')
                .setEmoji('🛡️'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Définir le salon de bienvenue')
                .setValue('opt_arr_welcome_ch')
                .setDescription('Salon où sont envoyés les messages d\'accueil')
                .setEmoji('👋'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Définir le salon des départs')
                .setValue('opt_arr_leave_ch')
                .setDescription('Salon où sont envoyés les messages d\'au revoir')
                .setEmoji('🚪'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Basculer les messages de départ (ON/OFF)')
                .setValue('opt_arr_leave_toggle')
                .setDescription('Activer ou désactiver les annonces de départ')
                .setEmoji('📢'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Âge minimum : Désactivé (0 jour)')
                .setValue('opt_arr_age_0')
                .setDescription('Aucune restriction d\'âge de compte')
                .setEmoji('⏳'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Âge minimum : 1 jour')
                .setValue('opt_arr_age_1')
                .setDescription('Bloquer ou surveiller les comptes de moins de 24h')
                .setEmoji('⏳'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Âge minimum : 3 jours')
                .setValue('opt_arr_age_3')
                .setDescription('Bloquer ou surveiller les comptes de moins de 3 jours')
                .setEmoji('⏳'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Âge minimum : 7 jours')
                .setValue('opt_arr_age_7')
                .setDescription('Protection renforcée contre les raids de doubles comptes')
                .setEmoji('⏳'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Âge minimum : 14 jours')
                .setValue('opt_arr_age_14')
                .setDescription('Protection maximale pour serveurs publics')
                .setEmoji('⏳'),
            new StringSelectMenuOptionBuilder()
                .setLabel(config.minAgeAction === 'kick' ? 'Action compte récent : Sourdine 24h' : 'Action compte récent : Expulsion')
                .setValue('opt_arr_age_action')
                .setDescription('Choisir entre exclusion ou mise en quarantaine temporaire')
                .setEmoji('⚖️')
        ]);
    } else if (tab === 'protection') {
        select.addOptions([
            new StringSelectMenuOptionBuilder()
                .setLabel(config.antiRaid !== false ? 'Désactiver le mode Anti-Raid' : 'Activer le mode Anti-Raid')
                .setValue('opt_prot_antiraid_toggle')
                .setDescription('Détection et neutralisation des vagues massives d\'arrivées')
                .setEmoji('🚨'),
            new StringSelectMenuOptionBuilder()
                .setLabel(config.nightMode ? 'Désactiver le Mode Nuit 24/7' : 'Activer le Mode Nuit 24/7 (Protection Nocturne)')
                .setValue('opt_prot_nightmode')
                .setDescription('Renforce la sécurité la nuit (quarantaine et seuils doublés)')
                .setEmoji('🌙'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Seuil Anti-Raid : 6 arrivées / 15s (Normal)')
                .setValue('opt_prot_threshold_6')
                .setDescription('Recommandé pour la majorité des serveurs')
                .setEmoji('🚨'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Seuil Anti-Raid : 4 arrivées / 15s (Strict)')
                .setValue('opt_prot_threshold_4')
                .setDescription('Sensibilité élevée contre les petits raids')
                .setEmoji('🚨'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Seuil Anti-Raid : 2 arrivées / 15s (Extrême)')
                .setValue('opt_prot_threshold_2')
                .setDescription('Sensibilité maximale en période d\'attaque')
                .setEmoji('🚨'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Action Anti-Raid : Sourdine des arrivants')
                .setValue('opt_prot_action_timeout')
                .setDescription('Timeout préventif d\'1h sur les nouveaux comptes pendant raid')
                .setEmoji('⚖️'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Action Anti-Raid : Confinement automatique')
                .setValue('opt_prot_action_lockdown')
                .setDescription('Verrouille immédiatement les salons texte lors d\'un raid')
                .setEmoji('🔒'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Action Anti-Raid : Expulsion préventive')
                .setValue('opt_prot_action_kick')
                .setDescription('Expulse immédiatement les membres suspects arrivant en masse')
                .setEmoji('👢'),
            new StringSelectMenuOptionBuilder()
                .setLabel(config.antiBot !== false ? 'Désactiver l\'Anti-Bot Rogue' : 'Activer l\'Anti-Bot Rogue')
                .setValue('opt_prot_antibot_toggle')
                .setDescription('Expulsion instantanée des bots ajoutés sans droit admin')
                .setEmoji('🤖'),
            new StringSelectMenuOptionBuilder()
                .setLabel(config.antiNuke !== false ? 'Désactiver l\'Anti-Nuke' : 'Activer l\'Anti-Nuke Salons & Rôles')
                .setValue('opt_prot_antinuke_toggle')
                .setDescription('Neutralise les assaillants supprimant plusieurs salons/rôles')
                .setEmoji('🛡️'),
            new StringSelectMenuOptionBuilder()
                .setLabel(config.antiLink !== false ? 'Désactiver l\'Anti-Pub Invitations' : 'Activer l\'Anti-Pub Invitations')
                .setValue('opt_prot_antilink_toggle')
                .setDescription('Suppression automatique des liens d\'invitations Discord')
                .setEmoji('🔗'),
            new StringSelectMenuOptionBuilder()
                .setLabel(config.antiSpam !== false ? 'Désactiver l\'Anti-Spam & Phishing' : 'Activer l\'Anti-Spam & Phishing')
                .setValue('opt_prot_antispam_toggle')
                .setDescription('Anti-flood, blocage des faux liens Nitro/Steam et anti-token leak')
                .setEmoji('📢')
        ]);
    } else if (tab === 'moderation') {
        select.addOptions([
            new StringSelectMenuOptionBuilder()
                .setLabel(isLockdown ? '🔓 Lever le confinement d\'urgence' : '🔒 Activer le confinement d\'urgence (Lockdown)')
                .setValue('opt_mod_lockdown')
                .setDescription(isLockdown ? 'Rétablir l\'accès à tous les salons texte' : 'Verrouiller immédiatement tous les salons texte')
                .setEmoji(isLockdown ? '🔓' : '🔒'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Paliers Warns : Standard (3->10m, 5->1h, 7->Expulsion)')
                .setValue('opt_mod_warn_standard')
                .setDescription('Sanctions progressives automatisées par palier d\'avertissements')
                .setEmoji('⚠️'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Paliers Warns : Sévère (2->10m, 3->1h, 5->Bannissement)')
                .setValue('opt_mod_warn_strict')
                .setDescription('Sanctions accélérées pour modération stricte')
                .setEmoji('⚠️'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Guide de la commande /moderation purge')
                .setValue('opt_mod_purge_guide')
                .setDescription('Aide pour supprimer rapidement les messages récents')
                .setEmoji('🧹'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Vérification de la hiérarchie de modération')
                .setValue('opt_mod_hierarchy')
                .setDescription('Protection anti-abus pour modérateurs et propriétaires')
                .setEmoji('🛡️')
        ]);
    } else if (tab === 'utils') {
        select.addOptions([
            new StringSelectMenuOptionBuilder()
                .setLabel('Définir la catégorie des tickets support')
                .setValue('opt_utils_ticket_cat')
                .setDescription('Choisir la catégorie où seront créés les tickets')
                .setEmoji('🎫'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Actualiser les statistiques et la latence')
                .setValue('opt_utils_refresh')
                .setDescription('Met à jour immédiatement le ping WebSocket et les compteurs')
                .setEmoji('📊')
        ]);
    }

    return new ActionRowBuilder().addComponents(select);
}

/**
 * Rangée 3 : Boutons rapides de modification
 */
function buildQuickButtonsRow(tab, config, vConf, isLockdown) {
    const row = new ActionRowBuilder();

    if (tab === 'general') {
        row.addComponents(
            new ButtonBuilder()
                .setCustomId('action_pick_log')
                .setLabel('Salon Logs')
                .setEmoji('📜')
                .setStyle(ButtonStyle.Primary),
            new ButtonBuilder()
                .setCustomId('action_toggle_alerts')
                .setLabel('Alertes Staff')
                .setEmoji('🔔')
                .setStyle(config.staffAlerts !== false ? ButtonStyle.Success : ButtonStyle.Secondary),
            new ButtonBuilder()
                .setCustomId('action_info_perms')
                .setLabel('Permissions')
                .setEmoji('🔑')
                .setStyle(ButtonStyle.Secondary)
        );
    } else if (tab === 'arrivals') {
        row.addComponents(
            new ButtonBuilder()
                .setCustomId('action_toggle_captcha')
                .setLabel('Captcha')
                .setEmoji('🛡️')
                .setStyle(vConf.enabled ? ButtonStyle.Success : ButtonStyle.Secondary),
            new ButtonBuilder()
                .setCustomId('action_pick_role')
                .setLabel('Rôle Vérifié')
                .setEmoji('✅')
                .setStyle(ButtonStyle.Primary),
            new ButtonBuilder()
                .setCustomId('action_pick_welcome')
                .setLabel('Salon Bienvenue')
                .setEmoji('👋')
                .setStyle(ButtonStyle.Primary),
            new ButtonBuilder()
                .setCustomId('action_cycle_minage')
                .setLabel(`Âge: ${config.minAccountAgeDays || 0}j`)
                .setEmoji('⏳')
                .setStyle((config.minAccountAgeDays || 0) > 0 ? ButtonStyle.Primary : ButtonStyle.Secondary)
        );
    } else if (tab === 'protection') {
        row.addComponents(
            new ButtonBuilder()
                .setCustomId('action_toggle_antiraid')
                .setLabel('Anti-Raid')
                .setEmoji('🚨')
                .setStyle(config.antiRaid !== false ? ButtonStyle.Success : ButtonStyle.Danger),
            new ButtonBuilder()
                .setCustomId('action_toggle_antibot')
                .setLabel('Anti-Bot')
                .setEmoji('🤖')
                .setStyle(config.antiBot !== false ? ButtonStyle.Success : ButtonStyle.Danger),
            new ButtonBuilder()
                .setCustomId('action_toggle_antinuke')
                .setLabel('Anti-Nuke')
                .setEmoji('🛡️')
                .setStyle(config.antiNuke !== false ? ButtonStyle.Success : ButtonStyle.Danger),
            new ButtonBuilder()
                .setCustomId('action_toggle_antilink')
                .setLabel('Anti-Pub')
                .setEmoji('🔗')
                .setStyle(config.antiLink !== false ? ButtonStyle.Success : ButtonStyle.Danger)
        );
    } else if (tab === 'moderation') {
        row.addComponents(
            new ButtonBuilder()
                .setCustomId('action_toggle_lockdown')
                .setLabel(isLockdown ? 'Déverrouiller' : 'Confinement')
                .setEmoji('🔒')
                .setStyle(isLockdown ? ButtonStyle.Danger : ButtonStyle.Secondary),
            new ButtonBuilder()
                .setCustomId('action_warn_paliers')
                .setLabel('Paliers Warn')
                .setEmoji('⚠️')
                .setStyle(ButtonStyle.Primary),
            new ButtonBuilder()
                .setCustomId('action_info_purge')
                .setLabel('Purger')
                .setEmoji('🧹')
                .setStyle(ButtonStyle.Secondary)
        );
    } else if (tab === 'utils') {
        row.addComponents(
            new ButtonBuilder()
                .setCustomId('action_pick_ticket')
                .setLabel('Catégorie Tickets')
                .setEmoji('🎫')
                .setStyle(ButtonStyle.Primary),
            new ButtonBuilder()
                .setCustomId('action_refresh_stats')
                .setLabel('Actualiser')
                .setEmoji('📊')
                .setStyle(ButtonStyle.Primary)
        );
    }

    return row;
}

/**
 * Rangée finale : Bas de page (Support, Documentation, Personnaliser, Changelog)
 */
function buildBottomRow() {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setLabel('Serveur Support')
            .setEmoji('💬')
            .setStyle(ButtonStyle.Link)
            .setURL(SUPPORT_URL),
        new ButtonBuilder()
            .setLabel('Documentation')
            .setEmoji('📖')
            .setStyle(ButtonStyle.Link)
            .setURL(DOCS_URL),
        new ButtonBuilder()
            .setCustomId('btn_personaliser')
            .setLabel('Personnaliser')
            .setEmoji('✨')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId('btn_changelog')
            .setLabel('Changelog')
            .setEmoji('📕')
            .setStyle(ButtonStyle.Secondary)
    );
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setting')
        .setDescription('Configuration et réglages du serveur')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction, client) {
        const guild = interaction.guild;
        let currentTab = 'general';
        let currentPicker = null;

        const renderComponents = async () => {
            const config = getConfig(guild.id) || {};
            config.guildId = guild.id;
            const vConf = await vEngine.getConfig(guild.id);
            const isLockdown = Boolean(lockdownStore.load()[guild.id]);

            const components = [
                buildTabsRow(currentTab),
                buildCategorySelectMenu(currentTab, config, vConf, isLockdown)
            ];

            // Sélecteur de salon / rôle si activé
            if (currentPicker === 'log') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_select_log')
                        .setPlaceholder('📜 Sélectionner le salon de logs...')
                        .setChannelTypes(ChannelType.GuildText)
                ));
            } else if (currentPicker === 'role') {
                components.push(new ActionRowBuilder().addComponents(
                    new RoleSelectMenuBuilder()
                        .setCustomId('picker_select_role')
                        .setPlaceholder('✅ Sélectionner le rôle vérifié...')
                ));
            } else if (currentPicker === 'welcome') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_select_welcome')
                        .setPlaceholder('👋 Sélectionner le salon de bienvenue...')
                        .setChannelTypes(ChannelType.GuildText)
                ));
            } else if (currentPicker === 'leave') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_select_leave')
                        .setPlaceholder('🚪 Sélectionner le salon des départs...')
                        .setChannelTypes(ChannelType.GuildText)
                ));
            } else if (currentPicker === 'verify_panel') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_select_verify_panel')
                        .setPlaceholder('🛡️ Sélectionner le salon où déployer la vérification...')
                        .setChannelTypes(ChannelType.GuildText)
                ));
            } else if (currentPicker === 'ticket') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_select_ticket')
                        .setPlaceholder('📁 Sélectionner la catégorie des tickets...')
                        .setChannelTypes(ChannelType.GuildCategory)
                ));
            }

            // Boutons rapides si la limite de 5 rangées le permet
            if (components.length < 4) {
                components.push(buildQuickButtonsRow(currentTab, config, vConf, isLockdown));
            }

            components.push(buildBottomRow());
            return components;
        };

        const initialEmbed = await buildSettingsEmbed(guild, currentTab, client);
        const initialComponents = await renderComponents();

        const reply = await interaction.reply({
            embeds: [initialEmbed],
            components: initialComponents,
            ephemeral: true
        });

        const collector = reply.createMessageComponentCollector({
            time: 20 * 60 * 1000
        });

        collector.on('collect', async (i) => {
            if (i.user.id !== interaction.user.id) {
                return i.reply({ content: "❌ Seul l'administrateur ayant ouvert ce menu peut l'utiliser.", ephemeral: true });
            }

            const id = i.customId;

            // ==========================================
            // 1. NAVIGATION ONGLETS (Boutons du haut)
            // ==========================================
            if (id === 'set_tab_general') { currentTab = 'general'; currentPicker = null; }
            else if (id === 'set_tab_arrivals') { currentTab = 'arrivals'; currentPicker = null; }
            else if (id === 'set_tab_protection') { currentTab = 'protection'; currentPicker = null; }
            else if (id === 'set_tab_moderation') { currentTab = 'moderation'; currentPicker = null; }
            else if (id === 'set_tab_utils') { currentTab = 'utils'; currentPicker = null; }

            // ==========================================
            // 2. CHOIX DANS LE MENU DÉROULANT (Category Select)
            // ==========================================
            else if (id === 'category_action_select' && i.values?.length) {
                const choice = i.values[0];

                // ONGLET GÉNÉRAL
                if (choice === 'opt_gen_quick_setup') {
                    updateConfig(guild.id, 'antiRaid', true);
                    updateConfig(guild.id, 'antiBot', true);
                    updateConfig(guild.id, 'antiNuke', true);
                    updateConfig(guild.id, 'antiLink', true);
                    updateConfig(guild.id, 'antiSpam', true);
                    updateConfig(guild.id, 'antiMention', true);
                    updateConfig(guild.id, 'raidThreshold', 6);
                    updateConfig(guild.id, 'raidAction', 'timeout');
                    updateConfig(guild.id, 'nightMode', 'auto');
                    updateConfig(guild.id, 'warnTiers', 'standard');
                    return i.reply({
                        content: "⚡ **Configuration Recommandée Activée !**\n• Anti-Raid : Activé (6 arrivées / 15s)\n• Anti-Bot Rogue : Activé\n• Anti-Nuke : Activé\n• Anti-Pub & Liens suspects : Activé\n• Anti-Spam & Phishing : Activé\n• Protection 24/7 (Mode Nuit Auto) : Activé\n• Paliers Warns : Standard (3->10m, 5->1h, 7->Kick)\n\n*Pensez à définir le salon de logs pour recevoir toutes les alertes en temps réel.*",
                        ephemeral: true
                    });
                } else if (choice === 'opt_gen_logs') {
                    currentPicker = 'log';
                } else if (choice === 'opt_gen_alerts') {
                    const cfg = getConfig(guild.id);
                    updateConfig(guild.id, 'staffAlerts', cfg.staffAlerts === false ? true : false);
                } else if (choice === 'opt_gen_perms') {
                    return i.reply({ content: "🔑 **Permissions :** Le bot utilise exclusivement les commandes slash sécurisées.", ephemeral: true });
                } else if (choice === 'opt_gen_tz') {
                    return i.reply({ content: "🕒 **Fuseau horaire :** Synchronisé sur Europe/Paris (UTC+1).", ephemeral: true });
                }

                // ONGLET ARRIVÉES
                else if (choice === 'opt_arr_captcha') {
                    const v = await vEngine.getConfig(guild.id);
                    await vEngine.saveConfig(guild.id, { enabled: !v.enabled });
                } else if (choice === 'opt_arr_role') {
                    currentPicker = 'role';
                } else if (choice === 'opt_arr_send_verify_panel') {
                    currentPicker = 'verify_panel';
                } else if (choice === 'opt_arr_welcome_ch') {
                    currentPicker = 'welcome';
                } else if (choice === 'opt_arr_leave_ch') {
                    currentPicker = 'leave';
                } else if (choice === 'opt_arr_leave_toggle') {
                    const existing = welcomeConfig.get(guild.id) || {};
                    welcomeConfig.set(guild.id, { ...existing, leaveEnabled: existing.leaveEnabled === false ? true : false });
                } else if (choice.startsWith('opt_arr_age_')) {
                    const val = parseInt(choice.replace('opt_arr_age_', ''), 10);
                    updateConfig(guild.id, 'minAccountAgeDays', isNaN(val) ? 0 : val);
                } else if (choice === 'opt_arr_age_action') {
                    const cfg = getConfig(guild.id);
                    updateConfig(guild.id, 'minAgeAction', cfg.minAgeAction === 'kick' ? 'quarantine' : 'kick');
                }

                // ONGLET PROTECTION
                else if (choice === 'opt_prot_antiraid_toggle') {
                    const cfg = getConfig(guild.id);
                    updateConfig(guild.id, 'antiRaid', cfg.antiRaid === false ? true : false);
                } else if (choice === 'opt_prot_nightmode') {
                    const cfg = getConfig(guild.id);
                    const newMode = cfg.nightMode ? false : 'auto';
                    updateConfig(guild.id, 'nightMode', newMode);
                } else if (choice === 'opt_prot_threshold_6') {
                    updateConfig(guild.id, 'raidThreshold', 6);
                } else if (choice === 'opt_prot_threshold_4') {
                    updateConfig(guild.id, 'raidThreshold', 4);
                } else if (choice === 'opt_prot_threshold_2') {
                    updateConfig(guild.id, 'raidThreshold', 2);
                } else if (choice === 'opt_prot_action_timeout') {
                    updateConfig(guild.id, 'raidAction', 'timeout');
                } else if (choice === 'opt_prot_action_lockdown') {
                    updateConfig(guild.id, 'raidAction', 'lockdown');
                } else if (choice === 'opt_prot_action_kick') {
                    updateConfig(guild.id, 'raidAction', 'kick');
                } else if (choice === 'opt_prot_antibot_toggle') {
                    const cfg = getConfig(guild.id);
                    updateConfig(guild.id, 'antiBot', cfg.antiBot === false ? true : false);
                } else if (choice === 'opt_prot_antinuke_toggle') {
                    const cfg = getConfig(guild.id);
                    updateConfig(guild.id, 'antiNuke', cfg.antiNuke === false ? true : false);
                } else if (choice === 'opt_prot_antilink_toggle') {
                    const cfg = getConfig(guild.id);
                    updateConfig(guild.id, 'antiLink', cfg.antiLink === false ? true : false);
                } else if (choice === 'opt_prot_antispam_toggle') {
                    const cfg = getConfig(guild.id);
                    const nState = cfg.antiSpam === false ? true : false;
                    updateConfig(guild.id, 'antiSpam', nState);
                    updateConfig(guild.id, 'antiMention', nState);
                }

                // ONGLET MODÉRATION
                else if (choice === 'opt_mod_lockdown') {
                    const data = lockdownStore.load();
                    if (data[guild.id]) {
                        for (const ch of guild.channels.cache.values()) {
                            if (ch.type === ChannelType.GuildText) {
                                await ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: null }).catch(() => {});
                            }
                        }
                        delete data[guild.id];
                        lockdownStore.save(data);
                    } else {
                        data[guild.id] = {};
                        for (const ch of guild.channels.cache.values()) {
                            if (ch.type === ChannelType.GuildText) {
                                await ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: false }).catch(() => {});
                            }
                        }
                        lockdownStore.save(data);
                    }
                } else if (choice === 'opt_mod_warn_standard') {
                    updateConfig(guild.id, 'warnTiers', 'standard');
                } else if (choice === 'opt_mod_warn_strict') {
                    updateConfig(guild.id, 'warnTiers', 'strict');
                } else if (choice === 'opt_mod_purge_guide') {
                    return i.reply({ 
                        content: "🧹 **Purge de messages :** Utilisez la commande `/moderation purge [nombre] [utilisateur]` pour supprimer instantanément jusqu'à 100 messages.", 
                        ephemeral: true 
                    });
                } else if (choice === 'opt_mod_hierarchy') {
                    return i.reply({ 
                        content: "🛡️ **Protection Hiérarchie :** Le bot garantit qu'aucun modérateur ne peut sanctionner le propriétaire ou un membre ayant un rôle plus élevé.", 
                        ephemeral: true 
                    });
                }

                // ONGLET UTILITAIRES
                else if (choice === 'opt_utils_ticket_cat') {
                    currentPicker = 'ticket';
                } else if (choice === 'opt_utils_refresh') {
                    // Refresh
                }
            }

            // ==========================================
            // 3. BOUTONS RAPIDES
            // ==========================================
            else if (id === 'action_pick_log') {
                currentPicker = currentPicker === 'log' ? null : 'log';
            }
            else if (id === 'action_toggle_alerts') {
                const cfg = getConfig(guild.id);
                updateConfig(guild.id, 'staffAlerts', cfg.staffAlerts === false ? true : false);
            }
            else if (id === 'action_info_perms') {
                return i.reply({ content: "🔑 **Permissions :** Commandes slash sécurisées sans préfixe textuel.", ephemeral: true });
            }
            else if (id === 'action_toggle_captcha') {
                const v = await vEngine.getConfig(guild.id);
                await vEngine.saveConfig(guild.id, { enabled: !v.enabled });
            }
            else if (id === 'action_pick_role') {
                currentPicker = currentPicker === 'role' ? null : 'role';
            }
            else if (id === 'action_pick_welcome') {
                currentPicker = currentPicker === 'welcome' ? null : 'welcome';
            }
            else if (id === 'action_cycle_minage') {
                const cfg = getConfig(guild.id);
                const steps = [0, 1, 3, 7, 14, 30];
                const cur = cfg.minAccountAgeDays || 0;
                const next = steps[(steps.indexOf(cur) + 1) % steps.length] || 0;
                updateConfig(guild.id, 'minAccountAgeDays', next);
            }
            else if (id === 'action_toggle_antiraid') {
                const cfg = getConfig(guild.id);
                updateConfig(guild.id, 'antiRaid', cfg.antiRaid === false ? true : false);
            }
            else if (id === 'action_toggle_antibot') {
                const cfg = getConfig(guild.id);
                updateConfig(guild.id, 'antiBot', cfg.antiBot === false ? true : false);
            }
            else if (id === 'action_toggle_antinuke') {
                const cfg = getConfig(guild.id);
                updateConfig(guild.id, 'antiNuke', cfg.antiNuke === false ? true : false);
            }
            else if (id === 'action_toggle_antilink') {
                const cfg = getConfig(guild.id);
                updateConfig(guild.id, 'antiLink', cfg.antiLink === false ? true : false);
            }
            else if (id === 'action_toggle_lockdown') {
                const data = lockdownStore.load();
                if (data[guild.id]) {
                    for (const ch of guild.channels.cache.values()) {
                        if (ch.type === ChannelType.GuildText) {
                            await ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: null }).catch(() => {});
                        }
                    }
                    delete data[guild.id];
                    lockdownStore.save(data);
                } else {
                    data[guild.id] = {};
                    for (const ch of guild.channels.cache.values()) {
                        if (ch.type === ChannelType.GuildText) {
                            await ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: false }).catch(() => {});
                        }
                    }
                    lockdownStore.save(data);
                }
            }
            else if (id === 'action_warn_paliers') {
                return i.reply({ 
                    content: "📋 **Paliers automatiques /moderation warn :**\n• 3 warns ➔ Timeout 10m\n• 5 warns ➔ Timeout 1h\n• 7 warns ➔ Expulsion", 
                    ephemeral: true 
                });
            }
            else if (id === 'action_info_purge') {
                return i.reply({ content: "🧹 Utilisez `/moderation purge [nombre]` pour nettoyer le salon.", ephemeral: true });
            }
            else if (id === 'action_pick_ticket') {
                currentPicker = currentPicker === 'ticket' ? null : 'ticket';
            }
            else if (id === 'action_refresh_stats') {
                // Refresh
            }

            // ==========================================
            // 4. SÉLECTION VIA PICKERS (Salons / Rôles)
            // ==========================================
            else if (id === 'picker_select_log' && i.values?.length) {
                updateConfig(guild.id, 'logChannel', i.values[0]);
                currentPicker = null;
            }
            else if (id === 'picker_select_role' && i.values?.length) {
                updateConfig(guild.id, 'verifiedRole', i.values[0]);
                await vEngine.saveConfig(guild.id, { roleId: i.values[0], enabled: true });
                currentPicker = null;
            }
            else if (id === 'picker_select_welcome' && i.values?.length) {
                const existing = welcomeConfig.get(guild.id) || {};
                welcomeConfig.set(guild.id, { ...existing, channelId: i.values[0] });
                currentPicker = null;
            }
            else if (id === 'picker_select_leave' && i.values?.length) {
                const existing = welcomeConfig.get(guild.id) || {};
                welcomeConfig.set(guild.id, { ...existing, leaveChannelId: i.values[0] });
                currentPicker = null;
            }
            else if (id === 'picker_select_verify_panel' && i.values?.length) {
                const targetCh = guild.channels.cache.get(i.values[0]);
                if (targetCh && targetCh.isTextBased()) {
                    await vEngine.sendVerificationPanel(targetCh);
                    await i.followUp({ content: `✅ Portail de vérification déployé avec succès dans ${targetCh} !`, ephemeral: true }).catch(() => {});
                }
                currentPicker = null;
            }
            else if (id === 'picker_select_ticket' && i.values?.length) {
                updateConfig(guild.id, 'ticketCategory', i.values[0]);
                currentPicker = null;
            }

            // ==========================================
            // 5. MODAL PERSONNALISER
            // ==========================================
            else if (id === 'btn_personaliser') {
                const currentW = welcomeConfig.get(guild.id) || {};
                const currentCfg = getConfig(guild.id) || {};

                const modal = new ModalBuilder()
                    .setCustomId('modal_custom_settings')
                    .setTitle('Personnalisation de la Protection');

                const welcomeInput = new TextInputBuilder()
                    .setCustomId('input_welcome_text')
                    .setLabel('Message de bienvenue ({user}, {server})')
                    .setStyle(TextInputStyle.Paragraph)
                    .setPlaceholder('Bienvenue {user} sur {server} ! Nous sommes {count} membres.')
                    .setValue(currentW.message || '')
                    .setRequired(false)
                    .setMaxLength(500);

                const leaveInput = new TextInputBuilder()
                    .setCustomId('input_leave_text')
                    .setLabel('Message de départ ({tag}, {server})')
                    .setStyle(TextInputStyle.Paragraph)
                    .setPlaceholder('Au revoir {tag} ! Bonne continuation.')
                    .setValue(currentW.leaveMessage || '')
                    .setRequired(false)
                    .setMaxLength(500);

                const raidThresholdInput = new TextInputBuilder()
                    .setCustomId('input_raid_threshold')
                    .setLabel('Seuil Anti-Raid (arrivées en 15s)')
                    .setStyle(TextInputStyle.Short)
                    .setPlaceholder('6')
                    .setValue(String(currentCfg.raidThreshold || 6))
                    .setRequired(false)
                    .setMaxLength(3);

                modal.addComponents(
                    new ActionRowBuilder().addComponents(welcomeInput),
                    new ActionRowBuilder().addComponents(leaveInput),
                    new ActionRowBuilder().addComponents(raidThresholdInput)
                );

                await i.showModal(modal);

                const modalSubmit = await i.awaitModalSubmit({ time: 120000 }).catch(() => null);
                if (modalSubmit) {
                    const newMsg = modalSubmit.fields.getTextInputValue('input_welcome_text');
                    const newLeave = modalSubmit.fields.getTextInputValue('input_leave_text');
                    const newRaid = parseInt(modalSubmit.fields.getTextInputValue('input_raid_threshold'), 10);

                    const existingWelcome = welcomeConfig.get(guild.id) || {};
                    if (newMsg !== undefined) existingWelcome.message = newMsg;
                    if (newLeave !== undefined) existingWelcome.leaveMessage = newLeave;
                    welcomeConfig.set(guild.id, existingWelcome);

                    if (!isNaN(newRaid) && newRaid >= 2 && newRaid <= 50) {
                        updateConfig(guild.id, 'raidThreshold', newRaid);
                    }

                    const updatedEmbed = await buildSettingsEmbed(guild, currentTab, client);
                    const updatedComponents = await renderComponents();

                    return modalSubmit.update({
                        embeds: [updatedEmbed],
                        components: updatedComponents
                    }).catch(() => {});
                }
                return;
            }

            // ==========================================
            // 6. CHANGELOG
            // ==========================================
            else if (id === 'btn_changelog') {
                return i.reply({
                    embeds: [
                        new EmbedBuilder()
                            .setColor(THEME_BLUE)
                            .setTitle("📕 Changelog • Système de Sécurité v3.6.1")
                            .setDescription(
                                "• **Menu déroulant multi-options** : Configuration intuitive par catégorie.\n" +
                                "• **Anti-Nuke en temps réel** : Détection et blocage de suppressions massives de salons/rôles/bans.\n" +
                                "• **Protection Anti-Phishing & Anti-Token** : Blocage instantané des faux liens Nitro/Steam et fuites de token.\n" +
                                "• **Anti-Ghostping** : Détection des mentions effacées en secret.\n" +
                                "• **Panneau /setting amélioré** avec indicateurs d'état et actions immédiates."
                            )
                    ],
                    ephemeral: true
                });
            }

            // MISE À JOUR VISUELLE DIRECTE
            const updatedEmbed = await buildSettingsEmbed(guild, currentTab, client);
            const updatedComponents = await renderComponents();

            await i.update({
                embeds: [updatedEmbed],
                components: updatedComponents
            }).catch(() => {});
        });
    }
};
