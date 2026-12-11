const { Events } = require('discord.js');
const antiraid = require('../modules/antiraid');
const antiAlt = require('../modules/antiAlt');

module.exports = {
    name: Events.GuildBanAdd,

    async execute(ban, client) {
        try {
            antiAlt.recordBan(ban.guild.id, ban.user, ban.reason || '');
            await antiraid.handleGuildBanAdd(ban, client);
        } catch (err) {
            console.error("❌ Erreur event GuildBanAdd:", err.message);
        }
    }
};
