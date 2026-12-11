const { Events, ActivityType } = require('discord.js');

module.exports = {
    name: Events.ClientReady,
    once: true,

    async execute(client) {
        // Présence Discord rotative dynamique (cycle 60s)
        let presenceIdx = 0;
        const updatePresence = () => {
            const membersCount = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);
            const guildsCount = client.guilds.cache.size;
            const activities = [
                { name: `/help • /setup • ShieldGuard v10.0 🛡️`, type: ActivityType.Watching },
                { name: `${membersCount.toLocaleString()} membres sur ${guildsCount} serveur(s)`, type: ActivityType.Watching },
                { name: `15 Playlists Master (300 hits) & 10 Radios 🎵`, type: ActivityType.Listening },
                { name: `Économie, Boutique & XP Vocal 💰`, type: ActivityType.Competing },
                { name: `52 Commandes • Anti-Raid IA & Panel Web 🔒`, type: ActivityType.Watching }
            ];
            client.user.setPresence({
                activities: [activities[presenceIdx % activities.length]],
                status: 'online'
            });
            presenceIdx++;
        };
        updatePresence();
        const presenceTimer = setInterval(updatePresence, 60000);
        if (client._intervals) client._intervals.add(presenceTimer);
        if (typeof presenceTimer.unref === 'function') presenceTimer.unref();

        const totalMembers = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);
        const totalGuilds = client.guilds.cache.size;
        const totalCommands = client.commands.size;
        const totalEvents = client._loadedEvents ? client._loadedEvents.size : 11;

        console.log(`\x1b[36m
┌──────────────────────────────────────────────────────────────┐
│          🛡️  S H I E L D G U A R D  •  S E C U R I T Y       │
│             Système de Protection & Surveillance 24/7        │
├──────────────────────────────────────────────────────────────┤
│  🤖 Connecté en tant que : \x1b[1m${client.user.tag}\x1b[0m\x1b[36m
│  📦 Système opérationnel : ${totalCommands} commandes • ${totalEvents} événements
│  🌐 Réseau Discord       : ${totalGuilds} serveur(s) • ${totalMembers.toLocaleString()} membres (Ping: ${client.ws.ping}ms)
│  🔄 Watchdog             : Auto-Update GitHub (30s) • Mode Nuit 24/7
│  📊 Salons de veille     : Infos (536), Changelog (538), Statut (539) & GitHub (540)
└──────────────────────────────────────────────────────────────┘\x1b[0m`);

        // =========================
        // 🔄 AUTO-UPDATE EN ARRIÈRE-PLAN
        // =========================
        try {
            const { startAutoUpdate } = require('../modules/auto-update');
            startAutoUpdate(client);
        } catch (e) {
            console.error(`⚠️ Auto-update non disponible: ${e.message}`);
        }

        // =========================
        // 📢 CHANGELOG TEMPS RÉEL (FR / EN)
        // =========================
        try {
            const changelog = require('../modules/changelog');
            await changelog.checkAndSendChangelog(client);
        } catch (e) {
            console.error(`⚠️ Erreur envoi changelog: ${e.message}`);
        }

        // =========================
        // 🚀 AUTO-DEPLOY SLASH COMMANDS
        // =========================
        try {
            const deployer = require('../deploy-commands');
            await deployer.execute(client);
        } catch (e) {
            console.error(`❌ Erreur auto-déploiement : ${e.message}`);
        }

        // =========================
        // 📊 DASHBOARD DE STATUT EN TEMPS RÉEL (1577049234497216539)
        // =========================
        try {
            const statusDashboard = require('../modules/statusDashboard');
            await statusDashboard.startDashboard(client);
        } catch (e) {
            console.error(`❌ Erreur initialisation dashboard: ${e.message}`);
        }

        // =========================
        // 🐙 FLUX GITHUB FEEDS EN TEMPS RÉEL (1577049234497216540)
        // =========================
        try {
            const githubFeed = require('../modules/githubFeed');
            githubFeed.startGitHubFeed(client);
        } catch (e) {
            console.error(`❌ Erreur initialisation github-feed: ${e.message}`);
        }

        // =========================
        // ℹ️ INFOS DU BOT & INVITATION (1577049234497216536)
        // =========================
        try {
            const botInfo = require('../modules/botInfo');
            await botInfo.publishBotInfo(client);
            botInfo.startBotInfoAutoRefresh(client);
        } catch (e) {
            console.error(`❌ Erreur publication bot-info: ${e.message}`);
        }

        // =========================
        // 🔊 NETTOYAGE SALONS VOCAUX PRIVÉS VIDES
        // =========================
        try {
            const tempVoice = require('../modules/tempVoice');
            await tempVoice.cleanupEmptyTempChannels(client);
        } catch (e) {
            console.error(`⚠️ Erreur nettoyage tempVoice: ${e.message}`);
        }

        // =========================
        // 🎉 VEILLES GIVEAWAYS, SONDAGES, RAPPELS, ANNIVERSAIRES, INVITES & STATS
        // =========================
        try {
            require('../modules/giveawayManager').startGiveawayWatcher(client);
            require('../modules/pollManager').startPollWatcher(client);
            require('../modules/reminderManager').startReminderWatcher(client);
            require('../modules/serverStats').startStatsWatcher(client);
            require('../modules/birthdayManager').startBirthdayWatcher(client);
            await require('../modules/inviteTracker').initInviteTracker(client);
            require('../modules/webApi').startWebApi(client);
            require('../modules/liveStatsPublisher').startLiveStatsPublisher(client);
            require('../modules/levelManager').startVoiceXpWatcher(client);
            require('../modules/backupManager').startAutoBackupWatcher(client);
            require('../modules/socialNotifier').startSocialNotifier(client);
            require('../modules/musicManager').restore247Sessions(client).catch(() => {});
        } catch (e) {
            console.error(`⚠️ Erreur initialisation watchers v6.0: ${e.message}`);
        }
    }
};
