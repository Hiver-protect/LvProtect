const { 
    SlashCommandBuilder, 
    PermissionFlagsBits, 
    EmbedBuilder 
} = require('discord.js');
const { getConfig, updateConfig } = require('../modules/guildConfig');
const { sendSecurityLog } = require('../modules/antiraid');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('autoroles')
        .setDescription('Gérer les rôles automatiques attribués à l\'arrivée / Auto-roles on join')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
        
        // --- 1. ADD ---
        .addSubcommand(sub =>
            sub.setName('add')
                .setDescription('Ajouter un rôle automatique à l\'arrivée / Add auto-role')
                .addRoleOption(opt => 
                    opt.setName('role')
                        .setDescription('Rôle à attribuer automatiquement / Role to assign')
                        .setRequired(true))
                .addStringOption(opt => 
                    opt.setName('cible')
                        .setDescription('Qui recevra ce rôle à l\'arrivée / Target')
                        .setRequired(false)
                        .addChoices(
                            { name: 'Membres (Humains seuls / Humans)', value: 'members' },
                            { name: 'Bots uniquement / Bots only', value: 'bots' },
                            { name: 'Tous (Membres & Bots / Both)', value: 'both' }
                        )))

        // --- 2. REMOVE ---
        .addSubcommand(sub =>
            sub.setName('remove')
                .setDescription('Retirer un rôle de la liste automatique / Remove auto-role')
                .addRoleOption(opt => 
                    opt.setName('role')
                        .setDescription('Rôle à retirer des autoroles / Role to remove')
                        .setRequired(true)))

        // --- 3. LIST ---
        .addSubcommand(sub =>
            sub.setName('list')
                .setDescription('Afficher la liste des rôles automatiques configurés / List auto-roles'))

        // --- 4. CLEAR ---
        .addSubcommand(sub =>
            sub.setName('clear')
                .setDescription('Effacer tous les rôles automatiques du serveur / Clear all auto-roles')),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = (getLanguage(guild.id) === 'en');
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
                    content: isEn 
                        ? `❌ The role ${role} is higher than or equal to my highest role.` 
                        : `❌ Le rôle ${role} est supérieur ou égal à mon rôle le plus élevé.`, 
                    ephemeral: true 
                });
            }
            if (role.managed) {
                return interaction.reply({ 
                    content: isEn 
                        ? `❌ The role ${role} is managed by an integration and cannot be assigned automatically.` 
                        : `❌ Le rôle ${role} est géré par une intégration externe et ne peut pas être attribué automatiquement.`, 
                    ephemeral: true 
                });
            }

            let addedTo = [];
            if (target === 'members' || target === 'both') {
                if (!autoroles.members.includes(role.id)) {
                    autoroles.members.push(role.id);
                    addedTo.push(isEn ? "Humans" : "Membres");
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
                    content: isEn 
                        ? `⚠️ The role ${role} is already configured as an auto-role for this target.` 
                        : `⚠️ Le rôle ${role} est déjà configuré comme autorole pour cette cible.`, 
                    ephemeral: true 
                });
            }

            updateConfig(guild.id, 'autoroles', autoroles);

            const embed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle(isEn ? "✅ Auto-Role Configured" : "✅ Auto-Role Ajouté")
                .setDescription(isEn 
                    ? `Role ${role} will automatically be granted to new arrivals.` 
                    : `Le rôle ${role} sera automatiquement attribué aux nouveaux arrivants.`)
                .addFields(
                    { name: isEn ? "🏷️ Role" : "🏷️ Rôle", value: `${role.name} (\`${role.id}\`)`, inline: true },
                    { name: isEn ? "👥 Target" : "👥 Cible", value: addedTo.join(' & '), inline: true }
                )
                .setFooter({ text: "ShieldGuard Auto-Roles Core" })
                .setTimestamp();

            await interaction.reply({ embeds: [embed] });

            const logEmbed = new EmbedBuilder()
                .setColor(0x3498db)
                .setTitle(isEn ? "⚙️ Configuration: Auto-Role Added" : "⚙️ Configuration : Auto-Role ajouté")
                .addFields(
                    { name: isEn ? "🏷️ Role" : "🏷️ Rôle", value: `${role.name}`, inline: true },
                    { name: isEn ? "👮 Configured by" : "👮 Configuré par", value: `${interaction.user.tag}`, inline: true },
                    { name: isEn ? "👥 Target" : "👥 Cible", value: addedTo.join(' & '), inline: true }
                )
                .setFooter({ text: "ShieldGuard Security Audit" })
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
                    content: isEn 
                        ? `⚠️ The role ${role} is not registered in the auto-roles list.` 
                        : `⚠️ Le rôle ${role} ne fait pas partie des rôles automatiques.`, 
                    ephemeral: true 
                });
            }

            autoroles.members = autoroles.members.filter(id => id !== role.id);
            autoroles.bots = autoroles.bots.filter(id => id !== role.id);
            updateConfig(guild.id, 'autoroles', autoroles);

            const embed = new EmbedBuilder()
                .setColor(0xe67e22)
                .setTitle(isEn ? "🗑️ Auto-Role Removed" : "🗑️ Auto-Role Retiré")
                .setDescription(isEn 
                    ? `Role ${role} was removed from auto-roles.` 
                    : `Le rôle ${role} a été retiré des rôles automatiques.`)
                .setFooter({ text: "ShieldGuard Auto-Roles Core" })
                .setTimestamp();

            return interaction.reply({ embeds: [embed] });
        }

        // ==========================================
        // 3. LIST
        // ==========================================
        if (sub === 'list') {
            const memberList = autoroles.members.length > 0 
                ? autoroles.members.map(id => `<@&${id}> (\`${id}\`)`).join('\n')
                : (isEn ? "*No auto-roles configured for members*" : "*Aucun rôle automatique configuré pour les membres*");

            const botList = autoroles.bots.length > 0
                ? autoroles.bots.map(id => `<@&${id}> (\`${id}\`)`).join('\n')
                : (isEn ? "*No auto-roles configured for bots*" : "*Aucun rôle automatique configuré pour les bots*");

            const embed = new EmbedBuilder()
                .setColor(0x5865F2)
                .setTitle(isEn ? "📋 Server Auto-Roles Registry" : "📋 Rôles Automatiques du Serveur")
                .setDescription(isEn 
                    ? "Roles automatically granted when users or bots join:" 
                    : "Voici les rôles qui sont automatiquement donnés lors d'une arrivée :")
                .addFields(
                    { name: isEn ? "👤 New Members (Humans)" : "👤 Nouveaux Membres (Humains)", value: memberList, inline: false },
                    { name: isEn ? "🤖 New Bots" : "🤖 Nouveaux Bots", value: botList, inline: false }
                )
                .setFooter({ text: isEn ? "Use /autoroles add or remove to manage" : "Utilisez /autoroles add ou remove pour modifier" })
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
                .setTitle(isEn ? "🧹 Auto-Roles Cleared" : "🧹 Auto-Roles Réinitialisés")
                .setDescription(isEn 
                    ? "All auto-roles for this server have been successfully deleted." 
                    : "Tous les rôles automatiques du serveur ont été effacés avec succès.")
                .setFooter({ text: "ShieldGuard Auto-Roles Core" })
                .setTimestamp();

            return interaction.reply({ embeds: [embed] });
        }
    }
};
