const { Events } = require('discord.js');
const antiraid = require('../modules/antiraid');

module.exports = {
    name: Events.MessageDelete,

    async execute(message, client) {
        try {
            await antiraid.handleMessageDelete(message, client);
        } catch (err) {
            console.error("❌ Erreur event MessageDelete:", err.message);
        }
    }
};
