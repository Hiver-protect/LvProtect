const { Events } = require('discord.js');
const advancedLogger = require('../modules/advancedLogger');

module.exports = {
    name: Events.InviteDelete,

    async execute(invite, client) {
        try {
            await advancedLogger.logInviteDelete(invite, client);
        } catch (err) {
            console.error("❌ Erreur event InviteDelete:", err.message);
        }
    }
};
