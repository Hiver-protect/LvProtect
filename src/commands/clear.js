/**
 * @file clear.js
 * @description Nettoyage rapide de 1 à 100 messages dans un salon (avec filtre membre optionnel).
 */

const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { getLanguage } = require('../modules/guildConfig');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('clear')
        .setDescription('Supprimer rapidement entre 1 et 100 messages dans ce salon.')
        .setDescriptionLocalizations({
            'en-US': 'Quickly delete between 1 and 100 messages in this channel.',
            'en-GB': 'Quickly delete between 1 and 100 messages in this channel.'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
        .addIntegerOption(opt =>
            opt.setName('amount')
                .setDescription('Nombre de messages à supprimer (1 à 100)')
                .setDescriptionLocalizations({ 'en-US': 'Number of messages to delete (1 to 100)', 'en-GB': 'Number of messages to delete (1 to 100)' })
                .setMinValue(1)
                .setMaxValue(100)
                .setRequired(true)
        )
        .addUserOption(opt =>
            opt.setName('user')
                .setDescription('Filtrer uniquement les messages de ce membre (optionnel)')
                .setDescriptionLocalizations({ 'en-US': 'Only delete messages from this user (optional)', 'en-GB': 'Only delete messages from this user (optional)' })
                .setRequired(false)
        ),

    async execute(interaction) {
        const isEn = getLanguage(interaction.guildId) === 'en';
        const amount = interaction.options.getInteger('amount', true);
        const targetUser = interaction.options.getUser('user');

        await interaction.deferReply({ ephemeral: true });

        try {
            const fetched = await interaction.channel.messages.fetch({ limit: 100 });
            let toDelete = targetUser
                ? fetched.filter(m => m.author.id === targetUser.id).first(amount)
                : fetched.first(amount);

            if (!Array.isArray(toDelete)) toDelete = toDelete ? [toDelete] : [];
            const deleted = await interaction.channel.bulkDelete(toDelete, true);

            const embed = new EmbedBuilder()
                .setColor(0x2ECC71)
                .setTitle(isEn ? '🧹 Channel Cleaned' : '🧹 Salon Nettoyé')
                .setDescription(isEn
                    ? `Deleted **${deleted.size}** message(s)${targetUser ? ` from **${targetUser.tag}**` : ''}.`
                    : `**${deleted.size}** message(s) supprimé(s)${targetUser ? ` de **${targetUser.tag}**` : ''}.`)
                .setTimestamp();

            await interaction.editReply({ embeds: [embed] });
        } catch (err) {
            await interaction.editReply({
                content: isEn ? `❌ Unable to delete messages: ${err.message}` : `❌ Impossible de supprimer les messages : ${err.message}`
            });
        }
    }
};
