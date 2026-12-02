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

const SUPPORT_URL = 'https://discord.gg/xzFhXQU9WR';
const WEB_URL = 'https://shieldguard-wbsite.onrender.com';
const ACCENT_COLOR = 0xED4245;

function buildHelpEmbed(category = 'all', guild, client) {
    const isEn = (getLanguage(guild?.id) === 'en');
    const cmdCount = client?.commands?.size || 56;
    const embed = new EmbedBuilder()
        .setColor(ACCENT_COLOR)
        .setThumbnail(client.user.displayAvatarURL({ dynamic: true }))
        .setFooter({
            text: isEn ? `ShieldGuard v6.0 MAX • ${cmdCount} Commands • 24/7 Live Sync` : `ShieldGuard v6.0 MAX • ${cmdCount} Commandes • Synchro 24/7`,
            iconURL: client.user.displayAvatarURL()
        })
        .setTimestamp();

    if (category === 'all') {
        embed
            .setTitle(isEn ? `🛡️ ShieldGuard v6.0 • Command Center (${cmdCount})` : `🛡️ ShieldGuard v6.0 • Centre de Commandes (${cmdCount})`)
            .setDescription(
                isEn
                    ? `⚡ **All-in-One Security, Tickets Pro, Economy & Role Shop, 195+ Live Radios 24/7, HD Cards & Real-Time Web Dashboard**\n\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                    `🛡️ **Security, Anti-Raid, Guard & Backups :**\n` +
                    `• \`/setup\`, \`/security\`, \`/antiraid\`, \`/panic\`, \`/scan\`, \`/protect\`, \`/backup\`, \`/quarantine\`, \`/automod\`, \`/honeypot\`\n\n` +
                    `💰 **Economy, Custom Role Shop & Voice/Text XP :**\n` +
                    `• \`/economy\` (10 tools), \`/shop\` (4 tools), \`/level\` (HD PNG Rank Card, Voice XP, AFK Voice)\n\n` +
                    `🎵 **Music & 195+ Live Radios 24/7 :**\n` +
                    `• \`/music\`, \`/join\` — Quebec, French, Country, Rap, Electro, Spotify & YouTube\n\n` +
                    `🔊 **Private TempVoice, 6-Flow Logs & Tickets Pro :**\n` +
                    `• \`/ticket\`, \`/voice\`, \`/logs\`, \`/invites\`, \`/stats\`, \`/rolepanel\`, \`/autoroles\`\n\n` +
                    `⚖️ **Moderation, Community & Utilities :**\n` +
                    `• \`/moderation\`, \`/clear\`, \`/slowmode\`, \`/lock\`, \`/unlock\`, \`/nick\`, \`/embed\`, \`/giveaway\`, \`/poll\`, \`/starboard\`, \`/suggest\`, \`/autoresponder\`, \`/birthday\`, \`/fun\`, \`/afk\`, \`/remind\`, \`/serverinfo\`, \`/userinfo\`, \`/botstats\`, \`/ping\`\n\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
                    `💡 *Pick any category below for full subcommand details or open the Web Dashboard!*`
                    : `⚡ **Sécurité 24/7, Tickets Pro, Économie & Boutique, 195+ Radios Live 24/7, Cartes HD & Dashboard Web Temps Réel**\n\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                    `🛡️ **Sécurité, Anti-Raid, Protection & Backups :**\n` +
                    `• \`/setup\`, \`/security\`, \`/antiraid\`, \`/panic\`, \`/scan\`, \`/protect\`, \`/backup\`, \`/quarantine\`, \`/automod\`, \`/honeypot\`\n\n` +
                    `💰 **Économie, Boutique de Rôles & XP Texte/Vocal :**\n` +
                    `• \`/economy\` (10 outils), \`/shop\` (4 outils), \`/level\` (Carte Rang PNG HD, XP Vocal, Salon AFK)\n\n` +
                    `🎵 **Musique & 195+ Radios Live 24/7 :**\n` +
                    `• \`/music\`, \`/join\` — Radios QC, FR, Country, Rap, Électro, Spotify & YouTube\n\n` +
                    `🔊 **Vocaux Privés, Logs 6 Flux & Tickets Pro :**\n` +
                    `• \`/ticket\`, \`/voice\`, \`/logs\`, \`/invites\`, \`/stats\`, \`/rolepanel\`, \`/autoroles\`\n\n` +
                    `⚖️ **Modération, Communauté & Utilitaires :**\n` +
                    `• \`/moderation\`, \`/clear\`, \`/slowmode\`, \`/lock\`, \`/unlock\`, \`/nick\`, \`/embed\`, \`/giveaway\`, \`/poll\`, \`/starboard\`, \`/suggest\`, \`/autoresponder\`, \`/birthday\`, \`/fun\`, \`/afk\`, \`/remind\`, \`/serverinfo\`, \`/userinfo\`, \`/botstats\`, \`/ping\`\n\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
                    `💡 *Sélectionnez un module dans le menu ci-dessous ou gérez tout depuis le Dashboard Web !*`
            );
    } else if (category === 'economy_xp') {
        embed
            .setTitle(isEn ? '💰 Module : Economy, Role Shop & Voice/Text XP' : '💰 Module : Économie, Boutique & XP Vocal/Texte')
            .setDescription(
                isEn
                    ? `• \`/economy balance\`, \`daily\`, \`work\`, \`pay\`, \`deposit\`, \`withdraw\`, \`leaderboard\`\n` +
                    `• \`/economy give\`, \`set\`, \`config\` (Admin: custom currency name, symbol & voice coins/min)\n` +
                    `• \`/shop list\`, \`buy\`, \`add\`, \`remove\` : Sell custom safe roles & items with stock control\n` +
                    `• \`/level rank\` (HD PNG Card), \`leaderboard\`, \`reward\`, \`channel\`, \`afk-voice\`, \`voice-xp\`, \`toggle\`, \`reset\``
                    : `• \`/economy balance\`, \`daily\`, \`work\`, \`pay\`, \`deposit\`, \`withdraw\`, \`leaderboard\`\n` +
                    `• \`/economy give\`, \`set\`, \`config\` (Admin : devise custom, symbole, daily & coins vocaux/min)\n` +
                    `• \`/shop list\`, \`buy\`, \`add\`, \`remove\` : Boutique personnalisée de rôles & objets (sécurisée)\n` +
                    `• \`/level rank\` (Carte PNG HD), \`leaderboard\`, \`reward\`, \`channel\`, \`afk-voice\`, \`voice-xp\`, \`toggle\`, \`reset\``
            );
    } else if (category === 'music_radio') {
        embed
            .setTitle(isEn ? '🎵 Module : Music & 195+ Live 24/7 Radios' : '🎵 Module : Musique & 195+ Radios Live 24/7')
            .setDescription(
                isEn
                    ? `• \`/join\` : Join your voice channel in persistent 24/7 mode\n` +
                    `• \`/music play\` : Play any YouTube / Spotify URL or search query\n` +
                    `• \`/music radio\` : Stream 195+ live stations (Quebec, France, Country, Rap, Electro, Pop)\n` +
                    `• \`/music pause\`, \`resume\`, \`skip\`, \`stop\`, \`volume\`, \`247\`, \`queue\`, \`leave\`\n` +
                    `• Interactive Discord Music Control Panel + Web DJ Studio with spinning vinyl!`
                    : `• \`/join\` : Connecte le bot dans votre salon vocal en mode 24/7 persistant\n` +
                    `• \`/music play\` : Joue n'importe quel lien YouTube / Spotify ou recherche\n` +
                    `• \`/music radio\` : Diffuse 195+ radios live (Québec, France, Country, Rap, Électro, Pop)\n` +
                    `• \`/music pause\`, \`resume\`, \`skip\`, \`stop\`, \`volume\`, \`247\`, \`queue\`, \`leave\`\n` +
                    `• Panneau de contrôle interactif sur Discord + Studio DJ Web temps réel !`
            );
    } else if (category === 'protect_backup') {
        embed
            .setTitle(isEn ? '💾 Module : Backups, Server Guard & Quarantine' : '💾 Module : Sauvegardes, Protection & Quarantaine')
            .setDescription(
                isEn
                    ? `• \`/setup\` : 1-click all-in-one server setup wizard\n` +
                    `• \`/backup create\`, \`list\`, \`info\`, \`load\`, \`delete\` : Full server snapshots & instant restore\n` +
                    `• \`/protect server\`, \`channel\`, \`category\`, \`whitelist\`, \`status\` : Auto-restore deleted channels/roles & rollback\n` +
                    `• \`/quarantine setup\`, \`add\`, \`release\`, \`list\` : Isolate suspicious members & restore roles on release`
                    : `• \`/setup\` : Configuration rapide tout-en-un en 1 clic\n` +
                    `• \`/backup create\`, \`list\`, \`info\`, \`load\`, \`delete\` : Sauvegardes complètes & restauration rapide\n` +
                    `• \`/protect server\`, \`channel\`, \`category\`, \`whitelist\`, \`status\` : Auto-restauration des salons/rôles supprimés et rollback\n` +
                    `• \`/quarantine setup\`, \`add\`, \`release\`, \`list\` : Isole un membre suspect et restaure ses rôles à la libération`
            );
    } else if (category === 'voice_logs') {
        embed
            .setTitle(isEn ? '🔊 Module : Private Voice, Logs, Invites & Stats' : '🔊 Module : Vocaux Privés, Logs, Invitations & Stats')
            .setDescription(
                isEn
                    ? `• \`/voice setup\`, \`set\`, \`panel\`, \`status\`, \`disable\` : Join-to-Create private voice rooms with 10 buttons\n` +
                    `• \`/logs auto-setup\`, \`set\`, \`toggle\`, \`status\` : 6 dedicated log streams (Messages, Members, Voice, Mod, Server, Security)\n` +
                    `• \`/invites check\`, \`leaderboard\`, \`reset\` : Real-time invite tracking with anti-alt detection\n` +
                    `• \`/stats setup\`, \`refresh\`, \`disable\` : Auto-updating voice counters`
                    : `• \`/voice setup\`, \`set\`, \`panel\`, \`status\`, \`disable\` : Vocaux privés auto avec panneau permanent 10 boutons\n` +
                    `• \`/logs auto-setup\`, \`set\`, \`toggle\`, \`status\` : 6 salons de logs dédiés (Messages, Membres, Vocal, Mod, Serveur, Sécurité)\n` +
                    `• \`/invites check\`, \`leaderboard\`, \`reset\` : Suivi des invitations en direct anti-alts & Top 10\n` +
                    `• \`/stats setup\`, \`refresh\`, \`disable\` : Compteurs automatiques en haut du serveur`
            );
    } else if (category === 'events_tools') {
        embed
            .setTitle(isEn ? '🎉 Module : Community, Giveaways, Embeds & Utilities' : '🎉 Module : Communauté, Giveaways, Embeds & Utilitaires')
            .setDescription(
                isEn
                    ? `• \`/giveaway start\`, \`end\`, \`reroll\`, \`list\` & \`/poll create\`, \`end\`\n` +
                    `• \`/starboard\`, \`/suggest\`, \`/autoresponder\`, \`/birthday\`, \`/fun\`, \`/afk\`, \`/remind\`\n` +
                    `• \`/embed\`, \`/announce\`, \`/say\`, \`/rolepanel\`, \`/avatar\`, \`/banner\`, \`/serverinfo\`, \`/userinfo\`, \`/roleinfo\`, \`/channelinfo\`, \`/botstats\`, \`/ping\``
                    : `• \`/giveaway start\`, \`end\`, \`reroll\`, \`list\` & \`/poll create\`, \`end\`\n` +
                    `• \`/starboard\`, \`/suggest\`, \`/autoresponder\`, \`/birthday\`, \`/fun\`, \`/afk\`, \`/remind\`\n` +
                    `• \`/embed\`, \`/announce\`, \`/say\`, \`/rolepanel\`, \`/avatar\`, \`/banner\`, \`/serverinfo\`, \`/userinfo\`, \`/roleinfo\`, \`/channelinfo\`, \`/botstats\`, \`/ping\``
            );
    } else if (category === 'security_mod') {
        embed
            .setTitle(isEn ? '🛡️ Module : Security, Auto-Mod, Moderation & Tickets' : '🛡️ Module : Sécurité, Auto-Mod, Modération & Tickets')
            .setDescription(
                isEn
                    ? `• \`/security audit\`, \`shield\`, \`status\`, \`/antiraid\`, \`/panic\`, \`/scan\`, \`/honeypot\`, \`/automod\`\n` +
                    `• \`/moderation\` (16 tools) + quick \`/clear\`, \`/slowmode\`, \`/lock\`, \`/unlock\`, \`/nick\`\n` +
                    `• \`/ticket\` (\`auto-setup\`, \`custom\`, \`category-add\`, \`panel\`, \`stats\`), \`/setting\`, \`/dashboard\`, \`/language\`, \`/addrole\`, \`/removerole\`, \`/autoroles\``
                    : `• \`/security audit\`, \`shield\`, \`status\`, \`/antiraid\`, \`/panic\`, \`/scan\`, \`/honeypot\`, \`/automod\`\n` +
                    `• \`/moderation\` (16 outils) + raccourcis \`/clear\`, \`/slowmode\`, \`/lock\`, \`/unlock\`, \`/nick\`\n` +
                    `• \`/ticket\` (\`auto-setup\`, \`custom\`, \`category-add\`, \`panel\`, \`stats\`), \`/setting\`, \`/dashboard\`, \`/language\`, \`/addrole\`, \`/removerole\`, \`/autoroles\``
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
                .setLabel(isEn ? 'Overview & All Commands (56)' : 'Vue d\'Ensemble & Toutes les Commandes (56)')
                .setValue('all')
                .setDescription(isEn ? 'Full summary of ShieldGuard v6.0 MAX' : 'Résumé complet de ShieldGuard v6.0 MAX')
                .setEmoji('📌')
                .setDefault(currentCategory === 'all'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Economy, Role Shop & Voice XP' : 'Économie, Boutique & XP Vocal')
                .setValue('economy_xp')
                .setDescription(isEn ? 'Currency, custom role shop, PNG rank card & AFK voice' : 'Monnaie, boutique rôles, carte rang PNG & vocal AFK')
                .setEmoji('💰')
                .setDefault(currentCategory === 'economy_xp'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Music & 195+ Live 24/7 Radios' : 'Musique & 195+ Radios Live 24/7')
                .setValue('music_radio')
                .setDescription(isEn ? 'QC/FR/Country/Rap radios, Spotify & YouTube 24/7' : 'Radios QC/FR/Country/Rap, Spotify & YouTube 24/7')
                .setEmoji('🎵')
                .setDefault(currentCategory === 'music_radio'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Security, Anti-Raid, Mod & Tickets' : 'Sécurité, Anti-Raid, Mod & Tickets')
                .setValue('security_mod')
                .setDescription(isEn ? 'Audit /100, /panic, /scan, 16 mod tools & Tickets Pro' : 'Audit /100, /panic, /scan, 16 outils mod & Tickets Pro')
                .setEmoji('🛡️')
                .setDefault(currentCategory === 'security_mod'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Setup, Backups, Guard & Quarantine' : 'Setup, Backups, Guard & Quarantaine')
                .setValue('protect_backup')
                .setDescription(isEn ? '1-click /setup, snapshots, rollback & quarantine' : '/setup 1-clic, sauvegardes, rollback & quarantaine')
                .setEmoji('💾')
                .setDefault(currentCategory === 'protect_backup'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'TempVoice, 6-Flow Logs & Invites' : 'Vocaux Privés, Logs 6 Flux & Invites')
                .setValue('voice_logs')
                .setDescription(isEn ? 'Private voice rooms, 6 logs, invite tracker & counters' : 'Vocaux privés, 6 logs, suivi invitations & compteurs')
                .setEmoji('🔊')
                .setDefault(currentCategory === 'voice_logs'),
            new StringSelectMenuOptionBuilder()
                .setLabel(isEn ? 'Community, Giveaways, Embeds & Tools' : 'Communauté, Giveaways, Embeds & Outils')
                .setDescription(isEn ? 'Giveaways, polls, starboard, embeds & utilities' : 'Giveaways, sondages, starboard, embeds & utilitaires')
                .setValue('events_tools')
                .setEmoji('🎉')
                .setDefault(currentCategory === 'events_tools')
        ]);

    const selectRow = new ActionRowBuilder().addComponents(select);

    const buttonRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setLabel(isEn ? 'Web Dashboard' : 'Panel Web Temps Réel')
            .setEmoji('🌐')
            .setStyle(ButtonStyle.Link)
            .setURL(guild?.id ? `${WEB_URL}/#dashboard/${guild.id}` : WEB_URL),
        new ButtonBuilder()
            .setLabel(isEn ? 'Support Server' : 'Serveur Support')
            .setEmoji('💬')
            .setStyle(ButtonStyle.Link)
            .setURL(SUPPORT_URL)
    );

    return [selectRow, buttonRow];
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('help')
        .setDescription('Guide interactif complet des 56 commandes ShieldGuard')
        .setDescriptionLocalizations({
            'en-US': 'Interactive guide and complete documentation for all 56 ShieldGuard commands',
            'en-GB': 'Interactive guide and complete documentation for all 56 ShieldGuard commands'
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
