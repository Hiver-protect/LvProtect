/**
 * @file nick.js
 * @description Changer ou réinitialiser rapidement le pseudo d'un membre sur le serveur.
 */

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('nick')
        .setDescription('✏️ Changer ou réinitialiser le pseudo d\'un membre sur le serveur')
        .setDescriptionLocalizations({
            'en-US': '✏️ Change or reset a member\'s server nickname',
            'en-GB': '✏️ Change or reset a member\'s server nickname'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageNicknames)
        .addUserOption(opt =>
            opt.setName('user')
                .setDescription('Membre à renommer')
                .setDescriptionLocalizations({ 'en-US': 'Member to rename', 'en-GB': 'Member to rename' })
                .setRequired(true)
        )
        .addStringOption(opt =>
            opt.setName('nickname')
                .setDescription('Nouveau pseudo (laisser vide pour réinitialiser)')
                .setDescriptionLocalizations({ 'en-US': 'New nickname (leave empty to reset)', 'en-GB': 'New nickname (leave empty to reset)' })
                .setMaxLength(32)
                .setRequired(false)
        ),

    async execute(interaction) {
        const isEn = getLanguage(interaction.guildId) === 'en';
        const member = await interaction.guild.members.fetch(interaction.options.getUser('user', true).id).catch(() => null);
        if (!member) return interaction.reply({ content: isEn ? '❌ Member not found.' : '❌ Membre introuvable.', flags: 64 });
        const nick = interaction.options.getString('nickname') || null;
        try {
            await member.setNickname(nick, `ShieldGuard /nick (${interaction.user.tag})`);
            await interaction.reply({
                content: nick
                    ? (isEn ? `✅ Renamed **${member.user.username}** to **${nick}**.` : `✅ **${member.user.username}** renommé en **${nick}**.`)
                    : (isEn ? `✅ Reset nickname for **${member.user.username}**.` : `✅ Pseudo réinitialisé pour **${member.user.username}**.`),
                flags: 64
            });
        } catch (err) {
            await interaction.reply({ content: `❌ ${err.message}`, flags: 64 });
        }
    }
};
