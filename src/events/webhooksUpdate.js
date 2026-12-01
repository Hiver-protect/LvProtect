const { Events } = require('discord.js');
const serverGuard = require('../modules/serverGuard');

module.exports = {
    name: Events.WebhooksUpdate,

    async execute(channel, client) {
        try {
            await serverGuard.guardWebhooksUpdate(channel, client);
        } catch (err) {
            console.error("❌ Erreur event WebhooksUpdate:", err.message);
        }
    }
};
