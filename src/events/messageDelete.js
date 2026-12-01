const { Events } = require('discord.js');
const antiraid = require('../modules/antiraid');
const advancedLogger = require('../modules/advancedLogger');

module.exports = {
    name: Events.MessageDelete,

    async execute(message, client) {
        try {
            await antiraid.handleMessageDelete(message, client);
            await advancedLogger.logMessageDelete(message, client);
        } catch (err) {
            console.error("❌ Erreur event MessageDelete:", err.message);
        }
    }
};
