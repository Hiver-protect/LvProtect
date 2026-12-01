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
    const cmdCount = client?.commands?.size || 23;
    const embed = new EmbedBuilder()
        .setColor(ACCENT_COLOR)
        .setThumbnail(client.user.displayAvatarURL({ dynamic: true }))
        .setFooter({
            text: isEn ? "ShieldGuard v4.0 Core Security • 24/7 Maximum Protection" : "ShieldGuard v4.0 Core Security • Sécurité Maximale 24/7",
            iconURL: client.user.displayAvatarURL()
        })
        .setTimestamp();

    if (category === 'all') {
        embed
            .setTitle(isEn ? "🛡️ ShieldGuard v4.0 • Help & Documentation Center" : "🛡️ ShieldGuard v4.0 • Centre d'Aide & Documentation")
            .setDescription(
                isEn
                    ? `⚡ **All-in-One Security, ServerGuard, Backups, TempVoice, Advanced Logs, Giveaways, Polls & Moderation**\n` +
                      `*ShieldGuard powers your server with **${cmdCount} slash commands** and 24/7 real-time engines.*\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                      `🛡️ **Security, Guard, Auto-Mod & Backup :**\n` +
                      `• </protect:0> — Lock & auto-restore channels, categories, roles & server settings.\n` +
                      `• </backup:0> — Complete server snapshots with autocomplete & safe restore.\n` +
                      `• </automod:0> — Banned words filter, channel/role bypasses & min account age.\n` +
                      `• </security:0> & </honeypot:0> — 100-pt Audit Score, Full Shield & anti-selfbot trap.\n\n` +
                      `🔊 **Private Voice, Logs & Live Stats :**\n` +
                      `• </voice:0> — Auto Private Voice rooms (Join-to-Create) + 10-button control panel.\n` +
                      `• </logs:0> — 6-category real-time audit logs (\`/logs auto-setup\`).\n` +
                      `• </stats:0> — Live server voice counters (Members, Humans, Boosts).\n\n` +
                      `🎉 **Community & Engagement :**\n` +
                      `• </giveaway:0>, </poll:0>, </rolepanel:0>, </announce:0>, </ticket:0>, </serverinfo:0>, </utility:0>.\n\n` +
                      `⚙️ **Config, Roles & Moderation :**\n` +
                      `• </setting:0>, </language:0>, </moderation:0> (14 tools), </addrole:0>, </removerole:0>, </autoroles:0>, </changelog:0>.\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
                      `💡 *Use the dropdown menu below to inspect each module in detail.*`
                    : `⚡ **Sécurité 24/7, Protection Serveur, Backups, Vocaux Privés, Logs Avancés, Giveaways, Sondages & Modération**\n` +
                      `*ShieldGuard équipe votre serveur avec **${cmdCount} commandes slash** et des moteurs temps réel.*\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                      `🛡️ **Sécurité, Protection, Auto-Mod & Sauvegardes :**\n` +
                      `• </protect:0> — Protection salons, catégories, permissions, rôles & serveur avec rollback.\n` +
                      `• </backup:0> — Sauvegardes complètes avec autocomplétion et restauration sécurisée.\n` +
                      `• </automod:0> — Filtre mots interdits, exceptions salons/rôles et âge minimum de compte.\n` +
                      `• </security:0> & </honeypot:0> — Audit /100, Full Shield 100% et piège pot de miel.\n\n` +
                      `🔊 **Vocaux Privés, Logs Avancés & Statistiques :**\n` +
                      `• </voice:0> — Salons vocaux privés automatiques + panneau interactif (10 boutons).\n` +
                      `• </logs:0> — 6 catégories de logs en temps réel (\`/logs auto-setup\`).\n` +
                      `• </stats:0> — Compteurs automatiques en haut du serveur (Membres, Humains, Boosts).\n\n` +
                      `🎉 **Communauté & Animation :**\n` +
                      `• </giveaway:0>, </poll:0>, </rolepanel:0>, </announce:0>, </ticket:0>, </serverinfo:0>, </utility:0>.\n\n` +
                      `⚙️ **Configuration, Rôles & Modération :**\n` +
                      `• </setting:0>, </language:0>, </moderation:0> (14 outils), </addrole:0>, </removerole:0>, </autoroles:0>, </changelog:0>.\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
                      `💡 *Utilisez le menu déroulant ci-dessous pour explorer chaque catégorie en détail.*`
            );
    } else if (category === 'protect_backup') {
        embed
            .setTitle(isEn ? "💾 Module : Backups (/backup) & Server Guard (/protect)" : "💾 Module : Sauvegardes (/backup) & Protection Serveur (/protect)")
            .setDescription(
                isEn
                    ? `**💾 Server Backup Engine (\`/backup\`) :**\n` +
                      `• \`/backup create [nom]\`, \`list\`, \`info <id>\`, \`load <id> [vider_avant]\`, \`delete <id>\` (with live autocomplete!).\n\n` +
                      `**🔒 Channel, Category, Role & Server Guard (\`/protect\`) :**\n` +
                      `• \`/protect server <true/false>\` : Anti-rename, anti-webhook, anti-escalation & deleted role auto-restore.\n` +
                      `• \`/protect channel <salon>\` & \`category <categorie>\` : Auto-recreates deleted channels & rolls back edits + permissions.\n` +
                      `• \`/protect whitelist <add/remove/list>\` & \`status\`.`
                    : `**💾 Moteur de Sauvegarde (\`/backup\`) :**\n` +
                      `• \`/backup create [nom]\`, \`list\`, \`info <id>\`, \`load <id> [vider_avant]\`, \`delete <id>\` (avec autocomplétion !).\n\n` +
                      `**🔒 Protection Salon, Catégorie, Rôles & Serveur (\`/protect\`) :**\n` +
                      `• \`/protect server <activer>\` : Anti-rename, anti-webhook, anti-escalade & auto-restauration de rôle supprimé.\n` +
                      `• \`/protect channel <salon>\` & \`category <categorie>\` : Recrée tout salon supprimé et annule toute modification/permission.\n` +
                      `• \`/protect whitelist <add/remove/list>\` & \`status\`.`
            );
    } else if (category === 'voice_logs') {
        embed
            .setTitle(isEn ? "🔊 Module : Private Voice (/voice), Logs (/logs) & Stats (/stats)" : "🔊 Module : Vocaux Privés (/voice), Logs (/logs) & Stats (/stats)")
            .setDescription(
                isEn
                    ? `• \`/voice setup\`, \`status\`, \`disable\` : Join-to-Create private voice rooms with Lock, Unlock, Hide, Show, Rename, Limit, Permit, Kick, Transfer & Claim.\n` +
                      `• \`/logs auto-setup\`, \`set\`, \`toggle\`, \`status\` : 6 dedicated log channels (Messages, Members, Voice, Moderation, Server, Security).\n` +
                      `• \`/stats setup\`, \`refresh\`, \`disable\` : Auto-updating voice counters (Members, Humans, Boosts).`
                    : `• \`/voice setup\`, \`status\`, \`disable\` : Vocaux privés automatiques avec Verrouiller, Ouvrir, Cacher, Afficher, Renommer, Limite, Autoriser, Expulser, Transférer & Claim.\n` +
                      `• \`/logs auto-setup\`, \`set\`, \`toggle\`, \`status\` : 6 salons de logs dédiés (Messages, Membres, Vocal, Modération, Serveur, Sécurité).\n` +
                      `• \`/stats setup\`, \`refresh\`, \`disable\` : Compteurs vocaux automatiques (Membres, Humains, Boosts).`
            );
    } else if (category === 'community') {
        embed
            .setTitle(isEn ? "🎉 Module : Giveaways, Polls, Role Panels, Announcements & Utilities" : "🎉 Module : Giveaways, Sondages, Rôles Boutons, Annonces & Utilitaires")
            .setDescription(
                isEn
                    ? `• \`/giveaway start\`, \`end\`, \`reroll\`, \`list\` : Persistent giveaways with live countdown, required role & auto winner draw.\n` +
                      `• \`/poll create\`, \`end\` : Live interactive polls with progress bars & auto-close timer.\n` +
                      `• \`/rolepanel create\` : Deploy self-assignable role button panels (with staff role safety block).\n` +
                      `• \`/announce embed\`, \`say\` : Official styled announcement embeds with optional ping & banner.\n` +
                      `• \`/serverinfo\` : Complete server & ShieldGuard defense dashboard.\n` +
                      `• \`/utility ping\`, \`avatar\`, \`banner\`, \`snipe\`, \`invite\`.`
                    : `• \`/giveaway start\`, \`end\`, \`reroll\`, \`list\` : Concours persistants avec compte à rebours, rôle requis et tirage automatique.\n` +
                      `• \`/poll create\`, \`end\` : Sondages interactifs en direct avec barres de progression et clôture auto.\n` +
                      `• \`/rolepanel create\` : Panneaux de rôles par boutons (avec blocage sécurité des rôles staff).\n` +
                      `• \`/announce embed\`, \`say\` : Annonces officielles en Embed personnalisé avec mention et bannière.\n` +
                      `• \`/serverinfo\` : Tableau de bord complet du serveur et de sa sécurité.\n` +
                      `• \`/utility ping\`, \`avatar\`, \`banner\`, \`snipe\`, \`invite\`.`
            );
    } else if (category === 'security') {
        embed
            .setTitle(isEn ? "🛡️ Module : Security Audit, Auto-Mod & 24/7 Defense" : "🛡️ Module : Audit Sécurité, Auto-Mod & Boucliers 24/7")
            .setDescription(
                isEn
                    ? `• \`/security audit\`, \`shield\`, \`status\` : 8-pillar 100-pt Audit Score (Grade S–F) & 1-click Full Shield.\n` +
                      `• \`/automod badword\`, \`bypass-channel\`, \`bypass-role\`, \`min-age\`, \`status\` : Custom profanity filter, bypass rules & anti-alt age check.\n` +
                      `• \`/honeypot auto-setup\`, \`set\`, \`status\`, \`disable\` : Instant anti-selfbot trap channel.\n` +
                      `• **Visual PNG Captcha**, **Anti-Raid 24/7**, **Anti-Nuke**, **Anti-Phishing** & **Night Mode**.`
                    : `• \`/security audit\`, \`shield\`, \`status\` : Audit 8 piliers (/100, Grade S–F) et Full Shield en 1 clic.\n` +
                      `• \`/automod badword\`, \`bypass-channel\`, \`bypass-role\`, \`min-age\`, \`status\` : Mots interdits, exceptions et âge minimum de compte.\n` +
                      `• \`/honeypot auto-setup\`, \`set\`, \`status\`, \`disable\` : Salon piège anti-selfbots instantané.\n` +
                      `• **Captcha Visuel PNG**, **Anti-Raid 24/7**, **Anti-Nuke**, **Anti-Phishing** & **Mode Nuit**.`
            );
    } else if (category === 'moderation') {
        embed
            .setTitle(isEn ? "🔨 Module : Moderation (/moderation) & Config (/setting)" : "🔨 Module : Modération (/moderation) & Config (/setting)")
            .setDescription(
                isEn
                    ? `• \`/moderation\` (14 tools): \`ban\`, \`unban\`, \`kick\`, \`mute\`, \`unmute\`, \`warn\`, \`warns\`, \`clearwarns\`, \`purge\`, \`lockdown\`, \`unlock\`, \`slowmode\`, \`renew\`, \`whois\`.\n` +
                      `• \`/setting\` : 5-tab interactive dashboard.\n` +
                      `• \`/language\` : Live bilingual server switch (FR / EN).\n` +
                      `• \`/ticket panel\`, \`close\`, \`add\`, \`remove\` : Private tickets with staff role & 500-msg transcripts.\n` +
                      `• \`/addrole\`, \`/removerole\`, \`/autoroles\`.`
                    : `• \`/moderation\` (14 outils) : \`ban\`, \`unban\`, \`kick\`, \`mute\`, \`unmute\`, \`warn\`, \`warns\`, \`clearwarns\`, \`purge\`, \`lockdown\`, \`unlock\`, \`slowmode\`, \`renew\`, \`whois\`.\n` +
                      `• \`/setting\` : Tableau de bord interactif 5 onglets.\n` +
                      `• \`/language\` : Bascule bilingue en direct (FR / EN).\n` +
                      `• \`/ticket panel\`, \`close\`, \`add\`, \`remove\` : Tickets privés avec rôle staff et transcriptions 500 messages.\n` +
                      `• \`/addrole\`, \`/removerole\`, \`/autoroles\`.`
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
                .setLabel(isEn ? 'Overview & All Commands (23)' : 'Vue d\'Ensemble & Toutes les Commandes (23)')
                .setValue('all')
                .setDescription(isEn ? 'Full summary of ShieldGuard v4.0' : 'Résumé complet de ShieldGuard v4.0')
                .setEmoji('📌')
                .setDefault(currentCategory === 'all'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Backups & Server Guard (/backup & /protect)' : 'Backups & Protection Serveur (/backup & /protect)')
                .setValue('protect_backup')
                .setDescription(isEn ? 'Snapshots, autocomplete restore & rollback guard' : 'Sauvegardes, restauration auto & protection rollback')
                .setEmoji('💾')
                .setDefault(currentCategory === 'protect_backup'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Private Voice, Logs & Stats (/voice, /logs, /stats)' : 'Vocaux Privés, Logs & Stats (/voice, /logs, /stats)')
                .setValue('voice_logs')
                .setDescription(isEn ? 'Auto TempVoice, 6-category logs & live counters' : 'Vocaux privés auto, 6 flux de logs et compteurs')
                .setEmoji('🔊')
                .setDefault(currentCategory === 'voice_logs'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Community (/giveaway, /poll, /rolepanel, /announce)' : 'Communauté (/giveaway, /poll, /rolepanel, /announce)')
                .setValue('community')
                .setDescription(isEn ? 'Giveaways, live polls, role buttons, snipe & tools' : 'Concours, sondages, rôles boutons, snipe et outils')
                .setEmoji('🎉')
                .setDefault(currentCategory === 'community'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Security & Auto-Mod (/security, /automod, /honeypot)' : 'Sécurité & Auto-Mod (/security, /automod, /honeypot)')
                .setValue('security')
                .setDescription(isEn ? 'Audit /100, badwords filter, bypasses & captcha' : 'Audit /100, mots interdits, exceptions et captcha')
                .setEmoji('🛡️')
                .setDefault(currentCategory === 'security'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Moderation, Tickets & Config (/moderation, /setting)' : 'Modération, Tickets & Config (/moderation, /setting)')
                .setValue('moderation')
                .setDescription(isEn ? '14 mod tools, tickets, autoroles & bilingual panel' : '14 outils mod, tickets, autorôles et panneau FR/EN')
                .setEmoji('🔨')
                .setDefault(currentCategory === 'moderation')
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
