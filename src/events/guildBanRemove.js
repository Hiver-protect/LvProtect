const { Events } = require('discord.js');
const advancedLogger = require('../modules/advancedLogger');

module.exports = {
    name: Events.GuildBanRemove,

    async execute(ban, client) {
        try {
            await advancedLogger.logGuildBanRemove(ban, client);
        } catch (err) {
            console.error("❌ Erreur event GuildBanRemove:", err.message);
        }
    }
};
