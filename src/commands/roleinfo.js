/**
 * @file roleinfo.js
 * @description Affiche la fiche complète d'un rôle (couleur, membres, position, statut sécurité).
 */

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { styledEmbed } = require('../modules/uiTheme');
const { getLanguage } = require('../modules/i18n');

const DANGEROUS = [
    PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild,
    PermissionFlagsBits.ManageRoles, PermissionFlagsBits.ManageChannels,
    PermissionFlagsBits.BanMembers, PermissionFlagsBits.KickMembers
];

module.exports = {
    data: new SlashCommandBuilder()
        .setName('roleinfo')
        .setDescription('🎭 Afficher les permissions et détails complets d\'un rôle Discord')
        .setDescriptionLocalizations({
            'en-US': '🎭 Display permissions and full details of a Discord role',
            'en-GB': '🎭 Display permissions and full details of a Discord role'
        })
        .addRoleOption(opt =>
            opt.setName('role')
                .setDescription('Rôle à inspecter')
                .setDescriptionLocalizations({ 'en-US': 'Role to inspect', 'en-GB': 'Role to inspect' })
                .setRequired(true)
        ),

    async execute(interaction) {
        const isEn = getLanguage(interaction.guildId) === 'en';
        const role = interaction.options.getRole('role', true);
        const isDanger = role.permissions.any(DANGEROUS);
        const embed = styledEmbed(interaction.client, {
            guildId: interaction.guildId,
            color: role.color || 0xED4245,
            title: `🏷️ ${role.name}`
        })
            .addFields(
                { name: '🆔 ID', value: `\`${role.id}\``, inline: true },
                { name: isEn ? '🎨 Color' : '🎨 Couleur', value: `\`${role.hexColor}\``, inline: true },
                { name: isEn ? '👥 Members' : '👥 Membres', value: `\`${role.members?.size ?? 0}\``, inline: true },
                { name: isEn ? '📊 Position' : '📊 Position', value: `\`${role.position}\``, inline: true },
                { name: isEn ? '🛡️ Security' : '🛡️ Sécurité', value: isDanger ? (isEn ? '⚠️ Staff / Elevated' : '⚠️ Staff / Sensible') : (isEn ? '🟢 Safe' : '🟢 Sûr'), inline: true },
                { name: isEn ? '📅 Created' : '📅 Création', value: `<t:${Math.floor(role.createdTimestamp / 1000)}:D>`, inline: true }
            )
            .setTimestamp();
        await interaction.reply({ embeds: [embed] });
    }
};
