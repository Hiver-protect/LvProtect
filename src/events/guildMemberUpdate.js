const { Events } = require('discord.js');
const advancedLogger = require('../modules/advancedLogger');

module.exports = {
    name: Events.GuildMemberUpdate,

    async execute(oldMember, newMember, client) {
        try {
            await advancedLogger.logMemberUpdate(oldMember, newMember, client);
        } catch (err) {
            console.error("❌ Erreur event GuildMemberUpdate:", err.message);
        }
    }
};
