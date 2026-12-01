const { Events } = require('discord.js');
const serverGuard = require('../modules/serverGuard');
const advancedLogger = require('../modules/advancedLogger');

module.exports = {
    name: Events.GuildUpdate,

    async execute(oldGuild, newGuild, client) {
        try {
            await serverGuard.guardGuildUpdate(oldGuild, newGuild, client);
            await advancedLogger.logGuildUpdate(oldGuild, newGuild, client);
        } catch (err) {
            console.error("❌ Erreur event GuildUpdate:", err.message);
        }
    }
};
