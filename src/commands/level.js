const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    ChannelType,
    AttachmentBuilder
} = require('discord.js');
const levelManager = require('../modules/levelManager');
const economyManager = require('../modules/economyManager');
const { renderRankCard } = require('../modules/rankCard');
const { getConfig, updateConfig } = require('../modules/guildConfig');
const { getLanguage } = require('../modules/i18n');
const { COLORS, DIVIDER, progressBar, styledEmbed } = require('../modules/uiTheme');

const MEDALS = ['🥇', '🥈', '🥉'];

module.exports = {
    data: new SlashCommandBuilder()
        .setName('level')
        .setDescription('Système d\'XP, niveaux, cartes de rang, classement Top 10 et rôles récompenses')
        .setDescriptionLocalizations({
            'en-US': 'XP leveling system, rank cards, Top 10 leaderboard and automatic role rewards',
            'en-GB': 'XP leveling system, rank cards, Top 10 leaderboard and automatic role rewards'
        })

        // 1. RANK
        .addSubcommand(sub =>
            sub.setName('rank')
                .setDescription('Afficher votre carte de niveau, XP et classement sur le serveur')
                .setDescriptionLocalizations({
                    'en-US': 'Display your level, XP progress bar and server rank card',
                    'en-GB': 'Display your level, XP progress bar and server rank card'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre à consulter (vous par défaut)')
                        .setDescriptionLocalizations({ 'en-US': 'Member to inspect (default: yourself)', 'en-GB': 'Member to inspect (default: yourself)' })
                        .setRequired(false)))

        // 2. LEADERBOARD
        .addSubcommand(sub =>
            sub.setName('leaderboard')
                .setDescription('Afficher le classement Top 10 des membres les plus actifs du serveur')
                .setDescriptionLocalizations({
                    'en-US': 'Display the Top 10 most active members leaderboard',
                    'en-GB': 'Display the Top 10 most active members leaderboard'
                }))

        // 3. REWARD
        .addSubcommand(sub =>
            sub.setName('reward')
                .setDescription('Configurer les rôles récompenses attribués automatiquement par niveau (Admin)')
                .setDescriptionLocalizations({
                    'en-US': 'Configure automatic role rewards granted at specific levels (Admin)',
                    'en-GB': 'Configure automatic role rewards granted at specific levels (Admin)'
                })
                .addStringOption(opt =>
                    opt.setName('action')
                        .setDescription('Action à effectuer')
                        .setDescriptionLocalizations({ 'en-US': 'Action to perform', 'en-GB': 'Action to perform' })
                        .setRequired(true)
                        .addChoices(
                            { name: '➕ Ajouter / Add', value: 'add' },
                            { name: '➖ Retirer / Remove', value: 'remove' },
                            { name: '📋 Liste / List', value: 'list' }
                        ))
                .addIntegerOption(opt =>
                    opt.setName('niveau')
                        .setDescription('Palier de niveau (1 à 100)')
                        .setDescriptionLocalizations({ 'en-US': 'Target level milestone (1 to 100)', 'en-GB': 'Target level milestone (1 to 100)' })
                        .setMinValue(1)
                        .setMaxValue(100)
                        .setRequired(false))
                .addRoleOption(opt =>
                    opt.setName('role')
                        .setDescription('Rôle à attribuer automatiquement')
                        .setDescriptionLocalizations({ 'en-US': 'Role to grant automatically', 'en-GB': 'Role to grant automatically' })
                        .setRequired(false)))

        // 4. CHANNEL
        .addSubcommand(sub =>
            sub.setName('channel')
                .setDescription('Définir le salon dédié aux annonces de passage de niveau (Admin)')
                .setDescriptionLocalizations({
                    'en-US': 'Set a dedicated channel for level-up announcements (Admin)',
                    'en-GB': 'Set a dedicated channel for level-up announcements (Admin)'
                })
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon cible (laissez vide pour annoncer dans le salon actuel)')
                        .setDescriptionLocalizations({ 'en-US': 'Target channel (leave empty for current channel)', 'en-GB': 'Target channel (leave empty for current channel)' })
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(false)))

        // 5. TOGGLE
        .addSubcommand(sub =>
            sub.setName('toggle')
                .setDescription('Activer ou désactiver le système de niveaux sur ce serveur (Admin)')
                .setDescriptionLocalizations({
                    'en-US': 'Enable or disable the XP leveling system on this server (Admin)',
                    'en-GB': 'Enable or disable the XP leveling system on this server (Admin)'
                })
                .addBooleanOption(opt =>
                    opt.setName('activer')
                        .setDescription('Activer (True) ou désactiver (False)')
                        .setDescriptionLocalizations({ 'en-US': 'Enable (True) or disable (False)', 'en-GB': 'Enable (True) or disable (False)' })
                        .setRequired(true)))

        // 6. RESET
        .addSubcommand(sub =>
            sub.setName('reset')
                .setDescription('Réinitialiser l\'XP et le niveau d\'un membre (Admin)')
                .setDescriptionLocalizations({
                    'en-US': 'Reset a member\'s XP and level (Admin)',
                    'en-GB': 'Reset a member\'s XP and level (Admin)'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre à réinitialiser')
                        .setDescriptionLocalizations({ 'en-US': 'Member to reset', 'en-GB': 'Member to reset' })
                        .setRequired(true)))

        // 7. AFK-VOICE
        .addSubcommand(sub =>
            sub.setName('afk-voice')
                .setDescription('Définir le salon vocal AFK exclu de l\'XP et des coins vocaux (Admin)')
                .setDescriptionLocalizations({
                    'en-US': 'Set the AFK voice channel excluded from voice XP & coins (Admin)',
                    'en-GB': 'Set the AFK voice channel excluded from voice XP & coins (Admin)'
                })
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon vocal AFK (vide = désactiver)')
                        .setDescriptionLocalizations({ 'en-US': 'AFK voice channel (empty = disable)', 'en-GB': 'AFK voice channel (empty = disable)' })
                        .addChannelTypes(ChannelType.GuildVoice)
                        .setRequired(false))
                .addBooleanOption(opt =>
                    opt.setName('sync-discord')
                        .setDescription('Appliquer aussi comme salon AFK officiel du serveur Discord')
                        .setDescriptionLocalizations({ 'en-US': 'Also set as Discord server official AFK channel', 'en-GB': 'Also set as Discord server official AFK channel' })
                        .setRequired(false)))

        // 8. VOICE-XP
        .addSubcommand(sub =>
            sub.setName('voice-xp')
                .setDescription('Configurer l\'XP gagné en salon vocal par minute (Admin)')
                .setDescriptionLocalizations({
                    'en-US': 'Configure Voice XP earned per minute (Admin)',
                    'en-GB': 'Configure Voice XP earned per minute (Admin)'
                })
                .addBooleanOption(opt =>
                    opt.setName('activer')
                        .setDescription('Activer ou désactiver l\'XP Vocal')
                        .setDescriptionLocalizations({ 'en-US': 'Enable or disable Voice XP', 'en-GB': 'Enable or disable Voice XP' })
                        .setRequired(true))
                .addIntegerOption(opt =>
                    opt.setName('xp-par-minute')
                        .setDescription('XP gagné par minute en vocal (1 à 200)')
                        .setDescriptionLocalizations({ 'en-US': 'XP earned per minute in voice (1 to 200)', 'en-GB': 'XP earned per minute in voice (1 to 200)' })
                        .setMinValue(1)
                        .setMaxValue(200)
                        .setRequired(false)))

        // 9. STYLE (CUSTOMISATION CARTE DE RANG)
        .addSubcommand(sub =>
            sub.setName('style')
                .setDescription('Personnaliser le thème, la couleur d\'accent et le fond HD de la carte de rang (Admin)')
                .setDescriptionLocalizations({
                    'en-US': 'Customize Rank Card theme, accent color and HD background (Admin)',
                    'en-GB': 'Customize Rank Card theme, accent color and HD background (Admin)'
                })
                .addStringOption(opt =>
                    opt.setName('theme')
                        .setDescription('Choisir un des 10 thèmes Studio HD')
                        .setRequired(true)
                        .addChoices(
                            { name: '💎 Sapphire Pro', value: 'sapphire' },
                            { name: '🔥 Crimson Guard', value: 'crimson' },
                            { name: '👑 Gold VIP', value: 'gold' },
                            { name: '🌿 Emerald Clean', value: 'emerald' },
                            { name: '⚡ Cyber Néon', value: 'cyber' },
                            { name: '🖤 Minimal', value: 'minimal' },
                            { name: '🌑 Obsidian Carbon', value: 'obsidian' },
                            { name: '🌌 Aurora Borealis', value: 'aurora' },
                            { name: '🌅 Sunset Luxury', value: 'sunset' },
                            { name: '💜 Royal Amethyst', value: 'royal' }
                        ))
                .addStringOption(opt =>
                    opt.setName('accent')
                        .setDescription('Couleur d\'accent hexadécimale optionnelle (ex: #2DD4BF)')
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('fond')
                        .setDescription('URL image de fond HD optionnelle (ou "reset" pour retirer)')
                        .setRequired(false))),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';
        const config = getConfig(guild.id) || {};
        const isAdmin = interaction.member.permissions.has(PermissionFlagsBits.Administrator);

        if (sub === 'style') {
            if (!isAdmin) {
                return interaction.reply({ content: isEn ? '❌ Administrator permission required.' : '❌ Permission Administrateur requise.', ephemeral: true });
            }
            await interaction.deferReply();
            const theme = interaction.options.getString('theme', true);
            const rawAccent = interaction.options.getString('accent');
            const rawBg = interaction.options.getString('fond');

            updateConfig(guild.id, 'rankCardStyle', theme);
            let accentToUse = config.rankCardAccent || null;
            if (rawAccent !== null) {
                const cleanHex = rawAccent.trim().startsWith('#') ? rawAccent.trim() : `#${rawAccent.trim()}`;
                if (/^#[0-9a-fA-F]{6}$/.test(cleanHex)) {
                    updateConfig(guild.id, 'rankCardAccent', cleanHex);
                    accentToUse = cleanHex;
                } else if (rawAccent.trim().toLowerCase() === 'reset') {
                    updateConfig(guild.id, 'rankCardAccent', null);
                    accentToUse = null;
                }
            }
            let bgToUse = config.rankCardBg || '';
            if (rawBg !== null) {
                if (rawBg.trim().toLowerCase() === 'reset') {
                    updateConfig(guild.id, 'rankCardBg', '');
                    bgToUse = '';
                } else if (/^https?:\/\//i.test(rawBg.trim())) {
                    updateConfig(guild.id, 'rankCardBg', rawBg.trim());
                    bgToUse = rawBg.trim();
                }
            }

            const profile = levelManager.getUserProfile(guild.id, interaction.user.id);
            const rank = levelManager.getUserRank(guild.id, interaction.user.id);
            const needed = levelManager.xpNeededForLevel(profile.level);
            const wallet = economyManager.getWallet(guild.id, interaction.user.id);
            let pngBuf = null;
            try {
                pngBuf = await renderRankCard({
                    username: interaction.user.globalName || interaction.user.username,
                    avatarUrl: interaction.user.displayAvatarURL({ extension: 'png', size: 256 }),
                    level: profile.level,
                    rank,
                    xp: profile.xp,
                    neededXp: needed,
                    totalXp: profile.totalXp || 0,
                    messages: profile.messages || 0,
                    voiceMinutes: profile.voiceMinutes || 0,
                    coins: (wallet.balance || 0) + (wallet.bank || 0),
                    guildName: guild.name,
                    cardStyle: theme,
                    accentColor: accentToUse,
                    backgroundUrl: bgToUse
                });
            } catch {}

            const msg = isEn
                ? `✅ Rank Card updated to **${theme.toUpperCase()}**${accentToUse ? ` • Accent \`${accentToUse}\`` : ''} !`
                : `✅ Style de Carte de Rang mis à jour : **${theme.toUpperCase()}**${accentToUse ? ` • Accent \`${accentToUse}\`` : ''} !`;
            if (pngBuf) {
                return interaction.editReply({ content: msg, files: [new AttachmentBuilder(pngBuf, { name: `rank-preview-${theme}.png` })] });
            }
            return interaction.editReply({ content: msg });
        }

        // 1. RANK CARD (PNG HD AAA avec fallback Embed)
        if (sub === 'rank') {
            await interaction.deferReply();
            const target = interaction.options.getUser('membre') || interaction.user;
            const profile = levelManager.getUserProfile(guild.id, target.id);
            const rank = levelManager.getUserRank(guild.id, target.id);
            const needed = levelManager.xpNeededForLevel(profile.level);
            const wallet = economyManager.getWallet(guild.id, target.id);
            const ecoCfg = economyManager.getEcoConfig(guild.id);

            let pngBuf = null;
            try {
                pngBuf = await renderRankCard({
                    username: target.globalName || target.username,
                    avatarUrl: target.displayAvatarURL({ extension: 'png', size: 256 }),
                    level: profile.level,
                    rank,
                    xp: profile.xp,
                    neededXp: needed,
                    totalXp: profile.totalXp || 0,
                    messages: profile.messages || 0,
                    voiceMinutes: profile.voiceMinutes || 0,
                    coins: (wallet.balance || 0) + (wallet.bank || 0),
                    guildName: guild.name,
                    cardStyle: config.rankCardStyle || 'sapphire',
                    accentColor: config.rankCardAccent || null,
                    backgroundUrl: config.rankCardBg || ''
                });
            } catch {}

            if (pngBuf) {
                const att = new AttachmentBuilder(pngBuf, { name: `rank-${target.id}.png` });
                return interaction.editReply({ files: [att] });
            }

            const { bar, percent } = progressBar(profile.xp, needed, 14);
            const embed = styledEmbed(client, {
                color: COLORS.ACCENT,
                title: `🏆 ${isEn ? 'Rank Card' : 'Carte de Niveau'} • ${target.username}`,
                description:
                    `### ${isEn ? 'Level' : 'Niveau'} \`${profile.level}\`  •  ${isEn ? 'Rank' : 'Rang'} \`${rank ? `#${rank}` : 'N/A'}\`\n\n` +
                    `✨ **${isEn ? 'Progress' : 'Progression'} :** \`${profile.xp.toLocaleString()} / ${needed.toLocaleString()} XP\` (**${percent}%**)\n` +
                    `\`${bar}\`\n\n` +
                    `${DIVIDER}\n` +
                    `📊 **${isEn ? 'Total XP' : 'XP Cumulé'} :** \`${(profile.totalXp || 0).toLocaleString()}\`  •  💬 **Messages :** \`${(profile.messages || 0).toLocaleString()}\`  •  🎙️ **Vocal :** \`${profile.voiceMinutes || 0}m\``
            }).setThumbnail(target.displayAvatarURL({ dynamic: true, size: 256 }));

            return interaction.editReply({ embeds: [embed] });
        }

        // 2. LEADERBOARD
        if (sub === 'leaderboard') {
            const top = levelManager.getLeaderboard(guild.id, 10);
            if (!top.length) {
                return interaction.reply({
                    content: isEn ? '📭 No XP activity recorded on this server yet!' : '📭 Aucune activité XP enregistrée sur ce serveur pour le moment !',
                    ephemeral: true
                });
            }

            const lines = top.map((entry, idx) => {
                const medal = MEDALS[idx] || `\`#${idx + 1}\``;
                return `${medal} <@${entry.userId}> — **Lvl \`${entry.level}\`** • \`${(entry.totalXp || 0).toLocaleString()} XP\` (${entry.messages || 0} msgs)`;
            });

            const embed = styledEmbed(client, {
                color: COLORS.GOLD,
                title: isEn ? `🏆 ${guild.name} • Top 10 Leaderboard` : `🏆 ${guild.name} • Classement Top 10`,
                description: `${DIVIDER}\n\n${lines.join('\n\n')}\n\n${DIVIDER}`
            }).setThumbnail(guild.iconURL({ dynamic: true }));

            return interaction.reply({ embeds: [embed] });
        }

        // Commandes réservées aux administrateurs
        if (!isAdmin) {
            return interaction.reply({
                content: isEn ? '❌ Only server Administrators can configure the XP system.' : '❌ Seuls les administrateurs peuvent configurer le système de niveaux.',
                ephemeral: true
            });
        }

        // 3. REWARD
        if (sub === 'reward') {
            const action = interaction.options.getString('action');
            const lvl = interaction.options.getInteger('niveau');
            const role = interaction.options.getRole('role');
            const rewards = { ...(config.levelRewards || {}) };

            if (action === 'list') {
                const entries = Object.entries(rewards).sort((a, b) => Number(a[0]) - Number(b[0]));
                const text = entries.length
                    ? entries.map(([l, rId]) => `• **${isEn ? 'Level' : 'Niveau'} \`${l}\`** → <@&${rId}>`).join('\n')
                    : (isEn ? '*No level role rewards configured yet.*' : '*Aucun rôle récompense configuré.*');

                return interaction.reply({
                    embeds: [styledEmbed(client, { title: isEn ? '🎁 Level Role Rewards' : '🎁 Rôles Récompenses par Niveau', description: text })],
                    ephemeral: true
                });
            }

            if (!lvl) {
                return interaction.reply({ content: isEn ? '❌ Please specify a level number.' : '❌ Veuillez spécifier un palier de niveau.', ephemeral: true });
            }

            if (action === 'add') {
                if (!role) return interaction.reply({ content: isEn ? '❌ Please specify a role.' : '❌ Veuillez spécifier un rôle.', ephemeral: true });
                if (role.managed || role.position >= guild.members.me.roles.highest.position) {
                    return interaction.reply({ content: isEn ? '❌ Role is managed or above my highest role.' : '❌ Ce rôle est géré par une intégration ou au-dessus de mon rôle.', ephemeral: true });
                }
                rewards[String(lvl)] = role.id;
                updateConfig(guild.id, 'levelRewards', rewards);
                return interaction.reply({
                    content: isEn ? `✅ Members reaching **Level ${lvl}** will automatically receive ${role}!` : `✅ Les membres atteignant le **Niveau ${lvl}** recevront automatiquement ${role} !`,
                    ephemeral: true
                });
            }

            if (action === 'remove') {
                delete rewards[String(lvl)];
                updateConfig(guild.id, 'levelRewards', rewards);
                return interaction.reply({
                    content: isEn ? `🗑️ Removed role reward for **Level ${lvl}**.` : `🗑️ Récompense retirée pour le **Niveau ${lvl}**.`,
                    ephemeral: true
                });
            }
        }

        // 4. CHANNEL
        if (sub === 'channel') {
            const chan = interaction.options.getChannel('salon');
            updateConfig(guild.id, 'levelChannel', chan ? chan.id : null);
            return interaction.reply({
                content: chan
                    ? (isEn ? `✅ Level-up announcements will be posted in ${chan}.` : `✅ Les annonces de niveau seront envoyées dans ${chan}.`)
                    : (isEn ? '✅ Level-up announcements set back to active chat channels.' : '✅ Les annonces de niveau s\'afficheront dans le salon actif.'),
                ephemeral: true
            });
        }

        // 5. TOGGLE
        if (sub === 'toggle') {
            const enable = interaction.options.getBoolean('activer');
            updateConfig(guild.id, 'levelsEnabled', enable);
            return interaction.reply({
                content: enable
                    ? (isEn ? '🟢 XP & Leveling system **enabled**!' : '🟢 Système d\'XP et de niveaux **activé** !')
                    : (isEn ? '🔴 XP & Leveling system **disabled**.' : '🔴 Système d\'XP et de niveaux **désactivé**.'),
                ephemeral: true
            });
        }

        // 6. RESET
        if (sub === 'reset') {
            const target = interaction.options.getUser('membre');
            levelManager.resetUser(guild.id, target.id);
            return interaction.reply({
                content: isEn ? `🧹 XP and level reset for **${target.tag}**.` : `🧹 XP et niveau réinitialisés pour **${target.tag}**.`,
                ephemeral: true
            });
        }

        // 7. AFK-VOICE
        if (sub === 'afk-voice') {
            const chan = interaction.options.getChannel('salon');
            const syncDiscord = interaction.options.getBoolean('sync-discord') || false;
            updateConfig(guild.id, 'afkVoiceChannelId', chan ? chan.id : null);
            let discordSyncNote = '';
            if (syncDiscord) {
                try {
                    await guild.setAFKChannel(chan ? chan.id : null, '[ShieldGuard] Configuration Salon Vocal AFK');
                    discordSyncNote = isEn ? ' (synced with Discord AFK channel)' : ' (synchronisé avec le salon AFK Discord)';
                } catch {
                    discordSyncNote = isEn ? ' (could not edit Discord AFK channel - missing ManageGuild)' : ' (impossible de modifier le salon AFK Discord)';
                }
            }
            return interaction.reply({
                content: chan
                    ? (isEn ? `💤 AFK Voice Channel set to ${chan}${discordSyncNote}. Members in this channel won't earn voice XP/coins.` : `💤 Salon vocal AFK défini sur ${chan}${discordSyncNote}. Les membres dans ce salon ne gagneront ni XP ni coins vocaux.`)
                    : (isEn ? `✅ AFK Voice Channel cleared${discordSyncNote}.` : `✅ Salon vocal AFK désactivé${discordSyncNote}.`),
                ephemeral: true
            });
        }

        // 8. VOICE-XP
        if (sub === 'voice-xp') {
            const enable = interaction.options.getBoolean('activer');
            const rate = interaction.options.getInteger('xp-par-minute');
            updateConfig(guild.id, 'voiceXpEnabled', enable);
            if (rate !== null) updateConfig(guild.id, 'voiceXpPerMin', rate);
            const effectiveRate = rate !== null ? rate : (config.voiceXpPerMin || 12);
            return interaction.reply({
                content: enable
                    ? (isEn ? `🎙️ Voice XP **enabled** (\`${effectiveRate} XP/min\`, excluding AFK channel & deafened users)!` : `🎙️ XP Vocal **activé** (\`${effectiveRate} XP/min\`, hors salon AFK et membres sourds) !`)
                    : (isEn ? '🔇 Voice XP **disabled**.' : '🔇 XP Vocal **désactivé**.'),
                ephemeral: true
            });
        }
    }
};
