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
    const cmdCount = client?.commands?.size || 33;
    const embed = new EmbedBuilder()
        .setColor(ACCENT_COLOR)
        .setThumbnail(client.user.displayAvatarURL({ dynamic: true }))
        .setFooter({
            text: isEn ? "ShieldGuard v6.0 MAX • 24/7 Protection & Community" : "ShieldGuard v6.0 MAX • Protection & Communauté 24/7",
            iconURL: client.user.displayAvatarURL()
        })
        .setTimestamp();

    if (category === 'all') {
        embed
            .setTitle(isEn ? "🛡️ ShieldGuard v6.0 • Command & Documentation Center" : "🛡️ ShieldGuard v6.0 • Centre de Commandes & Aide")
            .setDescription(
                isEn
                    ? `⚡ **All-in-One Proactive Security, Quarantine, Backups, TempVoice, Advanced Logs, Invites, Auto-Responder, Levels & Community Suite**\n` +
                      `*ShieldGuard powers your server with **${cmdCount} slash commands** and 24/7 real-time engines.*\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                      `🛡️ **Security, Quarantine, Auto-Mod & Backup :**\n` +
                      `• </protect:0>, </backup:0>, </quarantine:0>, </automod:0>, </security:0>, </honeypot:0>\n\n` +
                      `🔊 **Private Voice, Logs, Invites & Live Stats :**\n` +
                      `• </voice:0>, </logs:0>, </invites:0>, </stats:0>, </serverinfo:0>\n\n` +
                      `🏆 **XP Levels, Starboard, Suggestions & Auto-Responder :**\n` +
                      `• </level:0>, </starboard:0>, </suggest:0>, </autoresponder:0>\n\n` +
                      `🎉 **Engagement, Birthdays, Fun & Daily Utilities :**\n` +
                      `• </giveaway:0>, </poll:0>, </rolepanel:0>, </birthday:0>, </fun:0>, </announce:0>, </remind:0>, </afk:0>, </utility:0>\n\n` +
                      `⚙️ **Config, Moderation, Tickets & Roles :**\n` +
                      `• </setting:0>, </language:0>, </moderation:0> (16 tools), </ticket:0>, </addrole:0>, </removerole:0>, </autoroles:0>, </changelog:0>, </help:0>\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
                      `💡 *Select any category in the dropdown menu below for detailed commands.*`
                    : `⚡ **Sécurité 24/7, Quarantaine, Backups, Vocaux Privés, Logs, Invitations, Auto-Réponses, Niveaux XP & Communauté**\n` +
                      `*ShieldGuard équipe votre serveur avec **${cmdCount} commandes slash** et des moteurs temps réel.*\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                      `🛡️ **Sécurité, Quarantaine, Auto-Mod & Sauvegardes :**\n` +
                      `• </protect:0>, </backup:0>, </quarantine:0>, </automod:0>, </security:0>, </honeypot:0>\n\n` +
                      `🔊 **Vocaux Privés, Logs, Invitations & Statistiques :**\n` +
                      `• </voice:0>, </logs:0>, </invites:0>, </stats:0>, </serverinfo:0>\n\n` +
                      `🏆 **Niveaux XP, Starboard, Suggestions & Auto-Réponses :**\n` +
                      `• </level:0>, </starboard:0>, </suggest:0>, </autoresponder:0>\n\n` +
                      `🎉 **Animation, Anniversaires, Mini-Jeux & Utilitaires :**\n` +
                      `• </giveaway:0>, </poll:0>, </rolepanel:0>, </birthday:0>, </fun:0>, </announce:0>, </remind:0>, </afk:0>, </utility:0>\n\n` +
                      `⚙️ **Configuration, Modération, Tickets & Rôles :**\n` +
                      `• </setting:0>, </language:0>, </moderation:0> (16 outils), </ticket:0>, </addrole:0>, </removerole:0>, </autoroles:0>, </changelog:0>, </help:0>\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
                      `💡 *Choisissez une catégorie dans le menu déroulant ci-dessous pour voir les détails.*`
            );
    } else if (category === 'protect_backup') {
        embed
            .setTitle(isEn ? "💾 Module : Backups, Server Guard & Quarantine" : "💾 Module : Sauvegardes, Protection & Quarantaine")
            .setDescription(
                isEn
                    ? `• \`/backup create\`, \`list\`, \`info\`, \`load\`, \`delete\` : Full server snapshots with native autocomplete & DM restore summary.\n` +
                      `• \`/protect server\`, \`channel\`, \`category\`, \`whitelist\`, \`status\` : Auto-restore deleted channels/roles & rollback unauthorized edits + permissions.\n` +
                      `• \`/quarantine setup\`, \`add\`, \`release\`, \`list\` : Isolate suspicious members and automatically restore their saved roles on release.`
                    : `• \`/backup create\`, \`list\`, \`info\`, \`load\`, \`delete\` : Sauvegardes complètes avec autocomplétion et rapport MP.\n` +
                      `• \`/protect server\`, \`channel\`, \`category\`, \`whitelist\`, \`status\` : Auto-restauration des salons/rôles supprimés et rollback des modifications + permissions.\n` +
                      `• \`/quarantine setup\`, \`add\`, \`release\`, \`list\` : Isole un membre suspect et restaure automatiquement ses rôles d'origine à la libération.`
            );
    } else if (category === 'voice_logs') {
        embed
            .setTitle(isEn ? "🔊 Module : Private Voice, Logs, Invites & Stats" : "🔊 Module : Vocaux Privés, Logs, Invitations & Stats")
            .setDescription(
                isEn
                    ? `• \`/voice setup\`, \`set\`, \`panel\`, \`status\`, \`disable\` : Join-to-Create private voice rooms with permanent control hub & 10 interactive buttons.\n` +
                      `• \`/logs auto-setup\`, \`set\`, \`toggle\`, \`status\` : 6 dedicated log channels (Messages, Members + Inviter, Voice, Moderation, Server, Security).\n` +
                      `• \`/invites check\`, \`leaderboard\`, \`reset\` : Real-time invite tracking with anti-alt detection & Top 10 leaderboard.\n` +
                      `• \`/stats setup\`, \`refresh\`, \`disable\` : Auto-updating voice counters (Members, Humans, Boosts).`
                    : `• \`/voice setup\`, \`set\`, \`panel\`, \`status\`, \`disable\` : Vocaux privés auto avec panneau permanent & 10 boutons interactifs.\n` +
                      `• \`/logs auto-setup\`, \`set\`, \`toggle\`, \`status\` : 6 salons de logs dédiés (Messages, Membres + Inviteur, Vocal, Modération, Serveur, Sécurité).\n` +
                      `• \`/invites check\`, \`leaderboard\`, \`reset\` : Suivi des invitations en direct avec détection anti-alts et classement Top 10.\n` +
                      `• \`/stats setup\`, \`refresh\`, \`disable\` : Compteurs automatiques en haut du serveur (Membres, Humains, Boosts).`
            );
    } else if (category === 'levels_community') {
        embed
            .setTitle(isEn ? "🏆 Module : Levels, Starboard, Suggestions & Auto-Responder" : "🏆 Module : Niveaux, Starboard, Suggestions & Auto-Réponses")
            .setDescription(
                isEn
                    ? `• \`/level rank\`, \`leaderboard\`, \`reward\`, \`channel\`, \`toggle\`, \`reset\` : Styled XP rank cards, Top 10 leaderboard & automatic role rewards.\n` +
                      `• \`/starboard setup\`, \`status\`, \`disable\` : Automatic ⭐ Hall of Fame showcasing top community messages.\n` +
                      `• \`/suggest setup\`, \`send\`, \`approve\`, \`reject\` : Live voting cards, auto discussion threads & staff review notifications.\n` +
                      `• \`/autoresponder add\`, \`remove\`, \`list\`, \`clear\` : Custom keyword auto-replies with variables (\`{user}\`, \`{server}\`, \`{count}\`).`
                    : `• \`/level rank\`, \`leaderboard\`, \`reward\`, \`channel\`, \`toggle\`, \`reset\` : Cartes de rang XP stylisées, Top 10 et rôles récompenses automatiques.\n` +
                      `• \`/starboard setup\`, \`status\`, \`disable\` : Hall of Fame automatique des meilleurs messages ⭐.\n` +
                      `• \`/suggest setup\`, \`send\`, \`approve\`, \`reject\` : Cartes de vote en direct, fil de discussion auto et décisions staff notifiées en MP.\n` +
                      `• \`/autoresponder add\`, \`remove\`, \`list\`, \`clear\` : Réponses automatiques personnalisées avec variables (\`{user}\`, \`{server}\`, \`{count}\`).`
            );
    } else if (category === 'events_tools') {
        embed
            .setTitle(isEn ? "🎉 Module : Giveaways, Polls, Birthdays, Fun, Reminders & Tools" : "🎉 Module : Giveaways, Sondages, Anniversaires, Fun & Outils")
            .setDescription(
                isEn
                    ? `• \`/giveaway start\`, \`end\`, \`reroll\`, \`list\` : Persistent giveaways with live countdown & required role.\n` +
                      `• \`/poll create\`, \`end\` : Live interactive polls with real-time percentage bars.\n` +
                      `• \`/birthday set\`, \`remove\`, \`upcoming\`, \`channel\` : Automatic annual birthday celebrations.\n` +
                      `• \`/fun 8ball\`, \`coinflip\`, \`roll\`, \`rps\`, \`rate\` : Community mini-games.\n` +
                      `• \`/rolepanel create\`, \`/remind\`, \`/afk\`, \`/announce\`, \`/serverinfo\`, \`/utility\`.`
                    : `• \`/giveaway start\`, \`end\`, \`reroll\`, \`list\` : Concours persistants avec tirage auto et rôle requis.\n` +
                      `• \`/poll create\`, \`end\` : Sondages en direct avec barres de pourcentage.\n` +
                      `• \`/birthday set\`, \`remove\`, \`upcoming\`, \`channel\` : Célébrations automatiques des anniversaires du serveur.\n` +
                      `• \`/fun 8ball\`, \`coinflip\`, \`roll\`, \`rps\`, \`rate\` : Mini-jeux communautaires.\n` +
                      `• \`/rolepanel create\`, \`/remind\`, \`/afk\`, \`/announce\`, \`/serverinfo\`, \`/utility\`.`
            );
    } else if (category === 'security_mod') {
        embed
            .setTitle(isEn ? "🛡️ Module : Security, Auto-Mod, Moderation, Tickets & Config" : "🛡️ Module : Sécurité, Auto-Mod, Modération, Tickets & Config")
            .setDescription(
                isEn
                    ? `• \`/security audit\`, \`shield\`, \`status\` : 8-pillar 100-pt Audit Score & 1-click Full Shield.\n` +
                      `• \`/automod badword\`, \`bypass-channel\`, \`bypass-role\`, \`min-age\`, \`status\`.\n` +
                      `• \`/honeypot auto-setup\`, \`set\`, \`status\`, \`disable\` : Instant anti-selfbot trap.\n` +
                      `• \`/moderation\` (16 tools) : \`ban\`, \`unban\`, \`kick\`, \`mute\`, \`unmute\`, \`warn\`, \`warns\`, \`clearwarns\`, \`purge\`, \`lock\`, \`unlock-channel\`, \`lockdown\`, \`unlock\`, \`slowmode\`, \`renew\`, \`whois\`.\n` +
                      `• \`/setting\`, \`/language\`, \`/ticket\` (\`auto-setup\`, \`custom\`, \`category-add\`, \`panel\`, \`stats\`), \`/addrole\`, \`/removerole\`, \`/autoroles\`.`
                    : `• \`/security audit\`, \`shield\`, \`status\` : Audit 8 piliers (/100) et Full Shield 100% en 1 clic.\n` +
                      `• \`/automod badword\`, \`bypass-channel\`, \`bypass-role\`, \`min-age\`, \`status\`.\n` +
                      `• \`/honeypot auto-setup\`, \`set\`, \`status\`, \`disable\` : Salon piège anti-selfbots.\n` +
                      `• \`/moderation\` (16 outils) : \`ban\`, \`unban\`, \`kick\`, \`mute\`, \`unmute\`, \`warn\`, \`warns\`, \`clearwarns\`, \`purge\`, \`lock\`, \`unlock-channel\`, \`lockdown\`, \`unlock\`, \`slowmode\`, \`renew\`, \`whois\`.\n` +
                      `• \`/setting\`, \`/language\`, \`/ticket\` (\`auto-setup\`, \`custom\`, \`category-add\`, \`panel\`, \`stats\`), \`/addrole\`, \`/removerole\`, \`/autoroles\`.`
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
                .setLabel(isEn ? 'Overview & All Commands (33)' : 'Vue d\'Ensemble & Toutes les Commandes (33)')
                .setValue('all')
                .setDescription(isEn ? 'Full summary of ShieldGuard v6.0 MAX' : 'Résumé complet de ShieldGuard v6.0 MAX')
                .setEmoji('📌')
                .setDefault(currentCategory === 'all'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Backups, Guard & Quarantine' : 'Backups, Protection & Quarantaine')
                .setValue('protect_backup')
                .setDescription(isEn ? 'Snapshots, rollback guard & role-saving quarantine' : 'Sauvegardes, protection rollback & quarantaine')
                .setEmoji('💾')
                .setDefault(currentCategory === 'protect_backup'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Voice, Logs, Invites & Stats' : 'Vocaux, Logs, Invitations & Stats')
                .setValue('voice_logs')
                .setDescription(isEn ? 'TempVoice, 6-category logs, invite tracker & counters' : 'Vocaux privés, 6 logs, suivi invitations & compteurs')
                .setEmoji('🔊')
                .setDefault(currentCategory === 'voice_logs'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Levels, Starboard, Suggestions & Auto-Reply' : 'Niveaux, Starboard, Suggestions & Auto-Réponses')
                .setValue('levels_community')
                .setDescription(isEn ? 'XP cards, rewards, Hall of Fame, votes & triggers' : 'Cartes XP, récompenses, Starboard, votes & mots-clés')
                .setEmoji('🏆')
                .setDefault(currentCategory === 'levels_community'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Giveaways, Polls, Birthdays, Fun & Tools' : 'Giveaways, Sondages, Anniversaires, Fun & Outils')
                .setValue('events_tools')
                .setDescription(isEn ? 'Events, birthdays, mini-games, reminders & AFK' : 'Concours, anniversaires, mini-jeux, rappels & AFK')
                .setEmoji('🎉')
                .setDefault(currentCategory === 'events_tools'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Security, Auto-Mod, Moderation & Config' : 'Sécurité, Auto-Mod, Modération & Config')
                .setValue('security_mod')
                .setDescription(isEn ? 'Audit /100, badwords, 16 mod tools, tickets & /setting' : 'Audit /100, mots interdits, 16 outils mod, tickets & /setting')
                .setEmoji('🛡️')
                .setDefault(currentCategory === 'security_mod')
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
