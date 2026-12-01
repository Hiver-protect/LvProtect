const { Events } = require('discord.js');
const antiraid = require('../modules/antiraid');
const serverGuard = require('../modules/serverGuard');
const advancedLogger = require('../modules/advancedLogger');

module.exports = {
    name: Events.ChannelDelete,

    async execute(channel, client) {
        try {
            await serverGuard.guardChannelDelete(channel, client);
            await antiraid.handleChannelDelete(channel, client);
            await advancedLogger.logChannelDelete(channel, client);
        } catch (err) {
            console.error("❌ Erreur event ChannelDelete:", err.message);
        }
    }
};
