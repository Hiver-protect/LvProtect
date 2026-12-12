const { Events, EmbedBuilder } = require('discord.js');
const antiraid = require('../modules/antiraid');
const antiAlt = require('../modules/antiAlt');
const welcomeConfig = require('../modules/welcomeConfig');
const advancedLogger = require('../modules/advancedLogger');
const inviteTracker = require('../modules/inviteTracker');
const rolePersistence = require('../modules/rolePersistence');
const officialStaffBadge = require('../modules/officialStaffBadge');
const { getConfig } = require('../modules/guildConfig');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    name: Events.GuildMemberAdd,

    async execute(member, client) {
        try {
            // 0. Suivi des invitations en direct + Log d'arrivée avancé (catégorie Membres)
            const inviteInfo = await inviteTracker.trackMemberJoin(member).catch(() => null);
            await advancedLogger.logMemberJoin(member, client, inviteInfo);

            // 0.5 Détection Staff Officiel ShieldGuard (attribution auto du rôle "🛡️ Staff ShieldGuard" + bypass faux positifs)
            const isOfficialStaff = !member.user?.bot
                && await officialStaffBadge.isOfficialStaffAsync(client, member.id).catch(() => false);
            if (isOfficialStaff) {
                await officialStaffBadge.assignStaffRoleIfOfficial(member, client).catch(() => {});
            }

            // 1. Analyse Anti-Raid, Âge de Compte et Anti-Bot en temps réel (bypass pour Staff Officiel ShieldGuard)
            if (!isOfficialStaff) {
                const joinResult = await antiraid.handleMemberJoin(member, client);
                if (joinResult?.blocked) return; // Membre expulsé par la sécurité -> on stoppe accueil & autorôles

                // 1.2 Détection Double Compte & Ban Evasion (Anti-Alt Pro)
                const altResult = await antiAlt.inspectMemberJoin(member, client, inviteInfo).catch(() => ({ blocked: false }));
                if (altResult?.blocked) return;
            }

            const guild = member.guild;
            const isEn = getLanguage(guild.id) === 'en';

            // 1.5 Restauration automatique des rôles sauvegardés (Sticky Roles)
            await rolePersistence.restoreMemberRoles(member).catch(() => {});

            // 2. Attribution automatique des rôles (Auto-Roles)
            try {
                const gConf = getConfig(guild.id) || {};
                const autoroles = gConf.autoroles || {};
                const me = guild.members.me;

                const targetRoleIds = member.user.bot
                    ? (autoroles.bots || [])
                    : (autoroles.members || []);

                if (targetRoleIds.length > 0 && me) {
                    for (const roleId of targetRoleIds) {
                        const role = guild.roles.cache.get(roleId);
                        if (role && me.roles.highest.position > role.position && !role.managed) {
                            await member.roles.add(role, "[ShieldGuard] Auto-role on join").catch(() => {});
                        }
                    }
                }
            } catch (aErr) {
                console.error("Erreur attribution auto-roles:", aErr.message);
            }

            // 3. Message de bienvenue bilingue adapté à la langue du serveur
            const wConf = welcomeConfig.get(guild.id);
            if (wConf && wConf.channelId && wConf.enabled !== false) {
                const wChannel = guild.channels.cache.get(wConf.channelId) || await guild.channels.fetch(wConf.channelId).catch(() => null);
                if (wChannel && wChannel.isTextBased()) {
                    const isBot = Boolean(member.user.bot);
                    const defaultWelcome = isBot
                        ? (isEn ? "🤖 Bot {user} has been added to **{server}**!" : "🤖 Le bot {user} a été ajouté sur **{server}** !")
                        : (isEn ? "Welcome {user} to **{server}**!" : "Bienvenue {user} sur **{server}** !");

                    const inviterTxt = inviteInfo?.inviter ? `<@${inviteInfo.inviter.id}>` : (isEn ? 'Direct / Vanity' : 'Lien direct');
                    const invitesTxt = String(inviteInfo?.inviterCount ?? 0);
                    const replaceVars = (str) => String(str || '')
                        .replace(/{user}/g, `<@${member.id}>`)
                        .replace(/{username}/g, member.user.username)
                        .replace(/{tag}/g, member.user.tag)
                        .replace(/{server}/g, guild.name)
                        .replace(/{count}/g, guild.memberCount)
                        .replace(/{inviter}/g, inviterTxt)
                        .replace(/{invites}/g, invitesTxt)
                        .replace(/{type}/g, isBot ? '🤖 Bot' : (isEn ? '👤 Human' : '👤 Humain'));

                    const welcomeText = replaceVars(isBot ? defaultWelcome : (wConf.message || defaultWelcome));
                    const gConfPrem = getConfig(guild.id) || {};
                    const subMgr = require('../modules/subscriptionManager');
                    const customGif = typeof gConfPrem.welcomeGifUrl === 'string' && /^https?:\/\/.+/i.test(gConfPrem.welcomeGifUrl.trim()) && subMgr.hasFeature(guild.id, 'gif_cards')
                        ? gConfPrem.welcomeGifUrl.trim()
                        : null;

                    if (customGif) {
                        const gifEmbed = new EmbedBuilder()
                            .setColor(gConfPrem.customBotColor || (isBot ? 0x5865F2 : 0xED4245))
                            .setTitle(`${isBot ? (isEn ? '🤖 NEW BOT' : '🤖 NOUVEAU BOT') : replaceVars(wConf.cardTitle || (isEn ? 'WELCOME' : 'BIENVENUE'))} • ${member.displayName || member.user.username}`)
                            .setDescription(welcomeText)
                            .setThumbnail(member.user.displayAvatarURL({ dynamic: true, size: 256 }))
                            .setImage(customGif)
                            .setFooter({ text: gConfPrem.customBotFooter || `ShieldGuard VIP • ${guild.name}` })
                            .setTimestamp();
                        await wChannel.send({ content: `<@${member.id}>`, embeds: [gifEmbed] }).catch(() => {});
                    } else if (wConf.cardEnabled !== false) {
                        try {
                            const { AttachmentBuilder } = require('discord.js');
                            const { renderWelcomeCard } = require('../modules/welcomeCard');
                            const pngBuffer = await renderWelcomeCard({
                                username: member.displayName || member.user.username,
                                title: isBot
                                    ? (isEn ? 'NEW BOT' : 'NOUVEAU BOT')
                                    : replaceVars(wConf.cardTitle || (isEn ? 'WELCOME' : 'BIENVENUE')),
                                subtitle: isBot
                                    ? (isEn ? `🤖 Bot • Member #${guild.memberCount}` : `🤖 Bot • Membre #${guild.memberCount}`)
                                    : replaceVars(wConf.cardSubtitle ?? (isEn ? 'Member #{count}' : 'Membre #{count}')),
                                avatarUrl: member.user.displayAvatarURL({ extension: 'png', size: 256 }),
                                backgroundUrl: wConf.cardBackgroundUrl || wConf.image || '',
                                backgroundTheme: isBot ? 'cyber' : (wConf.cardTheme || 'aurora'),
                                accentColor: isBot ? '#5865F2' : (wConf.cardAccent || '#FFFFFF'),
                                titleColor: wConf.cardTitleColor || '#FFFFFF',
                                cardStyle: wConf.cardStyle || 'classic',
                                overlayOpacity: wConf.cardOverlay ?? 42
                            });
                            if (pngBuffer) {
                                const attachment = new AttachmentBuilder(pngBuffer, { name: 'welcome-card.png' });
                                await wChannel.send({ content: welcomeText, files: [attachment] }).catch(() => {});
                            } else {
                                const fb = new EmbedBuilder()
                                    .setColor(isBot ? 0x5865F2 : 0xED4245)
                                    .setTitle(`${isBot ? (isEn ? '🤖 NEW BOT' : '🤖 NOUVEAU BOT') : replaceVars(wConf.cardTitle || (isEn ? 'WELCOME' : 'BIENVENUE'))} • ${member.displayName || member.user.username}`)
                                    .setDescription(welcomeText)
                                    .setThumbnail(member.user.displayAvatarURL({ dynamic: true, size: 256 }))
                                    .setFooter({ text: isBot ? `🤖 Bot • #${guild.memberCount}` : replaceVars(wConf.cardSubtitle ?? `Membre #${guild.memberCount}`) })
                                    .setTimestamp();
                                const bg = wConf.cardBackgroundUrl || wConf.image || '';
                                if (bg && /^https?:\/\//i.test(bg)) fb.setImage(bg);
                                await wChannel.send({ content: welcomeText, embeds: [fb] }).catch(() => {});
                            }
                        } catch {
                            await wChannel.send({ content: welcomeText }).catch(() => {});
                        }
                    } else {
                        const welcomeEmbed = new EmbedBuilder()
                            .setColor(wConf.color || 0xED4245)
                            .setTitle(isEn ? `✨ New Member • Welcome to ${guild.name}!` : `✨ Nouveau Membre • Bienvenue sur ${guild.name} !`)
                            .setDescription(welcomeText)
                            .setThumbnail(member.user.displayAvatarURL({ dynamic: true, size: 256 }))
                            .addFields(
                                { name: isEn ? "👤 User" : "👤 Utilisateur", value: `${member.user.tag} (\`${member.id}\`)`, inline: true },
                                { name: isEn ? "📅 Account Created" : "📅 Création compte", value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
                                { name: isEn ? "📈 Member Count" : "📈 Compteur", value: `**#${guild.memberCount}** ${isEn ? 'members' : 'membres'}`, inline: true }
                            )
                            .setFooter({ text: `${guild.name} • ${isEn ? 'Welcome' : 'Bienvenue'}`, iconURL: guild.iconURL({ dynamic: true }) })
                            .setTimestamp();

                        if (wConf.image || wConf.cardBackgroundUrl) {
                            welcomeEmbed.setImage(wConf.cardBackgroundUrl || wConf.image);
                        }
                        await wChannel.send({ embeds: [welcomeEmbed] }).catch(() => {});
                    }
                }
            }

            // 4. Déclenchement de la vérification Captcha automatique si configurée en mode DM
            if (!member.user.bot) {
                try {
                    const vEngine = require('../modules/verificationEngine');
                    const vConf = await vEngine.getConfig(guild.id);
                    if (vConf && vConf.enabled && vConf.roleId && vConf.mode === 'DM') {
                        await vEngine.startVerification(member, null);
                    }
                } catch (vErr) {
                    console.error("Erreur vérification automatique:", vErr.message);
                }
            }

        } catch (err) {
            console.error("❌ Erreur guildMemberAdd:", err.message);
        }
    }
};
