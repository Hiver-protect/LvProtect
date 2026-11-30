const { 
    SlashCommandBuilder, 
    EmbedBuilder, 
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle,
    StringSelectMenuBuilder,
    StringSelectMenuOptionBuilder
} = require('discord.js');

const SUPPORT_URL = "https://discord.gg/xzFhXQU9WR";
const DOCS_URL = "https://discord.gg/xzFhXQU9WR";
const ACCENT_COLOR = 0xED4245;

function buildHelpEmbed(category = 'all', client) {
    const embed = new EmbedBuilder()
        .setColor(ACCENT_COLOR)
        .setThumbnail(client.user.displayAvatarURL({ dynamic: true }))
        .setFooter({ text: "ShieldGuard Core Security • Sécurité Maximale 24/7", iconURL: client.user.displayAvatarURL() })
        .setTimestamp();

    if (category === 'all') {
        embed
            .setTitle("🛡️ ShieldGuard • Centre d'Aide & Documentation")
            .setDescription(
                `⚡ **Protection Proactive 24/7, Anti-Raid, Modération & Tickets**\n` +
                `*ShieldGuard sécurise votre serveur avec 9 commandes puissantes et des boucliers temps réel.*\n\n` +
                `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                `📌 **SOMMAIRE DES MODULES :**\n\n` +
                `⚙️ **Configuration & Réglages :**\n` +
                `• </setting:0> — Panneau interactif avec 5 onglets, bordure rouge et réactivité instantanée.\n` +
                `• </honeypot:0> — Déploiement et gestion du salon piège (Pot de Miel) anti-selfbots.\n\n` +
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
            .setTitle("⚙️ Module : Configuration & Pot de Miel")
            .setDescription(
                `Gérez l'ensemble des modules de ShieldGuard sans redémarrer le bot.\n\n` +
                `• </setting:0> :\n` +
                `  └ Ouvre le tableau de bord avec les 5 onglets : **Général**, **Arrivées**, **Protection**, **Modération**, **Utilitaires**.\n` +
                `  └ Permet d'activer en 1 clic le **Full Shield 100%** ou de personnaliser vos messages d'accueil.\n\n` +
                `• </honeypot auto-setup:0> :\n` +
                `  └ Crée et configure automatiquement le salon piège \`#🍯・ne-pas-écrire\` avec les permissions idéales.\n\n` +
                `• </honeypot set:0> :\n` +
                `  └ Désigne un salon existant comme piège avec sanction au choix (\`ban\`, \`kick\`, \`timeout\`).\n\n` +
                `• </honeypot status:0> & </honeypot disable:0> :\n` +
                `  └ Vérifiez ou désactivez la surveillance du pot de miel.`
            );
    }
    else if (category === 'security') {
        embed
            .setTitle("🛡️ Module : Boucliers de Sécurité & Anti-Raid 24/7")
            .setDescription(
                `Les défenses de ShieldGuard fonctionnent en continu en arrière-plan :\n\n` +
                `• **Anti-Raid Dynamique :** Détecte les vagues d'arrivées massives (> 4 ou 6 en 15s) et met en sourdine ou expulse automatiquement les raiders.\n` +
                `• **Anti-Bot Rogue :** Expulsion immédiate de tout bot non vérifié ou non certifié invité sans autorisation.\n` +
                `• **Anti-Nuke :** Détection et blocage des suppressions massives de salons, rôles ou bans abusifs par un compte compromis.\n` +
                `• **Anti-Phishing & Anti-Nitro :** Blocage instantané des faux liens Steam, Nitro gratuit, IP loggers et raccourcisseurs d'URL.\n` +
                `• **Mode Nuit Automatique :** Renforcement automatique des contrôles entre 23h et 07h du matin.\n` +
                `• **Pot de Miel 24/7 :** Neutralisation à la seconde près de tout selfbot envoyant un message dans le salon piège.`
            );
    }
    else if (category === 'moderation') {
        embed
            .setTitle("🔨 Module : Modération Complète (/moderation)")
            .setDescription(
                `La commande </moderation:0> regroupe 15 outils avancés :\n\n` +
                `• \`/moderation ban <membre> [raison] [jours]\` : Bannissement avec purge des messages.\n` +
                `• \`/moderation kick <membre> [raison]\` : Expulsion immédiate.\n` +
                `• \`/moderation mute <membre> <duree> [raison]\` : Mise en sourdine (ex: \`10m\`, \`1h\`, \`1d\`).\n` +
                `• \`/moderation unmute <membre> [raison]\` : Levée de sourdine.\n` +
                `• \`/moderation warn <membre> <raison>\` : Avertissement avec escalade automatique des sanctions.\n` +
                `• \`/moderation warnlist <membre>\` & \`clearwarns\` : Consultation et remise à zéro des avertissements.\n` +
                `• \`/moderation purge <nombre> [cible]\` : Nettoyage massif de messages (jusqu'à 100).\n` +
                `• \`/moderation lockdown [salon] [duree]\` : Verrouillage d'urgence d'un salon.\n` +
                `• \`/moderation slowmode <secondes>\` : Mode ralenti immédiat.\n` +
                `• \`/moderation userinfo\`, \`serverinfo\`, \`botinfo\` : Outils d'inspection et télémétrie.`
            );
    }
    else if (category === 'tickets') {
        embed
            .setTitle("🎫 Module : Système de Support & Tickets")
            .setDescription(
                `Un système de billetterie complet pour le support utilisateur :\n\n` +
                `• </ticket panel:0> :\n` +
                `  └ Envoie l'embed interactif avec le bouton \`[Ouvrir un ticket]\` dans le salon de votre choix.\n\n` +
                `• </ticket close:0> :\n` +
                `  └ Clôture le ticket en cours avec confirmation anti-fausse manipulation.\n\n` +
                `• </ticket add:0> & </ticket remove:0> :\n` +
                `  └ Ajoute ou retire un membre spécifique dans le salon privé du ticket.\n\n` +
                `• **Fonctionnalités avancées :**\n` +
                `  └ Prise en charge (Claim) par un membre du staff.\n` +
                `  └ Génération et sauvegarde automatique des retranscriptions (Logs HTML / Texte).`
            );
    }
    else if (category === 'roles') {
        embed
            .setTitle("🏷️ Module : Rôles Automatiques & Arrivées")
            .setDescription(
                `Gestion intelligente des rôles et de l'intégration des membres :\n\n` +
                `• </addrole:0> :\n` +
                `  └ Attribue un rôle avec vérification stricte de la hiérarchie du bot et du modérateur.\n\n` +
                `• </removerole:0> :\n` +
                `  └ Retire un rôle avec traçabilité complète dans les logs d'audit.\n\n` +
                `• </autoroles add:0> :\n` +
                `  └ Configure les rôles attribués dès l'arrivée (Cibles : Humains seuls, Bots seuls, ou Tous).\n\n` +
                `• </autoroles list:0> & </autoroles remove:0> :\n` +
                `  └ Visualisez ou modifiez vos configurations d'autorôles.`
            );
    }

    return embed;
}

