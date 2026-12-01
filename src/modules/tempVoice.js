/**
 * @file tempVoice.js
 * @description Système complet de salons vocaux privés automatiques (Join-to-Create) avec anti-spam, panneau interactif (Lock, Hide, Rename, Limit, Permit, Kick, Transfer, Claim) et auto-suppression.
 */

const fs = require('fs');
const path = require('path');
const {
    ChannelType,
    PermissionsBitField,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    UserSelectMenuBuilder
} = require('discord.js');
const { getConfig, atomicWriteJson } = require('./guildConfig');
const { getLanguage } = require('./i18n');

const STORAGE_PATH = path.join(process.cwd(), 'data', 'temp_voice.json');
let tempVoiceCache = null;
const creationCooldowns = new Map(); // userId -> timestamp (Anti-spam 5s)

const vcCooldownPruner = setInterval(() => {
    const now = Date.now();
    for (const [uid, ts] of creationCooldowns.entries()) {
        if (now - ts > 60000) creationCooldowns.delete(uid);
    }
}, 5 * 60 * 1000);
if (typeof vcCooldownPruner.unref === 'function') vcCooldownPruner.unref();

function loadStore() {
    if (tempVoiceCache !== null) return tempVoiceCache;
    try {
        if (!fs.existsSync(STORAGE_PATH)) {
            atomicWriteJson(STORAGE_PATH, {});
            tempVoiceCache = {};
            return tempVoiceCache;
        }
        tempVoiceCache = JSON.parse(fs.readFileSync(STORAGE_PATH, 'utf8') || '{}');
        return tempVoiceCache;
    } catch {
        tempVoiceCache = {};
        return tempVoiceCache;
    }
}

function saveStore(data) {
    try {
        tempVoiceCache = data;
        atomicWriteJson(STORAGE_PATH, data);
    } catch (e) {
        console.error('❌ Erreur save tempVoice:', e.message);
    }
}

function isTempRoom(channelId) {
    if (!channelId) return false;
    const store = loadStore();
    return Boolean(store[channelId]);
}

function buildVoiceControlPanel(ownerId, isEn = false) {
    const embed = new EmbedBuilder()
        .setColor(0xED4245)
        .setTitle(isEn ? '🔊 Private Voice Control Panel' : '🔊 Panneau de Contrôle Vocal Privé')
        .setDescription(
            isEn
                ? `👑 **Room Owner :** <@${ownerId}>\n\n` +
                  `Manage your private voice room instantaneously with the buttons below:\n` +
                  `• 🔒 **Lock / Unlock** : Block or open access to everyone\n` +
                  `• 👻 **Hide / Show** : Make the room invisible or visible\n` +
                  `• ✏️ **Rename & 👥 Limit** : Customize room name and max slots\n` +
                  `• ➕ **Permit & 🚫 Kick** : Whitelist a friend or kick an intruder\n` +
                  `• 🔁 **Transfer & 👑 Claim** : Hand over ownership or claim an abandoned room\n\n` +
                  `*This channel is automatically deleted when empty.*`
                : `👑 **Propriétaire du salon :** <@${ownerId}>\n\n` +
                  `Gérez votre salon vocal privé en direct avec les boutons ci-dessous :\n` +
                  `• 🔒 **Verrouiller / Ouvrir** : Bloquer ou ouvrir l'accès au salon\n` +
                  `• 👻 **Cacher / Afficher** : Rendre le salon invisible ou visible\n` +
                  `• ✏️ **Renommer & 👥 Limite** : Modifier le nom ou le nombre max de places\n` +
                  `• ➕ **Autoriser & 🚫 Expulser** : Inviter un ami ou exclure un intrus\n` +
                  `• 🔁 **Transférer & 👑 Claim** : Céder la propriété ou récupérer un salon abandonné\n\n` +
                  `*Ce salon sera supprimé automatiquement dès qu'il sera vide.*`
        )
        .setFooter({ text: 'ShieldGuard TempVoice Engine' })
        .setTimestamp();

    const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('vc_lock').setLabel(isEn ? 'Lock' : 'Verrouiller').setEmoji('🔒').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('vc_unlock').setLabel(isEn ? 'Unlock' : 'Ouvrir').setEmoji('🔓').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId('vc_hide').setLabel(isEn ? 'Hide' : 'Cacher').setEmoji('👻').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('vc_show').setLabel(isEn ? 'Show' : 'Afficher').setEmoji('👁️').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('vc_rename').setLabel(isEn ? 'Rename' : 'Renommer').setEmoji('✏️').setStyle(ButtonStyle.Primary)
    );

    const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('vc_limit').setLabel(isEn ? 'Limit' : 'Limite').setEmoji('👥').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('vc_permit').setLabel(isEn ? 'Permit' : 'Autoriser').setEmoji('➕').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId('vc_kick').setLabel(isEn ? 'Kick' : 'Expulser').setEmoji('🚫').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('vc_transfer').setLabel(isEn ? 'Transfer' : 'Transférer').setEmoji('🔁').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('vc_claim').setLabel(isEn ? 'Claim' : 'Claim').setEmoji('👑').setStyle(ButtonStyle.Secondary)
    );

    return { embeds: [embed], components: [row1, row2] };
}

