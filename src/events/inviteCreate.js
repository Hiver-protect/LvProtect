const { Events } = require('discord.js');
const advancedLogger = require('../modules/advancedLogger');
const inviteTracker = require('../modules/inviteTracker');

module.exports = {
    name: Events.InviteCreate,

    async execute(invite, client) {
        try {
            inviteTracker.onInviteCreate(invite);
            await advancedLogger.logInviteCreate(invite, client);
        } catch (err) {
            console.error("❌ Erreur event InviteCreate:", err.message);
        }
    }
};
