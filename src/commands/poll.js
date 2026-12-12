/**
 * @file poll.js
 * @description Crée un sondage interactif bilingue FR/EN avec réactions de vote automatiques.
 */

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getLanguage } = require('../modules/i18n');

const NUM_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣'];

module.exports = {
    data: new SlashCommandBuilder()
        .setName('poll')
        .setDescription('📊 Créer un sondage interactif pro avec jusqu\'à 6 choix de vote')
        .setDescriptionLocalizations({
            'en-US': '📊 Create a pro interactive poll with up to 6 voting choices',
            'en-GB': '📊 Create a pro interactive poll with up to 6 voting choices'
        })
        .addStringOption(opt =>
            opt.setName('question')
                .setDescription('Question du sondage')
                .setDescriptionLocalizations({ 'en-US': 'Poll question', 'en-GB': 'Poll question' })
                .setMaxLength(250)
                .setRequired(true)
        )
        .addStringOption(opt =>
            opt.setName('option1')
                .setDescription('Premier choix')
                .setDescriptionLocalizations({ 'en-US': 'First choice', 'en-GB': 'First choice' })
                .setMaxLength(100)
                .setRequired(true)
        )
        .addStringOption(opt =>
            opt.setName('option2')
                .setDescription('Deuxième choix')
                .setDescriptionLocalizations({ 'en-US': 'Second choice', 'en-GB': 'Second choice' })
                .setMaxLength(100)
                .setRequired(true)
        )
        .addStringOption(opt =>
            opt.setName('option3')
                .setDescription('Troisième choix (optionnel)')
                .setDescriptionLocalizations({ 'en-US': 'Third choice (optional)', 'en-GB': 'Third choice (optional)' })
                .setMaxLength(100)
                .setRequired(false)
        )
        .addStringOption(opt =>
            opt.setName('option4')
                .setDescription('Quatrième choix (optionnel)')
                .setDescriptionLocalizations({ 'en-US': 'Fourth choice (optional)', 'en-GB': 'Fourth choice (optional)' })
                .setMaxLength(100)
                .setRequired(false)
        ),

    async execute(interaction) {
        const isEn = getLanguage(interaction.guildId) === 'en';
        const question = interaction.options.getString('question', true);
        const options = [
            interaction.options.getString('option1', true),
            interaction.options.getString('option2', true),
            interaction.options.getString('option3'),
            interaction.options.getString('option4')
        ].filter(Boolean);

        const desc = options.map((opt, idx) => `${NUM_EMOJIS[idx]}  **${opt}**`).join('\n\n');
        const embed = new EmbedBuilder()
            .setColor(0xED4245)
            .setTitle(`📊 ${question}`)
            .setDescription(desc)
            .setFooter({
                text: isEn ? `Poll by ${interaction.user.username} • React to vote` : `Sondage par ${interaction.user.username} • Réagissez pour voter`,
                iconURL: interaction.user.displayAvatarURL({ size: 64 })
            })
            .setTimestamp();

        const msg = await interaction.reply({ embeds: [embed], fetchReply: true });
        for (let i = 0; i < options.length; i++) {
            await msg.react(NUM_EMOJIS[i]).catch(() => {});
        }
    }
};
