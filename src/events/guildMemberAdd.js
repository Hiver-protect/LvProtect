const { Events, EmbedBuilder } = require('discord.js');
const antiraid = require('../modules/antiraid');
const welcomeConfig = require('../modules/welcomeConfig');
const { getConfig } = require('../modules/guildConfig');

module.exports = {
    name: Events.GuildMemberAdd,

    async execute(member, client) {
        try {
            // 1. Analyse Anti-Raid et Anti-Bot en temps réel
            await antiraid.handleMemberJoin(member, client);

            // 2. Attribution automatique des rôles (Auto-Roles)
            try {
                const gConf = getConfig(member.guild.id) || {};
                const autoroles = gConf.autoroles || {};
                const me = member.guild.members.me;

                const targetRoleIds = member.user.bot 
                    ? (autoroles.bots || [])
                    : (autoroles.members || []);

                if (targetRoleIds.length > 0 && me) {
                    for (const roleId of targetRoleIds) {
                        const role = member.guild.roles.cache.get(roleId);
                        if (role && me.roles.highest.position > role.position && !role.managed) {
                            await member.roles.add(role, "Attribution automatique à l'arrivée (Auto-role)").catch(() => {});
                        }
                    }
                }
            } catch (aErr) {
                console.error("Erreur attribution auto-roles:", aErr.message);
            }

            // 3. Message de bienvenue professionnel & soigné
            const wConf = welcomeConfig.get(member.guild.id);
            if (wConf && wConf.channelId && wConf.enabled !== false) {
                const wChannel = member.guild.channels.cache.get(wConf.channelId);
                if (wChannel && wChannel.isTextBased()) {
                    const welcomeText = (wConf.message || 
                        "👋 **Bienvenue {user} sur {server} !**\n" +
                        "Nous sommes ravis de t'accueillir parmi nous. N'hésite pas à lire les règles et à explorer les salons.\n\n" +
                        "*Welcome {user} to **{server}**! We are glad to have you with us.*"
                    )
                        .replace(/{user}/g, `<@${member.id}>`)
                        .replace(/{username}/g, member.user.username)
                        .replace(/{tag}/g, member.user.tag)
                        .replace(/{server}/g, member.guild.name)
                        .replace(/{count}/g, member.guild.memberCount);

                    const welcomeEmbed = new EmbedBuilder()
                        .setColor(wConf.color || '#5865F2')
                        .setTitle(`✨ Nouveau Membre • Welcome to ${member.guild.name} !`)
                        .setDescription(welcomeText)
                        .setThumbnail(member.user.displayAvatarURL({ dynamic: true, size: 256 }))
                        .addFields(
                            { name: "👤 Utilisateur", value: `${member.user.tag} (\`${member.id}\`)`, inline: true },
                            { name: "📅 Création compte", value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
                            { name: "📈 Compteur", value: `**#${member.guild.memberCount}** membres`, inline: true }
                        )
                        .setFooter({ text: `${member.guild.name} • Bienvenue`, iconURL: member.guild.iconURL({ dynamic: true }) })
                        .setTimestamp();

                    if (wConf.image) {
                        welcomeEmbed.setImage(wConf.image);
                    }

                    await wChannel.send({ embeds: [welcomeEmbed] }).catch(() => {});
                }
            }

            // 4. Déclenchement de la vérification Captcha si configurée
            try {
                const vEngine = require('../modules/verificationEngine');
                const vConf = await vEngine.getConfig(member.guild.id);
                if (vConf && vConf.enabled && vConf.roleId) {
                    await vEngine.startVerification(member, null);
                }
            } catch (vErr) {
                console.error("Erreur vérification automatique:", vErr.message);
            }

        } catch (err) {
            console.error("❌ Erreur guildMemberAdd:", err.message);
        }
    }
};