function buildHelpComponents(currentCategory = 'all') {
    const select = new StringSelectMenuBuilder()
        .setCustomId('menu_help_category')
        .setPlaceholder('📖 Choisir un module à explorer...')
        .addOptions([
            new StringSelectMenuOptionBuilder()
                .setLabel('Vue d\'Ensemble & Toutes les Commandes')
                .setValue('all')
                .setDescription('Résumé complet des 9 commandes de ShieldGuard')
                .setEmoji('📌')
                .setDefault(currentCategory === 'all'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Configuration (/setting & /honeypot)')
                .setValue('config')
                .setDescription('Panneau interactif 5 onglets et pot de miel')
                .setEmoji('⚙️')
                .setDefault(currentCategory === 'config'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Sécurité & Anti-Raid 24/7')
                .setValue('security')
                .setDescription('Défenses proactives, anti-bot, anti-nuke et mode nuit')
                .setEmoji('🛡️')
                .setDefault(currentCategory === 'security'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Modération (/moderation [15 outils])')
                .setValue('moderation')
                .setDescription('Sanctions, warns, mutes, bans, purge et lockdown')
                .setEmoji('🔨')
                .setDefault(currentCategory === 'moderation'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Support & Tickets (/ticket)')
                .setValue('tickets')
                .setDescription('Panneaux de support, claiming et retranscriptions')
                .setEmoji('🎫')
                .setDefault(currentCategory === 'tickets'),
            new StringSelectMenuOptionBuilder()
                .setLabel('Rôles & Arrivées (/autoroles)')
                .setValue('roles')
                .setDescription('Attribution automatique et gestion des permissions')
                .setEmoji('🏷️')
                .setDefault(currentCategory === 'roles')
        ]);

    const selectRow = new ActionRowBuilder().addComponents(select);

    const buttonRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setLabel('Serveur Support')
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
        .setDescription('Affiche le guide complet et la liste des commandes de ShieldGuard'),

    async execute(interaction, client) {
        let currentCategory = 'all';

        const embed = buildHelpEmbed(currentCategory, client);
        const components = buildHelpComponents(currentCategory);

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
                return i.reply({ content: "❌ Seul l'auteur de la commande peut naviguer.", ephemeral: true }).catch(() => {});
            }

            if (i.customId === 'menu_help_category' && i.values?.length) {
                currentCategory = i.values[0];
                const updatedEmbed = buildHelpEmbed(currentCategory, client);
                const updatedComponents = buildHelpComponents(currentCategory);

                await i.update({
                    embeds: [updatedEmbed],
                    components: updatedComponents
                }).catch(() => {});
            }
        });
    }
};
