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
 * Calcule le score réel de sécurité du serveur (0 à 100%)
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
 * Jauge graphique de sécurité
 */
function createSecurityBar(percent) {
    const total = 10;
    const filled = Math.min(total, Math.max(0, Math.round((total * percent) / 100)));
    const empty = total - filled;
    return `[${"▰".repeat(filled)}${"▱".repeat(empty)}] ${percent}%`;
}

/**
 * Construit l'Embed bilingue élégant FR & EN
 */
async function buildSettingsEmbed(guild, client) {
    const config = getConfig(guild.id) || {};
    const vConf = await vEngine.getConfig(guild.id);
    const wConf = welcomeConfig.get(guild.id) || {};
    const isLockdown = Boolean(lockdownStore.load()[guild.id]);

    const score = calculateSecurityScore(config, vConf);
    const securityBar = createSecurityBar(score);

    let scoreStatus = "🔴 VULNÉRABLE / VULNERABLE";
    let embedColor = 0xe74c3c;
    if (score >= 90) {
        scoreStatus = "🟢 BLINDÉ (100% MAXIMAL) • FULL SHIELD (100% MAX)";
        embedColor = 0x2ecc71;
    } else if (score >= 60) {
        scoreStatus = "🟡 MODÉRÉ • MODERATE PROTECTION";
        embedColor = 0xf1c40f;
    } else if (score >= 40) {
        scoreStatus = "🟠 PARTIEL • PARTIAL SECURITY";
        embedColor = 0xe67e22;
    }

    const raidThreshold = config.raidThreshold || 6;
    const raidActionNames = {
        timeout: 'Sourdine / Timeout',
        lockdown: 'Confinement / Lockdown',
        kick: 'Expulsion / Kick',
        log_only: 'Alerte / Log only'
    };
    const raidAction = raidActionNames[config.raidAction || 'timeout'];

    const nightModeDesc = config.nightMode 
        ? (config.nightMode === true ? "🟢 Permanent (24/7)" : "🟢 Auto (23h-07h)")
        : "🔴 Désactivé / Disabled";

    const logText = config.logChannel ? `<#${config.logChannel}>` : "🔴 Non défini / Not set";
    const roleText = vConf?.roleId ? `<@&${vConf.roleId}>` : "🔴 Non défini / Not set";
    const welcomeText = wConf?.channelId && wConf.enabled !== false ? `<#${wConf.channelId}>` : "🔴 Désactivé / Disabled";
    const leaveChannel = wConf?.leaveChannelId || (wConf?.leaveEnabled !== false ? wConf?.channelId : null);
    const leaveText = leaveChannel && wConf?.leaveEnabled !== false ? `<#${leaveChannel}>` : "🔴 Désactivé / Disabled";
    const ticketText = config.ticketCategory ? `<#${config.ticketCategory}>` : "🔴 Non défini / Not set";

    const minAgeDays = config.minAccountAgeDays || 0;
    const minAgeAction = config.minAgeAction === 'kick' ? 'Expulsion / Kick' : 'Quarantaine / Quarantine';
    const minAgeText = minAgeDays > 0 ? `${minAgeDays}j (${minAgeAction})` : "Désactivé / Off";

    const warnTiersText = config.warnTiers === 'strict'
        ? "Strict (2->10m | 3->1h | 5->Ban)"
        : "Standard (3->10m | 5->1h | 7->Kick)";

    const lockdownText = isLockdown 
        ? "🔴 CONFINEMENT ACTIF / LOCKDOWN ACTIVE" 
        : "🟢 Salons accessibles / Normal";

    const embed = new EmbedBuilder()
        .setColor(embedColor)
        .setTitle("🛡️ Centre de Sécurité & Contrôle • Security Core Dashboard")
        .setDescription(
            `⚡ **Gestion unifiée de votre protection en temps réel**\n` +
            `*Real-time security management & continuous server protection*\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
            `🛡️ **Niveau de Sécurité / Security Level :**\n` +
            `\`${securityBar}\` • **${scoreStatus}**\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`
        )
        .addFields(
            {
                name: "🛡️ Boucliers Actifs 24/7 / Active Security Shields",
                value: 
                    `• **Anti-Raid :** ${config.antiRaid !== false ? `🟢 Activé / Enabled (${raidThreshold} arrivées/15s • ${raidAction})` : '🔴 Désactivé / Disabled'}\n` +
                    `• **Anti-Bot Rogue :** ${config.antiBot !== false ? '🟢 Activé / Enabled (Expulsion auto / Auto-kick)' : '🔴 Désactivé / Disabled'}\n` +
                    `• **Anti-Nuke :** ${config.antiNuke !== false ? '🟢 Activé / Enabled (Salons, Rôles, Bans)' : '🔴 Désactivé / Disabled'}\n` +
                    `• **Anti-Pub & Liens :** ${config.antiLink !== false ? '🟢 Activé / Enabled (Filtre invitations / Anti-invite)' : '🔴 Désactivé / Disabled'}\n` +
                    `• **Anti-Spam & Phish :** ${config.antiSpam !== false ? '🟢 Activé / Enabled (Anti-flood, Nitro scam, Token)' : '🔴 Désactivé / Disabled'}\n` +
                    `• **Mode Nuit 24/7 :** ${nightModeDesc}`,
                inline: false
            },
            {
                name: "🚪 Arrivées & Captcha / Joins & Verification",
                value: 
                    `• **Captcha Interactif :** ${vConf?.enabled ? '🟢 Activé / Enabled' : '🔴 Désactivé / Disabled'}\n` +
                    `• **Rôle Vérifié / Role :** ${roleText}\n` +
                    `• **Âge Minimum / Min Age :** ${minAgeText}\n` +
                    `• **Salon Bienvenue / Welcome :** ${welcomeText}\n` +
                    `• **Salon Départs / Leave :** ${leaveText}`,
                inline: true
            },
            {
                name: "📜 Modération & Salons / Audit & Channels",
                value: 
                    `• **Salon de Logs / Logs :** ${logText}\n` +
                    `• **Paliers Warns :** ${warnTiersText}\n` +
                    `• **État Salons / Lockdown :** ${lockdownText}\n` +
                    `• **Catégorie Tickets :** ${ticketText}\n` +
                    `• **Alertes Staff / Alerts :** ${config.staffAlerts !== false ? '🟢 Activées / Enabled' : '🔴 Désactivées / Disabled'}`,
                inline: true
            }
        )
        .setFooter({ 
            text: "HiverGuard Core Security • Bilingue FR / EN • 100% Menu Déroulant (Zéro bouton)", 
            iconURL: client.user.displayAvatarURL({ dynamic: true }) 
        })
        .setTimestamp();

    return embed;
}

