const { 
    SlashCommandBuilder, 
    PermissionFlagsBits, 
    EmbedBuilder 
} = require('discord.js');
const { getConfig, updateConfig } = require('../modules/guildConfig');
const { sendSecurityLog } = require('../modules/antiraid');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('autoroles')
        .setDescription('Gérer les rôles automatiques attribués à l\'arrivée (Auto-roles)')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
        
        // --- 1. ADD ---
        .addSubcommand(sub =>
            sub.setName('add')
                .setDescription('Ajouter un rôle automatique à l\'arrivée')
                .addRoleOption(opt => 
                    opt.setName('role')
                        .setDescription('Rôle à attribuer automatiquement')
                        .setRequired(true))
                .addStringOption(opt => 
                    opt.setName('cible')
                        .setDescription('Qui recevra ce rôle à l\'arrivée')
                        .setRequired(false)
                        .addChoices(
                            { name: 'Membres (Humains seuls)', value: 'members' },
                            { name: 'Bots uniquement', value: 'bots' },
                            { name: 'Tous (Membres & Bots)', value: 'both' }
                        )))

        // --- 2. REMOVE ---
        .addSubcommand(sub =>
            sub.setName('remove')
                .setDescription('Retirer un rôle de la liste automatique')
                .addRoleOption(opt => 
                    opt.setName('role')
                        .setDescription('Rôle à retirer des autoroles')
                        .setRequired(true)))

        // --- 3. LIST ---
        .addSubcommand(sub =>
            sub.setName('list')
                .setDescription('Afficher la liste des rôles automatiques configurés'))

        // --- 4. CLEAR ---
        .addSubcommand(sub =>
            sub.setName('clear')
                .setDescription('Effacer tous les rôles automatiques du serveur')),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const config = getConfig(guild.id) || {};
        const autoroles = config.autoroles || { members: [], bots: [] };
        if (!autoroles.members) autoroles.members = [];
        if (!autoroles.bots) autoroles.bots = [];

        // ==========================================
        // 1. ADD
        // ==========================================
        if (sub === 'add') {
            const role = interaction.options.getRole('role');
            const target = interaction.options.getString('cible') || 'members';
            const me = guild.members.me;

            // Vérifications de hiérarchie
            if (role.position >= me.roles.highest.position) {
                return interaction.reply({ 
                    content: `❌ Le rôle ${role} est supérieur ou égal à mon rôle le plus élevé.`, 
                    ephemeral: true 
                });
            }
            if (role.managed) {
                return interaction.reply({ 
                    content: `❌ Le rôle ${role} est géré par une intégration externe et ne peut pas être attribué automatiquement.`, 
                    ephemeral: true 
                });
            }

            let addedTo = [];
            if (target === 'members' || target === 'both') {
                if (!autoroles.members.includes(role.id)) {
                    autoroles.members.push(role.id);
                    addedTo.push("Membres");
                }
            }
            if (target === 'bots' || target === 'both') {
                if (!autoroles.bots.includes(role.id)) {
                    autoroles.bots.push(role.id);
                    addedTo.push("Bots");
                }
            }

            if (addedTo.length === 0) {
                return interaction.reply({ 
                    content: `⚠️ Le rôle ${role} est déjà configuré comme autorole pour cette cible.`, 
                    ephemeral: true 
                });
            }

            updateConfig(guild.id, 'autoroles', autoroles);

            const embed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle("✅ Auto-Role Ajouté / Auto-Role Added")
                .setDescription(`Le rôle ${role} sera automatiquement attribué aux nouveaux arrivants.`)
                .addFields(
                    { name: "🏷️ Rôle", value: `${role.name} (\`${role.id}\`)`, inline: true },
                    { name: "👥 Cible", value: addedTo.join(' & '), inline: true }
                )
                .setFooter({ text: "Système Auto-Roles • LvProtect / Security Core" })
                .setTimestamp();

            await interaction.reply({ embeds: [embed] });

            const logEmbed = new EmbedBuilder()
                .setColor(0x3498db)
                .setTitle("⚙️ Configuration : Auto-Role ajouté")
                .addFields(
                    { name: "🏷️ Rôle", value: `${role.name}`, inline: true },
                    { name: "👮 Configuré par", value: `${interaction.user.tag}`, inline: true },
                    { name: "👥 Cible", value: addedTo.join(' & '), inline: true }
                )
                .setTimestamp();

            return sendSecurityLog(guild, logEmbed, client);
        }

        // ==========================================
        // 2. REMOVE
        // ==========================================
        if (sub === 'remove') {
            const role = interaction.options.getRole('role');
            const hadMem = autoroles.members.includes(role.id);
            const hadBot = autoroles.bots.includes(role.id);

            if (!hadMem && !hadBot) {
                return interaction.reply({ 
                    content: `⚠️ Le rôle ${role} ne fait pas partie des rôles automatiques.`, 
                    ephemeral: true 
                });
            }

            autoroles.members = autoroles.members.filter(id => id !== role.id);
            autoroles.bots = autoroles.bots.filter(id => id !== role.id);
            updateConfig(guild.id, 'autoroles', autoroles);

            const embed = new EmbedBuilder()
                .setColor(0xe67e22)
                .setTitle("🗑️ Auto-Role Retiré / Auto-Role Removed")
                .setDescription(`Le rôle ${role} a été retiré des rôles automatiques.`)
                .setTimestamp();

            return interaction.reply({ embeds: [embed] });
        }

        // ==========================================
        // 3. LIST
        // ==========================================
        if (sub === 'list') {
            const memberList = autoroles.members.length > 0 
                ? autoroles.members.map(id => `<@&${id}> (\`${id}\`)`).join('\n')
                : "*Aucun rôle automatique configuré pour les membres*";

            const botList = autoroles.bots.length > 0
                ? autoroles.bots.map(id => `<@&${id}> (\`${id}\`)`).join('\n')
                : "*Aucun rôle automatique configuré pour les bots*";

            const embed = new EmbedBuilder()
                .setColor(0x5865F2)
                .setTitle("📋 Rôles Automatiques du Serveur / Auto-Roles")
                .setDescription("Voici les rôles qui sont automatiquement donnés lors d'une arrivée :")
                .addFields(
                    { name: "👤 Nouveaux Membres (Humains)", value: memberList, inline: false },
                    { name: "🤖 Nouveaux Bots", value: botList, inline: false }
                )
                .setFooter({ text: "Utilisez /autoroles add ou remove pour modifier" })
                .setTimestamp();

            return interaction.reply({ embeds: [embed] });
        }

        // ==========================================
        // 4. CLEAR
        // ==========================================
        if (sub === 'clear') {
            updateConfig(guild.id, 'autoroles', { members: [], bots: [] });

            const embed = new EmbedBuilder()
                .setColor(0xe74c3c)
                .setTitle("🧹 Auto-Roles Réinitialisés")
                .setDescription("Tous les rôles automatiques du serveur ont été effacés avec succès.")
                .setTimestamp();

            return interaction.reply({ embeds: [embed] });
        }
    }
};
