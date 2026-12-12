const { Events } = require('discord.js');
const antiraid = require('../modules/antiraid');
const antiAlt = require('../modules/antiAlt');
const { sendNotification } = require('../modules/notificationDispatcher');

module.exports = {
    name: Events.GuildBanAdd,

    async execute(ban, client) {
        try {
            antiAlt.recordBan(ban.guild.id, ban.user, ban.reason || '');
            sendNotification(ban.guild, 'ban', {
                title: `Membre banni : ${ban.user.tag || ban.user.username}`,
                description: `**Utilisateur :** <@${ban.user.id}> (\`${ban.user.id}\`)\n**Raison :** ${ban.reason || 'Aucune raison spécifiée'}`
            }).catch(() => {});
            await antiraid.handleGuildBanAdd(ban, client);
        } catch (err) {
            console.error("❌ Erreur event GuildBanAdd:", err.message);
        }
    }
};
