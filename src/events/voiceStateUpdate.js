const { Events } = require('discord.js');
const tempVoice = require('../modules/tempVoice');
const advancedLogger = require('../modules/advancedLogger');

module.exports = {
    name: Events.VoiceStateUpdate,

    async execute(oldState, newState, client) {
        try {
            await tempVoice.handleVoiceStateUpdate(oldState, newState, client);
            await advancedLogger.logVoiceState(oldState, newState, client);
        } catch (err) {
            console.error("❌ Erreur event VoiceStateUpdate:", err.message);
        }
    }
};
