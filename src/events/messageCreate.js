const { Events } = require('discord.js');
const antiraid = require('../modules/antiraid');
const levelManager = require('../modules/levelManager');
const economyManager = require('../modules/economyManager');
const autoResponder = require('../modules/autoResponder');
const afkCmd = require('../commands/afk');

module.exports = {
    name: Events.MessageCreate,

    async execute(message, client) {
        try {
            // 1. Sécurité & Auto-Mod en priorité (anti-token, honeypot, badwords, anti-pub, anti-spam)
            const blocked = await antiraid.handleMessageSecurity(message, client);
            if (blocked) return;

            // 2. AFK, XP, Économie & Réponses Automatiques uniquement si message humain dans un serveur
            if (!message.guild || message.author?.bot) return;
            await afkCmd.handleAfkMessage(message, client);
            await levelManager.handleMessageXp(message, client);
            economyManager.handleMessageCoins(message);
            await autoResponder.handleMessage(message);
        } catch (err) {
            console.error("❌ Erreur messageCreate:", err.message);
        }
    }
};