/**
 * Gère les entrées/sorties vocales pour créer et supprimer les salons privés automatiquement
 */
async function handleVoiceStateUpdate(oldState, newState, client) {
    const guild = newState.guild || oldState.guild;
    if (!guild) return;

    const config = getConfig(guild.id) || {};
    const store = loadStore();

    // 1. CRÉATION AUTOMATIQUE quand un membre rejoint le salon Hub
    if (newState.channelId && config.voiceHubChannel && newState.channelId === config.voiceHubChannel) {
        const member = newState.member;
        if (member && !member.user.bot) {
            const now = Date.now();
            const lastCreate = creationCooldowns.get(member.id) || 0;
            if (now - lastCreate < 5000) return; // Anti-spam 5s
            creationCooldowns.set(member.id, now);

            try {
                const isEn = getLanguage(guild.id) === 'en';
                const hubChannel = newState.channel;
                const parentId = config.voiceCategory || hubChannel?.parentId || null;
                const safeName = (member.displayName || member.user.username).slice(0, 24);
                const roomName = isEn ? `🔊・${safeName}'s Room` : `🔊・Salon de ${safeName}`;

                const tempChannel = await guild.channels.create({
                    name: roomName,
                    type: ChannelType.GuildVoice,
                    parent: parentId,
                    permissionOverwrites: [
                        {
                            id: guild.roles.everyone.id,
                            allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.Connect, PermissionsBitField.Flags.Speak]
                        },
                        {
                            id: member.id,
                            allow: [
                                PermissionsBitField.Flags.ViewChannel,
                                PermissionsBitField.Flags.Connect,
                                PermissionsBitField.Flags.Speak,
                                PermissionsBitField.Flags.MoveMembers,
                                PermissionsBitField.Flags.ManageChannels
                            ]
                        },
                        {
                            id: client.user.id,
                            allow: [
                                PermissionsBitField.Flags.ViewChannel,
                                PermissionsBitField.Flags.Connect,
                                PermissionsBitField.Flags.ManageChannels,
                                PermissionsBitField.Flags.MoveMembers,
                                PermissionsBitField.Flags.SendMessages
                            ]
                        }
                    ],
                    reason: `[ShieldGuard TempVoice] Salon privé créé pour ${member.user.tag}`
                });

                store[tempChannel.id] = {
                    ownerId: member.id,
                    guildId: guild.id,
                    createdAt: Date.now()
                };
                saveStore(store);

                const moved = await member.voice.setChannel(tempChannel).then(() => true).catch(() => false);

                // Nettoyage immédiat si le membre a quitté avant d'être déplacé (anti salon orphelin)
                if (!moved || !member.voice.channelId) {
                    delete store[tempChannel.id];
                    saveStore(store);
                    await tempChannel.delete('[ShieldGuard TempVoice] Nettoyage salon orphelin').catch(() => {});
                    return;
                }

                const panel = buildVoiceControlPanel(member.id, isEn);
                await tempChannel.send({ content: `<@${member.id}>`, ...panel, allowedMentions: { users: [member.id] } }).catch(() => {});
            } catch (err) {
                console.error('❌ Erreur création salon vocal privé:', err.message);
            }
        }
    }

    // 2. AUTO-SUPPRESSION quand un salon temporaire devient vide
    if (oldState.channelId && store[oldState.channelId]) {
        const oldChannel = oldState.channel || guild.channels.cache.get(oldState.channelId);
        if (!oldChannel || oldChannel.members.size === 0) {
            delete store[oldState.channelId];
            saveStore(store);
            if (oldChannel) {
                await oldChannel.delete('[ShieldGuard TempVoice] Salon privé vide supprimé automatiquement').catch(() => {});
            }
        }
    }
}

/**
 * Nettoie au démarrage du bot les anciens salons temporaires vides (après redémarrage)
 */
