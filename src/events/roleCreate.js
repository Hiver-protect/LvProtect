const { Events } = require('discord.js');
const advancedLogger = require('../modules/advancedLogger');

module.exports = {
    name: Events.GuildRoleCreate,

    async execute(role, client) {
        try {
            await advancedLogger.logRoleCreate(role, client);
        } catch (err) {
            console.error("❌ Erreur event RoleCreate:", err.message);
        }
    }
};
