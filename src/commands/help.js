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
    const cmdCount = client?.commands?.size || 16;
    const embed = new EmbedBuilder()
        .setColor(ACCENT_COLOR)
        .setThumbnail(client.user.displayAvatarURL({ dynamic: true }))
        .setFooter({
            text: isEn ? "ShieldGuard v3.0 Core Security • 24/7 Maximum Protection" : "ShieldGuard v3.0 Core Security • Sécurité Maximale 24/7",
            iconURL: client.user.displayAvatarURL()
        })
        .setTimestamp();

    if (category === 'all') {
        embed
            .setTitle(isEn ? "🛡️ ShieldGuard v3.0 • Help & Documentation Center" : "🛡️ ShieldGuard v3.0 • Centre d'Aide & Documentation")
            .setDescription(
                isEn
                    ? `⚡ **Proactive 24/7 Protection, Backups, Server Guard, TempVoice, Advanced Logs & Moderation**\n` +
                      `*ShieldGuard protects your server with ${cmdCount} advanced slash commands and real-time defense engines.*\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                      `🛡️ **Security, Guard & Backup :**\n` +
                      `• </protect:0> — Lock & auto-restore channels, categories, roles & server settings + Whitelist.\n` +
                      `• </backup:0> — Full server snapshots (roles, categories, channels, permissions) & safe restore.\n` +
                      `• </security:0> — Deep server audit score (/100, Grade S–F) & 1-click Full Shield 100%.\n` +
                      `• </honeypot:0> — Automated trap channel against selfbots & raiders.\n\n` +
                      `🔊 **Private Voice & Advanced Logs :**\n` +
                      `• </voice:0> — Auto Private Voice rooms (Join-to-Create) with interactive control panel.\n` +
                      `• </logs:0> — Multi-category logging (Messages, Members, Voice, Mod, Server, Security).\n\n` +
                      `⚙️ **Configuration & Language :**\n` +
                      `• </setting:0> — 5-tab interactive dashboard.\n` +
                      `• </language:0> — Live server bilingual toggle (FR 🇫🇷 / EN 🇬🇧).\n\n` +
                      `🔨 **Moderation, Roles & Tickets :**\n` +
                      `• </moderation:0> — 14 moderation tools (\`ban\`, \`kick\`, \`mute\`, \`warn\`, \`lockdown\`, \`purge\`...).\n` +
                      `• </ticket:0>, </addrole:0>, </removerole:0>, </autoroles:0>, </serverinfo:0>, </changelog:0>, </help:0>.\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
                      `💡 *Use the dropdown menu below to inspect each module in detail.*`
                    : `⚡ **Protection Proactive 24/7, Backups, Protection Serveur, Vocaux Privés Auto & Logs Avancés**\n` +
                      `*ShieldGuard sécurise votre serveur avec ${cmdCount} commandes slash puissantes et des boucliers temps réel.*\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                      `🛡️ **Sécurité, Protection & Sauvegardes :**\n` +
                      `• </protect:0> — Protection salons, catégories, rôles & serveur avec auto-restauration + Whitelist.\n` +
                      `• </backup:0> — Sauvegardes complètes du serveur (rôles, catégories, salons) et restauration sécurisée.\n` +
                      `• </security:0> — Audit complet (Score /100, Grade S–F) et activation Full Shield 100%.\n` +
                      `• </honeypot:0> — Salon piège anti-selfbots & raiders (Pot de Miel).\n\n` +
                      `🔊 **Vocaux Privés Auto & Logs Avancés :**\n` +
                      `• </voice:0> — Salons vocaux privés automatiques (Join-to-Create) avec panneau interactif complet.\n` +
                      `• </logs:0> — Logs avancés multi-catégories (Messages, Membres, Vocal, Modération, Serveur, Sécurité).\n\n` +
                      `⚙️ **Configuration & Langue :**\n` +
                      `• </setting:0> — Panneau interactif 5 onglets (Général, Arrivées, Protection, Modération, Utilitaires).\n` +
                      `• </language:0> — Bascule instantanée Français 🇫🇷 / English 🇬🇧.\n\n` +
                      `🔨 **Modération, Rôles & Tickets :**\n` +
                      `• </moderation:0> — 14 outils complets (\`ban\`, \`kick\`, \`mute\`, \`warn\`, \`lockdown\`, \`purge\`...).\n` +
                      `• </ticket:0>, </addrole:0>, </removerole:0>, </autoroles:0>, </serverinfo:0>, </changelog:0>, </help:0>.\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
                      `💡 *Utilisez le menu déroulant ci-dessous pour explorer chaque catégorie en détail.*`
            );
    } else if (category === 'protect_backup') {
        embed
            .setTitle(isEn ? "💾 Module : Backups (/backup) & Server Guard (/protect)" : "💾 Module : Sauvegardes (/backup) & Protection Serveur (/protect)")
            .setDescription(
                isEn
                    ? `**💾 Server Backup Engine (\`/backup\`) :**\n` +
                      `• \`/backup create [name]\` : Save a complete server snapshot (roles, categories, channels & permissions).\n` +
                      `• \`/backup list\` & \`/backup info <id>\` : Inspect saved snapshots.\n` +
                      `• \`/backup load <id> [vider_avant]\` : Safely restore missing elements or full rebuild (with confirmation).\n` +
                      `• \`/backup delete <id>\` : Remove an old snapshot.\n\n` +
                      `**🔒 Channel, Category & Server Guard (\`/protect\`) :**\n` +
                      `• \`/protect server <true/false>\` : Anti-server rename, anti-webhook nuke, anti-privilege escalation.\n` +
                      `• \`/protect channel <salon>\` : Auto-recreates channel on unauthorized deletion & rolls back unauthorized edits.\n` +
                      `• \`/protect category <categorie>\` : Locks an entire category and ALL its child channels.\n` +
                      `• \`/protect whitelist <add/remove/list>\` : Authorize trusted admins (Owner only).\n` +
                      `• \`/protect status\` : View all active shields.`
                    : `**💾 Moteur de Sauvegarde (\`/backup\`) :**\n` +
                      `• \`/backup create [nom]\` : Crée une sauvegarde complète (rôles, catégories, salons et permissions).\n` +
                      `• \`/backup list\` & \`/backup info <id>\` : Consulter les sauvegardes enregistrées.\n` +
                      `• \`/backup load <id> [vider_avant]\` : Restaurer en mode sécurisé ou complet (avec bouton de confirmation).\n` +
                      `• \`/backup delete <id>\` : Supprimer une sauvegarde.\n\n` +
                      `**🔒 Protection Salon, Catégorie & Serveur (\`/protect\`) :**\n` +
                      `• \`/protect server <activer>\` : Anti-rename serveur, anti-webhook, anti-escalade de rôles et anti-spam salons.\n` +
                      `• \`/protect channel <salon>\` : Recrée automatiquement le salon si supprimé et annule toute modification non autorisée.\n` +
                      `• \`/protect category <categorie>\` : Protège toute une catégorie ainsi que tous les salons à l'intérieur.\n` +
                      `• \`/protect whitelist <add/remove/list>\` : Gérer la liste blanche (Propriétaire uniquement).\n` +
                      `• \`/protect status\` : Afficher l'état complet des protections.`
            );
    } else if (category === 'voice_logs') {
        embed
            .setTitle(isEn ? "🔊 Module : Auto Private Voice (/voice) & Advanced Logs (/logs)" : "🔊 Module : Vocaux Privés (/voice) & Logs Avancés (/logs)")
            .setDescription(
                isEn
                    ? `**🔊 Automatic Private Voice (\`/voice\`) :**\n` +
                      `• \`/voice setup [categorie] [nom_hub]\` : Creates the Join-to-Create hub voice channel.\n` +
                      `• Joining the hub auto-creates a private room + interactive control panel (**Lock, Unlock, Hide, Show, Rename, Limit, Permit, Kick, Claim**).\n` +
                      `• Empty rooms are automatically deleted.\n` +
                      `• \`/voice status\` & \`/voice disable\` : Inspect or disable TempVoice.\n\n` +
                      `**📜 Advanced Multi-Category Logs (\`/logs\`) :**\n` +
                      `• \`/logs auto-setup\` : Auto-creates a staff-only category with 6 dedicated log channels.\n` +
                      `• \`/logs set <type> <salon>\` : Route \`messages\`, \`members\`, \`voice\`, \`moderation\`, \`server\`, \`security\` or \`all\`.\n` +
                      `• \`/logs toggle <type> <true/false>\` : Enable/disable any category.\n` +
                      `• \`/logs status\` : View all bound log channels.`
                    : `**🔊 Salons Vocaux Privés Automatiques (\`/voice\`) :**\n` +
                      `• \`/voice setup [categorie] [nom_hub]\` : Déploie automatiquement le salon Hub (Join-to-Create).\n` +
                      `• Rejoindre le Hub crée un salon vocal privé + un panneau interactif (**Verrouiller, Ouvrir, Cacher, Afficher, Renommer, Limite, Autoriser, Expulser, Claim**).\n` +
                      `• Suppression automatique dès que le salon est vide.\n` +
                      `• \`/voice status\` & \`/voice disable\` : Consulter ou désactiver le système.\n\n` +
                      `**📜 Logs Avancés Multi-Catégories (\`/logs\`) :**\n` +
                      `• \`/logs auto-setup\` : Crée automatiquement une catégorie privée avec 6 salons de logs dédiés.\n` +
                      `• \`/logs set <type> <salon>\` : Configurer \`messages\`, \`members\`, \`voice\`, \`moderation\`, \`server\`, \`security\` ou \`all\`.\n` +
                      `• \`/logs toggle <type> <activer>\` : Activer ou désactiver une catégorie.\n` +
                      `• \`/logs status\` : Voir la configuration complète des logs.`
            );
    } else if (category === 'config') {
        embed
            .setTitle(isEn ? "⚙️ Module : Configuration & Language" : "⚙️ Module : Configuration & Langue")
            .setDescription(
                isEn
                    ? `• </setting:0> : Opens the 5-tab interactive dashboard (General, Arrivals, Protection, Moderation, Utilities).\n` +
                      `• </language:0> : Switch guild language between **Français 🇫🇷** and **English 🇬🇧** live.\n` +
                      `• </honeypot auto-setup:0> : Auto-creates the anti-selfbot trap channel.\n` +
                      `• </honeypot set:0> : Configure any channel as a honeypot (\`ban\`, \`kick\`, \`timeout\`).`
                    : `• </setting:0> : Tableau de bord interactif 5 onglets (Général, Arrivées, Protection, Modération, Utilitaires).\n` +
                      `• </language:0> : Bascule instantanée de la langue du serveur (**Français 🇫🇷** / **English 🇬🇧**).\n` +
                      `• </honeypot auto-setup:0> : Crée automatiquement le salon piège \`#🍯・ne-pas-écrire\`.\n` +
                      `• </honeypot set:0> : Désigne un salon existant comme piège (\`ban\`, \`kick\`, \`timeout\`).`
            );
    } else if (category === 'security') {
        embed
            .setTitle(isEn ? "🛡️ Module : Security Audit & 24/7 Defense" : "🛡️ Module : Audit de Sécurité & Boucliers 24/7")
            .setDescription(
                isEn
                    ? `• </security audit:0> : Full server defense scan, visual Score (/100) & Grade (S–F).\n` +
                      `• </security shield:0> : 1-click Full Shield 100% activation.\n` +
                      `• **Dynamic Anti-Raid & Night Mode** : Adaptive thresholds, account-age check, auto-lockdown.\n` +
                      `• **Visual PNG Captcha** : Server-side single-use verification sessions.\n` +
                      `• **Anti-Nuke, Anti-Bot, Anti-Phishing & Anti-Token Leak** : Active 24/7.`
                    : `• </security audit:0> : Analyse des défenses, Score visuel (/100) et Grade (S–F).\n` +
                      `• </security shield:0> : Activation en 1 clic du Full Shield 100%.\n` +
                      `• **Anti-Raid Dynamique & Mode Nuit** : Seuils adaptatifs, âge du compte, confinement automatique.\n` +
                      `• **Captcha Visuel PNG** : Sessions serveur à usage unique sécurisées.\n` +
                      `• **Anti-Nuke, Anti-Bot, Anti-Phishing & Anti-Token Leak** : Actifs 24/7.`
            );
    } else if (category === 'moderation') {
        embed
            .setTitle(isEn ? "🔨 Module : Moderation Suite (/moderation)" : "🔨 Module : Modération Complète (/moderation)")
            .setDescription(
                isEn
                    ? `14 complete moderation tools:\n` +
                      `• \`ban\`, \`unban\`, \`kick\`, \`mute\`, \`unmute\`\n` +
                      `• \`warn\`, \`warns\`, \`clearwarns\` (auto-escalation synchronized with \`/setting\`)\n` +
                      `• \`purge\`, \`slowmode\`, \`renew\`, \`whois\`\n` +
                      `• \`lockdown\` & \`unlock\` (preserves read-only channel permissions!)`
                    : `14 outils complets de modération :\n` +
                      `• \`ban\`, \`unban\`, \`kick\`, \`mute\`, \`unmute\`\n` +
                      `• \`warn\`, \`warns\`, \`clearwarns\` (escalade auto synchronisée avec \`/setting\`)\n` +
                      `• \`purge\`, \`slowmode\`, \`renew\`, \`whois\`\n` +
                      `• \`lockdown\` & \`unlock\` (préserve les permissions d'origine de chaque salon !)`
            );
    } else if (category === 'tickets_roles') {
        embed
            .setTitle(isEn ? "🎫 Module : Tickets (/ticket) & Roles (/autoroles)" : "🎫 Module : Tickets (/ticket) & Rôles (/autoroles)")
            .setDescription(
                isEn
                    ? `• </ticket panel:0>, \`close\`, \`add\`, \`remove\` : Private support rooms with staff role, claiming & 500-msg transcripts.\n` +
                      `• </addrole:0> & </removerole:0> : Hierarchy-validated role management.\n` +
                      `• </autoroles add:0>, \`remove\`, \`list\`, \`clear\` : Automatic roles on join (Humans / Bots / Both).`
                    : `• </ticket panel:0>, \`close\`, \`add\`, \`remove\` : Support privé avec rôle staff, prise en charge et transcriptions 500 messages.\n` +
                      `• </addrole:0> & </removerole:0> : Attribution/retrait sécurisé avec contrôle de hiérarchie.\n` +
                      `• </autoroles add:0>, \`remove\`, \`list\`, \`clear\` : Rôles automatiques à l'arrivée (Humains / Bots / Tous).`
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
                .setLabel(isEn ? 'Overview & All Commands (16)' : 'Vue d\'Ensemble & Toutes les Commandes (16)')
                .setValue('all')
                .setDescription(isEn ? 'Full summary of ShieldGuard v3.0 commands' : 'Résumé complet des 16 commandes de ShieldGuard v3.0')
                .setEmoji('📌')
                .setDefault(currentCategory === 'all'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Backups & Server Guard (/backup & /protect)' : 'Backups & Protection Serveur (/backup & /protect)')
                .setValue('protect_backup')
                .setDescription(isEn ? 'Server snapshots, channel/category lock & rollback' : 'Sauvegardes complètes, protection salons/catégories/serveur')
                .setEmoji('💾')
                .setDefault(currentCategory === 'protect_backup'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Private Voice & Advanced Logs (/voice & /logs)' : 'Vocaux Privés & Logs Avancés (/voice & /logs)')
                .setValue('voice_logs')
                .setDescription(isEn ? 'Auto TempVoice rooms and 6-category audit logs' : 'Salons vocaux privés auto et logs multi-catégories')
                .setEmoji('🔊')
                .setDefault(currentCategory === 'voice_logs'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Security & Audit (/security)' : 'Sécurité & Audit (/security)')
                .setValue('security')
                .setDescription(isEn ? 'Threat score, anti-raid, captcha & night mode' : 'Score /100, anti-raid, captcha visuel et mode nuit')
                .setEmoji('🛡️')
                .setDefault(currentCategory === 'security'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Configuration (/setting & /language)' : 'Configuration (/setting & /language)')
                .setValue('config')
                .setDescription(isEn ? '5-tab panel, honeypot and bilingual toggle' : 'Panneau 5 onglets, pot de miel et multilangue')
                .setEmoji('⚙️')
                .setDefault(currentCategory === 'config'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Moderation (/moderation [14 tools])' : 'Modération (/moderation [14 outils])')
                .setValue('moderation')
                .setDescription(isEn ? 'Bans, mutes, warns, safe lockdown & purge' : 'Sanctions, warns, mutes, bans, purge et lockdown')
                .setEmoji('🔨')
                .setDefault(currentCategory === 'moderation'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Tickets & Roles (/ticket & /autoroles)' : 'Tickets & Rôles (/ticket & /autoroles)')
                .setValue('tickets_roles')
                .setDescription(isEn ? 'Support tickets, transcripts & automatic roles' : 'Billetterie support, transcriptions et autorôles')
                .setEmoji('🎫')
                .setDefault(currentCategory === 'tickets_roles')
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
        const guild = interaction.guild;
        const embed = buildHelpEmbed('all', guild, client);
        const components = buildHelpComponents('all', guild);

        return await interaction.reply({
            embeds: [embed],
            components,
            ephemeral: true
        });
    },

    buildHelpEmbed,
    buildHelpComponents
};