async function cleanupEmptyTempChannels(client) {
    const store = loadStore();
    let changed = false;

    for (const [channelId] of Object.entries(store)) {
        const ch = await client.channels.fetch(channelId).catch(() => null);
        if (!ch) {
            delete store[channelId];
            changed = true;
        } else if (ch.members && ch.members.size === 0) {
            await ch.delete('[ShieldGuard TempVoice] Nettoyage démarrage').catch(() => {});
            delete store[channelId];
            changed = true;
        }
    }

    if (changed) saveStore(store);
}

function resolveTempRoom(interaction) {
    const store = loadStore();
    const vc = interaction.member?.voice?.channel;
    const chan = interaction.channel;

    if (chan && store[chan.id]) return { channel: chan, meta: store[chan.id] };
    if (vc && store[vc.id]) return { channel: vc, meta: store[vc.id] };
    return null;
}

/**
 * Gestionnaire des boutons du panneau vocal privé (vc_*)
 */
async function handleButton(interaction) {
    const id = interaction.customId;
    const isEn = getLanguage(interaction.guildId) === 'en';
    const resolved = resolveTempRoom(interaction);

    if (!resolved) {
        return interaction.reply({
            content: isEn ? '❌ You must be inside a managed private voice room.' : '❌ Vous devez être dans un salon vocal privé géré par ShieldGuard.',
            ephemeral: true
        });
    }

    const { channel, meta } = resolved;
    const store = loadStore();
    const isAdmin = interaction.member.permissions.has(PermissionsBitField.Flags.Administrator);

    // Claim spécial : autorisé si le propriétaire n'est plus dans le salon
    if (id === 'vc_claim') {
        if (meta.ownerId === interaction.user.id) {
            return interaction.reply({ content: isEn ? '👑 You already own this voice room!' : '👑 Vous êtes déjà le propriétaire de ce salon !', ephemeral: true });
        }
        if (channel.members.has(meta.ownerId)) {
            return interaction.reply({
                content: isEn ? `❌ The owner (<@${meta.ownerId}>) is still inside the room.` : `❌ Le propriétaire (<@${meta.ownerId}>) est toujours présent dans le salon.`,
                ephemeral: true
            });
        }
        store[channel.id].ownerId = interaction.user.id;
        saveStore(store);
        await channel.permissionOverwrites.edit(interaction.user.id, {
            ViewChannel: true, Connect: true, Speak: true, MoveMembers: true, ManageChannels: true
        }).catch(() => {});

        const updatedPanel = buildVoiceControlPanel(interaction.user.id, isEn);
        await interaction.message.edit(updatedPanel).catch(() => {});
        return interaction.reply({
            content: isEn ? '👑 You are now the owner of this private voice room!' : '👑 Vous êtes désormais le propriétaire de ce salon vocal privé !',
            ephemeral: true
        });
    }

    // Toutes les autres actions nécessitent d'être propriétaire ou admin
    if (meta.ownerId !== interaction.user.id && !isAdmin) {
        return interaction.reply({
            content: isEn ? `❌ Only the room owner (<@${meta.ownerId}>) can control this room.` : `❌ Seul le propriétaire du salon (<@${meta.ownerId}>) peut utiliser ces contrôles.`,
            ephemeral: true
        });
    }

    if (id === 'vc_lock') {
        await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { Connect: false });
        return interaction.reply({ content: isEn ? '🔒 Voice room **locked**! Only permitted users can join.' : '🔒 Salon vocal **verrouillé** ! Seuls les membres autorisés peuvent rejoindre.', ephemeral: true });
    }
    if (id === 'vc_unlock') {
        await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { Connect: true });
        return interaction.reply({ content: isEn ? '🔓 Voice room **unlocked**! Everyone can join.' : '🔓 Salon vocal **ouvert** ! Tout le monde peut rejoindre.', ephemeral: true });
    }
    if (id === 'vc_hide') {
        await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { ViewChannel: false });
        return interaction.reply({ content: isEn ? '👻 Voice room **hidden** from everyone else.' : '👻 Salon vocal **caché** aux autres membres.', ephemeral: true });
    }
    if (id === 'vc_show') {
        await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { ViewChannel: true });
        return interaction.reply({ content: isEn ? '👁️ Voice room is now **visible** again.' : '👁️ Le salon vocal est de nouveau **visible**.', ephemeral: true });
    }

    if (id === 'vc_rename') {
        const modal = new ModalBuilder()
            .setCustomId(`vc_modal_rename_${channel.id}`)
            .setTitle(isEn ? 'Rename Voice Room' : 'Renommer le Salon Vocal');
        const input = new TextInputBuilder()
            .setCustomId('vc_new_name')
            .setLabel(isEn ? 'New room name' : 'Nouveau nom du salon')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('🔊・Gaming Squad')
            .setValue(channel.name.slice(0, 60))
            .setRequired(true)
            .setMaxLength(60);
        modal.addComponents(new ActionRowBuilder().addComponents(input));
        return interaction.showModal(modal);
    }

    if (id === 'vc_limit') {
        const modal = new ModalBuilder()
            .setCustomId(`vc_modal_limit_${channel.id}`)
            .setTitle(isEn ? 'Set User Limit' : 'Définir la Limite de Membres');
        const input = new TextInputBuilder()
            .setCustomId('vc_new_limit')
            .setLabel(isEn ? 'Max users (0 = unlimited, max 99)' : 'Nombre max de personnes (0 = illimité, max 99)')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('5')
            .setValue(String(channel.userLimit || 0))
            .setRequired(true)
            .setMaxLength(2);
        modal.addComponents(new ActionRowBuilder().addComponents(input));
        return interaction.showModal(modal);
    }

    if (id === 'vc_permit') {
        const row = new ActionRowBuilder().addComponents(
            new UserSelectMenuBuilder()
                .setCustomId(`vc_select_permit_${channel.id}`)
                .setPlaceholder(isEn ? '➕ Choose a user to allow in your room...' : '➕ Choisissez un membre à autoriser dans votre salon...')
        );
        return interaction.reply({
            content: isEn ? 'Select a member to grant access to your private voice room:' : 'Sélectionnez le membre à autoriser dans votre salon vocal privé :',
            components: [row],
            ephemeral: true
        });
    }

    if (id === 'vc_kick') {
        const row = new ActionRowBuilder().addComponents(
            new UserSelectMenuBuilder()
                .setCustomId(`vc_select_kick_${channel.id}`)
                .setPlaceholder(isEn ? '🚫 Choose a user to kick & block...' : '🚫 Choisissez un membre à expulser et bloquer...')
        );
        return interaction.reply({
            content: isEn ? 'Select a member to disconnect and block from your voice room:' : 'Sélectionnez le membre à déconnecter et bloquer de votre salon :',
            components: [row],
            ephemeral: true
        });
    }

    if (id === 'vc_transfer') {
        const row = new ActionRowBuilder().addComponents(
            new UserSelectMenuBuilder()
                .setCustomId(`vc_select_transfer_${channel.id}`)
                .setPlaceholder(isEn ? '🔁 Choose the new room owner...' : '🔁 Choisissez le nouveau propriétaire du salon...')
        );
        return interaction.reply({
            content: isEn ? 'Select a member to transfer ownership of this voice room to:' : 'Sélectionnez le membre auquel transférer la propriété de ce salon :',
            components: [row],
            ephemeral: true
        });
    }
}

