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
    MessageFlags,
    ContainerBuilder,
    SectionBuilder,
    TextDisplayBuilder,
    SeparatorBuilder
} = require('discord.js');

const { getConfig, updateConfig } = require('../modules/guildConfig');
const vEngine = require('../modules/verificationEngine');
const welcomeConfig = require('../modules/welcomeConfig');
const lockdownStore = require('../modules/lockdownStore');

// Accent color matching the screenshot (Coral red / red-pink)
const ACCENT_COLOR = 0xf04747;

/**
 * Construit le Container moderne Components V2 fidèle au pixel près à la maquette
 */
function buildV2Container(guild, activeTab, config, vConf, wConf, isLockdown) {
    const container = new ContainerBuilder().setAccentColor(ACCENT_COLOR);

    // 1. En-tête avec Section et Bouton Changelog à droite
    const headerSection = new SectionBuilder()
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent('## ⚙️ Configuration\nProtection v3.6.1')
        )
        .setButtonAccessory(
            new ButtonBuilder()
                .setCustomId('btn_changelog')
                .setLabel('Changelog')
                .setEmoji('📕')
                .setStyle(ButtonStyle.Secondary)
        );

    // 2. Description principale identique à l'image
    const desc = new TextDisplayBuilder().setContent(
        'Les réglages de Protection pour ce serveur. Pour commencer, regardez **Arrivées** (captcha, anti-raid) et **Modération** (salon de logs, sanctions).\nTout changement s\'applique immédiatement.'
    );

    // 3. Ligne d'onglets (Navigation par dossiers)
    const tabsRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('tab_general')
            .setLabel('Général')
            .setEmoji('📁')
            .setStyle(activeTab === 'general' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId('tab_arrivals')
            .setLabel('Arrivées')
            .setEmoji('📁')
            .setStyle(activeTab === 'arrivals' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId('tab_protection')
            .setLabel('Protection')
            .setEmoji('📁')
            .setStyle(activeTab === 'protection' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId('tab_moderation')
            .setLabel('Modération')
            .setEmoji('📁')
            .setStyle(activeTab === 'moderation' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId('tab_utils')
            .setLabel('Utilitaires')
            .setEmoji('📁')
            .setStyle(activeTab === 'utils' ? ButtonStyle.Primary : ButtonStyle.Secondary)
    );

    container.addSectionComponents(headerSection);
    container.addTextDisplayComponents(desc);
    container.addActionRowComponents(tabsRow);

    // 4. Sections de réglages selon l'onglet actif (Format fidèle avec │ indenté)
    if (activeTab === 'general') {
        const langMode = config.lang || 'fr';
        const langLabel = langMode === 'en' ? 'English · Server override' : 'Français · Suivre la langue du serveur';
        const msgCmds = Boolean(config.messageCommands);
        const tz = config.timezone || 'UTC+1 · Europe/Paris (Automatique)';

        container.addSectionComponents(
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### 🔤 Langue\n│ ${langLabel}`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_mod_lang').setLabel('Modifier').setEmoji('🔤').setStyle(ButtonStyle.Primary)),
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ↳ Commandes par messages\n│ ${msgCmds ? 'Activé (Prefix: !)' : 'Désactivé'}`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_mod_prefix').setLabel('Modifier').setEmoji('↳').setStyle(ButtonStyle.Primary)),
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### 🔑 Permissions\n│ Intégrations : commandes slash seules (Administrateur)`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_mod_perms').setLabel('Modifier').setEmoji('🔑').setStyle(ButtonStyle.Primary)),
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### 🕒 Fuseau horaire\n│ ${tz}`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_mod_tz').setLabel('Modifier').setEmoji('🕒').setStyle(ButtonStyle.Primary))
        );
    } 
    else if (activeTab === 'arrivals') {
        const captchaStatus = vConf?.enabled ? '🟢 Activé · Vérification obligatoire' : '🔴 Désactivé';
        const verifiedRole = vConf?.roleId ? `<@&${vConf.roleId}>` : '🔴 Aucun rôle configuré';
        const welcomeChan = (wConf?.channelId && wConf.enabled !== false) ? `<#${wConf.channelId}>` : '🔴 Désactivé';
        const leaveChanId = wConf?.leaveChannelId || (wConf?.leaveEnabled !== false ? wConf?.channelId : null);
        const leaveChan = (leaveChanId && wConf?.leaveEnabled !== false) ? `<#${leaveChanId}>` : '🔴 Désactivé';

        container.addSectionComponents(
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### 🛡️ Système Captcha\n│ ${captchaStatus}`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_toggle_captcha').setLabel('Modifier').setEmoji('🛡️').setStyle(ButtonStyle.Primary)),
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### 🏷️ Rôle Membre Vérifié\n│ ${verifiedRole}`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_pick_role').setLabel('Modifier').setEmoji('🏷️').setStyle(ButtonStyle.Primary)),
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### 👋 Salon de Bienvenue\n│ ${welcomeChan}`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_pick_welcome').setLabel('Modifier').setEmoji('👋').setStyle(ButtonStyle.Primary)),
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### 🚪 Salon des Départs\n│ ${leaveChan}`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_pick_leave').setLabel('Modifier').setEmoji('🚪').setStyle(ButtonStyle.Primary))
        );
    }
    else if (activeTab === 'protection') {
        const antiRaidOn = config.antiRaid !== false;
        const thresh = config.raidThreshold || 6;
        const raidText = antiRaidOn ? `🟢 Activé · Seuil: ${thresh} arrivées / 15s (Sourdine auto)` : '🔴 Désactivé';

        const antiLinkOn = config.antiLink !== false;
        const linkText = antiLinkOn ? '🟢 Activé · Suppression + Avertissement auto' : '🔴 Désactivé';

        const antiSpamOn = config.antiSpam !== false;
        const spamText = antiSpamOn ? '🟢 Activé · Anti-Flood, Phishing, Fake Nitro & Token' : '🔴 Désactivé';

        const antiBotOn = config.antiBot !== false;
        const botText = antiBotOn ? '🟢 Activé · Expulsion immédiate des bots non certifiés' : '🔴 Désactivé';

        container.addSectionComponents(
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### 🚨 Bouclier Anti-Raid 24/7\n│ ${raidText}`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_cycle_raid').setLabel('Modifier').setEmoji('🚨').setStyle(ButtonStyle.Primary)),
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### 🔗 Filtre Anti-Pub & Liens\n│ ${linkText}`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_toggle_links').setLabel('Modifier').setEmoji('🔗').setStyle(ButtonStyle.Primary)),
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### 📢 Anti-Spam & Phishing PhishGuard\n│ ${spamText}`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_toggle_spam').setLabel('Modifier').setEmoji('📢').setStyle(ButtonStyle.Primary)),
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### 🤖 Anti-Bot Rogue & Anti-Nuke\n│ ${botText}`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_toggle_bot').setLabel('Modifier').setEmoji('🤖').setStyle(ButtonStyle.Primary))
        );
    }
    else if (activeTab === 'moderation') {
        const logText = config.logChannel ? `<#${config.logChannel}>` : '🔴 Aucun salon configuré';
        const warnTiersText = config.warnTiers === 'strict'
            ? 'Strict · 2 = Mute 10m │ 3 = Mute 1h │ 5 = Ban'
            : 'Standard · 3 = Mute 10m │ 5 = Mute 1h │ 7 = Kick';
        const lockText = isLockdown ? '🔴 CONFINEMENT ACTIF · Salons texte verrouillés' : '🟢 Salons ouverts · Accès normal';
        const alertsText = config.staffAlerts !== false ? '🟢 Activées · Alertes directes aux modérateurs' : '🔴 Désactivées';

        container.addSectionComponents(
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### 📜 Salon des Logs & Audit\n│ ${logText}`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_pick_logs').setLabel('Modifier').setEmoji('📜').setStyle(ButtonStyle.Primary)),
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ⚠️ Paliers de Sanctions (Warns)\n│ ${warnTiersText}`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_toggle_warntiers').setLabel('Modifier').setEmoji('⚠️').setStyle(ButtonStyle.Primary)),
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### 🔒 Confinement d'Urgence (Lockdown)\n│ ${lockText}`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_toggle_lockdown').setLabel('Modifier').setEmoji('🔒').setStyle(ButtonStyle.Primary)),
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### 🛡️ Alertes Staff & Hiérarchie\n│ ${alertsText}`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_toggle_alerts').setLabel('Modifier').setEmoji('🛡️').setStyle(ButtonStyle.Primary))
        );
    }
    else if (activeTab === 'utils') {
        const ticketText = config.ticketCategory ? `<#${config.ticketCategory}>` : '🔴 Non configurée';

        container.addSectionComponents(
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### 🎫 Catégorie Système de Tickets\n│ ${ticketText}`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_pick_tickets').setLabel('Modifier').setEmoji('🎫').setStyle(ButtonStyle.Primary)),
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ⚡ Bouclier Global 100% (Full Shield)\n│ Active instantanément tous les modules au maximum de sécurité`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_full_100').setLabel('Activer 100%').setEmoji('⚡').setStyle(ButtonStyle.Primary)),
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### 🚀 Déployer le Panneau Captcha\n│ Envoie le message interactif avec bouton dans un salon`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_deploy_verify').setLabel('Déployer').setEmoji('🚀').setStyle(ButtonStyle.Primary)),
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### 🔄 Réinitialiser les Réglages\n│ Restaure la configuration recommandée par défaut`))
                .setButtonAccessory(new ButtonBuilder().setCustomId('btn_reset_default').setLabel('Réinitialiser').setEmoji('🔄').setStyle(ButtonStyle.Secondary))
        );
    }

    // 5. Séparateur en bas du container
    container.addSeparatorComponents(new SeparatorBuilder().setDivider(true));

    return container;
}

/**
 * Construit la rangée de boutons inférieure + les menus contextuels (Pickers)
 */
function buildBottomRows(currentPicker) {
    const rows = [];

    // Ligne inférieure exacte de l'image : Serveur Support, Documentation, Personnaliser
    const bottomRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setLabel('Serveur Support')
            .setStyle(ButtonStyle.Link)
            .setURL('https://discord.gg/wintercorp')
            .setEmoji('💬'),
        new ButtonBuilder()
            .setLabel('Documentation')
            .setStyle(ButtonStyle.Link)
            .setURL('https://hiverguard.gitbook.io')
            .setEmoji('📖'),
        new ButtonBuilder()
            .setCustomId('btn_customize')
            .setLabel('Personnaliser')
            .setStyle(ButtonStyle.Primary)
            .setEmoji('✨')
    );

    rows.push(bottomRow);

    // Menus déroulants contextuels pour la sélection directe de salon ou rôle
    if (currentPicker === 'log') {
        rows.push(new ActionRowBuilder().addComponents(
            new ChannelSelectMenuBuilder()
                .setCustomId('picker_select_log')
                .setPlaceholder('📜 Choisir le salon des logs d\'audit...')
                .setChannelTypes(ChannelType.GuildText)
        ));
    } else if (currentPicker === 'role') {
        rows.push(new ActionRowBuilder().addComponents(
            new RoleSelectMenuBuilder()
                .setCustomId('picker_select_role')
                .setPlaceholder('🏷️ Choisir le rôle membre vérifié...')
        ));
    } else if (currentPicker === 'welcome') {
        rows.push(new ActionRowBuilder().addComponents(
            new ChannelSelectMenuBuilder()
                .setCustomId('picker_select_welcome')
                .setPlaceholder('👋 Choisir le salon de bienvenue...')
                .setChannelTypes(ChannelType.GuildText)
        ));
    } else if (currentPicker === 'leave') {
        rows.push(new ActionRowBuilder().addComponents(
            new ChannelSelectMenuBuilder()
                .setCustomId('picker_select_leave')
                .setPlaceholder('🚪 Choisir le salon des départs...')
                .setChannelTypes(ChannelType.GuildText)
        ));
    } else if (currentPicker === 'ticket') {
        rows.push(new ActionRowBuilder().addComponents(
            new ChannelSelectMenuBuilder()
                .setCustomId('picker_select_ticket')
                .setPlaceholder('🎫 Choisir la catégorie des tickets support...')
                .setChannelTypes(ChannelType.GuildCategory)
        ));
    } else if (currentPicker === 'verify_panel') {
        rows.push(new ActionRowBuilder().addComponents(
            new ChannelSelectMenuBuilder()
                .setCustomId('picker_select_verify_panel')
                .setPlaceholder('🚀 Choisir où déployer le panneau Captcha...')
                .setChannelTypes(ChannelType.GuildText)
        ));
    }

    return rows;
}

/**
 * Fallback Embed en cas de client Discord non compatible Components V2
 */
function buildFallbackEmbed(guild, client, activeTab, config, vConf, wConf, isLockdown) {
    const embed = new EmbedBuilder()
        .setColor(ACCENT_COLOR)
        .setTitle('⚙️ Configuration')
        .setDescription(
            `*Protection v3.6.1*\n\n` +
            `Les réglages de Protection pour ce serveur. Pour commencer, regardez **Arrivées** (captcha, anti-raid) et **Modération** (salon de logs, sanctions).\n` +
            `Tout changement s'applique immédiatement.\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`
        );

    if (activeTab === 'general') {
        embed.addFields(
            { name: '🔤 Langue', value: `│ ${config.lang === 'en' ? 'English' : 'Français · Suivre la langue du serveur'}` },
            { name: '↳ Commandes par messages', value: `│ ${config.messageCommands ? 'Activé' : 'Désactivé'}` },
            { name: '🔑 Permissions', value: `│ Intégrations : commandes slash seules` },
            { name: '🕒 Fuseau horaire', value: `│ ${config.timezone || 'UTC+1 · Europe/Paris (Automatique)'}` }
        );
    } else if (activeTab === 'arrivals') {
        embed.addFields(
            { name: '🛡️ Système Captcha', value: `│ ${vConf?.enabled ? '🟢 Activé' : '🔴 Désactivé'}` },
            { name: '🏷️ Rôle Membre Vérifié', value: `│ ${vConf?.roleId ? `<@&${vConf.roleId}>` : '🔴 Non configuré'}` },
            { name: '👋 Salon de Bienvenue', value: `│ ${wConf?.channelId && wConf.enabled !== false ? `<#${wConf.channelId}>` : '🔴 Désactivé'}` },
            { name: '🚪 Salon des Départs', value: `│ ${wConf?.leaveChannelId ? `<#${wConf.leaveChannelId}>` : '🔴 Désactivé'}` }
        );
    } else if (activeTab === 'protection') {
        embed.addFields(
            { name: '🚨 Bouclier Anti-Raid', value: `│ ${config.antiRaid !== false ? `🟢 Activé (${config.raidThreshold || 6} arr/15s)` : '🔴 Désactivé'}` },
            { name: '🔗 Filtre Anti-Pub & Liens', value: `│ ${config.antiLink !== false ? '🟢 Activé' : '🔴 Désactivé'}` },
            { name: '📢 Anti-Spam & Phishing', value: `│ ${config.antiSpam !== false ? '🟢 Activé' : '🔴 Désactivé'}` },
            { name: '🤖 Anti-Bot Rogue & Nuke', value: `│ ${config.antiBot !== false ? '🟢 Activé' : '🔴 Désactivé'}` }
        );
    } else if (activeTab === 'moderation') {
        embed.addFields(
            { name: '📜 Salon des Logs & Audit', value: `│ ${config.logChannel ? `<#${config.logChannel}>` : '🔴 Non configuré'}` },
            { name: '⚠️ Paliers de Sanctions', value: `│ ${config.warnTiers === 'strict' ? 'Strict (2->10m, 3->1h, 5->Ban)' : 'Standard (3->10m, 5->1h, 7->Kick)'}` },
            { name: '🔒 Confinement d\'Urgence', value: `│ ${isLockdown ? '🔴 Confinement actif' : '🟢 Salons ouverts'}` },
            { name: '🛡️ Alertes Staff', value: `│ ${config.staffAlerts !== false ? '🟢 Activées' : '🔴 Désactivées'}` }
        );
    } else if (activeTab === 'utils') {
        embed.addFields(
            { name: '🎫 Catégorie Tickets', value: `│ ${config.ticketCategory ? `<#${config.ticketCategory}>` : '🔴 Non configurée'}` },
            { name: '⚡ Shield 100%', value: `│ Protection intégrale 24/7 en 1 clic` },
            { name: '🚀 Captcha Panel', value: `│ Déploiement de l'embed interactif` }
        );
    }

    return embed;
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setting')
        .setDescription('Configuration moderne de la protection du serveur / Security Settings')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction, client) {
        const guild = interaction.guild;
        let activeTab = 'general';
        let currentPicker = null;

        const refreshState = async () => {
            const config = getConfig(guild.id) || {};
            const vConf = await vEngine.getConfig(guild.id);
            const wConf = welcomeConfig.get(guild.id) || {};
            const isLockdown = Boolean(lockdownStore.load()[guild.id]);
            return { config, vConf, wConf, isLockdown };
        };

        const renderPayload = async () => {
            const { config, vConf, wConf, isLockdown } = await refreshState();

            try {
                const container = buildV2Container(guild, activeTab, config, vConf, wConf, isLockdown);
                const bottomRows = buildBottomRows(currentPicker);

                return {
                    components: [container, ...bottomRows],
                    flags: [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral]
                };
            } catch (err) {
                // Fallback de sécurité vers Embed standard
                const embed = buildFallbackEmbed(guild, client, activeTab, config, vConf, wConf, isLockdown);
                const tabsRow = new ActionRowBuilder().addComponents(
                    new ButtonBuilder().setCustomId('tab_general').setLabel('Général').setEmoji('📁').setStyle(activeTab === 'general' ? ButtonStyle.Primary : ButtonStyle.Secondary),
                    new ButtonBuilder().setCustomId('tab_arrivals').setLabel('Arrivées').setEmoji('📁').setStyle(activeTab === 'arrivals' ? ButtonStyle.Primary : ButtonStyle.Secondary),
                    new ButtonBuilder().setCustomId('tab_protection').setLabel('Protection').setEmoji('📁').setStyle(activeTab === 'protection' ? ButtonStyle.Primary : ButtonStyle.Secondary),
                    new ButtonBuilder().setCustomId('tab_moderation').setLabel('Modération').setEmoji('📁').setStyle(activeTab === 'moderation' ? ButtonStyle.Primary : ButtonStyle.Secondary),
                    new ButtonBuilder().setCustomId('tab_utils').setLabel('Utilitaires').setEmoji('📁').setStyle(activeTab === 'utils' ? ButtonStyle.Primary : ButtonStyle.Secondary)
                );
                const bottomRows = buildBottomRows(currentPicker);
                return {
                    embeds: [embed],
                    components: [tabsRow, ...bottomRows],
                    ephemeral: true
                };
            }
        };

        const initialPayload = await renderPayload();
        let reply;
        try {
            reply = await interaction.reply(initialPayload);
        } catch (e) {
            // Si l'API refuse MessageFlags.IsComponentsV2 sur ce bot, basculer sur l'Embed standard
            const { config, vConf, wConf, isLockdown } = await refreshState();
            const embed = buildFallbackEmbed(guild, client, activeTab, config, vConf, wConf, isLockdown);
            const tabsRow = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('tab_general').setLabel('Général').setEmoji('📁').setStyle(activeTab === 'general' ? ButtonStyle.Primary : ButtonStyle.Secondary),
                new ButtonBuilder().setCustomId('tab_arrivals').setLabel('Arrivées').setEmoji('📁').setStyle(activeTab === 'arrivals' ? ButtonStyle.Primary : ButtonStyle.Secondary),
                new ButtonBuilder().setCustomId('tab_protection').setLabel('Protection').setEmoji('📁').setStyle(activeTab === 'protection' ? ButtonStyle.Primary : ButtonStyle.Secondary),
                new ButtonBuilder().setCustomId('tab_moderation').setLabel('Modération').setEmoji('📁').setStyle(activeTab === 'moderation' ? ButtonStyle.Primary : ButtonStyle.Secondary),
                new ButtonBuilder().setCustomId('tab_utils').setLabel('Utilitaires').setEmoji('📁').setStyle(activeTab === 'utils' ? ButtonStyle.Primary : ButtonStyle.Secondary)
            );
            const bottomRows = buildBottomRows(currentPicker);
            reply = await interaction.reply({
                embeds: [embed],
                components: [tabsRow, ...bottomRows],
                ephemeral: true
            });
        }

        const collector = reply.createMessageComponentCollector({
            time: 30 * 60 * 1000
        });

        collector.on('collect', async (i) => {
            if (i.user.id !== interaction.user.id) {
                return i.reply({
                    content: "❌ Seul l'administrateur ayant ouvert ce panneau peut interagir.",
                    ephemeral: true
                }).catch(() => {});
            }

            const id = i.customId;

            // 1. CHANGEMENT D'ONGLET
            if (id.startsWith('tab_')) {
                activeTab = id.replace('tab_', '');
                currentPicker = null;
                const nextPayload = await renderPayload();
                return await i.update(nextPayload).catch(() => {});
            }

            // 2. BOUTON CHANGELOG (En-tête)
            if (id === 'btn_changelog') {
                const changelog = require('../modules/changelog');
                const commitInfo = await changelog.getLatestCommitDetails();
                const embed = changelog.buildChangelogEmbed(commitInfo, client);
                const buttons = changelog.getChangelogButtons();
                return await i.reply({
                    embeds: [embed],
                    components: [buttons],
                    ephemeral: true
                }).catch(() => {});
            }

            // 3. BOUTON PERSONNALISER (Formulaire Modal)
            if (id === 'btn_customize') {
                const config = getConfig(guild.id) || {};
                const wConf = welcomeConfig.get(guild.id) || {};

                const modal = new ModalBuilder()
                    .setCustomId('modal_custom_settings')
                    .setTitle('✨ Personnalisation du Serveur');

                const welcomeInput = new TextInputBuilder()
                    .setCustomId('input_welcome_msg')
                    .setLabel('Message de Bienvenue personnalisé')
                    .setStyle(TextInputStyle.Paragraph)
                    .setPlaceholder('Bienvenue {user} sur {server} ! Nous sommes désormais {count} membres.')
                    .setValue((wConf.message || '').slice(0, 500))
                    .setRequired(false);

                const leaveInput = new TextInputBuilder()
                    .setCustomId('input_leave_msg')
                    .setLabel('Message de Départ personnalisé')
                    .setStyle(TextInputStyle.Paragraph)
                    .setPlaceholder('Au revoir {user}... Nous ne sommes plus que {count} membres.')
                    .setValue((wConf.leaveMessage || '').slice(0, 500))
                    .setRequired(false);

                const raidInput = new TextInputBuilder()
                    .setCustomId('input_raid_thresh')
                    .setLabel('Seuil Anti-Raid (Arrivées en 15s)')
                    .setStyle(TextInputStyle.Short)
                    .setPlaceholder('6 (Défaut: 6, Strict: 4, Ultra: 2)')
                    .setValue(String(config.raidThreshold || 6))
                    .setRequired(false);

                const ageInput = new TextInputBuilder()
                    .setCustomId('input_min_age')
                    .setLabel('Âge minimum compte Discord (en jours)')
                    .setStyle(TextInputStyle.Short)
                    .setPlaceholder('0 (Désactivé), 1, 3, 7...')
                    .setValue(String(config.minAccountAgeDays || 0))
                    .setRequired(false);

                modal.addComponents(
                    new ActionRowBuilder().addComponents(welcomeInput),
                    new ActionRowBuilder().addComponents(leaveInput),
                    new ActionRowBuilder().addComponents(raidInput),
                    new ActionRowBuilder().addComponents(ageInput)
                );

                await i.showModal(modal);

                try {
                    const submitted = await i.awaitModalSubmit({
                        filter: (m) => m.customId === 'modal_custom_settings' && m.user.id === interaction.user.id,
                        time: 3 * 60 * 1000
                    });

                    const newWelcome = submitted.fields.getTextInputValue('input_welcome_msg').trim();
                    const newLeave = submitted.fields.getTextInputValue('input_leave_msg').trim();
                    const newRaid = parseInt(submitted.fields.getTextInputValue('input_raid_thresh').trim(), 10);
                    const newAge = parseInt(submitted.fields.getTextInputValue('input_min_age').trim(), 10);

                    const currW = welcomeConfig.get(guild.id) || {};
                    welcomeConfig.set(guild.id, {
                        ...currW,
                        message: newWelcome || currW.message,
                        leaveMessage: newLeave || currW.leaveMessage
                    });

                    if (!isNaN(newRaid) && newRaid >= 2 && newRaid <= 30) {
                        updateConfig(guild.id, 'raidThreshold', newRaid);
                    }
                    if (!isNaN(newAge) && newAge >= 0 && newAge <= 90) {
                        updateConfig(guild.id, 'minAccountAgeDays', newAge);
                    }

                    const nextPayload = await renderPayload();
                    await submitted.reply({
                        content: '✅ Réglages personnalisés enregistrés avec succès !',
                        ephemeral: true
                    }).catch(() => {});

                    return await interaction.editReply(nextPayload).catch(() => {});
                } catch (modalErr) {
                    return;
                }
            }

            // 4. ACTIONS DE L'ONGLET GÉNÉRAL
            if (id === 'btn_mod_lang') {
                const cfg = getConfig(guild.id);
                updateConfig(guild.id, 'lang', cfg.lang === 'en' ? 'fr' : 'en');
            } else if (id === 'btn_mod_prefix') {
                const cfg = getConfig(guild.id);
                updateConfig(guild.id, 'messageCommands', !cfg.messageCommands);
            } else if (id === 'btn_mod_perms') {
                return await i.reply({
                    content: '🔑 **Permissions & Sécurité :**\n• Seuls les membres avec la permission `Administrateur` ont accès à ce panneau.\n• Toutes les commandes s\'exécutent via les Slash Commands natives de Discord.',
                    ephemeral: true
                }).catch(() => {});
            } else if (id === 'btn_mod_tz') {
                const timezones = ['UTC+1 · Europe/Paris (Automatique)', 'UTC+0 · GMT', 'UTC-5 · EST'];
                const cfg = getConfig(guild.id);
                const idx = timezones.indexOf(cfg.timezone || timezones[0]);
                const nextTz = timezones[(idx + 1) % timezones.length];
                updateConfig(guild.id, 'timezone', nextTz);
            }

            // 5. ACTIONS DE L'ONGLET ARRIVÉES
            else if (id === 'btn_toggle_captcha') {
                const v = await vEngine.getConfig(guild.id);
                await vEngine.saveConfig(guild.id, { enabled: !v.enabled });
            } else if (id === 'btn_pick_role') {
                currentPicker = currentPicker === 'role' ? null : 'role';
            } else if (id === 'btn_pick_welcome') {
                currentPicker = currentPicker === 'welcome' ? null : 'welcome';
            } else if (id === 'btn_pick_leave') {
                currentPicker = currentPicker === 'leave' ? null : 'leave';
            }

            // 6. ACTIONS DE L'ONGLET PROTECTION
            else if (id === 'btn_cycle_raid') {
                const cfg = getConfig(guild.id);
                const current = cfg.raidThreshold || 6;
                const next = current === 6 ? 4 : (current === 4 ? 2 : 6);
                updateConfig(guild.id, 'raidThreshold', next);
                updateConfig(guild.id, 'antiRaid', true);
            } else if (id === 'btn_toggle_links') {
                const cfg = getConfig(guild.id);
                updateConfig(guild.id, 'antiLink', cfg.antiLink === false ? true : false);
            } else if (id === 'btn_toggle_spam') {
                const cfg = getConfig(guild.id);
                const n = cfg.antiSpam === false ? true : false;
                updateConfig(guild.id, 'antiSpam', n);
                updateConfig(guild.id, 'antiMention', n);
            } else if (id === 'btn_toggle_bot') {
                const cfg = getConfig(guild.id);
                const n = cfg.antiBot === false ? true : false;
                updateConfig(guild.id, 'antiBot', n);
                updateConfig(guild.id, 'antiNuke', n);
            }

            // 7. ACTIONS DE L'ONGLET MODÉRATION
            else if (id === 'btn_pick_logs') {
                currentPicker = currentPicker === 'log' ? null : 'log';
            } else if (id === 'btn_toggle_warntiers') {
                const cfg = getConfig(guild.id);
                updateConfig(guild.id, 'warnTiers', cfg.warnTiers === 'strict' ? 'standard' : 'strict');
            } else if (id === 'btn_toggle_lockdown') {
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
            } else if (id === 'btn_toggle_alerts') {
                const cfg = getConfig(guild.id);
                updateConfig(guild.id, 'staffAlerts', cfg.staffAlerts === false ? true : false);
            }

            // 8. ACTIONS DE L'ONGLET UTILITAIRES
            else if (id === 'btn_pick_tickets') {
                currentPicker = currentPicker === 'ticket' ? null : 'ticket';
            } else if (id === 'btn_full_100') {
                updateConfig(guild.id, 'antiRaid', true);
                updateConfig(guild.id, 'antiBot', true);
                updateConfig(guild.id, 'antiNuke', true);
                updateConfig(guild.id, 'antiLink', true);
                updateConfig(guild.id, 'antiSpam', true);
                updateConfig(guild.id, 'antiMention', true);
                updateConfig(guild.id, 'raidThreshold', 4);
                updateConfig(guild.id, 'nightMode', 'auto');
                updateConfig(guild.id, 'warnTiers', 'strict');
                updateConfig(guild.id, 'staffAlerts', true);

                const v = await vEngine.getConfig(guild.id);
                if (v.roleId) {
                    await vEngine.saveConfig(guild.id, { enabled: true });
                }
                currentPicker = null;
            } else if (id === 'btn_deploy_verify') {
                currentPicker = currentPicker === 'verify_panel' ? null : 'verify_panel';
            } else if (id === 'btn_reset_default') {
                updateConfig(guild.id, 'antiRaid', true);
                updateConfig(guild.id, 'antiBot', true);
                updateConfig(guild.id, 'antiNuke', true);
                updateConfig(guild.id, 'antiLink', true);
                updateConfig(guild.id, 'antiSpam', true);
                updateConfig(guild.id, 'antiMention', true);
                updateConfig(guild.id, 'raidThreshold', 6);
                updateConfig(guild.id, 'warnTiers', 'standard');
                currentPicker = null;
            }

            // 9. CHOIX DANS LES MENUS DÉROULANTS PICKERS
            else if (id === 'picker_select_log' && i.values?.length) {
                updateConfig(guild.id, 'logChannel', i.values[0]);
                currentPicker = null;
            } else if (id === 'picker_select_role' && i.values?.length) {
                updateConfig(guild.id, 'verifiedRole', i.values[0]);
                await vEngine.saveConfig(guild.id, { roleId: i.values[0], enabled: true });
                currentPicker = null;
            } else if (id === 'picker_select_welcome' && i.values?.length) {
                const existing = welcomeConfig.get(guild.id) || {};
                welcomeConfig.set(guild.id, { ...existing, channelId: i.values[0], enabled: true });
                currentPicker = null;
            } else if (id === 'picker_select_leave' && i.values?.length) {
                const existing = welcomeConfig.get(guild.id) || {};
                welcomeConfig.set(guild.id, { ...existing, leaveChannelId: i.values[0], leaveEnabled: true });
                currentPicker = null;
            } else if (id === 'picker_select_ticket' && i.values?.length) {
                updateConfig(guild.id, 'ticketCategory', i.values[0]);
                currentPicker = null;
            } else if (id === 'picker_select_verify_panel' && i.values?.length) {
                const targetCh = guild.channels.cache.get(i.values[0]);
                if (targetCh && targetCh.isTextBased()) {
                    await vEngine.sendVerificationPanel(targetCh);
                }
                currentPicker = null;
            }

            // MISE À JOUR VISUELLE IMMÉDIATE DU PANNEAU
            const nextPayload = await renderPayload();
            return await i.update(nextPayload).catch(() => {});
        });
    }
};
