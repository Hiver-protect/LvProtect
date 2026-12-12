const { Events } = require('discord.js');
const tempVoice = require('../modules/tempVoice');
const advancedLogger = require('../modules/advancedLogger');
const antiraid = require('../modules/antiraid');

module.exports = {
    name: Events.VoiceStateUpdate,

    async execute(oldState, newState, client) {
        try {
            await antiraid.handleVoiceHopRaid(oldState, newState, client);
            await tempVoice.handleVoiceStateUpdate(oldState, newState, client);
            await advancedLogger.logVoiceState(oldState, newState, client);
        } catch (err) {
            console.error("❌ Erreur event VoiceStateUpdate:", err.message);
        }
    }
};