/**
 * Gestionnaire des Modals vocal (Rename & Limit)
 */
async function handleModal(interaction) {
    const id = interaction.customId;
    const isEn = getLanguage(interaction.guildId) === 'en';
    const store = loadStore();

    if (id.startsWith('vc_modal_rename_')) {
        const channelId = id.replace('vc_modal_rename_', '');
        const meta = store[channelId];
        const channel = interaction.guild.channels.cache.get(channelId);
        if (!meta || !channel) return interaction.reply({ content: isEn ? '❌ Voice room not found.' : '❌ Salon introuvable.', ephemeral: true });
        if (meta.ownerId !== interaction.user.id && !interaction.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
            return interaction.reply({ content: isEn ? '❌ Unauthorized action.' : '❌ Action non autorisée.', ephemeral: true });
        }

        const newName = interaction.fields.getTextInputValue('vc_new_name').trim().slice(0, 60);
        if (!newName) return interaction.reply({ content: isEn ? '❌ Invalid room name.' : '❌ Nom invalide.', ephemeral: true });

        await channel.setName(newName).catch(() => {});
        return interaction.reply({
            content: isEn ? `✏️ Voice room renamed to **\`${newName}\`**!` : `✏️ Salon vocal renommé en **\`${newName}\`** !`,
            ephemeral: true
        });
    }

    if (id.startsWith('vc_modal_limit_')) {
        const channelId = id.replace('vc_modal_limit_', '');
        const meta = store[channelId];
        const channel = interaction.guild.channels.cache.get(channelId);
        if (!meta || !channel) return interaction.reply({ content: isEn ? '❌ Voice room not found.' : '❌ Salon introuvable.', ephemeral: true });
        if (meta.ownerId !== interaction.user.id && !interaction.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
            return interaction.reply({ content: isEn ? '❌ Unauthorized action.' : '❌ Action non autorisée.', ephemeral: true });
        }

        const limit = parseInt(interaction.fields.getTextInputValue('vc_new_limit').trim(), 10);
        if (isNaN(limit) || limit < 0 || limit > 99) {
            return interaction.reply({
                content: isEn ? '❌ Please enter a valid number between `0` and `99`.' : '❌ Veuillez entrer un nombre valide entre `0` et `99`.',
                ephemeral: true
            });
        }

        await channel.setUserLimit(limit).catch(() => {});
        return interaction.reply({
            content: limit === 0
                ? (isEn ? '👥 User limit removed (**Unlimited**).' : '👥 Limite supprimée (**Illimité**).')
                : (isEn ? `👥 User limit set to **${limit}** member(s).` : `👥 Limite définie à **${limit}** membre(s).`),
            ephemeral: true
        });
    }
}

