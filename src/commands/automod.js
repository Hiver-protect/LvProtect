const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder,
    ChannelType
} = require('discord.js');
const { getConfig, updateConfig } = require('../modules/guildConfig');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('automod')
        .setDescription('Configuration avancée de l\'Auto-Modération (mots interdits, exceptions, âge de compte)')
        .setDescriptionLocalizations({
            'en-US': 'Advanced Auto-Moderation settings (banned words, bypasses, minimum account age)',
            'en-GB': 'Advanced Auto-Moderation settings (banned words, bypasses, minimum account age)'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)

        // 1. BADWORD
        .addSubcommand(sub =>
            sub.setName('badword')
                .setDescription('Gérer la liste des mots ou insultes interdits sur le serveur')
                .setDescriptionLocalizations({
                    'en-US': 'Manage the banned words and profanity filter list',
                    'en-GB': 'Manage the banned words and profanity filter list'
                })
                .addStringOption(opt =>
                    opt.setName('action')
                        .setDescription('Action à effectuer')
                        .setDescriptionLocalizations({
                            'en-US': 'Action to perform',
                            'en-GB': 'Action to perform'
                        })
                        .setRequired(true)
                        .addChoices(
                            { name: '➕ Ajouter / Add', value: 'add' },
                            { name: '➖ Retirer / Remove', value: 'remove' },
                            { name: '📋 Liste / List', value: 'list' },
                            { name: '🧹 Vider / Clear', value: 'clear' }
                        ))
                .addStringOption(opt =>
                    opt.setName('mot')
                        .setDescription('Mot ou expression à filtrer (requis pour add/remove)')
                        .setDescriptionLocalizations({
                            'en-US': 'Word or phrase to filter (required for add/remove)',
                            'en-GB': 'Word or phrase to filter (required for add/remove)'
                        })
                        .setRequired(false)))

        // 2. BYPASS CHANNEL
        .addSubcommand(sub =>
            sub.setName('bypass-channel')
                .setDescription('Autoriser ou retirer un salon d\'exception Auto-Mod (ex: #pub, #spam)')
                .setDescriptionLocalizations({
                    'en-US': 'Exempt or un-exempt a channel from Auto-Mod filters',
                    'en-GB': 'Exempt or un-exempt a channel from Auto-Mod filters'
                })
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon concerné')
                        .setDescriptionLocalizations({
                            'en-US': 'Target channel',
                            'en-GB': 'Target channel'
                        })
                        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum)
                        .setRequired(true))
                .addBooleanOption(opt =>
                    opt.setName('activer')
                        .setDescription('Activer l\'exception (True) ou la retirer (False)')
                        .setDescriptionLocalizations({
                            'en-US': 'Enable bypass (True) or remove it (False)',
                            'en-GB': 'Enable bypass (True) or remove it (False)'
                        })
                        .setRequired(false)))

        // 3. BYPASS ROLE
        .addSubcommand(sub =>
            sub.setName('bypass-role')
                .setDescription('Autoriser ou retirer un rôle d\'exception Auto-Mod (ex: VIP, Partenaires)')
                .setDescriptionLocalizations({
                    'en-US': 'Exempt or un-exempt a role from Auto-Mod filters',
                    'en-GB': 'Exempt or un-exempt a role from Auto-Mod filters'
                })
                .addRoleOption(opt =>
                    opt.setName('role')
                        .setDescription('Rôle concerné')
                        .setDescriptionLocalizations({
                            'en-US': 'Target role',
                            'en-GB': 'Target role'
                        })
                        .setRequired(true))
                .addBooleanOption(opt =>
                    opt.setName('activer')
                        .setDescription('Activer l\'exception (True) ou la retirer (False)')
                        .setDescriptionLocalizations({
                            'en-US': 'Enable bypass (True) or remove it (False)',
                            'en-GB': 'Enable bypass (True) or remove it (False)'
                        })
                        .setRequired(false)))

        // 4. MIN-AGE
        .addSubcommand(sub =>
            sub.setName('min-age')
                .setDescription('Configurer l\'âge minimum d\'un compte Discord pour rejoindre (anti-alts)')
                .setDescriptionLocalizations({
                    'en-US': 'Configure minimum Discord account age to join (anti-alts)',
                    'en-GB': 'Configure minimum Discord account age to join (anti-alts)'
                })
                .addIntegerOption(opt =>
                    opt.setName('jours')
                        .setDescription('Âge minimum en jours (0 pour désactiver, max 90)')
                        .setDescriptionLocalizations({
                            'en-US': 'Minimum age in days (0 to disable, max 90)',
                            'en-GB': 'Minimum age in days (0 to disable, max 90)'
                        })
                        .setMinValue(0)
                        .setMaxValue(90)
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('action')
                        .setDescription('Sanction appliquée aux comptes trop récents')
                        .setDescriptionLocalizations({
                            'en-US': 'Action taken against accounts that are too young',
                            'en-GB': 'Action taken against accounts that are too young'
                        })
                        .addChoices(
                            { name: '⏳ Quarantaine / Timeout 24h', value: 'quarantine' },
                            { name: '👢 Expulsion / Kick', value: 'kick' }
                        )
                        .setRequired(false)))

        // 5. STATUS
        .addSubcommand(sub =>
            sub.setName('status')
                .setDescription('Afficher l\'ensemble des règles et exceptions Auto-Modération actives')
                .setDescriptionLocalizations({
                    'en-US': 'Display all active Auto-Moderation rules and bypasses',
                    'en-GB': 'Display all active Auto-Moderation rules and bypasses'
                })),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';
        const config = getConfig(guild.id) || {};

        if (sub === 'badword') {
            const action = interaction.options.getString('action');
            const word = (interaction.options.getString('mot') || '').trim().toLowerCase();
            let list = Array.isArray(config.badWords) ? [...config.badWords] : [];

            if (action === 'list') {
                const text = list.length
                    ? list.map(w => `\`${w}\``).join(', ').slice(0, 3800)
                    : (isEn ? '*No banned words configured yet.*' : '*Aucun mot interdit configuré.*');
                return interaction.reply({
                    embeds: [
                        new EmbedBuilder()
                            .setColor(0xED4245)
                            .setTitle(isEn ? `🤬 Banned Words Filter (${list.length})` : `🤬 Filtre Mots Interdits (${list.length})`)
                            .setDescription(text)
                            .setTimestamp()
                    ],
                    ephemeral: true
                });
            }

            if (action === 'clear') {
                updateConfig(guild.id, 'badWords', []);
                return interaction.reply({
                    content: isEn ? '🧹 All banned words have been cleared.' : '🧹 La liste des mots interdits a été vidée.',
                    ephemeral: true
                });
            }

            if (!word || word.length < 2) {
                return interaction.reply({
                    content: isEn ? '❌ Please specify a word (at least 2 characters).' : '❌ Veuillez indiquer un mot d\'au moins 2 caractères.',
                    ephemeral: true
                });
            }

            if (action === 'add') {
                if (list.length >= 100) {
                    return interaction.reply({ content: isEn ? '❌ Limit of 100 banned words reached.' : '❌ Limite de 100 mots interdits atteinte.', ephemeral: true });
                }
                if (!list.includes(word)) list.push(word);
                updateConfig(guild.id, 'badWords', list);
                return interaction.reply({
                    content: isEn ? `✅ Word **\`${word}\`** added to the Auto-Mod filter.` : `✅ Le mot **\`${word}\`** a été ajouté au filtre Auto-Mod.`,
                    ephemeral: true
                });
            }

            if (action === 'remove') {
                list = list.filter(w => w !== word);
                updateConfig(guild.id, 'badWords', list);
                return interaction.reply({
                    content: isEn ? `🗑️ Word **\`${word}\`** removed from the Auto-Mod filter.` : `🗑️ Le mot **\`${word}\`** a été retiré du filtre Auto-Mod.`,
                    ephemeral: true
                });
            }
        }

        if (sub === 'bypass-channel') {
            const channel = interaction.options.getChannel('salon');
            const enable = interaction.options.getBoolean('activer') ?? true;
            let list = Array.isArray(config.automodBypassChannels) ? [...config.automodBypassChannels] : [];

            if (enable) {
                if (!list.includes(channel.id)) list.push(channel.id);
            } else {
                list = list.filter(id => id !== channel.id);
            }
            updateConfig(guild.id, 'automodBypassChannels', list);

            return interaction.reply({
                content: enable
                    ? (isEn ? `✅ ${channel} is now exempted from Auto-Mod filters.` : `✅ ${channel} est désormais exempté des filtres Auto-Mod.`)
                    : (isEn ? `🔒 Auto-Mod bypass removed for ${channel}.` : `🔒 Exception Auto-Mod retirée pour ${channel}.`),
                ephemeral: true
            });
        }

        if (sub === 'bypass-role') {
            const role = interaction.options.getRole('role');
            const enable = interaction.options.getBoolean('activer') ?? true;
            let list = Array.isArray(config.automodBypassRoles) ? [...config.automodBypassRoles] : [];

            if (enable) {
                if (!list.includes(role.id)) list.push(role.id);
            } else {
                list = list.filter(id => id !== role.id);
            }
            updateConfig(guild.id, 'automodBypassRoles', list);

            return interaction.reply({
                content: enable
                    ? (isEn ? `✅ Role ${role} is now exempted from Auto-Mod filters.` : `✅ Le rôle ${role} est désormais exempté des filtres Auto-Mod.`)
                    : (isEn ? `🔒 Auto-Mod bypass removed for role ${role}.` : `🔒 Exception Auto-Mod retirée pour le rôle ${role}.`),
                ephemeral: true
            });
        }

        if (sub === 'min-age') {
            const days = interaction.options.getInteger('jours');
            const action = interaction.options.getString('action') || config.minAgeAction || 'quarantine';
            updateConfig(guild.id, 'minAccountAgeDays', days);
            updateConfig(guild.id, 'minAgeAction', action);

            return interaction.reply({
                content: days === 0
                    ? (isEn ? '⚪ Minimum account age check disabled.' : '⚪ Vérification de l\'âge minimum du compte désactivée.')
                    : (isEn
                        ? `🛡️ Minimum account age set to **${days} day(s)** (Action: \`${action}\`).`
                        : `🛡️ Âge minimum du compte défini à **${days} jour(s)** (Sanction : \`${action}\`).`),
                ephemeral: true
            });
        }

        if (sub === 'status') {
            const badWords = Array.isArray(config.badWords) ? config.badWords : [];
            const bypassCh = (Array.isArray(config.automodBypassChannels) ? config.automodBypassChannels : []).filter(id => guild.channels.cache.has(id));
            const bypassRoles = (Array.isArray(config.automodBypassRoles) ? config.automodBypassRoles : []).filter(id => guild.roles.cache.has(id));
            const minAge = config.minAccountAgeDays || 0;

            const embed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(isEn ? '🤖 ShieldGuard • Auto-Moderation Status' : '🤖 ShieldGuard • État Auto-Modération')
                .addFields(
                    { name: isEn ? '🤬 Banned Words' : '🤬 Mots Interdits', value: `\`${badWords.length}\` ${isEn ? 'word(s) filtered' : 'mot(s) filtré(s)'}`, inline: true },
                    { name: isEn ? '⏳ Min Account Age' : '⏳ Âge Min Compte', value: minAge > 0 ? `\`${minAge}j\` (${config.minAgeAction || 'quarantine'})` : (isEn ? 'Disabled' : 'Désactivé'), inline: true },
                    { name: isEn ? '⚖️ Warn Tiers' : '⚖️ Paliers Warns', value: `\`${config.warnTiers || 'standard'}\``, inline: true },
                    { name: isEn ? '📍 Bypass Channels' : '📍 Salons d\'Exception', value: bypassCh.length ? bypassCh.map(id => `<#${id}>`).join(', ') : (isEn ? '*None*' : '*Aucun*'), inline: false },
                    { name: isEn ? '🏷️ Bypass Roles' : '🏷️ Rôles d\'Exception', value: bypassRoles.length ? bypassRoles.map(id => `<@&${id}>`).join(', ') : (isEn ? '*None*' : '*Aucun*'), inline: false }
                )
                .setFooter({ text: 'ShieldGuard v7.0 Auto-Mod Engine', iconURL: client.user.displayAvatarURL() })
                .setTimestamp();

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }
    }
};
