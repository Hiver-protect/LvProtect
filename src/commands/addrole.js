const { 
    SlashCommandBuilder, 
    PermissionFlagsBits, 
    EmbedBuilder 
} = require('discord.js');
const { sendSecurityLog } = require('../modules/antiraid');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('addrole')
        .setDescription('Ajouter un rôle à un membre du serveur')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
        .addUserOption(opt => 
            opt.setName('membre')
                .setDescription('Membre auquel attribuer le rôle')
                .setRequired(true))
        .addRoleOption(opt => 
            opt.setName('role')
                .setDescription('Rôle à ajouter')
                .setRequired(true))
        .addStringOption(opt => 
            opt.setName('raison')
                .setDescription('Raison de l\'attribution du rôle')
                .setRequired(false)),

    async execute(interaction, client) {
        const guild = interaction.guild;
        const executor = interaction.member;
        const targetUser = interaction.options.getUser('membre');
        const role = interaction.options.getRole('role');
        const reason = interaction.options.getString('raison') || 'Aucune raison spécifiée';

        // 1. Vérification permissions du bot
        const me = guild.members.me;
        if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) {
            return interaction.reply({ 
                content: "❌ Je n'ai pas la permission `Gérer les rôles` (`Manage Roles`).", 
                ephemeral: true 
            });
        }

        // 2. Vérification de la hiérarchie du rôle par rapport au bot
        if (role.position >= me.roles.highest.position) {
            return interaction.reply({ 
                content: `❌ Le rôle ${role} est supérieur ou égal à mon rôle le plus élevé. Placez mon rôle au-dessus dans les paramètres du serveur.`, 
                ephemeral: true 
            });
        }

        // 3. Vérification de la hiérarchie par rapport à l'exécuteur (sauf Owner)
        if (executor.id !== guild.ownerId && role.position >= executor.roles.highest.position) {
            return interaction.reply({ 
                content: `❌ Vous ne pouvez pas attribuer un rôle supérieur ou égal au vôtre (${role}).`, 
                ephemeral: true 
            });
        }

        // 4. Récupération du membre cible
        const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
        if (!targetMember) {
            return interaction.reply({ 
                content: "❌ Ce membre est introuvable sur le serveur.", 
                ephemeral: true 
            });
        }

        // 5. Vérification si le membre a déjà le rôle
        if (targetMember.roles.cache.has(role.id)) {
            return interaction.reply({ 
                content: `⚠️ ${targetMember} possède déjà le rôle ${role}.`, 
                ephemeral: true 
            });
        }

        // 6. Attribution du rôle
        try {
            await targetMember.roles.add(role, `[Par ${interaction.user.tag}] ${reason}`);

            const successEmbed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle("✅ Rôle Attribué / Role Added")
                .setDescription(`Le rôle ${role} a été ajouté avec succès à ${targetMember}.`)
                .addFields(
                    { name: "👤 Membre / Member", value: `${targetUser.tag} (\`${targetUser.id}\`)`, inline: true },
                    { name: "🏷️ Rôle / Role", value: `${role.name} (\`${role.id}\`)`, inline: true },
                    { name: "📝 Raison / Reason", value: reason, inline: false }
                )
                .setFooter({ text: "Gestion des Rôles • Role Manager" })
                .setTimestamp();

            await interaction.reply({ embeds: [successEmbed] });

            // Log de sécurité
            const logEmbed = new EmbedBuilder()
                .setColor(0x3498db)
                .setTitle("🏷️ Rôle : Attribution manuelle")
                .addFields(
                    { name: "👤 Cible", value: `${targetUser.tag} (\`${targetUser.id}\`)`, inline: true },
                    { name: "👮 Modérateur", value: `${interaction.user.tag}`, inline: true },
                    { name: "🏷️ Rôle", value: `${role.name}`, inline: true },
                    { name: "📝 Raison", value: reason, inline: false }
                )
                .setTimestamp();

            await sendSecurityLog(guild, logEmbed, client);

        } catch (err) {
            console.error("Erreur addrole:", err.message);
            return interaction.reply({ 
                content: `❌ Impossible d'ajouter le rôle : ${err.message}`, 
                ephemeral: true 
            });
        }
    }
};
