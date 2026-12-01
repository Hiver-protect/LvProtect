const { Events } = require('discord.js');
const advancedLogger = require('../modules/advancedLogger');

module.exports = {
    name: Events.MessageBulkDelete,

    async execute(messages, channel, client) {
        try {
            await advancedLogger.logMessageBulkDelete(messages, channel, client);
        } catch (err) {
            console.error("❌ Erreur event MessageBulkDelete:", err.message);
        }
    }
};
