const { Events } = require('discord.js');
const starboardManager = require('../modules/starboardManager');

module.exports = {
    name: Events.MessageReactionAdd,

    async execute(reaction, user, client) {
        try {
            await starboardManager.handleStarReaction(reaction, user, client);
        } catch (err) {
            console.error("❌ Erreur event MessageReactionAdd:", err.message);
        }
    }
};
