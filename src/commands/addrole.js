const { 
    SlashCommandBuilder, 
    PermissionFlagsBits, 
    EmbedBuilder 
} = require('discord.js');
const { sendSecurityLog } = require('../modules/antiraid');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('addrole')
        .setDescription('Attribuer un rôle à un membre avec vérification de hiérarchie')
        .setDescriptionLocalizations({
            'en-US': 'Assign a role to a member with hierarchy validation',
            'en-GB': 'Assign a role to a member with hierarchy validation'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
        .addUserOption(opt => 
            opt.setName('membre')
                .setDescription('Membre auquel attribuer le rôle')
                .setDescriptionLocalizations({
                    'en-US': 'Member to assign the role to',
                    'en-GB': 'Member to assign the role to'
                })
                .setRequired(true))
        .addRoleOption(opt => 
            opt.setName('role')
                .setDescription('Rôle à ajouter au membre')
                .setDescriptionLocalizations({
                    'en-US': 'Role to grant to the member',
                    'en-GB': 'Role to grant to the member'
                })
                .setRequired(true))
        .addStringOption(opt => 
            opt.setName('raison')
                .setDescription('Raison de l\'attribution du rôle')
                .setDescriptionLocalizations({
                    'en-US': 'Reason for assigning the role',
                    'en-GB': 'Reason for assigning the role'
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
                    ? `❌ The role ${role} is higher than or equal to my highest role. Please place my bot role above it in Server Settings.`
                    : `❌ Le rôle ${role} est supérieur ou égal à mon rôle le plus élevé. Placez mon rôle au-dessus dans les paramètres du serveur.`, 
                ephemeral: true 
            });
        }

        // 3. Vérification de la hiérarchie par rapport à l'exécuteur (sauf Owner)
        if (executor.id !== guild.ownerId && role.position >= executor.roles.highest.position) {
            return interaction.reply({ 
                content: isEn
                    ? `❌ You cannot assign a role higher than or equal to your highest role (${role}).`
                    : `❌ Vous ne pouvez pas attribuer un rôle supérieur ou égal au vôtre (${role}).`, 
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

        // 5. Vérification si le membre a déjà le rôle
        if (targetMember.roles.cache.has(role.id)) {
            return interaction.reply({ 
                content: isEn ? `⚠️ ${targetMember} already possesses the role ${role}.` : `⚠️ ${targetMember} possède déjà le rôle ${role}.`, 
                ephemeral: true 
            });
        }

        // 6. Attribution du rôle
        try {
            await targetMember.roles.add(role, `[By ${interaction.user.tag}] ${reason}`);

            const successEmbed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle(isEn ? "✅ Role Assigned" : "✅ Rôle Attribué")
                .setDescription(isEn 
                    ? `Role ${role} was successfully added to ${targetMember}.`
                    : `Le rôle ${role} a été ajouté avec succès à ${targetMember}.`)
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
                .setColor(0x3498db)
                .setTitle(isEn ? "🏷️ Role: Manual Assignment" : "🏷️ Rôle : Attribution manuelle")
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
            console.error("Erreur addrole:", err);
            return interaction.reply({ 
                content: isEn 
                    ? `❌ Failed to assign role: ${err.message}` 
                    : `❌ Impossible d'attribuer ce rôle : ${err.message}`, 
                ephemeral: true 
            });
        }
    }
};
