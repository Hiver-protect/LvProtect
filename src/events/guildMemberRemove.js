const { Events, EmbedBuilder } = require('discord.js');
const welcomeConfig = require('../modules/welcomeConfig');

module.exports = {
    name: Events.GuildMemberRemove,

    async execute(member, client) {
        try {
            const guild = member.guild;
            const wConf = welcomeConfig.get(guild.id);
            if (!wConf) return;

            // Détermination du salon d'envoi (salon dédié aux départs, sinon salon de bienvenue si configuré)
            const channelId = wConf.leaveChannelId || (wConf.leaveEnabled ? wConf.channelId : null);
            if (!channelId || wConf.leaveEnabled === false) return;

            const channel = guild.channels.cache.get(channelId);
            if (!channel || !channel.isTextBased()) return;

            const user = member.user;
            const joinedStamp = member.joinedTimestamp ? Math.floor(member.joinedTimestamp / 1000) : null;
            const remainingCount = guild.memberCount;

            const leaveText = (wConf.leaveMessage || 
                "👋 **{tag}** a quitté le serveur.\n" +
                "Nous lui souhaitons une excellente continuation !\n\n" +
                "*Goodbye {tag}! We wish you all the best.*"
            )
                .replace(/{user}/g, user.tag)
                .replace(/{username}/g, user.username)
                .replace(/{tag}/g, user.tag)
                .replace(/{server}/g, guild.name)
                .replace(/{count}/g, remainingCount);

            const leaveEmbed = new EmbedBuilder()
                .setColor(wConf.leaveColor || 0xe74c3c)
                .setTitle(`👋 Départ d'un membre • Member Left`)
                .setDescription(leaveText)
                .setThumbnail(user.displayAvatarURL({ dynamic: true, size: 256 }))
                .addFields(
                    { name: "👤 Membre / Member", value: `${user.tag} (\`${user.id}\`)`, inline: true },
                    { name: "📥 Avait rejoint / Joined", value: joinedStamp ? `<t:${joinedStamp}:R>` : "Date inconnue", inline: true },
                    { name: "📉 Membres restants", value: `**${remainingCount}** membres`, inline: true }
                )
                .setFooter({ text: `${guild.name} • Départs`, iconURL: guild.iconURL({ dynamic: true }) })
                .setTimestamp();

            await channel.send({ embeds: [leaveEmbed] }).catch(() => {});

        } catch (err) {
            console.error("❌ Erreur event GuildMemberRemove:", err.message);
        }
    }
};
