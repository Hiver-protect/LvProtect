const { Events } = require('discord.js');
const serverGuard = require('../modules/serverGuard');
const advancedLogger = require('../modules/advancedLogger');

module.exports = {
    name: Events.ChannelCreate,

    async execute(channel, client) {
        try {
            await serverGuard.guardChannelCreate(channel, client);
            await advancedLogger.logChannelCreate(channel, client);
        } catch (err) {
            console.error("❌ Erreur event ChannelCreate:", err.message);
        }
    }
};
