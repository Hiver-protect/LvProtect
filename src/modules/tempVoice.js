/**
 * @file tempVoice.js
 * @description Système complet et ultra-fiable de salons vocaux privés automatiques (Join-to-Create) avec auto-détection Hub, panneau permanent + chat vocal, 10 contrôles interactifs et auto-suppression.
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
const { getConfig, updateConfig, atomicWriteJson } = require('./guildConfig');
const { getLanguage } = require('./i18n');

const STORAGE_PATH = path.join(process.cwd(), 'data', 'temp_voice.json');
let tempVoiceCache = null;
const creationCooldowns = new Map(); // userId -> timestamp (Anti-spam 3s)

const vcCooldownPruner = setInterval(() => {
    const now = Date.now();
    for (const [uid, ts] of creationCooldowns.entries()) {
        if (now - ts > 60000) creationCooldowns.delete(uid);
    }
}, 5 * 60 * 1000);
if (typeof vcCooldownPruner.unref === 'function') vcCooldownPruner.unref();

const log = (m) => console.log(`\x1b[36m[TEMPVOICE]\x1b[0m ${m}`);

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

/**
 * Détecte si un salon vocal ressemble à un salon générateur Hub (auto-récupération si config réinitialisée)
 */
function looksLikeHubChannel(channel) {
    if (!channel || channel.type !== ChannelType.GuildVoice) return false;
    const name = (channel.name || '').toLowerCase();
    return (
        name.startsWith('➕') ||
        name.includes('créer un vocal') ||
        name.includes('creer un vocal') ||
        name.includes('create voice') ||
        name.includes('join to create')
    );
}

/**
 * Construit le panneau interactif (ownerId = null pour le panneau permanent universel)
 */
