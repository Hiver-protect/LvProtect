const { 
    SlashCommandBuilder, 
    PermissionFlagsBits, 
    EmbedBuilder, 
    ActionRowBuilder, 
    StringSelectMenuBuilder,
    StringSelectMenuOptionBuilder,
    ChannelSelectMenuBuilder,
    RoleSelectMenuBuilder,
    ChannelType
} = require('discord.js');

const { getConfig, updateConfig } = require('../modules/guildConfig');
const vEngine = require('../modules/verificationEngine');
const welcomeConfig = require('../modules/welcomeConfig');
const lockdownStore = require('../modules/lockdownStore');

/**
 * Calcule le niveau de sécurité réel du serveur (en pourcentage de 0 à 100%)
 */
function calculateSecurityScore(config, vConf) {
    let score = 0;
    if (config.antiRaid !== false) score += 15;
    if (config.antiBot !== false) score += 15;
    if (config.antiNuke !== false) score += 15;
    if (config.antiLink !== false) score += 15;
    if (config.antiSpam !== false) score += 15;
    if (config.nightMode) score += 10;
    if (config.logChannel) score += 10;
    if (vConf?.enabled) score += 5;
    return Math.min(100, score);
}

/**
 * Crée une barre de progression visuelle pour le score de sécurité
 */
function createSecurityBar(percent) {
    const total = 10;
    const filled = Math.min(total, Math.max(0, Math.round((total * percent) / 100)));
    const empty = total - filled;
    return `[${"▰".repeat(filled)}${"▱".repeat(empty)}] ${percent}%`;
}

/**
 * Construit l'embed principal épuré, design et 100% transparent
 */
