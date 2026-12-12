const { SlashCommandBuilder } = require('discord.js');
const { getLanguage } = require('../modules/i18n');
const { COLORS, DIVIDER, progressBar, styledEmbed } = require('../modules/uiTheme');

const EIGHT_BALL_FR = [
    { text: 'C\'est absolument certain !', color: COLORS.SUCCESS },
    { text: 'Sans aucun doute.', color: COLORS.SUCCESS },
    { text: 'Oui, définitivement !', color: COLORS.SUCCESS },
    { text: 'Très probablement.', color: COLORS.SUCCESS },
    { text: 'Les signes pointent vers le oui.', color: COLORS.SUCCESS },
    { text: 'Réponse floue, réessaie plus tard.', color: COLORS.WARNING },
    { text: 'Impossible de prédire maintenant.', color: COLORS.WARNING },
    { text: 'Concentre-toi et repose ta question.', color: COLORS.WARNING },
    { text: 'Ne compte pas dessus.', color: COLORS.DANGER },
    { text: 'Ma réponse est non.', color: COLORS.DANGER },
    { text: 'Mes sources disent non.', color: COLORS.DANGER },
    { text: 'Très peu probable.', color: COLORS.DANGER }
];

const EIGHT_BALL_EN = [
    { text: 'It is certain!', color: COLORS.SUCCESS },
    { text: 'Without a doubt.', color: COLORS.SUCCESS },
    { text: 'Yes, definitely!', color: COLORS.SUCCESS },
    { text: 'Most likely.', color: COLORS.SUCCESS },
    { text: 'Signs point to yes.', color: COLORS.SUCCESS },
    { text: 'Reply hazy, try again later.', color: COLORS.WARNING },
    { text: 'Cannot predict right now.', color: COLORS.WARNING },
    { text: 'Concentrate and ask again.', color: COLORS.WARNING },
    { text: 'Don\'t count on it.', color: COLORS.DANGER },
    { text: 'My reply is no.', color: COLORS.DANGER },
    { text: 'My sources say no.', color: COLORS.DANGER },
    { text: 'Very doubtful.', color: COLORS.DANGER }
];

const RPS_MAP = {
    rock: { emoji: '🪨', fr: 'Pierre', en: 'Rock', beats: 'scissors' },
    paper: { emoji: '📄', fr: 'Feuille', en: 'Paper', beats: 'rock' },
    scissors: { emoji: '✂️', fr: 'Ciseaux', en: 'Scissors', beats: 'paper' }
};