/**
 * Gestionnaire des UserSelectMenus (Permit, Kick & Transfer)
 */
async function handleUserSelect(interaction) {
    const id = interaction.customId;
    const isEn = getLanguage(interaction.guildId) === 'en';
    const store = loadStore();
    const targetId = interaction.values?.[0];
    if (!targetId) return;

    const notFoundMsg = isEn ? '❌ Voice room not found.' : '❌ Salon introuvable.';
    const unauthMsg = isEn ? '❌ Unauthorized action.' : '❌ Action non autorisée.';

    if (id.startsWith('vc_select_permit_')) {
        const channelId = id.replace('vc_select_permit_', '');
        const meta = store[channelId];
        const channel = interaction.guild.channels.cache.get(channelId);
        if (!meta || !channel) return interaction.update({ content: notFoundMsg, components: [] });
        if (meta.ownerId !== interaction.user.id && !interaction.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
            return interaction.update({ content: unauthMsg, components: [] });
        }

        await channel.permissionOverwrites.edit(targetId, { ViewChannel: true, Connect: true, Speak: true }).catch(() => {});
        return interaction.update({
            content: isEn ? `✅ <@${targetId}> is now allowed to join your private room!` : `✅ <@${targetId}> est désormais autorisé à rejoindre votre salon privé !`,
            components: []
        });
    }

    if (id.startsWith('vc_select_kick_')) {
        const channelId = id.replace('vc_select_kick_', '');
        const meta = store[channelId];
        const channel = interaction.guild.channels.cache.get(channelId);
        if (!meta || !channel) return interaction.update({ content: notFoundMsg, components: [] });
        if (meta.ownerId !== interaction.user.id && !interaction.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
            return interaction.update({ content: unauthMsg, components: [] });
        }
        if (targetId === meta.ownerId) {
            return interaction.update({ content: isEn ? '❌ You cannot kick yourself.' : '❌ Vous ne pouvez pas vous expulser vous-même.', components: [] });
        }

        await channel.permissionOverwrites.edit(targetId, { Connect: false }).catch(() => {});
        const targetMember = await interaction.guild.members.fetch(targetId).catch(() => null);
        if (targetMember?.voice?.channelId === channel.id) {
            await targetMember.voice.disconnect('[ShieldGuard TempVoice] Expulsé par le propriétaire du salon').catch(() => {});
        }
        return interaction.update({
            content: isEn ? `🚫 <@${targetId}> was kicked and blocked from your voice room.` : `🚫 <@${targetId}> a été expulsé et bloqué de votre salon vocal.`,
            components: []
        });
    }

    if (id.startsWith('vc_select_transfer_')) {
        const channelId = id.replace('vc_select_transfer_', '');
        const meta = store[channelId];
        const channel = interaction.guild.channels.cache.get(channelId);
        if (!meta || !channel) return interaction.update({ content: notFoundMsg, components: [] });
        if (meta.ownerId !== interaction.user.id && !interaction.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
            return interaction.update({ content: unauthMsg, components: [] });
        }

        store[channel.id].ownerId = targetId;
        saveStore(store);

        await channel.permissionOverwrites.edit(targetId, {
            ViewChannel: true, Connect: true, Speak: true, MoveMembers: true, ManageChannels: true
        }).catch(() => {});

        return interaction.update({
            content: isEn ? `🔁 Ownership of <#${channel.id}> has been transferred to <@${targetId}>!` : `🔁 La propriété de <#${channel.id}> a été transférée à <@${targetId}> !`,
            components: []
        });
    }
}

function getActiveRoomCount(guildId) {
    const store = loadStore();
    return Object.values(store).filter(r => r.guildId === guildId).length;
}

module.exports = {
    isTempRoom,
    handleVoiceStateUpdate,
    cleanupEmptyTempChannels,
    handleButton,
    handleModal,
    handleUserSelect,
    getActiveRoomCount
};
