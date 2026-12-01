const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder,
    ChannelType
} = require('discord.js');
const giveawayManager = require('../modules/giveawayManager');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('giveaway')
        .setDescription('Créer et gérer des concours (giveaways) interactifs avec tirage automatique')
        .setDescriptionLocalizations({
            'en-US': 'Create and manage interactive giveaways with automatic winner draws',
            'en-GB': 'Create and manage interactive giveaways with automatic winner draws'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)

        // 1. START
        .addSubcommand(sub =>
            sub.setName('start')
                .setDescription('Lancer un nouveau giveaway dans un salon')
                .setDescriptionLocalizations({
                    'en-US': 'Launch a new giveaway in a channel',
                    'en-GB': 'Launch a new giveaway in a channel'
                })
                .addStringOption(opt =>
                    opt.setName('lot')
                        .setDescription('Récompense à gagner (ex: Discord Nitro 1 mois)')
                        .setDescriptionLocalizations({
                            'en-US': 'Prize to win (e.g. Discord Nitro 1 Month)',
                            'en-GB': 'Prize to win (e.g. Discord Nitro 1 Month)'
                        })
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('duree')
                        .setDescription('Durée du concours (ex: 10m, 2h, 3j, 1w)')
                        .setDescriptionLocalizations({
                            'en-US': 'Duration (e.g. 10m, 2h, 3d, 1w)',
                            'en-GB': 'Duration (e.g. 10m, 2h, 3d, 1w)'
                        })
                        .setRequired(true))
                .addIntegerOption(opt =>
                    opt.setName('gagnants')
                        .setDescription('Nombre de gagnants (défaut: 1)')
                        .setDescriptionLocalizations({
                            'en-US': 'Number of winners (default: 1)',
                            'en-GB': 'Number of winners (default: 1)'
                        })
                        .setMinValue(1)
                        .setMaxValue(20)
                        .setRequired(false))
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon où publier le giveaway (salon actuel par défaut)')
                        .setDescriptionLocalizations({
                            'en-US': 'Channel to post giveaway in (default: current)',
                            'en-GB': 'Channel to post giveaway in (default: current)'
                        })
                        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                        .setRequired(false))
                .addRoleOption(opt =>
                    opt.setName('role_requis')
                        .setDescription('Rôle requis pour participer (optionnel)')
                        .setDescriptionLocalizations({
                            'en-US': 'Role required to join (optional)',
                            'en-GB': 'Role required to join (optional)'
                        })
                        .setRequired(false)))

        // 2. END
        .addSubcommand(sub =>
            sub.setName('end')
                .setDescription('Terminer immédiatement un giveaway et tirer les gagnants')
                .setDescriptionLocalizations({
                    'en-US': 'Immediately end a giveaway and draw winners',
                    'en-GB': 'Immediately end a giveaway and draw winners'
                })
                .addStringOption(opt =>
                    opt.setName('id')
                        .setDescription('ID du giveaway (ex: GW-A1B2C3)')
                        .setDescriptionLocalizations({
                            'en-US': 'Giveaway ID (e.g. GW-A1B2C3)',
                            'en-GB': 'Giveaway ID (e.g. GW-A1B2C3)'
                        })
                        .setAutocomplete(true)
                        .setRequired(true)))

        // 3. REROLL
        .addSubcommand(sub =>
            sub.setName('reroll')
                .setDescription('Tirer un nouveau gagnant sur un giveaway terminé')
                .setDescriptionLocalizations({
                    'en-US': 'Reroll a new winner on an ended giveaway',
                    'en-GB': 'Reroll a new winner on an ended giveaway'
                })
                .addStringOption(opt =>
                    opt.setName('id')
                        .setDescription('ID du giveaway terminé')
                        .setDescriptionLocalizations({
                            'en-US': 'Ended giveaway ID',
                            'en-GB': 'Ended giveaway ID'
                        })
                        .setAutocomplete(true)
                        .setRequired(true)))

        // 4. LIST
        .addSubcommand(sub =>
            sub.setName('list')
                .setDescription('Afficher les giveaways actifs et récents du serveur')
                .setDescriptionLocalizations({
                    'en-US': 'List active and recent server giveaways',
                    'en-GB': 'List active and recent server giveaways'
                })),

    async autocomplete(interaction) {
        if (!interaction.guildId) return interaction.respond([]).catch(() => {});
        const focused = (interaction.options.getFocused() || '').toLowerCase();
        const list = giveawayManager.listGuildGiveaways(interaction.guildId);
        const choices = list
            .filter(g => g.id.toLowerCase().includes(focused) || g.prize.toLowerCase().includes(focused))
            .slice(0, 25)
            .map(g => ({
                name: `${g.ended ? '✅' : '🎉'} ${g.id} — ${g.prize} (${g.participants.length} participants)`.slice(0, 100),
                value: g.id
            }));
        return interaction.respond(choices).catch(() => {});
    },

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';

        if (sub === 'start') {
            const prize = interaction.options.getString('lot').trim();
            const rawDuration = interaction.options.getString('duree');
            const winnerCount = interaction.options.getInteger('gagnants') || 1;
            const channel = interaction.options.getChannel('salon') || interaction.channel;
            const requiredRole = interaction.options.getRole('role_requis');

            const durationMs = giveawayManager.parseDurationMs(rawDuration);
            if (!durationMs) {
                return interaction.reply({
                    content: isEn
                        ? '❌ Invalid duration! Use formats like `30s`, `15m`, `2h`, `3d`, `1w` (between 10s and 30 days).'
                        : '❌ Durée invalide ! Utilisez un format comme `30s`, `15m`, `2h`, `3j`, `1w` (entre 10s et 30 jours).',
                    ephemeral: true
                });
            }

            const gw = await giveawayManager.startGiveaway({
                guild,
                channel,
                hostId: interaction.user.id,
                prize,
                durationMs,
                winnerCount,
                requiredRoleId: requiredRole?.id || null
            });

            return interaction.reply({
                content: isEn
                    ? `🎉 Giveaway **\`${gw.id}\`** launched in ${channel}!`
                    : `🎉 Giveaway **\`${gw.id}\`** lancé dans ${channel} !`,
                ephemeral: true
            });
        }

        if (sub === 'end') {
            const id = interaction.options.getString('id').trim().toUpperCase();
            const gw = await giveawayManager.endGiveaway(client, id);
            if (!gw) {
                return interaction.reply({
                    content: isEn ? `❌ Active giveaway \`${id}\` not found.` : `❌ Giveaway actif \`${id}\` introuvable.`,
                    ephemeral: true
                });
            }
            return interaction.reply({
                content: isEn ? `✅ Giveaway \`${id}\` ended and winners drawn!` : `✅ Giveaway \`${id}\` terminé et gagnant(s) tiré(s) !`,
                ephemeral: true
            });
        }

        if (sub === 'reroll') {
            const id = interaction.options.getString('id').trim().toUpperCase();
            const res = await giveawayManager.rerollGiveaway(client, id);
            if (!res) {
                return interaction.reply({
                    content: isEn ? `❌ Ended giveaway \`${id}\` not found.` : `❌ Giveaway terminé \`${id}\` introuvable.`,
                    ephemeral: true
                });
            }
            return interaction.reply({
                content: res.winner
                    ? (isEn ? `🔄 Rerolled! New winner: <@${res.winner}>` : `🔄 Nouveau gagnant tiré : <@${res.winner}>`)
                    : (isEn ? '⚠️ No participants available to reroll.' : '⚠️ Aucun participant disponible pour un nouveau tirage.'),
                ephemeral: true
            });
        }

        if (sub === 'list') {
            const list = giveawayManager.listGuildGiveaways(guild.id).slice(0, 10);
            if (!list.length) {
                return interaction.reply({
                    content: isEn ? '📭 No giveaways created on this server yet.' : '📭 Aucun giveaway enregistré sur ce serveur.',
                    ephemeral: true
                });
            }

            const lines = list.map(g => {
                const stamp = Math.floor(g.endsAt / 1000);
                const state = g.ended ? (isEn ? 'Ended' : 'Terminé') : `<t:${stamp}:R>`;
                return `${g.ended ? '✅' : '🎉'} **\`${g.id}\`** — **${g.prize}** • \`${g.participants.length}\` participants • ${state}`;
            });

            return interaction.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(0xED4245)
                        .setTitle(isEn ? '🎉 Server Giveaways' : '🎉 Giveaways du Serveur')
                        .setDescription(lines.join('\n'))
                        .setTimestamp()
                ],
                ephemeral: true
            });
        }
    }
};
