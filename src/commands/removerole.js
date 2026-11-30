const { 
    SlashCommandBuilder, 
    PermissionFlagsBits, 
    EmbedBuilder 
} = require('discord.js');
const { sendSecurityLog } = require('../modules/antiraid');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('removerole')
        .setDescription('Retirer un rôle à un membre avec traçabilité dans les logs')
        .setDescriptionLocalizations({
            'en-US': 'Remove a role from a member with audit log tracking',
            'en-GB': 'Remove a role from a member with audit log tracking'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
        .addUserOption(opt => 
            opt.setName('membre')
                .setDescription('Membre auquel retirer le rôle')
                .setDescriptionLocalizations({
                    'en-US': 'Member to remove the role from',
                    'en-GB': 'Member to remove the role from'
                })
                .setRequired(true))
        .addRoleOption(opt => 
            opt.setName('role')
                .setDescription('Rôle à retirer au membre')
                .setDescriptionLocalizations({
                    'en-US': 'Role to remove from the member',
                    'en-GB': 'Role to remove from the member'
                })
                .setRequired(true))
        .addStringOption(opt => 
            opt.setName('raison')
                .setDescription('Raison du retrait du rôle')
                .setDescriptionLocalizations({
                    'en-US': 'Reason for removing the role',
                    'en-GB': 'Reason for removing the role'
                })
                .setRequired(false)),

    async execute(interaction, client) {
        const guild = interaction.guild;
        const executor = interaction.member;
        const targetUser = interaction.options.getUser('membre');
        const role = interaction.options.getRole('role');
        const isEn = (getLanguage(guild.id) === 'en');
        const reason = interaction.options.getString('raison') || (isEn ? 'No reason specified' : 'Aucune raison spécifiée');

        // 1. Vérification permissions du bot
        const me = guild.members.me;
        if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) {
            return interaction.reply({ 
                content: isEn 
                    ? "❌ I don't have the `Manage Roles` permission." 
                    : "❌ Je n'ai pas la permission `Gérer les rôles` (`Manage Roles`).", 
                ephemeral: true 
            });
        }

        // 2. Vérification de la hiérarchie du rôle par rapport au bot
        if (role.position >= me.roles.highest.position) {
            return interaction.reply({ 
                content: isEn 
                    ? `❌ The role ${role} is higher than or equal to my highest role.` 
                    : `❌ Le rôle ${role} est supérieur ou égal à mon rôle le plus élevé.`, 
                ephemeral: true 
            });
        }

        // 3. Vérification de la hiérarchie par rapport à l'exécuteur (sauf Owner)
        if (executor.id !== guild.ownerId && role.position >= executor.roles.highest.position) {
            return interaction.reply({ 
                content: isEn 
                    ? `❌ You cannot remove a role higher than or equal to your highest role (${role}).` 
                    : `❌ Vous ne pouvez pas retirer un rôle supérieur ou égal au vôtre (${role}).`, 
                ephemeral: true 
            });
        }

        // 4. Récupération du membre cible
        const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
        if (!targetMember) {
            return interaction.reply({ 
                content: isEn ? "❌ Target member not found on this server." : "❌ Ce membre est introuvable sur le serveur.", 
                ephemeral: true 
            });
        }

        // 5. Vérification si le membre possède bien le rôle
        if (!targetMember.roles.cache.has(role.id)) {
            return interaction.reply({ 
                content: isEn ? `⚠️ ${targetMember} does not possess the role ${role}.` : `⚠️ ${targetMember} ne possède pas le rôle ${role}.`, 
                ephemeral: true 
            });
        }

        // 6. Retrait du rôle
        try {
            await targetMember.roles.remove(role, `[By ${interaction.user.tag}] ${reason}`);

            const successEmbed = new EmbedBuilder()
                .setColor(0xe67e22)
                .setTitle(isEn ? "✅ Role Revoked" : "✅ Rôle Retiré")
                .setDescription(isEn 
                    ? `Role ${role} was successfully removed from ${targetMember}.` 
                    : `Le rôle ${role} a été retiré avec succès de ${targetMember}.`)
                .addFields(
                    { name: isEn ? "👤 Member" : "👤 Membre", value: `${targetUser.tag} (\`${targetUser.id}\`)`, inline: true },
                    { name: isEn ? "🏷️ Role" : "🏷️ Rôle", value: `${role.name} (\`${role.id}\`)`, inline: true },
                    { name: isEn ? "📝 Reason" : "📝 Raison", value: reason, inline: false }
                )
                .setFooter({ text: "ShieldGuard Role Manager" })
                .setTimestamp();

            await interaction.reply({ embeds: [successEmbed] });

            // Log de sécurité
            const logEmbed = new EmbedBuilder()
                .setColor(0xe67e22)
                .setTitle(isEn ? "🏷️ Role: Manual Removal" : "🏷️ Rôle : Retrait manuel")
                .addFields(
                    { name: isEn ? "👤 Target" : "👤 Cible", value: `${targetUser.tag} (\`${targetUser.id}\`)`, inline: true },
                    { name: isEn ? "👮 Moderator" : "👮 Modérateur", value: `${interaction.user.tag}`, inline: true },
                    { name: isEn ? "🏷️ Role" : "🏷️ Rôle", value: `${role.name}`, inline: true },
                    { name: isEn ? "📝 Reason" : "📝 Raison", value: reason, inline: false }
                )
                .setFooter({ text: "ShieldGuard Security Audit" })
                .setTimestamp();

            await sendSecurityLog(guild, logEmbed, client);

        } catch (err) {
            console.error("Erreur removerole:", err);
            return interaction.reply({ 
                content: isEn 
                    ? `❌ Failed to remove role: ${err.message}` 
                    : `❌ Impossible de retirer ce rôle : ${err.message}`, 
                ephemeral: true 
            });
        }
    }
};
