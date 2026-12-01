const { Events } = require('discord.js');
const antiraid = require('../modules/antiraid');
const levelManager = require('../modules/levelManager');
const afkCmd = require('../commands/afk');

module.exports = {
    name: Events.MessageCreate,

    async execute(message, client) {
        try {
            // 1. Sécurité & Auto-Mod en priorité (anti-token, honeypot, badwords, anti-pub, anti-spam)
            await antiraid.handleMessageSecurity(message, client);

            // 2. AFK & XP uniquement si message humain dans un serveur
            if (!message.guild || message.author?.bot) return;
            await afkCmd.handleAfkMessage(message, client);
            await levelManager.handleMessageXp(message, client);
        } catch (err) {
            console.error("❌ Erreur messageCreate:", err.message);
        }
    }
};