module.exports = {
    data: new SlashCommandBuilder()
        .setName('fun')
        .setDescription('🎮 Mini-jeux communautaires et commandes de divertissement')
        .setDescriptionLocalizations({
            'en-US': '🎮 Community mini-games and fun entertainment commands',
            'en-GB': '🎮 Community mini-games and fun entertainment commands'
        })

        // 1. 8BALL
        .addSubcommand(sub =>
            sub.setName('8ball')
                .setDescription('Poser une question à la boule magique')
                .setDescriptionLocalizations({
                    'en-US': 'Ask the magic 8-ball a question',
                    'en-GB': 'Ask the magic 8-ball a question'
                })
                .addStringOption(opt =>
                    opt.setName('question')
                        .setDescription('Votre question')
                        .setDescriptionLocalizations({ 'en-US': 'Your question', 'en-GB': 'Your question' })
                        .setMaxLength(200)
                        .setRequired(true)))

        // 2. COINFLIP
        .addSubcommand(sub =>
            sub.setName('coinflip')
                .setDescription('Lancer une pièce (Pile ou Face)')
                .setDescriptionLocalizations({
                    'en-US': 'Flip a coin (Heads or Tails)',
                    'en-GB': 'Flip a coin (Heads or Tails)'
                }))

        // 3. ROLL
        .addSubcommand(sub =>
            sub.setName('roll')
                .setDescription('Lancer un ou plusieurs dés personnalisés')
                .setDescriptionLocalizations({
                    'en-US': 'Roll one or more custom dice',
                    'en-GB': 'Roll one or more custom dice'
                })
                .addIntegerOption(opt =>
                    opt.setName('faces')
                        .setDescription('Nombre de faces par dé (2 à 1000, défaut: 6)')
                        .setDescriptionLocalizations({ 'en-US': 'Sides per die (2 to 1000, default: 6)', 'en-GB': 'Sides per die (2 to 1000, default: 6)' })
                        .setMinValue(2)
                        .setMaxValue(1000)
                        .setRequired(false))
                .addIntegerOption(opt =>
                    opt.setName('nombre')
                        .setDescription('Nombre de dés à lancer (1 à 10, défaut: 1)')
                        .setDescriptionLocalizations({ 'en-US': 'Number of dice to roll (1 to 10, default: 1)', 'en-GB': 'Number of dice to roll (1 to 10, default: 1)' })
                        .setMinValue(1)
                        .setMaxValue(10)
                        .setRequired(false)))

        // 4. RPS
        .addSubcommand(sub =>
            sub.setName('rps')
                .setDescription('Jouer à Pierre-Feuille-Ciseaux contre ShieldGuard')
                .setDescriptionLocalizations({
                    'en-US': 'Play Rock-Paper-Scissors against ShieldGuard',
                    'en-GB': 'Play Rock-Paper-Scissors against ShieldGuard'
                })
                .addStringOption(opt =>
                    opt.setName('choix')
                        .setDescription('Votre coup')
                        .setDescriptionLocalizations({ 'en-US': 'Your move', 'en-GB': 'Your move' })
                        .setRequired(true)
                        .addChoices(
                            { name: '🪨 Pierre / Rock', value: 'rock' },
                            { name: '📄 Feuille / Paper', value: 'paper' },
                            { name: '✂️ Ciseaux / Scissors', value: 'scissors' }
                        )))

        // 5. RATE
        .addSubcommand(sub =>
            sub.setName('rate')
                .setDescription('Noter un sujet ou un membre sur 100%')
                .setDescriptionLocalizations({
                    'en-US': 'Rate a topic or member out of 100%',
                    'en-GB': 'Rate a topic or member out of 100%'
                })
                .addStringOption(opt =>
                    opt.setName('sujet')
                        .setDescription('Ce que vous souhaitez noter')
                        .setDescriptionLocalizations({ 'en-US': 'What you want to rate', 'en-GB': 'What you want to rate' })
                        .setMaxLength(100)
                        .setRequired(true))),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const isEn = getLanguage(interaction.guild.id) === 'en';

        if (sub === '8ball') {
            const question = interaction.options.getString('question');
            const pool = isEn ? EIGHT_BALL_EN : EIGHT_BALL_FR;
            const pick = pool[Math.floor(Math.random() * pool.length)];

            const embed = styledEmbed(client, {
                title: isEn ? '🎱 Magic 8-Ball' : '🎱 Boule Magique',
                description: `${DIVIDER}\n**❓ ${isEn ? 'Question' : 'Question'}:** ${question}\n**🔮 ${isEn ? 'Answer' : 'Réponse'}:** **${pick.text}**`,
                color: pick.color
            });
            return interaction.reply({ embeds: [embed] });
        }

        if (sub === 'coinflip') {
            const isHeads = Math.random() < 0.5;
            const result = isEn
                ? (isHeads ? '🪙 **Heads!**' : '🪙 **Tails!**')
                : (isHeads ? '🪙 **Face !**' : '🪙 **Pile !**');

            const embed = styledEmbed(client, {
                title: isEn ? '🪙 Coin Flip' : '🪙 Pile ou Face',
                description: `${DIVIDER}\n${isEn ? 'The coin landed on' : 'La pièce est tombée sur'} ${result}`,
                color: COLORS.GOLD
            });
            return interaction.reply({ embeds: [embed] });
        }

        if (sub === 'roll') {
            const sides = interaction.options.getInteger('faces') || 6;
            const count = interaction.options.getInteger('nombre') || 1;
            const rolls = [];
            let total = 0;

            for (let i = 0; i < count; i++) {
                const value = Math.floor(Math.random() * sides) + 1;
                rolls.push(value);
                total += value;
            }

            const embed = styledEmbed(client, {
                title: isEn ? `🎲 Dice Roll (${count}d${sides})` : `🎲 Lancer de Dés (${count}d${sides})`,
                description: count === 1
                    ? `${DIVIDER}\n🎯 ${isEn ? 'Result' : 'Résultat'} : **\`${total}\`** / ${sides}`
                    : `${DIVIDER}\n🎲 ${isEn ? 'Rolls' : 'Lancers'} : ${rolls.map(r => `\`${r}\``).join(' • ')}\n🏆 **Total :** **\`${total}\`** / ${count * sides}`,
                color: COLORS.INFO
            });
            return interaction.reply({ embeds: [embed] });
        }

        if (sub === 'rps') {
            const userChoice = interaction.options.getString('choix');
            const keys = ['rock', 'paper', 'scissors'];
            const botChoice = keys[Math.floor(Math.random() * keys.length)];

            const u = RPS_MAP[userChoice];
            const b = RPS_MAP[botChoice];

            let outcome;
            let color;
            if (userChoice === botChoice) {
                outcome = isEn ? '🤝 **It\'s a Tie!**' : '🤝 **Égalité !**';
                color = COLORS.WARNING;
            } else if (u.beats === botChoice) {
                outcome = isEn ? '🏆 **You Win!**' : '🏆 **Vous avez gagné !**';
                color = COLORS.SUCCESS;
            } else {
                outcome = isEn ? '🤖 **ShieldGuard Wins!**' : '🤖 **ShieldGuard gagne !**';
                color = COLORS.DANGER;
            }

            const embed = styledEmbed(client, {
                title: isEn ? '🎮 Rock • Paper • Scissors' : '🎮 Pierre • Feuille • Ciseaux',
                description: `${DIVIDER}\n` +
                    `👤 **${interaction.user.username}:** ${u.emoji} ${isEn ? u.en : u.fr}\n` +
                    `🛡️ **ShieldGuard:** ${b.emoji} ${isEn ? b.en : b.fr}\n\n` +
                    outcome,
                color
            });
            return interaction.reply({ embeds: [embed] });
        }

        if (sub === 'rate') {
            const subject = interaction.options.getString('sujet');
            const score = Math.floor(Math.random() * 101);
            const { bar } = progressBar(score, 100, 12);
            const color = score >= 75 ? COLORS.SUCCESS : (score >= 40 ? COLORS.GOLD : COLORS.DANGER);

            const embed = styledEmbed(client, {
                title: isEn ? '📊 ShieldGuard Meter' : '📊 Évaluateur ShieldGuard',
                description: `${DIVIDER}\n` +
                    `🎯 **${isEn ? 'Subject' : 'Sujet'}:** ${subject}\n` +
                    `📈 **${isEn ? 'Score' : 'Note'}:** \`${bar}\` **${score}%**`,
                color
            });
            return interaction.reply({ embeds: [embed] });
        }
    }
};
