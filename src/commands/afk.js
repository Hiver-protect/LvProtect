const { SlashCommandBuilder } = require('discord.js');
const { getLanguage } = require('../modules/i18n');
const { COLORS, styledEmbed } = require('../modules/uiTheme');

// Map mémoire : `${guildId}-${userId}` -> { reason, since }
const afkUsers = new Map();

async function handleAfkMessage(message, client) {
    if (!message?.guild || message.author?.bot) return;

    const guildId = message.guild.id;
    const isEn = getLanguage(guildId) === 'en';
    const authorKey = `${guildId}-${message.author.id}`;

    // 1. Retour de l'utilisateur AFK
    if (afkUsers.has(authorKey)) {
        const entry = afkUsers.get(authorKey);
        afkUsers.delete(authorKey);

        // Retire le préfixe [AFK] si présent et modifiable
        if (message.member?.manageable && message.member.nickname?.startsWith('[AFK] ')) {
            await message.member.setNickname(message.member.nickname.slice(6)).catch(() => {});
        }

        const welcomeBack = await message.channel.send({
            content: isEn
                ? `👋 Welcome back ${message.author}! Your **AFK** status (since <t:${Math.floor(entry.since / 1000)}:R>) has been removed.`
                : `👋 Bon retour ${message.author} ! Ton statut **AFK** (depuis <t:${Math.floor(entry.since / 1000)}:R>) a été retiré.`
        }).catch(() => null);
        if (welcomeBack) setTimeout(() => welcomeBack.delete().catch(() => {}), 7000);
    }

    // 2. Notification si un utilisateur mentionné est AFK
    if (message.mentions?.users?.size > 0) {
        for (const mentioned of message.mentions.users.values()) {
            if (mentioned.id === message.author.id || mentioned.bot) continue;
            const targetKey = `${guildId}-${mentioned.id}`;
            if (afkUsers.has(targetKey)) {
                const entry = afkUsers.get(targetKey);
                const notice = await message.reply({
                    embeds: [
                        styledEmbed(client, {
                            color: COLORS.WARNING,
                            description: isEn
                                ? `😴 **${mentioned.username}** is currently **AFK** (since <t:${Math.floor(entry.since / 1000)}:R>).\n📝 **Reason :** ${entry.reason}`
                                : `😴 **${mentioned.username}** est actuellement **AFK** (depuis <t:${Math.floor(entry.since / 1000)}:R>).\n📝 **Raison :** ${entry.reason}`
                        })
                    ],
                    allowedMentions: { repliedUser: false }
                }).catch(() => null);
                if (notice) setTimeout(() => notice.delete().catch(() => {}), 10000);
                break; // Une seule notice propre par message
            }
        }
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('afk')
        .setDescription('Définir votre statut AFK (absent) avec réponse automatique aux mentions')
        .setDescriptionLocalizations({
            'en-US': 'Set your AFK status with automatic mention notifications',
            'en-GB': 'Set your AFK status with automatic mention notifications'
        })
        .addStringOption(opt =>
            opt.setName('raison')
                .setDescription('Raison de votre absence (optionnel)')
                .setDescriptionLocalizations({ 'en-US': 'Reason for being AFK (optional)', 'en-GB': 'Reason for being AFK (optional)' })
                .setMaxLength(150)
                .setRequired(false)),

    async execute(interaction, client) {
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';
        const reason = interaction.options.getString('raison')?.trim() || (isEn ? 'AFK' : 'Absent(e)');

        const key = `${guild.id}-${interaction.user.id}`;
        afkUsers.set(key, { reason, since: Date.now() });

        // Préfixe discret [AFK] sur le pseudo si le bot a la permission
        if (interaction.member?.manageable && !interaction.member.displayName.startsWith('[AFK]')) {
            const newNick = `[AFK] ${interaction.member.displayName}`.slice(0, 32);
            await interaction.member.setNickname(newNick).catch(() => {});
        }

        return interaction.reply({
            embeds: [
                styledEmbed(client, {
                    color: COLORS.INFO,
                    title: isEn ? '😴 AFK Status Activated' : '😴 Statut AFK Activé',
                    description: isEn
                        ? `You are now marked as **AFK**.\n📝 **Reason :** ${reason}\n\n*Your status will automatically clear as soon as you send a message.*`
                        : `Vous êtes désormais marqué comme **AFK**.\n📝 **Raison :** ${reason}\n\n*Votre statut se retirera automatiquement dès votre prochain message.*`
                })
            ],
            ephemeral: true
        });
    },

    handleAfkMessage
};
