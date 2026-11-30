const { Events } = require('discord.js');
const antiraid = require('../modules/antiraid');

module.exports = {
    name: Events.MessageUpdate,

    async execute(oldMessage, newMessage, client) {
        try {
            await antiraid.handleMessageUpdate(oldMessage, newMessage, client);
        } catch (err) {
            console.error("❌ Erreur event MessageUpdate:", err.message);
        }
    }
};