async function buildSettingsEmbed(guild, client) {
    const config = getConfig(guild.id) || {};
    const vConf = await vEngine.getConfig(guild.id);
    const wConf = welcomeConfig.get(guild.id) || {};
    const isLockdown = Boolean(lockdownStore.load()[guild.id]);

    const score = calculateSecurityScore(config, vConf);
    const securityBar = createSecurityBar(score);

    let scoreStatus = "🔴 VULNÉRABLE";
    let embedColor = 0xe74c3c;
    if (score >= 90) {
        scoreStatus = "🟢 BLINDÉ (100% MAXIMAL)";
        embedColor = 0x2ecc71;
    } else if (score >= 60) {
        scoreStatus = "🟡 MODÉRÉ (RENFORCEMENT CONSEILLÉ)";
        embedColor = 0xf1c40f;
    } else if (score >= 40) {
        scoreStatus = "🟠 PARTIEL";
        embedColor = 0xe67e22;
    }

    const raidThreshold = config.raidThreshold || 6;
    const raidActionNames = {
        timeout: 'Sourdine arrivants',
        lockdown: 'Confinement automatique',
        kick: 'Expulsion préventive',
        log_only: 'Alerte seule'
    };
    const raidAction = raidActionNames[config.raidAction || 'timeout'];

    const nightModeDesc = config.nightMode 
        ? (config.nightMode === true ? "🟢 Permanent (24/7)" : "🟢 Automatique (23h-07h)")
        : "🔴 Désactivé";

    const logText = config.logChannel ? `<#${config.logChannel}>` : "🔴 Non configuré";
    const roleText = vConf?.roleId ? `<@&${vConf.roleId}>` : "🔴 Non configuré";
    const welcomeText = wConf?.channelId && wConf.enabled !== false ? `<#${wConf.channelId}>` : "🔴 Désactivé";
    const leaveChannel = wConf?.leaveChannelId || (wConf?.leaveEnabled !== false ? wConf?.channelId : null);
    const leaveText = leaveChannel && wConf?.leaveEnabled !== false ? `<#${leaveChannel}>` : "🔴 Désactivé";
    const ticketText = config.ticketCategory ? `<#${config.ticketCategory}>` : "🔴 Non configurée";

    const minAgeDays = config.minAccountAgeDays || 0;
    const minAgeAction = config.minAgeAction === 'kick' ? 'Expulsion' : 'Sourdine 24h';
    const minAgeText = minAgeDays > 0 ? `${minAgeDays} jour(s) (${minAgeAction})` : "Aucune restriction";

    const warnTiersText = config.warnTiers === 'strict'
        ? "Sévère (2->10m | 3->1h | 5->Ban)"
        : "Standard (3->10m | 5->1h | 7->Kick)";

    const lockdownText = isLockdown ? "🔴 CONFINEMENT ACTIF (Salons fermés)" : "🟢 Normal (Salons accessibles)";

    const embed = new EmbedBuilder()
        .setColor(embedColor)
        .setTitle("🛡️ Centre de Contrôle & Sécurité • HiverGuard")
        .setDescription(
            `⚡ **Gestion unifiée de votre protection en temps réel**\n` +
            `*Toutes les options sont modifiables en 1 clic dans le menu déroulant ci-dessous.*\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
            `🛡️ **Niveau de Sécurité Actuel :**\n` +
            `\`${securityBar}\` • **${scoreStatus}**\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`
        )
        .addFields(
            {
                name: "🛡️ Boucliers Actifs (24/7)",
                value: 
                    `• **Anti-Raid :** ${config.antiRaid !== false ? `🟢 Activé (${raidThreshold} arrivées/15s • ${raidAction})` : '🔴 Désactivé'}\n` +
                    `• **Anti-Bot Rogue :** ${config.antiBot !== false ? '🟢 Activé (Expulsion instantanée)' : '🔴 Désactivé'}\n` +
                    `• **Anti-Nuke :** ${config.antiNuke !== false ? '🟢 Activé (Salons, Rôles, Bans)' : '🔴 Désactivé'}\n` +
                    `• **Anti-Pub & Liens :** ${config.antiLink !== false ? '🟢 Activé (Filtrage invitations & phishing)' : '🔴 Désactivé'}\n` +
                    `• **Anti-Spam :** ${config.antiSpam !== false ? '🟢 Activé (Anti-flood, Nitro scam, Token)' : '🔴 Désactivé'}\n` +
                    `• **Mode Nuit 24/7 :** ${nightModeDesc}`,
                inline: false
            },
            {
                name: "🚪 Arrivées & Vérification Captcha",
                value: 
                    `• **Captcha Interactif :** ${vConf?.enabled ? '🟢 Activé' : '🔴 Désactivé'}\n` +
                    `• **Rôle Vérifié :** ${roleText}\n` +
                    `• **Âge Minimum Compte :** ${minAgeText}\n` +
                    `• **Salon Bienvenue :** ${welcomeText}\n` +
                    `• **Salon Départs :** ${leaveText}`,
                inline: true
            },
            {
                name: "📜 Modération & Salons Spéciaux",
                value: 
                    `• **Salon de Logs :** ${logText}\n` +
                    `• **Paliers Warns :** ${warnTiersText}\n` +
                    `• **État Salons :** ${lockdownText}\n` +
                    `• **Catégorie Tickets :** ${ticketText}\n` +
                    `• **Alertes Staff :** ${config.staffAlerts !== false ? '🟢 Activées' : '🔴 Désactivées'}`,
                inline: true
            }
        )
        .setFooter({ 
            text: "Centre de Sécurité • Aucun bouton complexe • Tout se règle dans le menu ci-dessous", 
            iconURL: client.user.displayAvatarURL({ dynamic: true }) 
        })
        .setTimestamp();

    return embed;
}

/**
 * Construit le Menu Déroulant Principal unifié (Aucun bouton, 100% select menu)
 */
