const { Events } = require('discord.js');
const advancedLogger = require('../modules/advancedLogger');
const { sendNotification } = require('../modules/notificationDispatcher');

module.exports = {
    name: Events.GuildMemberUpdate,

    async execute(oldMember, newMember, client) {
        try {
            if (!oldMember.premiumSince && newMember.premiumSince) {
                sendNotification(newMember.guild, 'boost', {
                    title: `${newMember.user.username} vient de booster le serveur !`,
                    description: `Merci à <@${newMember.id}> pour son boost ! 💎\n**Total des boosts :** \`${newMember.guild.premiumSubscriptionCount || 1}\` (Niveau \`${newMember.guild.premiumTier || 0}\`)`
                }).catch(() => {});
            }
            await advancedLogger.logMemberUpdate(oldMember, newMember, client);
        } catch (err) {
            console.error("❌ Erreur event GuildMemberUpdate:", err.message);
        }
    }
};
