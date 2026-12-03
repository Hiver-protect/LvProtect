const {
    SlashCommandBuilder,
    PermissionFlagsBits
} = require('discord.js');
const economyManager = require('../modules/economyManager');
const { getLanguage } = require('../modules/i18n');
const { COLORS, DIVIDER, progressBar, styledEmbed } = require('../modules/uiTheme');

const MEDALS = ['🥇', '🥈', '🥉'];

function formatDuration(ms) {
    const totalSec = Math.max(1, Math.ceil(ms / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('economy')
        .setDescription('Système d\'économie complet : solde, banque, daily, travail, dons et classement')
        .setDescriptionLocalizations({
            'en-US': 'Full economy system: balance, bank, daily, work, transfers and leaderboard',
            'en-GB': 'Full economy system: balance, bank, daily, work, transfers and leaderboard'
        })

        // 1. BALANCE
        .addSubcommand(sub =>
            sub.setName('balance')
                .setDescription('Consulter votre portefeuille, votre banque et votre série quotidienne')
                .setDescriptionLocalizations({
                    'en-US': 'View your wallet, bank balance and daily streak',
                    'en-GB': 'View your wallet, bank balance and daily streak'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre à consulter (vous par défaut)')
                        .setDescriptionLocalizations({ 'en-US': 'Member to inspect (default: yourself)', 'en-GB': 'Member to inspect (default: yourself)' })
                        .setRequired(false)))

        // 2. DAILY
        .addSubcommand(sub =>
            sub.setName('daily')
                .setDescription('Réclamer votre récompense quotidienne (+ bonus de série)')
                .setDescriptionLocalizations({
                    'en-US': 'Claim your daily currency reward (+ streak bonus)',
                    'en-GB': 'Claim your daily currency reward (+ streak bonus)'
                }))

        // 3. WORK
        .addSubcommand(sub =>
            sub.setName('work')
                .setDescription('Travailler pour gagner de la monnaie sur le serveur')
                .setDescriptionLocalizations({
                    'en-US': 'Work a shift to earn server currency',
                    'en-GB': 'Work a shift to earn server currency'
                }))

        // 4. PAY
        .addSubcommand(sub =>
            sub.setName('pay')
                .setDescription('Envoyer de la monnaie à un autre membre')
                .setDescriptionLocalizations({
                    'en-US': 'Transfer currency to another server member',
                    'en-GB': 'Transfer currency to another server member'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Destinataire du transfert')
                        .setDescriptionLocalizations({ 'en-US': 'Transfer recipient', 'en-GB': 'Transfer recipient' })
                        .setRequired(true))
                .addIntegerOption(opt =>
                    opt.setName('montant')
                        .setDescription('Montant à transférer')
                        .setDescriptionLocalizations({ 'en-US': 'Amount to transfer', 'en-GB': 'Amount to transfer' })
                        .setMinValue(1)
                        .setRequired(true)))

        // 5. DEPOSIT
        .addSubcommand(sub =>
            sub.setName('deposit')
                .setDescription('Déposer de la monnaie dans votre banque sécurisée')
                .setDescriptionLocalizations({
                    'en-US': 'Deposit currency into your secure bank',
                    'en-GB': 'Deposit currency into your secure bank'
                })
                .addStringOption(opt =>
                    opt.setName('montant')
                        .setDescription('Montant ou "all" pour tout déposer')
                        .setDescriptionLocalizations({ 'en-US': 'Amount or "all" to deposit everything', 'en-GB': 'Amount or "all" to deposit everything' })
                        .setRequired(true)))

        // 6. WITHDRAW
        .addSubcommand(sub =>
            sub.setName('withdraw')
                .setDescription('Retirer de la monnaie de votre banque')
                .setDescriptionLocalizations({
                    'en-US': 'Withdraw currency from your bank',
                    'en-GB': 'Withdraw currency from your bank'
                })
                .addStringOption(opt =>
                    opt.setName('montant')
                        .setDescription('Montant ou "all" pour tout retirer')
                        .setDescriptionLocalizations({ 'en-US': 'Amount or "all" to withdraw everything', 'en-GB': 'Amount or "all" to withdraw everything' })
                        .setRequired(true)))

        // 7. LEADERBOARD
        .addSubcommand(sub =>
            sub.setName('leaderboard')
                .setDescription('Afficher le Top 10 des membres les plus riches du serveur')
                .setDescriptionLocalizations({
                    'en-US': 'Display the Top 10 richest server members',
                    'en-GB': 'Display the Top 10 richest server members'
                }))

        // 8. GIVE (ADMIN)
        .addSubcommand(sub =>
            sub.setName('give')
                .setDescription('Donner de la monnaie à un membre (Admin)')
                .setDescriptionLocalizations({
                    'en-US': 'Give currency to a member (Admin)',
                    'en-GB': 'Give currency to a member (Admin)'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre cible')
                        .setDescriptionLocalizations({ 'en-US': 'Target member', 'en-GB': 'Target member' })
                        .setRequired(true))
                .addIntegerOption(opt =>
                    opt.setName('montant')
                        .setDescription('Montant à ajouter')
                        .setDescriptionLocalizations({ 'en-US': 'Amount to add', 'en-GB': 'Amount to add' })
                        .setMinValue(1)
                        .setMaxValue(10000000)
                        .setRequired(true)))

        // 9. SET (ADMIN)
        .addSubcommand(sub =>
            sub.setName('set')
                .setDescription('Définir le solde exact d\'un membre (Admin)')
                .setDescriptionLocalizations({
                    'en-US': 'Set a member\'s exact wallet balance (Admin)',
                    'en-GB': 'Set a member\'s exact wallet balance (Admin)'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre cible')
                        .setDescriptionLocalizations({ 'en-US': 'Target member', 'en-GB': 'Target member' })
                        .setRequired(true))
                .addIntegerOption(opt =>
                    opt.setName('montant')
                        .setDescription('Nouveau solde')
                        .setDescriptionLocalizations({ 'en-US': 'New wallet balance', 'en-GB': 'New wallet balance' })
                        .setMinValue(0)
                        .setMaxValue(10000000)
                        .setRequired(true)))

        // 10. CONFIG (ADMIN)
        .addSubcommand(sub =>
            sub.setName('config')
                .setDescription('Configurer la devise, le daily et les gains vocaux (Admin)')
                .setDescriptionLocalizations({
                    'en-US': 'Configure currency name, symbol, daily reward and voice coins (Admin)',
                    'en-GB': 'Configure currency name, symbol, daily reward and voice coins (Admin)'
                })
                .addBooleanOption(opt =>
                    opt.setName('activer')
                        .setDescription('Activer ou désactiver l\'économie')
                        .setDescriptionLocalizations({ 'en-US': 'Enable or disable economy', 'en-GB': 'Enable or disable economy' })
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('devise')
                        .setDescription('Nom de la monnaie (ex: ShieldCoins)')
                        .setDescriptionLocalizations({ 'en-US': 'Currency name (e.g. ShieldCoins)', 'en-GB': 'Currency name (e.g. ShieldCoins)' })
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('symbole')
                        .setDescription('Emoji / symbole de la monnaie (ex: 🪙)')
                        .setDescriptionLocalizations({ 'en-US': 'Currency emoji / symbol (e.g. 🪙)', 'en-GB': 'Currency emoji / symbol (e.g. 🪙)' })
                        .setRequired(false))
                .addIntegerOption(opt =>
                    opt.setName('daily')
                        .setDescription('Récompense quotidienne de base')
                        .setDescriptionLocalizations({ 'en-US': 'Base daily reward', 'en-GB': 'Base daily reward' })
                        .setMinValue(10)
                        .setMaxValue(100000)
                        .setRequired(false))
                .addIntegerOption(opt =>
                    opt.setName('vocal')
                        .setDescription('Coins gagnés par minute en vocal (hors AFK)')
                        .setDescriptionLocalizations({ 'en-US': 'Coins earned per minute in voice (excluding AFK)', 'en-GB': 'Coins earned per minute in voice (excluding AFK)' })
                        .setMinValue(0)
                        .setMaxValue(500)
                        .setRequired(false))),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';
        const cfg = economyManager.getEcoConfig(guild.id);
        const sym = cfg.currencySymbol || '🪙';
        const cur = cfg.currencyName || 'ShieldCoins';
        const isAdmin = interaction.member.permissions.has(PermissionFlagsBits.Administrator);

        if (!cfg.enabled && !['config', 'give', 'set'].includes(sub)) {
            return interaction.reply({
                content: isEn ? '🔴 The economy system is currently disabled on this server.' : '🔴 Le système d\'économie est actuellement désactivé sur ce serveur.',
                ephemeral: true
            });
        }

        if (sub === 'balance') {
            const target = interaction.options.getUser('membre') || interaction.user;
            const w = economyManager.getWallet(guild.id, target.id);
            const net = (w.balance || 0) + (w.bank || 0);
            const lb = economyManager.getEconomyLeaderboard(guild.id, 100);
            const ecoRankIdx = lb.findIndex(e => e.userId === target.id);
            const ecoRankTxt = ecoRankIdx >= 0 ? `#${ecoRankIdx + 1}` : 'N/A';
            const { bar: bankBar, percent: bankPct } = progressBar(w.bank || 0, Math.max(1, net), 10);

            const embed = styledEmbed(client, {
                guildId: guild.id,
                color: COLORS.GOLD,
                title: `${sym} ${isEn ? 'Economy Profile' : 'Portefeuille'} • ${target.username}`,
                description:
                    `🏆 **${isEn ? 'Server Rank' : 'Rang Richesse'} :** \`${ecoRankTxt}\`  •  💎 **${isEn ? 'Net Worth' : 'Total Net'} :** \`${net.toLocaleString()}\` ${sym} ${cur}\n` +
                    `${DIVIDER}\n` +
                    `👛 **${isEn ? 'Wallet' : 'Portefeuille'} :** \`${(w.balance || 0).toLocaleString()}\` ${sym}\n` +
                    `🏦 **${isEn ? 'Secure Bank' : 'Banque Sécurisée'} :** \`${(w.bank || 0).toLocaleString()}\` ${sym} (**${bankPct}%**)\n` +
                    `\`${bankBar}\`\n\n` +
                    `🔥 **${isEn ? 'Daily Streak' : 'Série Daily'} :** \`${w.dailyStreak || 0}j\`  •  📈 **${isEn ? 'Total Earned' : 'Gains Cumulés'} :** \`${(w.totalEarned || net).toLocaleString()}\` ${sym}  •  🎒 **${isEn ? 'Items' : 'Achats'} :** \`${(w.inventory || []).length}\``
            }).setThumbnail(target.displayAvatarURL({ dynamic: true, size: 256 }));
            return interaction.reply({ embeds: [embed] });
        }

        if (sub === 'daily') {
            const res = economyManager.claimDaily(guild.id, interaction.user.id);
            if (!res.ok) {
                return interaction.reply({
                    content: isEn
                        ? `⏳ You already claimed your daily reward! Come back in **${formatDuration(res.remainingMs)}**.`
                        : `⏳ Tu as déjà réclamé ta récompense quotidienne ! Reviens dans **${formatDuration(res.remainingMs)}**.`,
                    ephemeral: true
                });
            }
            const embed = styledEmbed(client, {
                color: COLORS.SUCCESS,
                title: `${sym} ${isEn ? 'Daily Reward Claimed!' : 'Récompense Quotidienne Reçue !'}`,
                description:
                    `+${res.base.toLocaleString()} ${sym} ${isEn ? '(base)' : '(base)'}` +
                    (res.streakBonus > 0 ? `\n🔥 +${res.streakBonus.toLocaleString()} ${sym} (${isEn ? 'Streak' : 'Série'} **${res.streak}j**)` : `\n🔥 ${isEn ? 'Streak' : 'Série'} : **${res.streak}j**`) +
                    `\n\n${DIVIDER}\n` +
                    `💰 **Total :** \`+${res.total.toLocaleString()}\` ${sym} ${cur}  •  👛 **Solde :** \`${res.wallet.balance.toLocaleString()}\` ${sym}`
            });
            return interaction.reply({ embeds: [embed] });
        }

        if (sub === 'work') {
            const res = economyManager.doWork(guild.id, interaction.user.id, isEn);
            if (!res.ok) {
                return interaction.reply({
                    content: isEn
                        ? `⏳ You need to rest! You can work again in **${formatDuration(res.remainingMs)}**.`
                        : `⏳ Repose-toi un peu ! Tu pourras retravailler dans **${formatDuration(res.remainingMs)}**.`,
                    ephemeral: true
                });
            }
            const embed = styledEmbed(client, {
                color: COLORS.ACCENT,
                title: `💼 ${isEn ? 'Work Shift Complete!' : 'Mission Terminée !'}`,
                description: isEn
                    ? `You worked as **${res.job}** and earned **+${res.earned.toLocaleString()} ${sym} ${cur}**!\n\n👛 **New Wallet:** \`${res.wallet.balance.toLocaleString()}\` ${sym}`
                    : `Tu as travaillé en tant que **${res.job}** et gagné **+${res.earned.toLocaleString()} ${sym} ${cur}** !\n\n👛 **Nouveau solde :** \`${res.wallet.balance.toLocaleString()}\` ${sym}`
            });
            return interaction.reply({ embeds: [embed] });
        }

        if (sub === 'pay') {
            const target = interaction.options.getUser('membre');
            const amount = interaction.options.getInteger('montant');
            if (target.bot || target.id === interaction.user.id) {
                return interaction.reply({
                    content: isEn ? '❌ You cannot transfer currency to yourself or a bot.' : '❌ Impossible de transférer à vous-même ou à un bot.',
                    ephemeral: true
                });
            }
            const res = economyManager.transferCoins(guild.id, interaction.user.id, target.id, amount);
            if (!res.ok) {
                return interaction.reply({
                    content: isEn ? '❌ Insufficient wallet balance for this transfer.' : '❌ Solde insuffisant dans votre portefeuille.',
                    ephemeral: true
                });
            }
            return interaction.reply({
                content: isEn
                    ? `💸 ${interaction.user} sent **${amount.toLocaleString()} ${sym} ${cur}** to ${target}!`
                    : `💸 ${interaction.user} a envoyé **${amount.toLocaleString()} ${sym} ${cur}** à ${target} !`
            });
        }

        if (sub === 'deposit' || sub === 'withdraw') {
            const raw = interaction.options.getString('montant').trim().toLowerCase();
            const val = raw === 'all' ? 'all' : parseInt(raw, 10);
            if (val !== 'all' && (!Number.isFinite(val) || val <= 0)) {
                return interaction.reply({ content: isEn ? '❌ Invalid amount.' : '❌ Montant invalide.', ephemeral: true });
            }
            const res = sub === 'deposit'
                ? economyManager.deposit(guild.id, interaction.user.id, val)
                : economyManager.withdraw(guild.id, interaction.user.id, val);
            if (!res.ok) {
                return interaction.reply({
                    content: isEn ? '❌ Insufficient funds.' : '❌ Fonds insuffisants.',
                    ephemeral: true
                });
            }
            return interaction.reply({
                content: sub === 'deposit'
                    ? (isEn ? `🏦 Deposited **${res.amount.toLocaleString()} ${sym}** into your bank! (Bank: \`${res.wallet.bank.toLocaleString()}\` ${sym})` : `🏦 **${res.amount.toLocaleString()} ${sym}** déposés en banque ! (Banque : \`${res.wallet.bank.toLocaleString()}\` ${sym})`)
                    : (isEn ? `👛 Withdrew **${res.amount.toLocaleString()} ${sym}** from your bank! (Wallet: \`${res.wallet.balance.toLocaleString()}\` ${sym})` : `👛 **${res.amount.toLocaleString()} ${sym}** retirés de la banque ! (Portefeuille : \`${res.wallet.balance.toLocaleString()}\` ${sym})`),
                ephemeral: true
            });
        }

        if (sub === 'leaderboard') {
            const top = economyManager.getEconomyLeaderboard(guild.id, 10);
            if (!top.length) {
                return interaction.reply({
                    content: isEn ? '📭 No economy activity recorded yet!' : '📭 Aucune activité économique enregistrée pour le moment !',
                    ephemeral: true
                });
            }
            const lines = top.map((e, i) => {
                const medal = MEDALS[i] || `\`#${i + 1}\``;
                return `${medal} <@${e.userId}> — **\`${e.netWorth.toLocaleString()}\` ${sym}** (👛 ${e.balance.toLocaleString()} • 🏦 ${e.bank.toLocaleString()})`;
            });
            const embed = styledEmbed(client, {
                color: COLORS.GOLD,
                title: `${sym} ${guild.name} • ${isEn ? 'Top 10 Richest' : 'Top 10 Richesse'}`,
                description: `${DIVIDER}\n\n${lines.join('\n\n')}\n\n${DIVIDER}`
            }).setThumbnail(guild.iconURL({ dynamic: true }));
            return interaction.reply({ embeds: [embed] });
        }

        // ADMIN ONLY
        if (!isAdmin) {
            return interaction.reply({
                content: isEn ? '❌ Administrator permission required.' : '❌ Permission Administrateur requise.',
                ephemeral: true
            });
        }

        if (sub === 'give') {
            const target = interaction.options.getUser('membre');
            const amount = interaction.options.getInteger('montant');
            const w = economyManager.addCoins(guild.id, target.id, amount);
            return interaction.reply({
                content: isEn
                    ? `✅ Added **+${amount.toLocaleString()} ${sym} ${cur}** to ${target} (New wallet: \`${w.balance.toLocaleString()}\` ${sym}).`
                    : `✅ **+${amount.toLocaleString()} ${sym} ${cur}** ajoutés à ${target} (Nouveau solde : \`${w.balance.toLocaleString()}\` ${sym}).`,
                ephemeral: true
            });
        }

        if (sub === 'set') {
            const target = interaction.options.getUser('membre');
            const amount = interaction.options.getInteger('montant');
            const w = economyManager.setCoins(guild.id, target.id, amount);
            return interaction.reply({
                content: isEn
                    ? `✅ Set ${target}'s wallet to **${w.balance.toLocaleString()} ${sym} ${cur}**.`
                    : `✅ Solde de ${target} défini à **${w.balance.toLocaleString()} ${sym} ${cur}**.`,
                ephemeral: true
            });
        }

        if (sub === 'config') {
            const patch = {};
            const activer = interaction.options.getBoolean('activer');
            const devise = interaction.options.getString('devise');
            const symbole = interaction.options.getString('symbole');
            const daily = interaction.options.getInteger('daily');
            const vocal = interaction.options.getInteger('vocal');
            if (activer !== null) patch.enabled = activer;
            if (devise) patch.currencyName = devise;
            if (symbole) patch.currencySymbol = symbole;
            if (daily !== null) patch.dailyAmount = daily;
            if (vocal !== null) patch.voiceCoinsPerMin = vocal;

            const next = economyManager.updateEcoConfig(guild.id, patch);
            return interaction.reply({
                content: isEn
                    ? `✅ Economy updated: **${next.enabled ? 'ON' : 'OFF'}** • ${next.currencySymbol} **${next.currencyName}** • Daily: \`${next.dailyAmount}\` • Voice: \`${next.voiceCoinsPerMin}/min\`.`
                    : `✅ Économie mise à jour : **${next.enabled ? 'ON' : 'OFF'}** • ${next.currencySymbol} **${next.currencyName}** • Daily : \`${next.dailyAmount}\` • Vocal : \`${next.voiceCoinsPerMin}/min\`.`,
                ephemeral: true
            });
        }
    }
};