/**
 * Construit le Menu Déroulant Principal unifié (Bilingue FR / EN, zéro bouton)
 */
function buildMasterSelectMenu(config, vConf, isLockdown) {
    const select = new StringSelectMenuBuilder()
        .setCustomId('menu_master_action')
        .setPlaceholder('⚙️ Choisir une option à régler / Select an option to configure...');

    const antiRaidOn = config.antiRaid !== false;
    const antiBotOn = config.antiBot !== false;
    const antiNukeOn = config.antiNuke !== false;
    const antiLinkOn = config.antiLink !== false;
    const antiSpamOn = config.antiSpam !== false;
    const nightOn = Boolean(config.nightMode);
    const captchaOn = Boolean(vConf?.enabled);

    select.addOptions([
        new StringSelectMenuOptionBuilder()
            .setLabel('🛡️ [100%] Activer la Protection Maximale / Full Shield 100%')
            .setValue('opt_full_100')
            .setDescription('Active TOUS les boucliers au maximum à 100% / Enable all shields at 100%')
            .setEmoji('🛡️'),

        new StringSelectMenuOptionBuilder()
            .setLabel('⚡ [Standard] Configuration Recommandée / Recommended Preset')
            .setValue('opt_quick_setup')
            .setDescription('Configuration équilibrée pour serveurs / Balanced community preset')
            .setEmoji('⚡'),

        new StringSelectMenuOptionBuilder()
            .setLabel(antiRaidOn ? '🚨 Anti-Raid : Désactiver / Disable' : '🚨 Anti-Raid : Activer / Enable')
            .setValue('opt_toggle_antiraid')
            .setDescription(`Statut actuel / Current: ${antiRaidOn ? 'Activé / Enabled' : 'Désactivé / Disabled'}`)
            .setEmoji('🚨'),

        new StringSelectMenuOptionBuilder()
            .setLabel(antiBotOn ? '🤖 Anti-Bot Rogue : Désactiver / Disable' : '🤖 Anti-Bot Rogue : Activer / Enable')
            .setValue('opt_toggle_antibot')
            .setDescription(`Statut actuel / Current: ${antiBotOn ? 'Activé / Enabled' : 'Désactivé / Disabled'}`)
            .setEmoji('🤖'),

        new StringSelectMenuOptionBuilder()
            .setLabel(antiNukeOn ? '🛡️ Anti-Nuke Salons & Rôles : Désactiver' : '🛡️ Anti-Nuke Salons & Rôles : Activer')
            .setValue('opt_toggle_antinuke')
            .setDescription(`Protection anti-destruction massive / Mass-delete protection`)
            .setEmoji('🛡️'),

        new StringSelectMenuOptionBuilder()
            .setLabel(antiLinkOn ? '🔗 Anti-Pub & Liens : Désactiver / Disable' : '🔗 Anti-Pub & Liens : Activer / Enable')
            .setValue('opt_toggle_antilink')
            .setDescription(`Filtrage automatique des invitations Discord / Anti-invite filter`)
            .setEmoji('🔗'),

        new StringSelectMenuOptionBuilder()
            .setLabel(antiSpamOn ? '📢 Anti-Spam & Phishing : Désactiver' : '📢 Anti-Spam & Phishing : Activer')
            .setValue('opt_toggle_antispam')
            .setDescription(`Anti-flood, blocage faux Nitro/Steam et tokens / Anti-spam filter`)
            .setEmoji('📢'),

        new StringSelectMenuOptionBuilder()
            .setLabel(nightOn ? '🌙 Mode Nuit 24/7 : Désactiver / Disable' : '🌙 Mode Nuit 24/7 : Activer / Enable')
            .setValue('opt_toggle_nightmode')
            .setDescription(`Surveillance nocturne renforcée (23h-07h) / Nighttime watchdog`)
            .setEmoji('🌙'),

        new StringSelectMenuOptionBuilder()
            .setLabel(captchaOn ? '✅ Captcha Interactif : Désactiver' : '✅ Captcha Interactif : Activer')
            .setValue('opt_toggle_captcha')
            .setDescription(`Vérification obligatoire à l\'arrivée / Interactive join verification`)
            .setEmoji('✅'),

        new StringSelectMenuOptionBuilder()
            .setLabel(isLockdown ? '🔓 Confinement : Déverrouiller / Unlock' : '🔒 Confinement d\'urgence : Verrouiller / Lockdown')
            .setValue('opt_toggle_lockdown')
            .setDescription(isLockdown ? 'Rouvre tous les salons / Open channels' : 'Ferme tous les salons texte / Lock channels')
            .setEmoji(isLockdown ? '🔓' : '🔒'),

        new StringSelectMenuOptionBuilder()
            .setLabel('📜 Définir le Salon de Logs / Set Audit Log Channel')
            .setValue('opt_pick_logs')
            .setDescription('Salon de réception des alertes de sécurité en direct')
            .setEmoji('📜'),

        new StringSelectMenuOptionBuilder()
            .setLabel('🏷️ Définir le Rôle Vérifié / Set Verified Role')
            .setValue('opt_pick_role')
            .setDescription('Rôle attribué automatiquement après passage du captcha')
            .setEmoji('🏷️'),

        new StringSelectMenuOptionBuilder()
            .setLabel('🚀 Déployer le Panneau Captcha / Deploy Verification Panel')
            .setValue('opt_send_verify_panel')
            .setDescription('Envoie l\'embed avec bouton de vérification dans un salon')
            .setEmoji('🚀'),

        new StringSelectMenuOptionBuilder()
            .setLabel('👋 Définir le Salon de Bienvenue / Set Welcome Channel')
            .setValue('opt_pick_welcome')
            .setDescription('Salon où sont envoyés les messages d\'accueil')
            .setEmoji('👋'),

        new StringSelectMenuOptionBuilder()
            .setLabel('🚪 Définir le Salon des Départs / Set Leave Channel')
            .setValue('opt_pick_leave')
            .setDescription('Salon où sont envoyés les messages d\'au revoir')
            .setEmoji('🚪'),

        new StringSelectMenuOptionBuilder()
            .setLabel(`⏳ Âge minimum compte / Min Account Age (${config.minAccountAgeDays || 0}j)`)
            .setValue('opt_cycle_minage')
            .setDescription('Cycle : 0j ➔ 1j ➔ 3j ➔ 7j ➔ 14j')
            .setEmoji('⏳'),

        new StringSelectMenuOptionBuilder()
            .setLabel(`⚖️ Action compte récent : ${config.minAgeAction === 'kick' ? 'Quarantaine' : 'Expulsion'}`)
            .setValue('opt_toggle_minage_action')
            .setDescription('Choisir entre mise en quarantaine ou expulsion immédiate')
            .setEmoji('⚖️'),

        new StringSelectMenuOptionBuilder()
            .setLabel(`⚡ Seuil Anti-Raid : ${config.raidThreshold || 6} arrivées / 15s`)
            .setValue('opt_cycle_raid_thresh')
            .setDescription('Cycle : 6 (Normal) ➔ 4 (Strict) ➔ 2 (Extrême)')
            .setEmoji('⚡'),

        new StringSelectMenuOptionBuilder()
            .setLabel(`⚠️ Paliers Warns : ${config.warnTiers === 'strict' ? 'Passer en Standard' : 'Passer en Strict'}`)
            .setValue('opt_toggle_warntiers')
            .setDescription('Basculer entre sanctions standards ou accélérées')
            .setEmoji('⚠️'),

        new StringSelectMenuOptionBuilder()
            .setLabel('🎫 Définir la Catégorie des Tickets / Set Ticket Category')
            .setValue('opt_pick_tickets')
            .setDescription('Catégorie où seront créés les tickets support')
            .setEmoji('🎫'),

        new StringSelectMenuOptionBuilder()
            .setLabel('📊 Consulter le Statut en Direct / View Live Status')
            .setValue('opt_view_status')
            .setDescription('Afficher la latence, RAM, CPU et métriques du bot')
            .setEmoji('📊'),

        new StringSelectMenuOptionBuilder()
            .setLabel('📢 Consulter le Changelog Temps Réel / View Changelog')
            .setValue('opt_view_changelog')
            .setDescription('Afficher le journal des modifications bilingue FR/EN')
            .setEmoji('📢'),

        new StringSelectMenuOptionBuilder()
            .setLabel('🔄 Réinitialiser la Configuration / Reset Settings')
            .setValue('opt_reset_default')
            .setDescription('Restaure la configuration initiale recommandée')
            .setEmoji('🔄')
    ]);

    return new ActionRowBuilder().addComponents(select);
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setting')
        .setDescription('Configuration complète de la sécurité / Complete security dashboard')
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

            // Sélecteur contextuel de salon ou rôle (Aucun bouton, 100% natif)
            if (currentPicker === 'log') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_select_log')
                        .setPlaceholder('📜 Choisir le salon de logs / Select Audit Log Channel...')
                        .setChannelTypes(ChannelType.GuildText)
                ));
            } else if (currentPicker === 'role') {
                components.push(new ActionRowBuilder().addComponents(
                    new RoleSelectMenuBuilder()
                        .setCustomId('picker_select_role')
                        .setPlaceholder('🏷️ Choisir le rôle vérifié / Select Verified Member Role...')
                ));
            } else if (currentPicker === 'welcome') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_select_welcome')
                        .setPlaceholder('👋 Choisir le salon de bienvenue / Select Welcome Channel...')
                        .setChannelTypes(ChannelType.GuildText)
                ));
            } else if (currentPicker === 'leave') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_select_leave')
                        .setPlaceholder('🚪 Choisir le salon des départs / Select Leave Channel...')
                        .setChannelTypes(ChannelType.GuildText)
                ));
            } else if (currentPicker === 'verify_panel') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_select_verify_panel')
                        .setPlaceholder('🚀 Choisir où déployer le Captcha / Deploy Verification Panel...')
                        .setChannelTypes(ChannelType.GuildText)
                ));
            } else if (currentPicker === 'ticket') {
                components.push(new ActionRowBuilder().addComponents(
                    new ChannelSelectMenuBuilder()
                        .setCustomId('picker_select_ticket')
                        .setPlaceholder('🎫 Choisir la catégorie tickets / Select Ticket Category...')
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
            time: 30 * 60 * 1000
        });

        collector.on('collect', async (i) => {
            if (i.user.id !== interaction.user.id) {
                return i.reply({ 
                    content: "❌ Seul l'administrateur ayant ouvert ce menu peut l'utiliser. / Only the administrator who opened this panel can use it.", 
                    ephemeral: true 
                }).catch(() => {});
            }

            const id = i.customId;

            // ==========================================
            // 1. CHOIX DANS LE MENU PRINCIPAL
            // ==========================================
            if (id === 'menu_master_action' && i.values?.length) {
                const choice = i.values[0];

                // 🛡️ PROTECTION 100% MAXIMALE (FULL SHIELD)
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

                    await i.update({
                        embeds: [updatedEmbed],
                        components: updatedComponents
                    }).catch(() => {});

                    return i.followUp({
                        content: 
                            "🛡️ **Protection Maximale à 100% Activée ! / 100% Maximum Protection Activated!**\n\n" +
                            "• Anti-Raid : 🟢 Activé / Enabled (Seuil 4 arrivées/15s • Sourdine 1h)\n" +
                            "• Anti-Bot Rogue : 🟢 Activé / Enabled (Expulsion immédiate des faux bots)\n" +
                            "• Anti-Nuke : 🟢 Activé / Enabled (Protection salons, rôles et bans)\n" +
                            "• Anti-Pub & Phishing : 🟢 Activé / Enabled (Blocage invitations et faux liens Nitro)\n" +
                            "• Anti-Spam & Tokens : 🟢 Activé / Enabled (Anti-flood et fuites de clés)\n" +
                            "• Mode Nuit 24/7 : 🟢 Activé / Enabled (Surveillance nocturne renforcée 23h-07h)\n" +
                            "• Quarantaine Comptes : 🟢 Activé / Enabled (Comptes < 3 jours mis en sourdine)\n" +
                            "• Sanctions Automatiques : 🟢 Paliers stricts (2->10m | 3->1h | 5->Ban)\n" +
                            "• Alertes Staff : 🟢 Activées / Enabled",
                        ephemeral: true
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

                    await i.update({
                        embeds: [updatedEmbed],
                        components: updatedComponents
                    }).catch(() => {});

                    return i.followUp({
                        content: 
                            "⚡ **Configuration Recommandée Activée ! / Recommended Setup Activated!**\n\n" +
                            "• Profil standard équilibré pour serveurs communautaires.\n" +
                            "• Balanced security baseline active on all channels.",
                        ephemeral: true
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
                    currentPicker = null;
                }

                // SÉLECTEURS CONTEXTUELS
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
                    }).catch(() => {});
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
                    }).catch(() => {});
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
                i.followUp({ content: `✅ Salon de logs défini sur <#${i.values[0]}> ! / Audit logs channel set to <#${i.values[0]}>!`, ephemeral: true }).catch(() => {});
            }
            else if (id === 'picker_select_role' && i.values?.length) {
                updateConfig(guild.id, 'verifiedRole', i.values[0]);
                await vEngine.saveConfig(guild.id, { roleId: i.values[0], enabled: true });
                currentPicker = null;
                i.followUp({ content: `✅ Rôle vérifié défini sur <@&${i.values[0]}> ! / Verified role set to <@&${i.values[0]}>!`, ephemeral: true }).catch(() => {});
            }
            else if (id === 'picker_select_welcome' && i.values?.length) {
                const existing = welcomeConfig.get(guild.id) || {};
                welcomeConfig.set(guild.id, { ...existing, channelId: i.values[0], enabled: true });
                currentPicker = null;
                i.followUp({ content: `✅ Salon de bienvenue défini sur <#${i.values[0]}> ! / Welcome channel set to <#${i.values[0]}>!`, ephemeral: true }).catch(() => {});
            }
            else if (id === 'picker_select_leave' && i.values?.length) {
                const existing = welcomeConfig.get(guild.id) || {};
                welcomeConfig.set(guild.id, { ...existing, leaveChannelId: i.values[0], leaveEnabled: true });
                currentPicker = null;
                i.followUp({ content: `✅ Salon des départs défini sur <#${i.values[0]}> ! / Leave channel set to <#${i.values[0]}>!`, ephemeral: true }).catch(() => {});
            }
            else if (id === 'picker_select_verify_panel' && i.values?.length) {
                const targetCh = guild.channels.cache.get(i.values[0]);
                if (targetCh && targetCh.isTextBased()) {
                    await vEngine.sendVerificationPanel(targetCh);
                    i.followUp({ content: `✅ Panneau de vérification Captcha déployé dans <#${targetCh.id}> ! / Verification panel successfully deployed!`, ephemeral: true }).catch(() => {});
                }
                currentPicker = null;
            }
            else if (id === 'picker_select_ticket' && i.values?.length) {
                updateConfig(guild.id, 'ticketCategory', i.values[0]);
                currentPicker = null;
                i.followUp({ content: `✅ Catégorie des tickets définie sur <#${i.values[0]}> ! / Ticket category set to <#${i.values[0]}>!`, ephemeral: true }).catch(() => {});
            }

            // MISE À JOUR VISUELLE DIRECTE EN TEMPS RÉEL
            const updatedEmbed = await buildSettingsEmbed(guild, client);
            const updatedComponents = await renderComponents();

            await i.update({
                embeds: [updatedEmbed],
                components: updatedComponents
            }).catch(() => {});
        });
    }
};