function buildVoiceControlPanel(ownerId = null, isEn = false) {
    const ownerLine = ownerId
        ? (isEn ? `👑 **Room Owner :** <@${ownerId}>\n\n` : `👑 **Propriétaire du salon :** <@${ownerId}>\n\n`)
        : (isEn ? `🎙️ **Join the Hub channel first**, then use any button below to customize your private room!\n\n` : `🎙️ **Rejoignez le salon Hub vocal**, puis utilisez les boutons ci-dessous pour gérer votre salon privé !\n\n`);

    const embed = new EmbedBuilder()
        .setColor(0xED4245)
        .setTitle(isEn ? '🔊 Private Voice Control Panel' : '🔊 Interface de Contrôle Vocal Privé')
        .setDescription(
            ownerLine +
            (isEn
                ? `• 🔒 **Lock / 🔓 Unlock** : Block or open access to everyone\n` +
                  `• 👻 **Hide / 👁️ Show** : Make your room invisible or visible\n` +
                  `• ✏️ **Rename & 👥 Limit** : Customize room name and max slots (0–99)\n` +
                  `• ➕ **Permit & 🚫 Kick** : Whitelist a friend or disconnect/block an intruder\n` +
                  `• 🔁 **Transfer & 👑 Claim** : Hand over ownership or claim an abandoned room\n\n` +
                  `*Private voice channels are automatically deleted as soon as they become empty.*`
                : `• 🔒 **Verrouiller / 🔓 Ouvrir** : Bloquer ou ouvrir l'accès au salon\n` +
                  `• 👻 **Cacher / 👁️ Afficher** : Rendre votre salon invisible ou visible\n` +
                  `• ✏️ **Renommer & 👥 Limite** : Modifier le nom ou le nombre max de places (0–99)\n` +
                  `• ➕ **Autoriser & 🚫 Expulser** : Inviter un ami ou déconnecter/bloquer un intrus\n` +
                  `• 🔁 **Transférer & 👑 Claim** : Céder la propriété ou récupérer un salon abandonné\n\n` +
                  `*Les salons vocaux privés sont supprimés automatiquement dès qu'ils sont vides.*`)
        )
        .setFooter({ text: 'ShieldGuard v5.0 • TempVoice Engine' })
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
 * Gère les entrées/sorties vocales pour créer, déplacer et supprimer les salons privés automatiquement
 */
async function handleVoiceStateUpdate(oldState, newState, client) {
    // Ignore les changements de mute/casque/caméra dans le même salon
    if (oldState.channelId === newState.channelId) return;

    const guild = newState.guild || oldState.guild;
    if (!guild) return;

    const config = getConfig(guild.id) || {};
    const store = loadStore();

    // 1. CRÉATION AUTOMATIQUE quand un membre rejoint le salon Hub
    if (newState.channelId) {
        const joinedChannel = newState.channel || guild.channels.cache.get(newState.channelId);
        let isHub = Boolean(config.voiceHubChannel && newState.channelId === config.voiceHubChannel);

        // Auto-récupération intelligente si le Hub configuré n'existe plus ou n'est pas enregistré
        if (!isHub && (!config.voiceHubChannel || !guild.channels.cache.has(config.voiceHubChannel)) && looksLikeHubChannel(joinedChannel)) {
            updateConfig(guild.id, 'voiceHubChannel', joinedChannel.id);
            if (joinedChannel.parentId) updateConfig(guild.id, 'voiceCategory', joinedChannel.parentId);
            isHub = true;
            log(`🔄 Hub vocal auto-détecté et ré-associé sur ${guild.name} : ${joinedChannel.name} (${joinedChannel.id})`);
        }

        if (isHub) {
            const member = newState.member || await guild.members.fetch(newState.id).catch(() => null);
            if (member && !member.user.bot) {
                const now = Date.now();
                const lastCreate = creationCooldowns.get(member.id) || 0;
                if (now - lastCreate >= 3000) {
                    creationCooldowns.set(member.id, now);

                    try {
                        const isEn = getLanguage(guild.id) === 'en';
                        const me = guild.members.me || await guild.members.fetchMe().catch(() => null);

                        // Vérification sécurisée de la catégorie parente
                        let parentId = config.voiceCategory || joinedChannel?.parentId || null;
                        if (parentId) {
                            const parentCat = guild.channels.cache.get(parentId);
                            if (!parentCat || parentCat.type !== ChannelType.GuildCategory) {
                                parentId = joinedChannel?.parentId || null;
                            }
                        }

                        const safeName = (member.displayName || member.user.username).replace(/[\r\n]/g, '').slice(0, 24) || 'User';
                        const roomName = isEn ? `🔊・${safeName}'s Room` : `🔊・Salon de ${safeName}`;

                        // Construction sécurisée des permissions (évite toute erreur 50013 Missing Permissions)
                        const hasAdmin = me?.permissions.has(PermissionsBitField.Flags.Administrator);
                        const memberAllow = [
                            PermissionsBitField.Flags.ViewChannel,
                            PermissionsBitField.Flags.Connect,
                            PermissionsBitField.Flags.Speak,
                            PermissionsBitField.Flags.Stream
                        ];
                        if (hasAdmin || me?.permissions.has(PermissionsBitField.Flags.MoveMembers)) {
                            memberAllow.push(PermissionsBitField.Flags.MoveMembers);
                        }
                        if (hasAdmin) {
                            memberAllow.push(PermissionsBitField.Flags.ManageChannels);
                        }

                        const createOptions = {
                            name: roomName,
                            type: ChannelType.GuildVoice,
                            permissionOverwrites: [
                                {
                                    id: guild.roles.everyone.id,
                                    allow: [
                                        PermissionsBitField.Flags.ViewChannel,
                                        PermissionsBitField.Flags.Connect,
                                        PermissionsBitField.Flags.Speak
                                    ]
                                },
                                {
                                    id: member.id,
                                    allow: memberAllow
                                },
                                {
                                    id: client.user.id,
                                    allow: [
                                        PermissionsBitField.Flags.ViewChannel,
                                        PermissionsBitField.Flags.Connect,
                                        PermissionsBitField.Flags.ManageChannels,
                                        PermissionsBitField.Flags.MoveMembers,
                                        PermissionsBitField.Flags.SendMessages,
                                        PermissionsBitField.Flags.EmbedLinks
                                    ]
                                }
                            ],
                            reason: `[ShieldGuard TempVoice] Salon privé créé pour ${member.user.tag}`
                        };
                        if (parentId) createOptions.parent = parentId;

                        const tempChannel = await guild.channels.create(createOptions);

                        store[tempChannel.id] = {
                            ownerId: member.id,
                            guildId: guild.id,
                            createdAt: Date.now()
                        };
                        saveStore(store);

                        // Déplacement fiable du membre dans son nouveau salon privé
                        await newState.setChannel(tempChannel, '[ShieldGuard TempVoice] Déplacement vers le salon privé')
                            .catch(async (moveErr) => {
                                console.error(`❌ Erreur déplacement TempVoice (${member.user.tag}):`, moveErr.message);
                                await member.voice.setChannel(tempChannel).catch((e2) => {
                                    console.error(`❌ Fallback setChannel échoué:`, e2.message);
                                });
                            });

                        log(`✨ Salon privé créé et membre déplacé : ${member.user.tag} -> ${tempChannel.name} (${tempChannel.id})`);

                        // Envoie le panneau interactif directement dans le chat texte du salon vocal
                        const panel = buildVoiceControlPanel(member.id, isEn);
                        await tempChannel.send({
                            content: `<@${member.id}>`,
                            ...panel,
                            allowedMentions: { users: [member.id] }
                        }).catch(() => {});

                        // Sécurité anti-orphelin différée (laisse 3s à Discord pour synchroniser l'état vocal)
                        setTimeout(async () => {
                            try {
                                const fresh = guild.channels.cache.get(tempChannel.id);
                                if (fresh && fresh.members.size === 0) {
                                    const s = loadStore();
                                    delete s[tempChannel.id];
                                    saveStore(s);
                                    await fresh.delete('[ShieldGuard TempVoice] Salon privé abandonné').catch(() => {});
                                }
                            } catch {}
                        }, 3000);
                    } catch (err) {
                        console.error('❌ Erreur création salon vocal privé:', err.message);
                        try {
                            const { sendErrorLog } = require('./errorLogger');
                            sendErrorLog(client, {
                                title: 'Erreur Création Salon Vocal Privé',
                                error: err,
                                context: 'TempVoice (handleVoiceStateUpdate)',
                                guild
                            });
                        } catch {}
                    }
                }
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
                log(`🗑️ Salon vocal privé vide supprimé : ${oldChannel.name}`);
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

/**
 * Résout le salon vocal temporaire cible (fonctionne depuis le chat vocal OU depuis 🎛️・interface-vocale)
 */
function resolveTempRoom(interaction) {
    const store = loadStore();
    const vc = interaction.member?.voice?.channel;
    const chan = interaction.channel;

    // 1. Si l'utilisateur clique depuis le chat texte de son salon vocal
    if (chan && store[chan.id]) return { channel: chan, meta: store[chan.id], isPermanentPanel: false };
    // 2. Si l'utilisateur clique depuis le salon texte permanent 🎛️・interface-vocale tout en étant en vocal
    if (vc && store[vc.id]) return { channel: vc, meta: store[vc.id], isPermanentPanel: true };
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
            content: isEn
                ? '❌ You must be connected to your **private voice room** first! Join the **➕ Hub** channel to create one automatically.'
                : '❌ Vous devez d\'abord être connecté dans votre **salon vocal privé** ! Rejoignez le salon **➕ Créer un Vocal** pour en créer un automatiquement.',
            ephemeral: true
        });
    }

    const { channel, meta, isPermanentPanel } = resolved;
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
            ViewChannel: true, Connect: true, Speak: true
        }).catch(() => {});

        if (!isPermanentPanel) {
            const updatedPanel = buildVoiceControlPanel(interaction.user.id, isEn);
            await interaction.message.edit(updatedPanel).catch(() => {});
        }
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
            ViewChannel: true, Connect: true, Speak: true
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
    buildVoiceControlPanel,
    handleVoiceStateUpdate,
    cleanupEmptyTempChannels,
    handleButton,
    handleModal,
    handleUserSelect,
    getActiveRoomCount
};
