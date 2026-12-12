const { Events, ActivityType } = require('discord.js');

module.exports = {
    name: Events.ClientReady,
    once: true,

    async execute(client) {
        // Charge la bannière officielle du bot dans le cache Discord.js pour le Dashboard Web
        client.user?.fetch?.(true).catch(() => {});

        // Présence Discord Custom Status ultra-pro dynamique (cycle 30s — sans "Joue en partie classée à")
        let presenceIdx = 0;
        const updatePresence = () => {
            const membersCount = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);
            const guildsCount = client.guilds.cache.size;
            const cmdCount = client.commands?.size || 55;
            const statuses = [
                `🛡️ Protège ${guildsCount} serveur${guildsCount > 1 ? 's' : ''} • ${membersCount.toLocaleString('fr-FR')} membres`,
                `⚡ Anti-Raid, Anti-Nuke & Anti-Alt Pro v10.0`,
                `🎵 Musique HD 48kHz & 10 Radios Live 24/7 • /play`,
                `🎫 Tickets V2, Logs 6 Flux & ${cmdCount} cmd • /help`,
                `🌐 Dashboard Live • shield-guard-wbsite.vercel.app`
            ];
            const stateText = statuses[presenceIdx % statuses.length];
            client.user.setPresence({
                activities: [{ name: stateText, state: stateText, type: ActivityType.Custom }],
                status: 'online'
            });
            presenceIdx++;
        };
        updatePresence();
        const presenceTimer = setInterval(updatePresence, 30000);
        if (client._intervals) client._intervals.add(presenceTimer);
        if (typeof presenceTimer.unref === 'function') presenceTimer.unref();

        // Mise à jour automatique de la Bio / Description officielle de l'Application Discord
        try {
            const bioText =
                `🛡️ **ShieldGuard v10.0** — Protection & All-in-One Pro\n\n` +
                `• 🔒 Anti-Raid, Anti-Nuke, Anti-Alt & Honeypot 24/7\n` +
                `• 🎫 Tickets V2, Logs 6 Flux & InviteLogger Pro\n` +
                `• 🎵 Musique HD 48kHz, 15 Playlists & 10 Radios\n` +
                `• 💎 Cartes Bienvenue/Rang PNG & Dashboard Live\n\n` +
                `⚡ /setup • /help • 🌐 https://shield-guard-wbsite.vercel.app`;
            if (client.application && typeof client.application.edit === 'function') {
                await client.application.fetch().catch(() => {});
                if (client.application.description !== bioText) {
                    await client.application.edit({ description: bioText }).catch(() => {});
                }
            }
        } catch {}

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
│  📊 Salons de veille     : Infos (536), Changelog (538) & Statut (539)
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

            // Synchronisation automatique du rôle officiel "🛡️ Staff ShieldGuard" sur tous les serveurs
            const staffSyncTimer = setTimeout(() => {
                require('../modules/officialStaffBadge').syncAllGuildsOfficialStaff(client).catch((err) => {
                    console.error(`⚠️ Erreur sync Staff ShieldGuard: ${err.message}`);
                });
            }, 8000);
            if (typeof staffSyncTimer.unref === 'function') staffSyncTimer.unref();
        } catch (e) {
            console.error(`⚠️ Erreur initialisation watchers v6.0: ${e.message}`);
        }
    }
};
