const { 
    SlashCommandBuilder, 
    EmbedBuilder, 
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle,
    StringSelectMenuBuilder,
    StringSelectMenuOptionBuilder
} = require('discord.js');

const { getLanguage } = require('../modules/i18n');

const SUPPORT_URL = "https://discord.gg/xzFhXQU9WR";
const DOCS_URL = "https://discord.gg/xzFhXQU9WR";
const ACCENT_COLOR = 0xED4245;

function buildHelpEmbed(category = 'all', guild, client) {
    const isEn = (getLanguage(guild?.id) === 'en');
    const embed = new EmbedBuilder()
        .setColor(ACCENT_COLOR)
        .setThumbnail(client.user.displayAvatarURL({ dynamic: true }))
        .setFooter({ 
            text: isEn ? "ShieldGuard Core Security • 24/7 Maximum Protection" : "ShieldGuard Core Security • Sécurité Maximale 24/7", 
            iconURL: client.user.displayAvatarURL() 
        })
        .setTimestamp();

    if (category === 'all') {
        embed
            .setTitle(isEn ? "🛡️ ShieldGuard • Help & Documentation Center" : "🛡️ ShieldGuard • Centre d'Aide & Documentation")
            .setDescription(
                isEn
                    ? `⚡ **Proactive 24/7 Protection, Anti-Raid, Moderation, Tickets & Security Audit**\n` +
                      `*ShieldGuard protects your server with 11 advanced slash commands and real-time defense layers.*\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                      `📌 **MODULES OVERVIEW :**\n\n` +
                      `🛡️ **Security & Auditing :**\n` +
                      `• </security audit:0> — Comprehensive server threat scan with visual score (/100) & Grade.\n` +
                      `• </security shield:0> — Instant 1-click Full Shield 100% activation.\n` +
                      `• </honeypot:0> — Automatic trap channel deployment against selfbots & raiders.\n\n` +
                      `⚙️ **Configuration & Language :**\n` +
                      `• </setting:0> — Interactive 5-tab dashboard (General, Arrivals, Protection, Moderation, Utils).\n` +
                      `• </language:0> — Live bilingual server toggle (French 🇫🇷 / English 🇬🇧).\n\n` +
                      `🔨 **Moderation & Sanctions :**\n` +
                      `• </moderation:0> — Complete moderation suite (\`ban\`, \`kick\`, \`mute\`, \`warn\`, \`lockdown\`, \`purge\`...).\n\n` +
                      `🏷️ **Roles & Arrivals :**\n` +
                      `• </addrole:0> & </removerole:0> — Safe role assignment with hierarchy enforcement.\n` +
                      `• </autoroles:0> — Automated roles on member join (Humans / Bots / Both).\n\n` +
                      `🎫 **Support & Ticketing :**\n` +
                      `• </ticket:0> — Ticket panels, staff claiming, secure transcripts & closure.\n\n` +
                      `📢 **System & Feeds :**\n` +
                      `• </changelog:0> — Real-time bilingual update logs & releases.\n` +
                      `• </help:0> — Interactive command guide & documentation.\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
                      `💡 *Use the dropdown menu below to inspect each module in detail.*`
                    : `⚡ **Protection Proactive 24/7, Anti-Raid, Modération, Tickets & Audit de Sécurité**\n` +
                      `*ShieldGuard sécurise votre serveur avec 11 commandes puissantes et des boucliers temps réel.*\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                      `📌 **SOMMAIRE DES MODULES :**\n\n` +
                      `🛡️ **Sécurité & Audit :**\n` +
                      `• </security audit:0> — Audit approfondi des défenses avec score (/100) et Grade.\n` +
                      `• </security shield:0> — Activation immédiate en 1 clic du bouclier Full Shield 100%.\n` +
                      `• </honeypot:0> — Déploiement et gestion du salon piège (Pot de Miel) anti-selfbots.\n\n` +
                      `⚙️ **Configuration & Langue :**\n` +
                      `• </setting:0> — Panneau interactif avec 5 onglets, bordure rouge et réactivité instantanée.\n` +
                      `• </language:0> — Bascule instantanée de la langue du serveur (Français 🇫🇷 / English 🇬🇧).\n\n` +
                      `🔨 **Modération & Sanctions :**\n` +
                      `• </moderation:0> — 15 outils complets (\`ban\`, \`kick\`, \`mute\`, \`warn\`, \`lockdown\`, \`purge\`...).\n\n` +
                      `🏷️ **Gestion des Rôles :**\n` +
                      `• </addrole:0> — Attribution sécurisée avec contrôle de hiérarchie.\n` +
                      `• </removerole:0> — Retrait sécurisé avec logs d'audit.\n` +
                      `• </autoroles:0> — Rôles automatiques à l'arrivée (humains et/ou bots).\n\n` +
                      `🎫 **Assistance & Tickets :**\n` +
                      `• </ticket:0> — Déploiement du panneau de support, gestion et clôture de tickets.\n\n` +
                      `📢 **Informations Système :**\n` +
                      `• </changelog:0> — Journal des mises à jour bilingue FR/EN en direct.\n` +
                      `• </help:0> — Affiche ce menu d'aide complet.\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
                      `💡 *Utilisez le menu déroulant ci-dessous pour explorer chaque catégorie en détail.*`
            );
    } 
    else if (category === 'config') {
        embed
            .setTitle(isEn ? "⚙️ Module : Configuration & Language" : "⚙️ Module : Configuration & Langue")
            .setDescription(
                isEn
                    ? `Manage all ShieldGuard settings dynamically:\n\n` +
                      `• </setting:0> :\n` +
                      `  └ Opens the 5-tab dashboard: **General**, **Arrivals**, **Protection**, **Moderation**, **Utilities**.\n` +
                      `  └ One-click toggles for Full Shield 100%, welcome messages, captcha, logs channel and timezones.\n\n` +
                      `• </language:0> :\n` +
                      `  └ Change the guild language between **Français 🇫🇷** and **English 🇬🇧** in real time.\n\n` +
                      `• </honeypot auto-setup:0> :\n` +
                      `  └ Automatically creates the \`#🍯・honeypot\` trap channel with restrictive permissions.\n\n` +
                      `• </honeypot set:0> :\n` +
                      `  └ Assign an existing channel as a honeypot with instant action (\`ban\`, \`kick\`, \`timeout\`).`
                    : `Gérez l'ensemble des modules de ShieldGuard sans redémarrer le bot :\n\n` +
                      `• </setting:0> :\n` +
                      `  └ Ouvre le tableau de bord avec les 5 onglets : **Général**, **Arrivées**, **Protection**, **Modération**, **Utilitaires**.\n` +
                      `  └ Permet d'activer en 1 clic le **Full Shield 100%** ou de personnaliser vos messages d'accueil.\n\n` +
                      `• </language:0> :\n` +
                      `  └ Bascule instantanément la langue du serveur entre **Français 🇫🇷** et **English 🇬🇧**.\n\n` +
                      `• </honeypot auto-setup:0> :\n` +
                      `  └ Crée et configure automatiquement le salon piège \`#🍯・ne-pas-écrire\` avec les permissions idéales.\n\n` +
                      `• </honeypot set:0> :\n` +
                      `  └ Désigne un salon existant comme piège avec sanction au choix (\`ban\`, \`kick\`, \`timeout\`).`
            );
    }
    else if (category === 'security') {
        embed
            .setTitle(isEn ? "🛡️ Module : Security Audit & 24/7 Defense" : "🛡️ Module : Audit de Sécurité & Boucliers 24/7")
            .setDescription(
                isEn
                    ? `ShieldGuard operates uninterrupted defensive layers:\n\n` +
                      `• </security audit:0> :\n` +
                      `  └ Runs a full audit of active defenses, evaluates vulnerabilities, and calculates your Security Score.\n\n` +
                      `• </security shield:0> :\n` +
                      `  └ Instant lock into maximum defense mode with strict anti-raid thresholds.\n\n` +
                      `• **Dynamic Anti-Raid :** Neutralizes mass join waves (> 4 or 6 in 15s) with auto-timeouts or expulsions.\n` +
                      `• **Anti-Rogue Bot :** Instant kick for unauthorized unverified bot invites.\n` +
                      `• **Anti-Nuke :** Detects and prevents malicious channel or role mass deletions by compromised admins.\n` +
                      `• **Anti-Phishing & Anti-Nitro :** Instant removal of fake Steam links, Nitro scams, IP loggers.\n` +
                      `• **Night Mode Watchdog :** Automatic defensive escalation between 11 PM and 7 AM.`
                    : `Les défenses de ShieldGuard fonctionnent en continu en arrière-plan :\n\n` +
                      `• </security audit:0> :\n` +
                      `  └ Analyse toutes vos protections actives, calcule votre Score (/100) et liste les vulnérabilités.\n\n` +
                      `• </security shield:0> :\n` +
                      `  └ Verrouille en 1 clic toutes les défenses au niveau maximal.\n\n` +
                      `• **Anti-Raid Dynamique :** Détecte les vagues d'arrivées massives (> 4 ou 6 en 15s) et sanctionne les raiders.\n` +
                      `• **Anti-Bot Rogue :** Expulsion immédiate de tout bot non vérifié ou non certifié invité sans autorisation.\n` +
                      `• **Anti-Nuke :** Détection et blocage des suppressions massives de salons, rôles ou bans abusifs.\n` +
                      `• **Anti-Phishing & Anti-Nitro :** Blocage instantané des faux liens Steam, Nitro gratuit, IP loggers.\n` +
                      `• **Mode Nuit Automatique :** Renforcement automatique des contrôles entre 23h et 07h du matin.`
            );
    }
    else if (category === 'moderation') {
        embed
            .setTitle(isEn ? "🔨 Module : Moderation Suite (/moderation)" : "🔨 Module : Modération Complète (/moderation)")
            .setDescription(
                isEn
                    ? `The </moderation:0> suite includes 15 powerful tools:\n\n` +
                      `• \`/moderation ban <member> [reason]\` : Permanent ban with message purge.\n` +
                      `• \`/moderation kick <member> [reason]\` : Immediate server kick.\n` +
                      `• \`/moderation mute <member> <duration> [reason]\` : Timeout (1m, 5m, 10m, 1h, 1d, 1w).\n` +
                      `• \`/moderation unmute <member> [reason]\` : Lift timeout.\n` +
                      `• \`/moderation warn <member> <reason>\` : Disciplinary warn with auto-escalation.\n` +
                      `• \`/moderation warns <member>\` & \`clearwarns\` : Inspect and reset user warnings.\n` +
                      `• \`/moderation purge <count> [filter]\` : Mass clean up to 100 messages.\n` +
                      `• \`/moderation lockdown\` & \`unlock\` : Emergency text channels lockdown.\n` +
                      `• \`/moderation unban <userId>\` : Revoke server ban by ID.`
                    : `La commande </moderation:0> regroupe 15 outils avancés :\n\n` +
                      `• \`/moderation ban <membre> [raison]\` : Bannissement avec purge des messages.\n` +
                      `• \`/moderation kick <membre> [raison]\` : Expulsion immédiate.\n` +
                      `• \`/moderation mute <membre> <duree> [raison]\` : Mise en sourdine (1m, 5m, 10m, 1h, 1j, 1sem).\n` +
                      `• \`/moderation unmute <membre> [raison]\` : Levée de sourdine.\n` +
                      `• \`/moderation warn <membre> <raison>\` : Avertissement avec escalade automatique des sanctions.\n` +
                      `• \`/moderation warns <membre>\` & \`clearwarns\` : Consultation et remise à zéro des avertissements.\n` +
                      `• \`/moderation purge <nombre> [cible]\` : Nettoyage massif de messages (jusqu'à 100).\n` +
                      `• \`/moderation lockdown\` & \`unlock\` : Verrouillage et déverrouillage d'urgence des salons.\n` +
                      `• \`/moderation unban <id>\` : Débannir un membre par son identifiant.`
            );
    }
    else if (category === 'tickets') {
        embed
            .setTitle(isEn ? "🎫 Module : Support & Ticket System" : "🎫 Module : Système de Support & Tickets")
            .setDescription(
                isEn
                    ? `Enterprise-grade ticketing system for community support:\n\n` +
                      `• </ticket panel:0> :\n` +
                      `  └ Sends the interactive embed with the \`[Open a Ticket]\` button in the selected channel.\n\n` +
                      `• </ticket close:0> :\n` +
                      `  └ Closes the current ticket with safety confirmation.\n\n` +
                      `• </ticket add:0> & </ticket remove:0> :\n` +
                      `  └ Adds or removes specific members to/from the private ticket room.\n\n` +
                      `• **Advanced Features :**\n` +
                      `  └ Staff claiming button (\`🙋‍♂️ Claim\`).\n` +
                      `  └ Automatic text & HTML transcript export with direct audit log integration.`
                    : `Un système de billetterie complet pour le support utilisateur :\n\n` +
                      `• </ticket panel:0> :\n` +
                      `  └ Envoie l'embed interactif avec le bouton \`[Ouvrir un ticket]\` dans le salon de votre choix.\n\n` +
                      `• </ticket close:0> :\n` +
                      `  └ Clôture le ticket en cours avec confirmation anti-fausse manipulation.\n\n` +
                      `• </ticket add:0> & </ticket remove:0> :\n` +
                      `  └ Ajoute ou retire un membre spécifique dans le salon privé du ticket.\n\n` +
                      `• **Fonctionnalités avancées :**\n` +
                      `  └ Prise en charge (\`🙋‍♂️ Claim\`) par un membre du staff.\n` +
                      `  └ Génération et sauvegarde automatique des retranscriptions (Logs texte complets).`
            );
    }
    else if (category === 'roles') {
        embed
            .setTitle(isEn ? "🏷️ Module : Automated Roles & Arrivals" : "🏷️ Module : Rôles Automatiques & Arrivées")
            .setDescription(
                isEn
                    ? `Smart role assignment and onboarding management:\n\n` +
                      `• </addrole:0> :\n` +
                      `  └ Assigns a role with strict bot and moderator hierarchy validation.\n\n` +
                      `• </removerole:0> :\n` +
                      `  └ Removes a role with audit logging.\n\n` +
                      `• </autoroles add:0> :\n` +
                      `  └ Configures roles awarded upon joining (Targets: Humans only, Bots only, or Both).\n\n` +
                      `• </autoroles list:0> & </autoroles clear:0> :\n` +
                      `  └ View or reset your server's auto-role configuration.`
                    : `Gestion intelligente des rôles et de l'intégration des membres :\n\n` +
                      `• </addrole:0> :\n` +
                      `  └ Attribue un rôle avec vérification stricte de la hiérarchie du bot et du modérateur.\n\n` +
                      `• </removerole:0> :\n` +
                      `  └ Retire un rôle avec traçabilité complète dans les logs d'audit.\n\n` +
                      `• </autoroles add:0> :\n` +
                      `  └ Configure les rôles attribués dès l'arrivée (Cibles : Humains seuls, Bots seuls, ou Tous).\n\n` +
                      `• </autoroles list:0> & </autoroles clear:0> :\n` +
                      `  └ Visualisez ou modifiez vos configurations d'autorôles.`
            );
    }

    return embed;
}

function buildHelpComponents(currentCategory = 'all', guild) {
    const isEn = (getLanguage(guild?.id) === 'en');
    const select = new StringSelectMenuBuilder()
        .setCustomId('menu_help_category')
        .setPlaceholder(isEn ? '📖 Select a module to explore...' : '📖 Choisir un module à explorer...')
        .addOptions([
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Overview & All Commands (11)' : 'Vue d\'Ensemble & Toutes les Commandes (11)')
                .setValue('all')
                .setDescription(isEn ? 'Full summary of all ShieldGuard commands' : 'Résumé complet des 11 commandes de ShieldGuard')
                .setEmoji('📌')
                .setDefault(currentCategory === 'all'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Security & Audit (/security)' : 'Sécurité & Audit (/security)')
                .setValue('security')
                .setDescription(isEn ? 'Threat score, anti-raid, rogue bots & night mode' : 'Score /100, anti-raid, anti-bot rogue et mode nuit')
                .setEmoji('🛡️')
                .setDefault(currentCategory === 'security'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Configuration (/setting & /language)' : 'Configuration (/setting & /language)')
                .setValue('config')
                .setDescription(isEn ? '5-tab panel, honeypot and bilingual settings' : 'Panneau 5 onglets, pot de miel et multilangue')
                .setEmoji('⚙️')
                .setDefault(currentCategory === 'config'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Moderation (/moderation [15 tools])' : 'Modération (/moderation [15 outils])')
                .setValue('moderation')
                .setDescription(isEn ? 'Bans, mutes, warns, lockdown, purge and sanctions' : 'Sanctions, warns, mutes, bans, purge et lockdown')
                .setEmoji('🔨')
                .setDefault(currentCategory === 'moderation'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Support & Tickets (/ticket)' : 'Support & Tickets (/ticket)')
                .setValue('tickets')
                .setDescription(isEn ? 'Support panels, claiming and transcript logs' : 'Panneaux de support, claiming et retranscriptions')
                .setEmoji('🎫')
                .setDefault(currentCategory === 'tickets'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Roles & Arrivals (/autoroles)' : 'Rôles & Arrivées (/autoroles)')
                .setValue('roles')
                .setDescription(isEn ? 'Automatic assignment and hierarchy management' : 'Attribution automatique et gestion des rôles')
                .setEmoji('🏷️')
                .setDefault(currentCategory === 'roles')
        ]);

    const selectRow = new ActionRowBuilder().addComponents(select);

    const buttonRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setLabel(isEn ? 'Support Server' : 'Serveur Support')
            .setEmoji('💬')
            .setStyle(ButtonStyle.Link)
            .setURL(SUPPORT_URL),
        new ButtonBuilder()
            .setLabel('Documentation')
            .setEmoji('📖')
            .setStyle(ButtonStyle.Link)
            .setURL(DOCS_URL)
    );

    return [selectRow, buttonRow];
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('help')
        .setDescription('Guide interactif complet et documentation des commandes ShieldGuard')
        .setDescriptionLocalizations({
            'en-US': 'Interactive guide and complete documentation for ShieldGuard commands',
            'en-GB': 'Interactive guide and complete documentation for ShieldGuard commands'
        }),

    async execute(interaction, client) {
        let currentCategory = 'all';
        const guild = interaction.guild;

        const embed = buildHelpEmbed(currentCategory, guild, client);
        const components = buildHelpComponents(currentCategory, guild);

        const reply = await interaction.reply({
            embeds: [embed],
            components,
            ephemeral: true
        });

        const collector = reply.createMessageComponentCollector({
            time: 15 * 60 * 1000
        });

        collector.on('collect', async (i) => {
            if (i.user.id !== interaction.user.id) {
                const isEn = (getLanguage(guild?.id) === 'en');
                return i.reply({ 
                    content: isEn ? "❌ Only the command author can browse this menu." : "❌ Seul l'auteur de la commande peut naviguer.", 
                    ephemeral: true 
                }).catch(() => {});
            }

            if (i.customId === 'menu_help_category' && i.values?.length) {
                currentCategory = i.values[0];
                const updatedEmbed = buildHelpEmbed(currentCategory, guild, client);
                const updatedComponents = buildHelpComponents(currentCategory, guild);

                await i.update({
                    embeds: [updatedEmbed],
                    components: updatedComponents
                }).catch(() => {});
            }
        });
    },

    buildHelpEmbed,
    buildHelpComponents
};
