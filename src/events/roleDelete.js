const { Events } = require('discord.js');
const antiraid = require('../modules/antiraid');

module.exports = {
    name: Events.GuildRoleDelete,

    async execute(role, client) {
        try {
            await antiraid.handleRoleDelete(role, client);
        } catch (err) {
            console.error("❌ Erreur event RoleDelete:", err.message);
        }
    }
};
