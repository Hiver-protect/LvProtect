const { Events } = require('discord.js');
const antiraid = require('../modules/antiraid');

module.exports = {
    name: Events.ThreadCreate,

    async execute(thread, newlyCreated, client) {
        try {
            if (newlyCreated) {
                await antiraid.handleThreadCreate(thread, client);
            }
        } catch (err) {
            console.error("❌ Erreur event ThreadCreate:", err.message);
        }
    }
};
