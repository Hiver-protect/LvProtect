const {
    SlashCommandBuilder,
    PermissionFlagsBits
} = require('discord.js');
const economyManager = require('../modules/economyManager');
const { getLanguage } = require('../modules/i18n');
const { COLORS, DIVIDER, styledEmbed } = require('../modules/uiTheme');

const DANGEROUS_PERMISSIONS = [
    PermissionFlagsBits.Administrator,
    PermissionFlagsBits.ManageGuild,
    PermissionFlagsBits.ManageRoles,
    PermissionFlagsBits.ManageChannels,
    PermissionFlagsBits.ManageWebhooks,
    PermissionFlagsBits.BanMembers,
    PermissionFlagsBits.KickMembers,
    PermissionFlagsBits.ModerateMembers,
    PermissionFlagsBits.ManageMessages,
    PermissionFlagsBits.MentionEveryone
];

module.exports = {
    data: new SlashCommandBuilder()
        .setName('shop')
        .setDescription('Boutique personnalisée du serveur : acheter des rôles & objets avec votre monnaie')
        .setDescriptionLocalizations({
            'en-US': 'Custom server shop: buy roles & items with your currency',
            'en-GB': 'Custom server shop: buy roles & items with your currency'
        })

        // 1. LIST
        .addSubcommand(sub =>
            sub.setName('list')
                .setDescription('Afficher tous les articles et rôles disponibles dans la boutique')
                .setDescriptionLocalizations({
                    'en-US': 'Display all items and roles available in the server shop',
                    'en-GB': 'Display all items and roles available in the server shop'
                }))

        // 2. BUY
        .addSubcommand(sub =>
            sub.setName('buy')
                .setDescription('Acheter un article ou un rôle dans la boutique')
                .setDescriptionLocalizations({
                    'en-US': 'Purchase an item or role from the server shop',
                    'en-GB': 'Purchase an item or role from the server shop'
                })
                .addStringOption(opt =>
                    opt.setName('article')
                        .setDescription('Nom exact ou ID de l\'article à acheter')
                        .setDescriptionLocalizations({ 'en-US': 'Exact name or ID of the item to buy', 'en-GB': 'Exact name or ID of the item to buy' })
                        .setRequired(true)))

        // 3. ADD (ADMIN)
        .addSubcommand(sub =>
            sub.setName('add')
                .setDescription('Ajouter un rôle ou article personnalisé à la boutique (Admin)')
                .setDescriptionLocalizations({
                    'en-US': 'Add a custom role or item to the shop (Admin)',
                    'en-GB': 'Add a custom role or item to the shop (Admin)'
                })
                .addStringOption(opt =>
                    opt.setName('nom')
                        .setDescription('Nom de l\'article')
                        .setDescriptionLocalizations({ 'en-US': 'Item name', 'en-GB': 'Item name' })
                        .setRequired(true))
                .addIntegerOption(opt =>
                    opt.setName('prix')
                        .setDescription('Prix en monnaie du serveur')
                        .setDescriptionLocalizations({ 'en-US': 'Price in server currency', 'en-GB': 'Price in server currency' })
                        .setMinValue(1)
                        .setMaxValue(10000000)
                        .setRequired(true))
                .addRoleOption(opt =>
                    opt.setName('role')
                        .setDescription('Rôle attribué automatiquement à l\'achat (optionnel)')
                        .setDescriptionLocalizations({ 'en-US': 'Role automatically granted on purchase (optional)', 'en-GB': 'Role automatically granted on purchase (optional)' })
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('description')
                        .setDescription('Description de l\'article')
                        .setDescriptionLocalizations({ 'en-US': 'Item description', 'en-GB': 'Item description' })
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('emoji')
                        .setDescription('Emoji de l\'article (ex: 👑)')
                        .setDescriptionLocalizations({ 'en-US': 'Item emoji (e.g. 👑)', 'en-GB': 'Item emoji (e.g. 👑)' })
                        .setRequired(false))
                .addIntegerOption(opt =>
                    opt.setName('stock')
                        .setDescription('Stock limité (-1 ou vide = illimité)')
                        .setDescriptionLocalizations({ 'en-US': 'Limited stock (-1 or empty = unlimited)', 'en-GB': 'Limited stock (-1 or empty = unlimited)' })
                        .setMinValue(-1)
                        .setRequired(false)))

        // 4. REMOVE (ADMIN)
        .addSubcommand(sub =>
            sub.setName('remove')
                .setDescription('Supprimer un article de la boutique (Admin)')
                .setDescriptionLocalizations({
                    'en-US': 'Remove an item from the server shop (Admin)',
                    'en-GB': 'Remove an item from the server shop (Admin)'
                })
                .addStringOption(opt =>
                    opt.setName('article')
                        .setDescription('Nom ou ID de l\'article à supprimer')
                        .setDescriptionLocalizations({ 'en-US': 'Item name or ID to remove', 'en-GB': 'Item name or ID to remove' })
                        .setRequired(true))),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';
        const cfg = economyManager.getEcoConfig(guild.id);
        const sym = cfg.currencySymbol || '🪙';
        const cur = cfg.currencyName || 'ShieldCoins';
        const isAdmin = interaction.member.permissions.has(PermissionFlagsBits.Administrator);

        if (sub === 'list') {
            const shop = economyManager.getShop(guild.id);
            if (!shop.length) {
                return interaction.reply({
                    content: isEn
                        ? '🛒 The server shop is empty. Admins can add items via `/shop add` or the Web Dashboard!'
                        : '🛒 La boutique est vide. Les admins peuvent ajouter des rôles/articles via `/shop add` ou le Dashboard Web !',
                    ephemeral: true
                });
            }
            const lines = shop.map((item, idx) => {
                const roleTag = item.roleId ? ` • 🎭 <@&${item.roleId}>` : '';
                const stockTag = item.stock >= 0 ? ` • 📦 Stock: \`${item.stock}\`` : '';
                const desc = item.description ? `\n> *${item.description}*` : '';
                return `**${idx + 1}. ${item.emoji || '🎁'} ${item.name}** — \`${item.price.toLocaleString()}\` ${sym}${roleTag}${stockTag}${desc}`;
            });
            const embed = styledEmbed(client, {
                color: COLORS.ACCENT,
                title: `🛒 ${guild.name} • ${isEn ? 'Server Shop' : 'Boutique du Serveur'}`,
                description: `${DIVIDER}\n\n${lines.join('\n\n')}\n\n${DIVIDER}\n💡 ${isEn ? 'Use `/shop buy article:<name>` to purchase!' : 'Utilisez `/shop buy article:<nom>` pour acheter !'}`
            }).setThumbnail(guild.iconURL({ dynamic: true }));
            return interaction.reply({ embeds: [embed] });
        }

        if (sub === 'buy') {
            if (!cfg.enabled) {
                return interaction.reply({
                    content: isEn ? '🔴 Economy is currently disabled.' : '🔴 L\'économie est désactivée.',
                    ephemeral: true
                });
            }
            const query = interaction.options.getString('article');
            const res = await economyManager.buyShopItem(guild, interaction.member, query);
            if (!res.ok) {
                const map = {
                    not_found: isEn ? '❌ Item not found in the shop.' : '❌ Article introuvable dans la boutique.',
                    out_of_stock: isEn ? '❌ This item is out of stock!' : '❌ Cet article est en rupture de stock !',
                    insufficient: isEn
                        ? `❌ Not enough ${cur}! You need \`${res.item?.price?.toLocaleString()}\` ${sym} (you have \`${res.balance?.toLocaleString()}\` ${sym}).`
                        : `❌ Pas assez de ${cur} ! Prix : \`${res.item?.price?.toLocaleString()}\` ${sym} (votre solde : \`${res.balance?.toLocaleString()}\` ${sym}).`,
                    already_owned: isEn ? '❌ You already own this role!' : '❌ Vous possédez déjà ce rôle !',
                    role_dangerous: isEn ? '🛡️ Purchase blocked: this role has dangerous permissions.' : '🛡️ Achat bloqué : ce rôle possède des permissions dangereuses.',
                    role_hierarchy: isEn ? '❌ My role is not high enough to assign this role.' : '❌ Mon rôle n\'est pas assez haut pour attribuer ce rôle.',
                    role_missing: isEn ? '❌ Linked role no longer exists.' : '❌ Le rôle lié n\'existe plus.'
                };
                return interaction.reply({ content: map[res.error] || '❌ Erreur lors de l\'achat.', ephemeral: true });
            }
            const embed = styledEmbed(client, {
                color: COLORS.SUCCESS,
                title: `🛍️ ${isEn ? 'Purchase Successful!' : 'Achat Réussi !'}`,
                description:
                    `${res.item.emoji || '🎁'} **${res.item.name}** (${res.item.price.toLocaleString()} ${sym} ${cur})` +
                    (res.grantedRole ? `\n🎭 ${isEn ? 'Role granted:' : 'Rôle attribué :'} ${res.grantedRole}` : '') +
                    `\n\n👛 ${isEn ? 'Remaining balance:' : 'Solde restant :'} \`${res.wallet.balance.toLocaleString()}\` ${sym}`
            });
            return interaction.reply({ embeds: [embed] });
        }

        if (!isAdmin) {
            return interaction.reply({
                content: isEn ? '❌ Administrator permission required.' : '❌ Permission Administrateur requise.',
                ephemeral: true
            });
        }

        if (sub === 'add') {
            const role = interaction.options.getRole('role');
            if (role) {
                if (role.managed || role.permissions.any(DANGEROUS_PERMISSIONS)) {
                    return interaction.reply({
                        content: isEn ? '🛡️ Blocked: cannot sell a role with dangerous/admin permissions.' : '🛡️ Bloqué : impossible de vendre un rôle avec des permissions dangereuses/admin.',
                        ephemeral: true
                    });
                }
                if (role.position >= guild.members.me.roles.highest.position) {
                    return interaction.reply({
                        content: isEn ? '❌ This role is higher than my highest role.' : '❌ Ce rôle est au-dessus de mon rôle le plus élevé.',
                        ephemeral: true
                    });
                }
            }
            const res = economyManager.addShopItem(guild.id, {
                name: interaction.options.getString('nom'),
                price: interaction.options.getInteger('prix'),
                roleId: role ? role.id : null,
                description: interaction.options.getString('description') || '',
                emoji: interaction.options.getString('emoji') || '🎁',
                stock: interaction.options.getInteger('stock') ?? -1
            });
            if (!res.ok) return interaction.reply({ content: `❌ ${res.error}`, ephemeral: true });
            return interaction.reply({
                content: isEn
                    ? `✅ Added **${res.item.emoji} ${res.item.name}** (\`${res.item.price.toLocaleString()}\` ${sym}) to the shop!`
                    : `✅ **${res.item.emoji} ${res.item.name}** (\`${res.item.price.toLocaleString()}\` ${sym}) ajouté à la boutique !`,
                ephemeral: true
            });
        }

        if (sub === 'remove') {
            const query = interaction.options.getString('article');
            const res = economyManager.removeShopItem(guild.id, query);
            if (!res.ok) {
                return interaction.reply({ content: isEn ? '❌ Item not found.' : '❌ Article introuvable.', ephemeral: true });
            }
            return interaction.reply({
                content: isEn ? `🗑️ Removed **${query}** from the shop.` : `🗑️ **${query}** supprimé de la boutique.`,
                ephemeral: true
            });
        }
    }
};
