const { Events } = require('discord.js');
const antiraid = require('../modules/antiraid');

module.exports = {
    name: Events.GuildBanAdd,

    async execute(ban, client) {
        try {
            await antiraid.handleGuildBanAdd(ban, client);
        } catch (err) {
            console.error("❌ Erreur event GuildBanAdd:", err.message);
        }
    }
};