function buildMasterSelectMenu(config, vConf, isLockdown) {
    const select = new StringSelectMenuBuilder()
        .setCustomId('menu_master_action')
        .setPlaceholder('⚙️ Choisir une action ou un paramètre à régler...');

    const antiRaidOn = config.antiRaid !== false;
    const antiBotOn = config.antiBot !== false;
    const antiNukeOn = config.antiNuke !== false;
    const antiLinkOn = config.antiLink !== false;
    const antiSpamOn = config.antiSpam !== false;
    const nightOn = Boolean(config.nightMode);
    const captchaOn = Boolean(vConf?.enabled);

    select.addOptions([
        new StringSelectMenuOptionBuilder()
            .setLabel('🛡️ [100%] Activer la Protection Maximale (Full Shield)')
            .setValue('opt_full_100')
            .setDescription('Active TOUS les boucliers au maximum à 100% en 1 clic')
            .setEmoji('🛡️'),

        new StringSelectMenuOptionBuilder()
            .setLabel('⚡ [Standard] Configuration Recommandée en 1 Clic')
            .setValue('opt_quick_setup')
            .setDescription('Configuration équilibrée pour serveurs communautaires')
            .setEmoji('⚡'),

        new StringSelectMenuOptionBuilder()
            .setLabel(antiRaidOn ? '🚨 Anti-Raid : Désactiver' : '🚨 Anti-Raid : Activer')
            .setValue('opt_toggle_antiraid')
            .setDescription(`Actuellement : ${antiRaidOn ? 'Activé' : 'Désactivé'}`)
            .setEmoji('🚨'),

        new StringSelectMenuOptionBuilder()
            .setLabel(antiBotOn ? '🤖 Anti-Bot Rogue : Désactiver' : '🤖 Anti-Bot Rogue : Activer')
            .setValue('opt_toggle_antibot')
            .setDescription(`Actuellement : ${antiBotOn ? 'Activé' : 'Désactivé'}`)
            .setEmoji('🤖'),

        new StringSelectMenuOptionBuilder()
            .setLabel(antiNukeOn ? '🛡️ Anti-Nuke Salons & Rôles : Désactiver' : '🛡️ Anti-Nuke : Activer')
            .setValue('opt_toggle_antinuke')
            .setDescription(`Actuellement : ${antiNukeOn ? 'Activé' : 'Désactivé'}`)
            .setEmoji('🛡️'),

        new StringSelectMenuOptionBuilder()
            .setLabel(antiLinkOn ? '🔗 Anti-Pub Invitations : Désactiver' : '🔗 Anti-Pub Invitations : Activer')
            .setValue('opt_toggle_antilink')
            .setDescription(`Actuellement : ${antiLinkOn ? 'Activé' : 'Désactivé'}`)
            .setEmoji('🔗'),

        new StringSelectMenuOptionBuilder()
            .setLabel(antiSpamOn ? '📢 Anti-Spam & Phishing : Désactiver' : '📢 Anti-Spam & Phishing : Activer')
            .setValue('opt_toggle_antispam')
            .setDescription(`Actuellement : ${antiSpamOn ? 'Activé' : 'Désactivé'}`)
            .setEmoji('📢'),

        new StringSelectMenuOptionBuilder()
            .setLabel(nightOn ? '🌙 Mode Nuit 24/7 : Désactiver' : '🌙 Mode Nuit 24/7 : Activer')
            .setValue('opt_toggle_nightmode')
            .setDescription(`Actuellement : ${nightOn ? 'Activé' : 'Désactivé'}`)
            .setEmoji('🌙'),

        new StringSelectMenuOptionBuilder()
            .setLabel(captchaOn ? '✅ Captcha Interactif : Désactiver' : '✅ Captcha Interactif : Activer')
            .setValue('opt_toggle_captcha')
            .setDescription(`Actuellement : ${captchaOn ? 'Activé' : 'Désactivé'}`)
            .setEmoji('✅'),

        new StringSelectMenuOptionBuilder()
            .setLabel(isLockdown ? '🔓 Confinement : Déverrouiller les salons' : '🔒 Confinement d\'urgence : Verrouiller tout')
            .setValue('opt_toggle_lockdown')
            .setDescription(isLockdown ? 'Rouvre immédiatement tous les salons' : 'Bloque l\'écriture dans tous les salons')
            .setEmoji(isLockdown ? '🔓' : '🔒'),

        new StringSelectMenuOptionBuilder()
            .setLabel('📜 Définir le Salon de Logs')
            .setValue('opt_pick_logs')
            .setDescription('Choisir le salon de réception des alertes de sécurité')
            .setEmoji('📜'),

        new StringSelectMenuOptionBuilder()
            .setLabel('🏷️ Définir le Rôle Vérifié (Captcha)')
            .setValue('opt_pick_role')
            .setDescription('Rôle attribué automatiquement après passage du captcha')
            .setEmoji('🏷️'),

        new StringSelectMenuOptionBuilder()
            .setLabel('🚀 Déployer le Panneau de Vérification')
            .setValue('opt_send_verify_panel')
            .setDescription('Envoie l\'embed avec bouton de vérification dans un salon')
            .setEmoji('🚀'),

        new StringSelectMenuOptionBuilder()
            .setLabel('👋 Définir le Salon de Bienvenue')
            .setValue('opt_pick_welcome')
            .setDescription('Salon où sont envoyés les messages d\'accueil')
            .setEmoji('👋'),

        new StringSelectMenuOptionBuilder()
            .setLabel('🚪 Définir le Salon des Départs')
            .setValue('opt_pick_leave')
            .setDescription('Salon où sont envoyés les messages d\'au revoir')
            .setEmoji('🚪'),

        new StringSelectMenuOptionBuilder()
            .setLabel(`⏳ Âge minimum compte (Actuel: ${config.minAccountAgeDays || 0}j)`)
            .setValue('opt_cycle_minage')
            .setDescription('Basculer entre 0j, 1j, 3j, 7j et 14j')
            .setEmoji('⏳'),

        new StringSelectMenuOptionBuilder()
            .setLabel(`⚖️ Action compte récent : ${config.minAgeAction === 'kick' ? 'Sourdine 24h' : 'Expulsion'}`)
            .setValue('opt_toggle_minage_action')
            .setDescription('Choisir entre mise en quarantaine ou expulsion immédiate')
            .setEmoji('⚖️'),

        new StringSelectMenuOptionBuilder()
            .setLabel(`⚡ Seuil Anti-Raid (Actuel: ${config.raidThreshold || 6} arrivées)`)
            .setValue('opt_cycle_raid_thresh')
            .setDescription('Basculer entre 6 (Normal), 4 (Strict) et 2 (Extrême)')
            .setEmoji('⚡'),

        new StringSelectMenuOptionBuilder()
            .setLabel(`⚠️ Paliers Warns : ${config.warnTiers === 'strict' ? 'Passer en Standard' : 'Passer en Strict'}`)
            .setValue('opt_toggle_warntiers')
            .setDescription('Basculer entre sanctions progressives standards ou strictes')
            .setEmoji('⚠️'),

        new StringSelectMenuOptionBuilder()
            .setLabel('🎫 Définir la Catégorie des Tickets')
            .setValue('opt_pick_tickets')
            .setDescription('Choisir la catégorie où seront créés les salons tickets')
            .setEmoji('🎫'),

        new StringSelectMenuOptionBuilder()
            .setLabel('📊 Consulter le Statut en Temps Réel')
            .setValue('opt_view_status')
            .setDescription('Afficher la latence, RAM, CPU et métriques du bot')
            .setEmoji('📊'),

        new StringSelectMenuOptionBuilder()
            .setLabel('📢 Consulter le Changelog Temps Réel')
            .setValue('opt_view_changelog')
            .setDescription('Voir le journal des modifications bilingue FR/EN')
            .setEmoji('📢'),

        new StringSelectMenuOptionBuilder()
            .setLabel('🔄 Réinitialiser les réglages par défaut')
            .setValue('opt_reset_default')
            .setDescription('Restaure la configuration initiale recommandée')
            .setEmoji('🔄')
    ]);

    return new ActionRowBuilder().addComponents(select);
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setting')
        .setDescription('Configuration complète de la sécurité et du serveur')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction, client) {
        const guild = interaction.guild;
        let currentPicker = null;

        const renderComponents = async () => {
            const config = getConfig(guild.id) || {};
            const vConf = await vEngine.getConfig(guild.id);
            const isLockdown = Boolean(lockdownStore.load()[guild.id]);

            const components = [
                buildMasterSelectMenu(config, vConf, isLockdown)
            ];

            // Affichage du sélecteur contextuel de salon ou de rôle (ZÉRO bouton)
            if (currentPicker === 'log') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_select_log')
                        .setPlaceholder('📜 Choisir le salon de logs de sécurité...')
                        .setChannelTypes(ChannelType.GuildText)
                ));
            } else if (currentPicker === 'role') {
                components.push(new ActionRowBuilder().addComponents(
                    new RoleSelectMenuBuilder()
                        .setCustomId('picker_select_role')
                        .setPlaceholder('🏷️ Choisir le rôle attribué après vérification...')
                ));
            } else if (currentPicker === 'welcome') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_select_welcome')
                        .setPlaceholder('👋 Choisir le salon de bienvenue...')
                        .setChannelTypes(ChannelType.GuildText)
                ));
            } else if (currentPicker === 'leave') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_select_leave')
                        .setPlaceholder('🚪 Choisir le salon des départs...')
                        .setChannelTypes(ChannelType.GuildText)
                ));
            } else if (currentPicker === 'verify_panel') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_select_verify_panel')
                        .setPlaceholder('🚀 Choisir le salon où déployer le panneau Captcha...')
                        .setChannelTypes(ChannelType.GuildText)
                ));
            } else if (currentPicker === 'ticket') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_select_ticket')
                        .setPlaceholder('🎫 Choisir la catégorie des tickets...')
                        .setChannelTypes(ChannelType.GuildCategory)
                ));
            }

            return components;
        };

        const initialEmbed = await buildSettingsEmbed(guild, client);
        const initialComponents = await renderComponents();

        const reply = await interaction.reply({
            embeds: [initialEmbed],
            components: initialComponents,
            ephemeral: true
        });

        const collector = reply.createMessageComponentCollector({
            time: 25 * 60 * 1000
        });

        collector.on('collect', async (i) => {
            if (i.user.id !== interaction.user.id) {
                return i.reply({ content: "❌ Seul l'administrateur ayant ouvert ce menu peut l'utiliser.", ephemeral: true });
            }

            const id = i.customId;

            // ==========================================
            // 1. CHOIX DANS LE MENU PRINCIPAL
            // ==========================================
            if (id === 'menu_master_action' && i.values?.length) {
                const choice = i.values[0];

                // 🛡️ PROTECTION 100% BLINDÉE
                if (choice === 'opt_full_100') {
                    updateConfig(guild.id, 'antiRaid', true);
                    updateConfig(guild.id, 'antiBot', true);
                    updateConfig(guild.id, 'antiNuke', true);
                    updateConfig(guild.id, 'antiLink', true);
                    updateConfig(guild.id, 'antiSpam', true);
                    updateConfig(guild.id, 'antiMention', true);
                    updateConfig(guild.id, 'raidThreshold', 4);
                    updateConfig(guild.id, 'raidAction', 'timeout');
                    updateConfig(guild.id, 'nightMode', 'auto');
                    updateConfig(guild.id, 'warnTiers', 'strict');
                    updateConfig(guild.id, 'minAccountAgeDays', 3);
                    updateConfig(guild.id, 'minAgeAction', 'quarantine');
                    updateConfig(guild.id, 'staffAlerts', true);

                    const v = await vEngine.getConfig(guild.id);
                    if (v.roleId) {
                        await vEngine.saveConfig(guild.id, { enabled: true });
                    }

                    currentPicker = null;

                    const updatedEmbed = await buildSettingsEmbed(guild, client);
                    const updatedComponents = await renderComponents();

                    return i.update({
                        embeds: [updatedEmbed],
                        components: updatedComponents
                    }).catch(() => {});
                }

                // ⚡ CONFIGURATION RECOMMANDÉE (STANDARD)
                else if (choice === 'opt_quick_setup') {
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
                    updateConfig(guild.id, 'minAccountAgeDays', 1);
                    updateConfig(guild.id, 'minAgeAction', 'quarantine');
                    updateConfig(guild.id, 'staffAlerts', true);

                    currentPicker = null;

                    const updatedEmbed = await buildSettingsEmbed(guild, client);
                    const updatedComponents = await renderComponents();

                    return i.update({
                        embeds: [updatedEmbed],
                        components: updatedComponents
                    }).catch(() => {});
                }

                // BASCULES INDIVIDUELLES
                else if (choice === 'opt_toggle_antiraid') {
                    const cfg = getConfig(guild.id);
                    updateConfig(guild.id, 'antiRaid', cfg.antiRaid === false ? true : false);
                    currentPicker = null;
                }
                else if (choice === 'opt_toggle_antibot') {
                    const cfg = getConfig(guild.id);
                    updateConfig(guild.id, 'antiBot', cfg.antiBot === false ? true : false);
                    currentPicker = null;
                }
                else if (choice === 'opt_toggle_antinuke') {
                    const cfg = getConfig(guild.id);
                    updateConfig(guild.id, 'antiNuke', cfg.antiNuke === false ? true : false);
                    currentPicker = null;
                }
                else if (choice === 'opt_toggle_antilink') {
                    const cfg = getConfig(guild.id);
                    updateConfig(guild.id, 'antiLink', cfg.antiLink === false ? true : false);
                    currentPicker = null;
                }
                else if (choice === 'opt_toggle_antispam') {
                    const cfg = getConfig(guild.id);
                    const nState = cfg.antiSpam === false ? true : false;
                    updateConfig(guild.id, 'antiSpam', nState);
                    updateConfig(guild.id, 'antiMention', nState);
                    currentPicker = null;
                }
                else if (choice === 'opt_toggle_nightmode') {
                    const cfg = getConfig(guild.id);
                    updateConfig(guild.id, 'nightMode', cfg.nightMode ? false : 'auto');
                    currentPicker = null;
                }
                else if (choice === 'opt_toggle_captcha') {
                    const v = await vEngine.getConfig(guild.id);
                    await vEngine.saveConfig(guild.id, { enabled: !v.enabled });
                    currentPicker = null;
                }
                else if (choice === 'opt_toggle_lockdown') {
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
                }

                // SÉLECTEURS DE SALONS OU RÔLES
                else if (choice === 'opt_pick_logs') {
                    currentPicker = currentPicker === 'log' ? null : 'log';
                }
                else if (choice === 'opt_pick_role') {
                    currentPicker = currentPicker === 'role' ? null : 'role';
                }
                else if (choice === 'opt_send_verify_panel') {
                    currentPicker = currentPicker === 'verify_panel' ? null : 'verify_panel';
                }
                else if (choice === 'opt_pick_welcome') {
                    currentPicker = currentPicker === 'welcome' ? null : 'welcome';
                }
                else if (choice === 'opt_pick_leave') {
                    currentPicker = currentPicker === 'leave' ? null : 'leave';
                }
                else if (choice === 'opt_pick_tickets') {
                    currentPicker = currentPicker === 'ticket' ? null : 'ticket';
                }

                // CYCLES DE PARAMÈTRES
                else if (choice === 'opt_cycle_minage') {
                    const cfg = getConfig(guild.id);
                    const current = cfg.minAccountAgeDays || 0;
                    const steps = [0, 1, 3, 7, 14];
                    const next = steps[(steps.indexOf(current) + 1) % steps.length];
                    updateConfig(guild.id, 'minAccountAgeDays', next);
                    currentPicker = null;
                }
                else if (choice === 'opt_toggle_minage_action') {
                    const cfg = getConfig(guild.id);
                    updateConfig(guild.id, 'minAgeAction', cfg.minAgeAction === 'kick' ? 'quarantine' : 'kick');
                    currentPicker = null;
                }
                else if (choice === 'opt_cycle_raid_thresh') {
                    const cfg = getConfig(guild.id);
                    const current = cfg.raidThreshold || 6;
                    const next = current === 6 ? 4 : (current === 4 ? 2 : 6);
                    updateConfig(guild.id, 'raidThreshold', next);
                    currentPicker = null;
                }
                else if (choice === 'opt_toggle_warntiers') {
                    const cfg = getConfig(guild.id);
                    updateConfig(guild.id, 'warnTiers', cfg.warnTiers === 'strict' ? 'standard' : 'strict');
                    currentPicker = null;
                }

                // STATUT EN DIRECT
                else if (choice === 'opt_view_status') {
                    const statusDashboard = require('../modules/statusDashboard');
                    const statusEmbed = statusDashboard.buildStatusEmbed(client);
                    return i.reply({
                        embeds: [statusEmbed],
                        ephemeral: true
                    });
                }

                // CHANGELOG
                else if (choice === 'opt_view_changelog') {
                    const changelog = require('../modules/changelog');
                    const commitInfo = await changelog.getLatestCommitDetails();
                    const embed = changelog.buildChangelogEmbed(commitInfo, client);
                    const buttons = changelog.getChangelogButtons();
                    return i.reply({
                        embeds: [embed],
                        components: [buttons],
                        ephemeral: true
                    });
                }

                // RÉINITIALISATION
                else if (choice === 'opt_reset_default') {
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
                    updateConfig(guild.id, 'minAccountAgeDays', 0);
                    currentPicker = null;
                }
            }

            // ==========================================
            // 2. CHOIX DANS LES SÉLECTEURS CONTEXTUELS (Pickers)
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
                welcomeConfig.set(guild.id, { ...existing, channelId: i.values[0], enabled: true });
                currentPicker = null;
            }
            else if (id === 'picker_select_leave' && i.values?.length) {
                const existing = welcomeConfig.get(guild.id) || {};
                welcomeConfig.set(guild.id, { ...existing, leaveChannelId: i.values[0], leaveEnabled: true });
                currentPicker = null;
            }
            else if (id === 'picker_select_verify_panel' && i.values?.length) {
                const targetCh = guild.channels.cache.get(i.values[0]);
                if (targetCh && targetCh.isTextBased()) {
                    await vEngine.sendVerificationPanel(targetCh);
                    await i.followUp({ content: `✅ Panneau de vérification Captcha déployé dans <#${targetCh.id}> !`, ephemeral: true }).catch(() => {});
                }
                currentPicker = null;
            }
            else if (id === 'picker_select_ticket' && i.values?.length) {
                updateConfig(guild.id, 'ticketCategory', i.values[0]);
                currentPicker = null;
            }

            // MISE À JOUR VISUELLE DIRECTE EN TEMPS RÉEL
            const updatedEmbed = await buildSettingsEmbed(guild, client);
            const updatedComponents = await renderComponents();

            await i.update({
                embeds: [updatedEmbed],
                components: updatedComponents
            }).catch(() => { });
        });
    }
};
