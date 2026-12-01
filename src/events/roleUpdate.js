const { Events } = require('discord.js');
const serverGuard = require('../modules/serverGuard');
const advancedLogger = require('../modules/advancedLogger');

module.exports = {
    name: Events.GuildRoleUpdate,

    async execute(oldRole, newRole, client) {
        try {
            await serverGuard.guardRoleUpdate(oldRole, newRole, client);
            await advancedLogger.logRoleUpdate(oldRole, newRole, client);
        } catch (err) {
            console.error("❌ Erreur event RoleUpdate:", err.message);
        }
    }
};
