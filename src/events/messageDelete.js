const { Events, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const antiraid = require('../modules/antiraid');
const advancedLogger = require('../modules/advancedLogger');
const utilityCmd = require('../commands/utility');
const { getConfig } = require('../modules/guildConfig');

module.exports = {
    name: Events.MessageDelete,

    async execute(message, client) {
        try {
            utilityCmd.recordDeletedMessage(message);
            await antiraid.handleMessageDelete(message, client);
            await advancedLogger.logMessageDelete(message, client);

            // 👻 Détecteur Anti-GhostPing temps réel
            if (message.guild && message.author && !message.author.bot && message.channel?.isTextBased?.()) {
                const conf = getConfig(message.guild.id) || {};
                if (conf.antiGhostPing) {
                    const ageMs = Date.now() - (message.createdTimestamp || 0);
                    const hasMentions = (message.mentions?.users?.filter(u => !u.bot && u.id !== message.author.id).size || 0) > 0
                        || (message.mentions?.roles?.size || 0) > 0
                        || Boolean(message.mentions?.everyone);
                    const isStaff = message.member?.permissions?.has?.(PermissionFlagsBits.ManageMessages);
                    if (hasMentions && !isStaff && ageMs >= 0 && ageMs <= 30000) {
                        const targets = [
                            ...(message.mentions.users?.filter(u => !u.bot && u.id !== message.author.id).map(u => `<@${u.id}>`) || []),
                            ...(message.mentions.roles?.map(r => `<@&${r.id}>`) || []),
                            ...(message.mentions.everyone ? ['@everyone/@here'] : [])
                        ].slice(0, 6).join(', ');
                        const embed = new EmbedBuilder()
                            .setColor(0xED4245)
                            .setTitle('👻 Ghost Ping Détecté !')
                            .setDescription(`**${message.author}** a mentionné ${targets} puis a supprimé son message en **${Math.max(1, Math.round(ageMs / 1000))}s**.`)
                            .setFooter({ text: 'ShieldGuard Anti-GhostPing' })
                            .setTimestamp();
                        await message.channel.send({ embeds: [embed] }).catch(() => {});
                    }
                }
            }
        } catch (err) {
            console.error("❌ Erreur event MessageDelete:", err.message);
        }
    }
};
