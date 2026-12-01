const { Events } = require('discord.js');
const serverGuard = require('../modules/serverGuard');
const advancedLogger = require('../modules/advancedLogger');

module.exports = {
    name: Events.ChannelUpdate,

    async execute(oldChannel, newChannel, client) {
        try {
            await serverGuard.guardChannelUpdate(oldChannel, newChannel, client);
            await advancedLogger.logChannelUpdate(oldChannel, newChannel, client);
        } catch (err) {
            console.error("❌ Erreur event ChannelUpdate:", err.message);
        }
    }
};
