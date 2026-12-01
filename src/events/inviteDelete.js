const { Events } = require('discord.js');
const advancedLogger = require('../modules/advancedLogger');
const inviteTracker = require('../modules/inviteTracker');

module.exports = {
    name: Events.InviteDelete,

    async execute(invite, client) {
        try {
            inviteTracker.onInviteDelete(invite);
            await advancedLogger.logInviteDelete(invite, client);
        } catch (err) {
            console.error("❌ Erreur event InviteDelete:", err.message);
        }
    }
};
