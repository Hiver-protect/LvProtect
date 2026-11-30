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
const { getLanguage, setLanguage } = require('../modules/i18n');
const vEngine = require('../modules/verificationEngine');
const welcomeConfig = require('../modules/welcomeConfig');
const lockdownStore = require('../modules/lockdownStore');

const RED_ACCENT = 0xED4245;

/**
 * Construit l'Embed selon l'onglet actif et la langue configurée sur le serveur
 */
function buildTabEmbed(guild, activeTab, config, vConf, wConf, isLockdown) {
    const embed = new EmbedBuilder().setColor(RED_ACCENT);
    const isEn = (config.lang === 'en');

    if (activeTab === 'general') {
        const langLabel = isEn ? 'English · Server language active' : 'Français · Suivre la langue du serveur';
        const msgCmds = config.messageCommands 
            ? (isEn ? 'Enabled (Prefix: !)' : 'Activé (Prefix: !)') 
            : (isEn ? 'Disabled' : 'Désactivé');
        const tz = config.timezone || 'UTC+0';

        embed
            .setTitle(isEn ? '⚙️ Configuration' : '⚙️ Configuration')
            .setDescription(
                isEn
                    ? '**ShieldGuard v1.0**\n\nSecurity settings for this server. To get started, check **Arrivals** (captcha, anti-raid) and **Moderation** (audit logs, sanctions).\nAll changes apply immediately.'
                    : '**ShieldGuard v1.0**\n\nLes réglages de ShieldGuard pour ce serveur. Pour commencer, regardez **Arrivées** (captcha, anti-raid) et **Modération** (salon de logs, sanctions).\nTout changement s\'applique immédiatement.'
            )
            .addFields(
                { name: isEn ? '🔤 Language' : '🔤 Langue', value: `│ ${langLabel}`, inline: false },
                { name: isEn ? '↳ Text Commands' : '↳ Commandes par messages', value: `│ ${msgCmds}`, inline: false },
                { name: isEn ? '🔑 Permissions' : '🔑 Permissions', value: isEn ? '│ Integrations: native slash commands only (Administrator)' : '│ Intégrations : commandes slash seules (Administrateur)', inline: false },
                { name: isEn ? '🕒 Timezone' : '🕒 Fuseau horaire', value: `│ ${tz}`, inline: false }
            );
    } 
    else if (activeTab === 'arrivees') {
        const captchaLabel = vConf?.enabled 
            ? (isEn ? '🟢 Enabled · Mandatory verification' : '🟢 Activé · Vérification obligatoire') 
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const roleLabel = vConf?.roleId ? `<@&${vConf.roleId}>` : (isEn ? '🔴 No role configured' : '🔴 Aucun rôle configuré');
        const welcomeLabel = (wConf?.channelId && wConf.enabled !== false) ? `<#${wConf.channelId}>` : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const leaveChanId = wConf?.leaveChannelId || (wConf?.leaveEnabled !== false ? wConf?.channelId : null);
        const leaveLabel = (leaveChanId && wConf?.leaveEnabled !== false) ? `<#${leaveChanId}>` : (isEn ? '🔴 Disabled' : '🔴 Désactivé');

        embed
            .setTitle(isEn ? '⚙️ Configuration - Arrivals' : '⚙️ Configuration - Arrivées')
            .setDescription(
                isEn
                    ? '**ShieldGuard v1.0**\n\nWelcome settings, captcha verification, and member screening.\nAll changes apply immediately.'
                    : '**ShieldGuard v1.0**\n\nParamètres d\'accueil, de vérification par captcha et filtrage des nouveaux membres.\nTout changement s\'applique immédiatement.'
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
        const raidLabel = antiRaidOn 
            ? (isEn ? `🟢 Enabled · Threshold: ${thresh} joins / 15s (Auto-timeout)` : `🟢 Activé · Seuil: ${thresh} arrivées / 15s (Sourdine auto)`) 
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const linkLabel = config.antiLink !== false 
            ? (isEn ? '🟢 Enabled · Automatic invite link deletion' : '🟢 Activé · Suppression automatique des invitations') 
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const spamLabel = config.antiSpam !== false 
            ? (isEn ? '🟢 Enabled · Anti-flood, Nitro scam & Token grab' : '🟢 Activé · Anti-flood, Nitro scam, Token grab') 
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const botLabel = config.antiBot !== false 
            ? (isEn ? '🟢 Enabled · Auto-kick unverified bots & nuke protection' : '🟢 Activé · Expulsion des faux bots & Anti-nuke') 
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');
        const honeypotChan = config.honeypotChannel 
            ? `<#${config.honeypotChannel}> (${config.honeypotAction || 'ban'})` 
            : (isEn ? '🔴 Disabled' : '🔴 Désactivé');

        embed
            .setTitle(isEn ? '⚙️ Configuration - Protection' : '⚙️ Configuration - Protection')
            .setDescription(
                isEn
                    ? '**ShieldGuard v1.0**\n\nReal-time defense shields against raids, spam, malicious links, bots, and traps.\nAll changes apply immediately.'
                    : '**ShieldGuard v1.0**\n\nBoucliers de défense en temps réel contre les raids, spams, liens suspects, bots et pièges.\nTout changement s\'applique immédiatement.'
            )
            .addFields(
                { name: isEn ? '🚨 24/7 Anti-Raid' : '🚨 Anti-Raid 24/7', value: `│ ${raidLabel}`, inline: false },
                { name: isEn ? '🔗 Anti-Invite Filter' : '🔗 Filtre Anti-Pub & Liens', value: `│ ${linkLabel}`, inline: false },
                { name: isEn ? '📢 Anti-Spam & Phishing' : '📢 Anti-Spam & Phishing', value: `│ ${spamLabel}`, inline: false },
                { name: isEn ? '🤖 Anti-Bot Rogue & Nuke' : '🤖 Anti-Bot Rogue & Nuke', value: `│ ${botLabel}`, inline: false },
                { name: isEn ? '🍯 Honeypot Trap' : '🍯 Pot de Miel (Honeypot)', value: `│ ${honeypotChan}`, inline: false }
            );
    } 
    else if (activeTab === 'moderation') {
        const logLabel = config.logChannel ? `<#${config.logChannel}>` : (isEn ? '🔴 No audit log channel configured' : '🔴 Aucun salon configuré');
        const warnLabel = config.warnTiers === 'strict'
            ? (isEn ? 'Strict (2 warns -> 10m mute │ 3 -> 1h mute │ 5 -> Ban)' : 'Strict (2 warns -> Mute 10m │ 3 -> Mute 1h │ 5 -> Ban)')
            : (isEn ? 'Standard (3 warns -> 10m mute │ 5 -> 1h mute │ 7 -> Kick)' : 'Standard (3 warns -> Mute 10m │ 5 -> Mute 1h │ 7 -> Kick)');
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
                    ? '**ShieldGuard v1.0**\n\nAudit tools, logging registry, progressive sanctions, and emergency lockdown.\nAll changes apply immediately.'
                    : '**ShieldGuard v1.0**\n\nOutils d\'audit, gestion du registre des logs, sanctions progressives et confinement d\'urgence.\nTout changement s\'applique immédiatement.'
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

        embed
            .setTitle(isEn ? '⚙️ Configuration - Utilities' : '⚙️ Configuration - Utilitaires')
            .setDescription(
                isEn
                    ? '**ShieldGuard v1.0**\n\nAuxiliary modules, ticket support system, and global presets.\nAll changes apply immediately.'
                    : '**ShieldGuard v1.0**\n\nModules annexes, gestion des tickets et raccourcis de configuration globale.\nTout changement s\'applique immédiatement.'
            )
            .addFields(
                { name: isEn ? '🎫 Ticket Category' : '🎫 Catégorie Système de Tickets', value: `│ ${ticketLabel}`, inline: false },
                { name: isEn ? '⚡ 100% Full Shield' : '⚡ Bouclier Global 100%', value: isEn ? '│ Instantly activate all shields at maximum security' : '│ Active instantanément tous les modules au maximum de sécurité', inline: false },
                { name: isEn ? '🚀 Interactive Captcha Panel' : '🚀 Panneau Captcha Interactif', value: isEn ? '│ Deploy the interactive button panel into a channel' : '│ Déployer l\'embed interactif avec bouton dans un salon', inline: false },
                { name: isEn ? '🔄 Reset Settings' : '🔄 Réinitialisation', value: isEn ? '│ Restore all default recommended security presets' : '│ Restaure tous les paramètres recommandés par défaut', inline: false }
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
            .setLabel(isEn ? '📁 Protection' : '📁 Protection')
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
            new ButtonBuilder().setCustomId('edit_commandes').setLabel(`↳ ${modLabel}`).setStyle(ButtonStyle.Primary),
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
            new ButtonBuilder().setCustomId('edit_antiraid').setLabel(isEn ? '🚨 Anti-Raid' : '🚨 Anti-Raid').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_antilink').setLabel(isEn ? '🔗 Links' : '🔗 Liens').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_antispam').setLabel(isEn ? '📢 Spam' : '📢 Spam').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_antibot').setLabel(isEn ? '🤖 Bot/Nuke' : '🤖 Bot/Nuke').setStyle(ButtonStyle.Primary),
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
            new ButtonBuilder().setCustomId('edit_tickets').setLabel(isEn ? '🎫 Tickets' : '🎫 Modifier').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_shield').setLabel(isEn ? '⚡ 100% Shield' : '⚡ 100% Shield').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_deploy').setLabel(isEn ? '🚀 Deploy' : '🚀 Déployer').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('edit_reset').setLabel(isEn ? '🔄 Reset' : '🔄 Reset').setStyle(ButtonStyle.Secondary)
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

    async execute(interaction, client) {
        const guild = interaction.guild;
        let activeTab = 'general';
        let currentPicker = null;

        const loadState = async () => {
            const config = getConfig(guild.id) || {};
            const vConf = await vEngine.getConfig(guild.id);
            const wConf = welcomeConfig.get(guild.id) || {};
            const isLockdown = Boolean(lockdownStore.load()[guild.id]);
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
                return i.reply({
                    content: "❌ Seul l'administrateur ayant ouvert ce panneau peut l'utiliser.",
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

                modal.addComponents(
                    new ActionRowBuilder().addComponents(inputWelcome),
                    new ActionRowBuilder().addComponents(inputLeave),
                    new ActionRowBuilder().addComponents(inputRaid)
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

                    const currW = welcomeConfig.get(guild.id) || {};
                    welcomeConfig.set(guild.id, {
                        ...currW,
                        message: newW || currW.message,
                        leaveMessage: newL || currW.leaveMessage
                    });

                    if (!isNaN(newR) && newR >= 2 && newR <= 30) {
                        updateConfig(guild.id, 'raidThreshold', newR);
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
                const currentLang = cfg.lang || 'fr';
                const nextLang = currentLang === 'en' ? 'fr' : 'en';
                setLanguage(guild.id, nextLang);
                currentPicker = null;
            } else if (id === 'edit_commandes') {
                const cfg = getConfig(guild.id);
                updateConfig(guild.id, 'messageCommands', !cfg.messageCommands);
                currentPicker = null;
            } else if (id === 'edit_perms') {
                const cfg = getConfig(guild.id) || {};
                const isEn = (cfg.lang === 'en');
                return await i.reply({
                    content: isEn
                        ? '🔑 **ShieldGuard Permissions :**\n• Only server Administrators have access to this dashboard.\n• All operations are secured via Discord native Slash Commands.'
                        : '🔑 **Permissions ShieldGuard :**\n• Seuls les administrateurs ont accès au panneau de commande.\n• Toutes les interactions sont gérées par les Slash Commands sécurisées de Discord.',
                    ephemeral: true
                }).catch(() => { });
            } else if (id === 'edit_fuseau') {
                const list = ['UTC+0', 'UTC+1', 'UTC+2', 'UTC-5 (EST)'];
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
                updateConfig(guild.id, 'antiLink', cfg.antiLink === false ? true : false);
                currentPicker = null;
            } else if (id === 'edit_antispam') {
                const cfg = getConfig(guild.id);
                const n = cfg.antiSpam === false ? true : false;
                updateConfig(guild.id, 'antiSpam', n);
                updateConfig(guild.id, 'antiMention', n);
                currentPicker = null;
            } else if (id === 'edit_antibot') {
                const cfg = getConfig(guild.id);
                const n = cfg.antiBot === false ? true : false;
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
                const data = lockdownStore.load();
                if (data[guild.id]) {
                    for (const ch of guild.channels.cache.values()) {
                        if (ch.type === ChannelType.GuildText) {
                            await ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: null }).catch(() => { });
                        }
                    }
                    delete data[guild.id];
                    lockdownStore.save(data);
                } else {
                    data[guild.id] = {};
                    for (const ch of guild.channels.cache.values()) {
                        if (ch.type === ChannelType.GuildText) {
                            await ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: false }).catch(() => { });
                        }
                    }
                    lockdownStore.save(data);
                }
                currentPicker = null;
            } else if (id === 'edit_alerts') {
                const cfg = getConfig(guild.id);
                updateConfig(guild.id, 'staffAlerts', cfg.staffAlerts === false ? true : false);
                currentPicker = null;
            }

            // 7. BOUTONS MODIFIER - ONGLET UTILITAIRES
            else if (id === 'edit_tickets') {
                currentPicker = currentPicker === 'tickets' ? null : 'tickets';
            } else if (id === 'edit_shield') {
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
                updateConfig(guild.id, 'warnTiers', 'standard');
                currentPicker = null;
            }

            // 8. SÉLECTION DANS LES MENUS DÉROULANTS (PICKERS)
            else if (id === 'picker_role' && i.values?.length) {
                updateConfig(guild.id, 'verifiedRole', i.values[0]);
                await vEngine.saveConfig(guild.id, { roleId: i.values[0], enabled: true });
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

            // Mise à jour immédiate du panneau sans renvoyer de nouveau message
            const nextView = await renderView();
            return await i.update(nextView).catch(() => { });
        });
    }
};
