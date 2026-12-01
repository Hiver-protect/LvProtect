const { Events } = require('discord.js');
const antiraid = require('../modules/antiraid');
const serverGuard = require('../modules/serverGuard');
const advancedLogger = require('../modules/advancedLogger');

module.exports = {
    name: Events.GuildRoleDelete,

    async execute(role, client) {
        try {
            await serverGuard.guardRoleDelete(role, client);
            await antiraid.handleRoleDelete(role, client);
            await advancedLogger.logRoleDelete(role, client);
        } catch (err) {
            console.error("❌ Erreur event RoleDelete:", err.message);
        }
    }
};
