const { Events, ActivityType } = require('discord.js');

module.exports = {
    name: Events.ClientReady,
    once: true,

    async execute(client) {
        const log = (m) => console.log(`[🚀 BOT READY] ${m}`);

        // Présence Discord initiale
        client.user.setPresence({
            activities: [{ name: `/setting • Sécurité & Protection 🛡️`, type: ActivityType.Watching }],
            status: 'online'
        });

        // =========================
        // 🔄 AUTO-UPDATE EN ARRIÈRE-PLAN
        // =========================
        try {
            const { startAutoUpdate } = require('../modules/auto-update');
            startAutoUpdate(client);
        } catch (e) {
            log(`⚠️ Auto-update non disponible: ${e.message}`);
        }

        // =========================
        // 📢 CHANGELOG TEMPS RÉEL (FR / EN)
        // =========================
        try {
            const changelog = require('../modules/changelog');
            await changelog.checkAndSendChangelog(client);
        } catch (e) {
            log(`⚠️ Erreur envoi changelog: ${e.message}`);
        }

        // =========================
        // 🚀 AUTO-DEPLOY SLASH COMMANDS
        // =========================
        log("Initialisation et déploiement automatique des slash commands...");
        try {
            const deployer = require('../deploy-commands');
            await deployer.execute(client);
        } catch (e) {
            log(`❌ Erreur auto-déploiement : ${e.message}`);
        }

        // =========================
        // 📊 DASHBOARD DE STATUT EN TEMPS RÉEL (1577049234497216539)
        // =========================
        try {
            const statusDashboard = require('../modules/statusDashboard');
            await statusDashboard.startDashboard(client);
        } catch (e) {
            log(`❌ Erreur initialisation dashboard: ${e.message}`);
        }
    }
};
