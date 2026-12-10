const { Events, EmbedBuilder } = require('discord.js');
const welcomeConfig = require('../modules/welcomeConfig');
const advancedLogger = require('../modules/advancedLogger');
const inviteTracker = require('../modules/inviteTracker');
const rolePersistence = require('../modules/rolePersistence');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    name: Events.GuildMemberRemove,

    async execute(member, client) {
        try {
            // Suivi des départs d'invitations + Sauvegarde des rôles (Sticky Roles) + Log de départ avancé
            rolePersistence.saveMemberRoles(member);
            await Promise.resolve(inviteTracker.trackMemberLeave(member)).catch(() => {});
            await advancedLogger.logMemberLeave(member, client);

            const guild = member.guild;
            const wConf = welcomeConfig.get(guild.id);
            if (!wConf) return;

            const channelId = wConf.leaveChannelId || (wConf.leaveEnabled ? wConf.channelId : null);
            if (!channelId || wConf.leaveEnabled === false) return;

            const channel = guild.channels.cache.get(channelId) || await guild.channels.fetch(channelId).catch(() => null);
            if (!channel || !channel.isTextBased()) return;

            const isEn = getLanguage(guild.id) === 'en';
            const user = member.user;
            const joinedStamp = member.joinedTimestamp ? Math.floor(member.joinedTimestamp / 1000) : null;
            const remainingCount = guild.memberCount;

            const isBot = Boolean(user.bot);
            const defaultLeave = isBot
                ? (isEn ? "🤖 Bot **{username}** was removed from **{server}**." : "🤖 Le bot **{username}** a été retiré de **{server}**.")
                : (isEn ? "Goodbye **{username}**, we wish you all the best!" : "Au revoir **{username}**, bonne continuation !");

            const replaceVars = (str) => {
                let stayStr = isEn ? 'Unknown' : 'Inconnue';
                if (member.joinedTimestamp) {
                    const diffDays = Math.max(0, Math.floor((Date.now() - member.joinedTimestamp) / 86400000));
                    stayStr = diffDays >= 365
                        ? `${Math.floor(diffDays / 365)} ${isEn ? 'yr(s)' : 'an(s)'}`
                        : (diffDays >= 30 ? `${Math.floor(diffDays / 30)} ${isEn ? 'mo' : 'mois'}` : `${diffDays} ${isEn ? 'd' : 'j'}`);
                }
                return String(str || '')
                    .replace(/{user}/g, user.tag)
                    .replace(/{username}/g, user.username)
                    .replace(/{tag}/g, user.tag)
                    .replace(/{server}/g, guild.name)
                    .replace(/{count}/g, remainingCount)
                    .replace(/{duration}/g, stayStr)
                    .replace(/{joined}/g, joinedStamp ? `<t:${joinedStamp}:R>` : stayStr)
                    .replace(/{type}/g, isBot ? '🤖 Bot' : (isEn ? '👤 Human' : '👤 Humain'));
            };

            const leaveText = replaceVars(isBot ? defaultLeave : (wConf.leaveMessage || defaultLeave));

            if (wConf.leaveCardEnabled !== false) {
                try {
                    const { AttachmentBuilder } = require('discord.js');
                    const { renderWelcomeCard } = require('../modules/welcomeCard');
                    const pngBuffer = await renderWelcomeCard({
                        username: user.username,
                        title: isBot
                            ? (isEn ? 'BOT REMOVED' : 'BOT RETIRÉ')
                            : replaceVars(wConf.leaveCardTitle || (isEn ? 'GOODBYE' : 'AU REVOIR')),
                        subtitle: isBot ? `🤖 Bot • ${guild.name}` : replaceVars(wConf.leaveCardSubtitle ?? '{server}'),
                        avatarUrl: user.displayAvatarURL({ extension: 'png', size: 256 }),
                        backgroundUrl: wConf.leaveCardBackgroundUrl || '',
                        backgroundTheme: isBot ? 'midnight' : (wConf.leaveCardTheme || 'crimson'),
                        accentColor: isBot ? '#5865F2' : (wConf.leaveCardAccent || '#ED4245'),
                        titleColor: wConf.cardTitleColor || '#FFFFFF',
                        cardStyle: wConf.cardStyle || 'classic',
                        overlayOpacity: wConf.cardOverlay ?? 42
                    });
                    if (pngBuffer) {
                        const attachment = new AttachmentBuilder(pngBuffer, { name: 'goodbye-card.png' });
                        await channel.send({ content: leaveText, files: [attachment] }).catch(() => {});
                    } else {
                        const fb = new EmbedBuilder()
                            .setColor(isBot ? 0x5865F2 : 0xED4245)
                            .setTitle(`${isBot ? (isEn ? '🤖 BOT REMOVED' : '🤖 BOT RETIRÉ') : replaceVars(wConf.leaveCardTitle || (isEn ? 'GOODBYE' : 'AU REVOIR'))} • ${user.username}`)
                            .setDescription(leaveText)
                            .setThumbnail(user.displayAvatarURL({ dynamic: true, size: 256 }))
                            .setFooter({ text: guild.name })
                            .setTimestamp();
                        const bg = wConf.leaveCardBackgroundUrl || '';
                        if (bg && /^https?:\/\//i.test(bg)) fb.setImage(bg);
                        await channel.send({ content: leaveText, embeds: [fb] }).catch(() => {});
                    }
                } catch {
                    await channel.send({ content: leaveText }).catch(() => {});
                }
            } else {
                const leaveEmbed = new EmbedBuilder()
                    .setColor(wConf.leaveColor || 0xe74c3c)
                    .setTitle(isEn ? "👋 Member Left" : "👋 Départ d'un membre")
                    .setDescription(leaveText)
                    .setThumbnail(user.displayAvatarURL({ dynamic: true, size: 256 }))
                    .addFields(
                        { name: isEn ? "👤 Member" : "👤 Membre", value: `${user.tag} (\`${user.id}\`)`, inline: true },
                        { name: isEn ? "📥 Joined" : "📥 Avait rejoint", value: joinedStamp ? `<t:${joinedStamp}:R>` : (isEn ? "Unknown" : "Date inconnue"), inline: true },
                        { name: isEn ? "📉 Remaining" : "📉 Membres restants", value: `**${remainingCount}** ${isEn ? 'members' : 'membres'}`, inline: true }
                    )
                    .setFooter({ text: `${guild.name} • ${isEn ? 'Departures' : 'Départs'}`, iconURL: guild.iconURL({ dynamic: true }) })
                    .setTimestamp();

                await channel.send({ embeds: [leaveEmbed] }).catch(() => {});
            }

        } catch (err) {
            console.error("❌ Erreur event GuildMemberRemove:", err.message);
        }
    }
};
