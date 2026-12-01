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
    const cmdCount = client?.commands?.size || 28;
    const embed = new EmbedBuilder()
        .setColor(ACCENT_COLOR)
        .setThumbnail(client.user.displayAvatarURL({ dynamic: true }))
        .setFooter({
            text: isEn ? "ShieldGuard v5.0 Ultimate • 24/7 Protection & Community" : "ShieldGuard v5.0 Ultimate • Protection & Communauté 24/7",
            iconURL: client.user.displayAvatarURL()
        })
        .setTimestamp();

    if (category === 'all') {
        embed
            .setTitle(isEn ? "🛡️ ShieldGuard v5.0 • Command & Documentation Center" : "🛡️ ShieldGuard v5.0 • Centre de Commandes & Aide")
            .setDescription(
                isEn
                    ? `⚡ **All-in-One Proactive Security, Backups, TempVoice, Advanced Logs, Levels, Starboard & Community Suite**\n` +
                      `*ShieldGuard powers your server with **${cmdCount} slash commands** and 24/7 real-time engines.*\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                      `🛡️ **Security, Guard, Auto-Mod & Backup :**\n` +
                      `• </protect:0>, </backup:0>, </automod:0>, </security:0>, </honeypot:0>\n\n` +
                      `🔊 **Private Voice, Logs & Live Stats :**\n` +
                      `• </voice:0>, </logs:0>, </stats:0>, </serverinfo:0>\n\n` +
                      `🏆 **XP Levels, Starboard & Suggestions :**\n` +
                      `• </level:0>, </starboard:0>, </suggest:0>\n\n` +
                      `🎉 **Engagement & Daily Utilities :**\n` +
                      `• </giveaway:0>, </poll:0>, </rolepanel:0>, </announce:0>, </remind:0>, </afk:0>, </utility:0>\n\n` +
                      `⚙️ **Config, Moderation, Tickets & Roles :**\n` +
                      `• </setting:0>, </language:0>, </moderation:0> (16 tools), </ticket:0>, </addrole:0>, </removerole:0>, </autoroles:0>, </changelog:0>, </help:0>\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
                      `💡 *Select any category in the dropdown menu below for detailed commands.*`
                    : `⚡ **Sécurité 24/7, Protection Serveur, Backups, Vocaux Privés, Logs, Niveaux XP, Starboard & Communauté**\n` +
                      `*ShieldGuard équipe votre serveur avec **${cmdCount} commandes slash** et des moteurs temps réel.*\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                      `🛡️ **Sécurité, Protection, Auto-Mod & Sauvegardes :**\n` +
                      `• </protect:0>, </backup:0>, </automod:0>, </security:0>, </honeypot:0>\n\n` +
                      `🔊 **Vocaux Privés, Logs Avancés & Statistiques :**\n` +
                      `• </voice:0>, </logs:0>, </stats:0>, </serverinfo:0>\n\n` +
                      `🏆 **Niveaux XP, Starboard & Suggestions :**\n` +
                      `• </level:0>, </starboard:0>, </suggest:0>\n\n` +
                      `🎉 **Animation & Utilitaires Quotidiens :**\n` +
                      `• </giveaway:0>, </poll:0>, </rolepanel:0>, </announce:0>, </remind:0>, </afk:0>, </utility:0>\n\n` +
                      `⚙️ **Configuration, Modération, Tickets & Rôles :**\n` +
                      `• </setting:0>, </language:0>, </moderation:0> (16 outils), </ticket:0>, </addrole:0>, </removerole:0>, </autoroles:0>, </changelog:0>, </help:0>\n\n` +
                      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
                      `💡 *Choisissez une catégorie dans le menu déroulant ci-dessous pour voir les détails.*`
            );
    } else if (category === 'protect_backup') {
        embed
            .setTitle(isEn ? "💾 Module : Backups (/backup) & Server Guard (/protect)" : "💾 Module : Sauvegardes (/backup) & Protection (/protect)")
            .setDescription(
                isEn
                    ? `• \`/backup create\`, \`list\`, \`info\`, \`load\`, \`delete\` : Full server snapshots with native autocomplete & DM restore summary.\n` +
                      `• \`/protect server\`, \`channel\`, \`category\`, \`whitelist\`, \`status\` : Auto-restore deleted channels/roles & rollback unauthorized edits + permissions.`
                    : `• \`/backup create\`, \`list\`, \`info\`, \`load\`, \`delete\` : Sauvegardes complètes avec autocomplétion et rapport MP.\n` +
                      `• \`/protect server\`, \`channel\`, \`category\`, \`whitelist\`, \`status\` : Auto-restauration des salons/rôles supprimés et rollback des modifications + permissions.`
            );
    } else if (category === 'voice_logs') {
        embed
            .setTitle(isEn ? "🔊 Module : Private Voice (/voice), Logs (/logs) & Stats (/stats)" : "🔊 Module : Vocaux Privés (/voice), Logs (/logs) & Stats (/stats)")
            .setDescription(
                isEn
                    ? `• \`/voice setup\`, \`status\`, \`disable\` : Join-to-Create private voice rooms with 10 interactive buttons (Lock, Hide, Rename, Limit, Permit, Kick, Transfer, Claim).\n` +
                      `• \`/logs auto-setup\`, \`set\`, \`toggle\`, \`status\` : 6 dedicated log channels (Messages, Members, Voice, Moderation, Server, Security).\n` +
                      `• \`/stats setup\`, \`refresh\`, \`disable\` : Auto-updating voice counters (Members, Humans, Boosts).`
                    : `• \`/voice setup\`, \`status\`, \`disable\` : Vocaux privés automatiques avec 10 boutons interactifs (Verrouiller, Cacher, Renommer, Limite, Autoriser, Expulser, Transférer, Claim).\n` +
                      `• \`/logs auto-setup\`, \`set\`, \`toggle\`, \`status\` : 6 salons de logs dédiés (Messages, Membres, Vocal, Modération, Serveur, Sécurité).\n` +
                      `• \`/stats setup\`, \`refresh\`, \`disable\` : Compteurs automatiques en haut du serveur (Membres, Humains, Boosts).`
            );
    } else if (category === 'levels_community') {
        embed
            .setTitle(isEn ? "🏆 Module : Levels (/level), Starboard (/starboard) & Suggestions (/suggest)" : "🏆 Module : Niveaux (/level), Starboard (/starboard) & Suggestions (/suggest)")
            .setDescription(
                isEn
                    ? `• \`/level rank\`, \`leaderboard\`, \`reward\`, \`channel\`, \`toggle\`, \`reset\` : Styled XP rank cards, Top 10 leaderboard & automatic role rewards.\n` +
                      `• \`/starboard setup\`, \`status\`, \`disable\` : Automatic ⭐ Hall of Fame showcasing top community messages.\n` +
                      `• \`/suggest setup\`, \`send\`, \`approve\`, \`reject\` : Live voting cards, auto discussion threads & staff review notifications.`
                    : `• \`/level rank\`, \`leaderboard\`, \`reward\`, \`channel\`, \`toggle\`, \`reset\` : Cartes de rang XP stylisées, Top 10 et rôles récompenses automatiques.\n` +
                      `• \`/starboard setup\`, \`status\`, \`disable\` : Hall of Fame automatique des meilleurs messages ⭐.\n` +
                      `• \`/suggest setup\`, \`send\`, \`approve\`, \`reject\` : Cartes de vote en direct, fil de discussion auto et décisions staff notifiées en MP.`
            );
    } else if (category === 'events_tools') {
        embed
            .setTitle(isEn ? "🎉 Module : Giveaways, Polls, Role Panels, Reminders, AFK & Tools" : "🎉 Module : Giveaways, Sondages, Rôles Boutons, Rappels, AFK & Outils")
            .setDescription(
                isEn
                    ? `• \`/giveaway start\`, \`end\`, \`reroll\`, \`list\` : Persistent giveaways with live countdown & required role.\n` +
                      `• \`/poll create\`, \`end\` : Live interactive polls with real-time percentage bars.\n` +
                      `• \`/rolepanel create\` : Persistent button self-roles (blocks staff roles).\n` +
                      `• \`/remind set\`, \`list\`, \`cancel\` : Persistent personal reminders.\n` +
                      `• \`/afk [reason]\` : Smart AFK status with mention alerts.\n` +
                      `• \`/announce\`, \`/serverinfo\`, \`/utility\` (\`ping\`, \`avatar\`, \`banner\`, \`snipe\`, \`invite\`).`
                    : `• \`/giveaway start\`, \`end\`, \`reroll\`, \`list\` : Concours persistants avec tirage auto et rôle requis.\n` +
                      `• \`/poll create\`, \`end\` : Sondages en direct avec barres de pourcentage.\n` +
                      `• \`/rolepanel create\` : Panneaux de rôles par boutons sécurisés.\n` +
                      `• \`/remind set\`, \`list\`, \`cancel\` : Rappels personnels persistants.\n` +
                      `• \`/afk [raison]\` : Statut AFK intelligent avec notification aux mentions.\n` +
                      `• \`/announce\`, \`/serverinfo\`, \`/utility\` (\`ping\`, \`avatar\`, \`banner\`, \`snipe\`, \`invite\`).`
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
                      `• \`/setting\`, \`/language\`, \`/ticket\`, \`/addrole\`, \`/removerole\`, \`/autoroles\`.`
                    : `• \`/security audit\`, \`shield\`, \`status\` : Audit 8 piliers (/100) et Full Shield 100% en 1 clic.\n` +
                      `• \`/automod badword\`, \`bypass-channel\`, \`bypass-role\`, \`min-age\`, \`status\`.\n` +
                      `• \`/honeypot auto-setup\`, \`set\`, \`status\`, \`disable\` : Salon piège anti-selfbots.\n` +
                      `• \`/moderation\` (16 outils) : \`ban\`, \`unban\`, \`kick\`, \`mute\`, \`unmute\`, \`warn\`, \`warns\`, \`clearwarns\`, \`purge\`, \`lock\`, \`unlock-channel\`, \`lockdown\`, \`unlock\`, \`slowmode\`, \`renew\`, \`whois\`.\n` +
                      `• \`/setting\`, \`/language\`, \`/ticket\`, \`/addrole\`, \`/removerole\`, \`/autoroles\`.`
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
                .setLabel(isEn ? 'Overview & All Commands (28)' : 'Vue d\'Ensemble & Toutes les Commandes (28)')
                .setValue('all')
                .setDescription(isEn ? 'Full summary of ShieldGuard v5.0 Ultimate' : 'Résumé complet de ShieldGuard v5.0 Ultimate')
                .setEmoji('📌')
                .setDefault(currentCategory === 'all'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Backups & Server Guard (/backup & /protect)' : 'Backups & Protection (/backup & /protect)')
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
                .setLabel(isEn ? 'Levels, Starboard & Suggestions (/level, /starboard, /suggest)' : 'Niveaux, Starboard & Suggestions (/level, /starboard, /suggest)')
                .setValue('levels_community')
                .setDescription(isEn ? 'XP rank cards, role rewards, Hall of Fame & votes' : 'Cartes XP, rôles récompenses, Hall of Fame & votes')
                .setEmoji('🏆')
                .setDefault(currentCategory === 'levels_community'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Giveaways, Polls, Reminders & AFK' : 'Giveaways, Sondages, Rappels & AFK')
                .setValue('events_tools')
                .setDescription(isEn ? 'Giveaways, polls, role panels, reminders, AFK & tools' : 'Concours, sondages, rôles boutons, rappels, AFK et outils')
                .setEmoji('🎉')
                .setDefault(currentCategory === 'events_tools'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Security, Auto-Mod, Moderation & Config' : 'Sécurité, Auto-Mod, Modération & Config')
                .setValue('security_mod')
                .setDescription(isEn ? 'Audit /100, badwords, 14 mod tools, tickets & /setting' : 'Audit /100, mots interdits, 14 outils mod, tickets & /setting')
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
