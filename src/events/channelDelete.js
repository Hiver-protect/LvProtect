const { Events } = require('discord.js');
const antiraid = require('../modules/antiraid');

module.exports = {
    name: Events.ChannelDelete,

    async execute(channel, client) {
        try {
            await antiraid.handleChannelDelete(channel, client);
        } catch (err) {
            console.error("❌ Erreur event ChannelDelete:", err.message);
        }
    }
};
