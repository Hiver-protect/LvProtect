const { Events } = require('discord.js');
const advancedLogger = require('../modules/advancedLogger');

module.exports = {
    name: Events.InviteCreate,

    async execute(invite, client) {
        try {
            await advancedLogger.logInviteCreate(invite, client);
        } catch (err) {
            console.error("❌ Erreur event InviteCreate:", err.message);
        }
    }
};
