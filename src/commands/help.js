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
const { getConfig } = require('../modules/guildConfig');

const SUPPORT_URL = 'https://discord.gg/xzFhXQU9WR';
const WEB_URL = 'https://hiver-protect.github.io/ShieldGuard-wbsite/';
const ACCENT_COLOR = 0xED4245;

function buildHelpEmbed(category = 'all', guild, client) {
    const isEn = (getLanguage(guild?.id) === 'en');
    const cmdCount = client?.commands?.size || 52;
    const gConf = guild?.id ? (getConfig(guild.id) || {}) : {};
    const embedColor = gConf.customBotColor && /^#[0-9a-fA-F]{6}$/.test(gConf.customBotColor)
        ? parseInt(gConf.customBotColor.slice(1), 16)
        : ACCENT_COLOR;
    const embed = new EmbedBuilder()
        .setColor(embedColor)
        .setThumbnail(client.user.displayAvatarURL({ dynamic: true }))
        .setFooter({
            text: gConf.customBotFooter || (isEn ? `ShieldGuard v7.0 • ${cmdCount} Commands • 24/7 Live Sync` : `ShieldGuard v7.0 • ${cmdCount} Commandes • Synchro 24/7`),
            iconURL: client.user.displayAvatarURL()
        })
        .setTimestamp();

    if (category === 'all') {
        embed
            .setTitle(isEn ? `🛡️ ShieldGuard v7.0 • Command Center (${cmdCount})` : `🛡️ ShieldGuard v7.0 • Centre de Commandes (${cmdCount})`)
            .setDescription(
                isEn
                    ? `⚡ **All-in-One Security & AI Mod, Tickets Pro, Economy & Role Shop, 15 Master Playlists (300 Hits) + 10 Radios 24/7 & Real-Time Web Dashboard**\n\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                    `🛡️ **Security, AI Mod, Anti-Raid, Guard & Backups :**\n` +
                    `• \`/setup\`, \`/security\`, \`/antiraid\`, \`/panic\`, \`/scan\`, \`/protect\`, \`/backup\`, \`/quarantine\`, \`/automod\`, \`/honeypot\`\n\n` +
                    `👑 **Subscriptions Premium & VIP Elite :**\n` +
                    `• \`/premium status\`, \`/premium activate\`, \`/premium recap\` — AI Mod, Auto-DJ, Auto-Backups, HTML Transcripts, Global Banlist & Private API\n\n` +
                    `💰 **Economy, Custom Role Shop & Voice/Text XP :**\n` +
                    `• \`/economy\`, \`/shop\`, \`/level\` (HD PNG Rank Card, Anti-AFK Voice XP, Level Rewards)\n\n` +
                    `🎵 **Music HD 48kHz (1.0x) — 300 Hits & 10 Live Radios :**\n` +
                    `• \`/music play\`, \`/music playlist\` — 15 Master Playlists, Full Spotify & YouTube Playlist Import, Studio EQ & Auto-DJ\n\n` +
                    `🔊 **Private TempVoice, 6-Flow Logs & Tickets Pro :**\n` +
                    `• \`/ticket\`, \`/voice\`, \`/logs\`, \`/invites\`, \`/stats\`, \`/rolepanel\`, \`/autoroles\`\n\n` +
                    `⚖️ **Moderation, Community & Utilities :**\n` +
                    `• \`/moderation\`, \`/clear\`, \`/slowmode\`, \`/lock\`, \`/unlock\`, \`/nick\`, \`/announce\`, \`/giveaway\`, \`/poll\`, \`/starboard\`, \`/suggest\`, \`/autoresponder\`, \`/birthday\`, \`/fun\`, \`/afk\`, \`/remind\`, \`/serverinfo\`, \`/userinfo\`, \`/ping\`, \`/dashboard\`\n\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
                    `💡 *Pick any category below for full subcommand details or open the Web Dashboard!*`
                    : `⚡ **Sécurité 24/7 & Auto-Mod IA, Tickets Pro, Économie & Boutique, 15 Playlists Master (300 Hits) + 10 Radios Live & Dashboard Web Temps Réel**\n\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                    `🛡️ **Sécurité, IA, Anti-Raid, Protection & Backups :**\n` +
                    `• \`/setup\`, \`/security\`, \`/antiraid\`, \`/panic\`, \`/scan\`, \`/protect\`, \`/backup\`, \`/quarantine\`, \`/automod\`, \`/honeypot\`\n\n` +
                    `👑 **Abonnements Premium & VIP Elite :**\n` +
                    `• \`/premium status\`, \`/premium activate\`, \`/premium recap\` — Auto-Mod IA, Auto-DJ, Backups Auto, Transcripts HTML, Global Banlist & API Privée\n\n` +
                    `💰 **Économie, Boutique de Rôles & XP Texte/Vocal :**\n` +
                    `• \`/economy\`, \`/shop\`, \`/level\` (Carte Rang PNG HD, XP Vocal anti-AFK, Rôles Récompenses)\n\n` +
                    `🎵 **Musique HD 48kHz (1.0x) — 300 Vrais Hits & 10 Radios :**\n` +
                    `• \`/music play\`, \`/music playlist\` — 15 Playlists Master, Import Playlists Spotify/YouTube, Studio EQ & Auto-DJ\n\n` +
                    `🔊 **Vocaux Privés, Logs 6 Flux & Tickets Pro :**\n` +
                    `• \`/ticket\`, \`/voice\`, \`/logs\`, \`/invites\`, \`/stats\`, \`/rolepanel\`, \`/autoroles\`\n\n` +
                    `⚖️ **Modération, Communauté & Utilitaires :**\n` +
                    `• \`/moderation\`, \`/clear\`, \`/slowmode\`, \`/lock\`, \`/unlock\`, \`/nick\`, \`/announce\`, \`/giveaway\`, \`/poll\`, \`/starboard\`, \`/suggest\`, \`/autoresponder\`, \`/birthday\`, \`/fun\`, \`/afk\`, \`/remind\`, \`/serverinfo\`, \`/userinfo\`, \`/ping\`, \`/dashboard\`\n\n` +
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
            .setTitle(isEn ? '🎵 Module : Music HD 48kHz — 15 Master Playlists (300 Hits) & 10 Radios' : '🎵 Module : Musique HD 48kHz — 15 Playlists Master (300 Hits) & 10 Radios')
            .setDescription(
                isEn
                    ? `• \`/music play\` : Play any YouTube / Spotify track, full playlist/album (up to 50 tracks) or search (1.0x 48kHz)\n` +
                    `• \`/music playlist\` : Launch any of the 15 Master Playlists (300 real hits) or Top 10 Live 24/7 Radios\n` +
                    `• \`/music pause\`, \`resume\`, \`skip\`, \`stop\`, \`247\`, \`queue\`, \`leave\`\n` +
                    `• Interactive Discord Music Panel + Web Studio with Studio EQ, BassBoost, 8D & Auto-DJ IA!`
                    : `• \`/music play\` : Joue un titre ou importe une playlist/album complet YouTube / Spotify (jusqu'à 50 titres, 48kHz 1.0x)\n` +
                    `• \`/music playlist\` : Lance l'une des 15 Playlists Master (300 vrais hits) ou Top 10 Radios Live 24/7\n` +
                    `• \`/music pause\`, \`resume\`, \`skip\`, \`stop\`, \`247\`, \`queue\`, \`leave\`\n` +
                    `• Panneau de contrôle Discord + Studio DJ Web avec Studio EQ, BassBoost, 8D & Auto-DJ IA !`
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
