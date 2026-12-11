/**
 * @file inviteTracker.js
 * @description Suivi en temps réel des invitations (Regular, Left, Fake anti-alts) avec classement Top 10 et persistance atomique.
 */

const fs = require('fs');
const path = require('path');
const { PermissionsBitField, EmbedBuilder, AuditLogEvent } = require('discord.js');
const { atomicWriteJson } = require('./guildConfig');
const { getLanguage } = require('./i18n');

const STORAGE_PATH = path.join(process.cwd(), 'data', 'invites.json');
let statsCache = null;

// Cache mémoire des invitations Discord par serveur : guildId -> Map(code -> { uses, inviterId, inviterTag })
const guildInvitesCache = new Map();

function loadStats() {
    if (statsCache !== null) return statsCache;
    try {
        if (!fs.existsSync(STORAGE_PATH)) {
            atomicWriteJson(STORAGE_PATH, {});
            statsCache = {};
            return statsCache;
        }
        statsCache = JSON.parse(fs.readFileSync(STORAGE_PATH, 'utf8') || '{}');
        return statsCache;
    } catch {
        statsCache = {};
        return statsCache;
    }
}

function saveStats(data) {
    try {
        statsCache = data;
        atomicWriteJson(STORAGE_PATH, data);
    } catch (e) {
        console.error('❌ Erreur save invites:', e.message);
    }
}

async function cacheGuildInvites(guild) {
    try {
        if (!guild?.members?.me?.permissions.has(PermissionsBitField.Flags.ManageGuild)) return;
        const invites = await guild.invites.fetch().catch(() => null);
        if (!invites) return;
        const map = new Map();
        for (const inv of invites.values()) {
            map.set(inv.code, {
                uses: inv.uses || 0,
                inviterId: inv.inviter?.id || null,
                inviterTag: inv.inviter?.tag || null
            });
        }
        guildInvitesCache.set(guild.id, map);
    } catch {}
}

async function initInviteTracker(client) {
    for (const guild of client.guilds.cache.values()) {
        await cacheGuildInvites(guild);
    }
}

function onInviteCreate(invite) {
    if (!invite?.guild) return;
    let map = guildInvitesCache.get(invite.guild.id);
    if (!map) {
        map = new Map();
        guildInvitesCache.set(invite.guild.id, map);
    }
    map.set(invite.code, {
        uses: invite.uses || 0,
        inviterId: invite.inviter?.id || null,
        inviterTag: invite.inviter?.tag || null
    });
}

function onInviteDelete(invite) {
    if (!invite?.guild) return;
    const map = guildInvitesCache.get(invite.guild.id);
    if (map) map.delete(invite.code);
}

async function sendInviteLoggerEmbed(guild, embed) {
    try {
        const { sendCategoryLog } = require('./advancedLogger');
        await sendCategoryLog(guild, 'members', embed);
    } catch {}
}

/**
 * Détecte quelle invitation a été utilisée lors de l'arrivée d'un membre (et log façon InviteLogger Pro)
 */
async function trackMemberJoin(member) {
    const guild = member?.guild;
    if (!guild) return null;
    const isEn = getLanguage(guild.id) === 'en';
    const createdTs = Math.floor(member.user.createdTimestamp / 1000);

    // Cas 1 : Ajout d'un Bot (Audit Log BotAdd)
    if (member.user.bot) {
        let addedBy = null;
        try {
            const logs = await guild.fetchAuditLogs({ type: AuditLogEvent.BotAdd, limit: 5 }).catch(() => null);
            const entry = logs?.entries?.find(e => e.target?.id === member.id && (Date.now() - e.createdTimestamp) < 20000);
            if (entry?.executor) addedBy = entry.executor;
        } catch {}
        const botEmbed = new EmbedBuilder()
            .setColor(0x38BDF8)
            .setAuthor({ name: isEn ? '🤖 Bot Added (InviteLogger)' : '🤖 Bot Ajouté (InviteLogger)', iconURL: member.user.displayAvatarURL() })
            .setDescription(addedBy
                ? (isEn ? `${member} 🤖 was just added to the server by **${addedBy.tag}** (<@${addedBy.id}>).` : `${member} 🤖 vient tout juste d'être ajouté sur le serveur par **${addedBy.tag}** (<@${addedBy.id}>).`)
                : (isEn ? `${member} 🤖 was just added to the server.` : `${member} 🤖 vient d'être ajouté sur le serveur.`))
            .setFooter({ text: `ShieldGuard v10.0 • InviteLogger • ID: ${member.id}` })
            .setTimestamp();
        await sendInviteLoggerEmbed(guild, botEmbed);
        return null;
    }

    if (!guild.members.me?.permissions.has(PermissionsBitField.Flags.ManageGuild)) return null;

    const oldMap = guildInvitesCache.get(guild.id) || new Map();
    const freshInvites = await guild.invites.fetch().catch(() => null);
    if (!freshInvites) return null;

    let usedInvite = null;
    const newMap = new Map();

    for (const inv of freshInvites.values()) {
        newMap.set(inv.code, {
            uses: inv.uses || 0,
            inviterId: inv.inviter?.id || null,
            inviterTag: inv.inviter?.tag || null
        });
        const prev = oldMap.get(inv.code);
        if (prev && inv.uses > prev.uses) {
            usedInvite = inv;
        } else if (!prev && inv.uses > 0) {
            usedInvite = inv;
        }
    }

    guildInvitesCache.set(guild.id, newMap);

    if (!usedInvite || !usedInvite.inviter) {
        const vanity = guild.vanityURLCode ? `\`discord.gg/${guild.vanityURLCode}\`` : null;
        const unknownEmbed = new EmbedBuilder()
            .setColor(0x94A3B8)
            .setAuthor({ name: isEn ? '📥 Member Joined (InviteLogger)' : '📥 Arrivée Membre (InviteLogger)', iconURL: member.user.displayAvatarURL() })
            .setDescription(vanity
                ? (isEn ? `${member} joined via the server **Vanity URL** (${vanity}).\n📅 Account created <t:${createdTs}:R> • 👥 **${guild.memberCount}** members` : `${member} vient de rejoindre via l'**URL personnalisée** (${vanity}).\n📅 Compte créé <t:${createdTs}:R> • 👥 **${guild.memberCount}** membres`)
                : (isEn ? `${member} joined, but the inviter could not be identified (1-use or expired invite).\n📅 Account created <t:${createdTs}:R> • 👥 **${guild.memberCount}** members` : `${member} vient de rejoindre, mais l'inviteur n'a pas pu être identifié (invitation à usage unique ou expirée).\n📅 Compte créé <t:${createdTs}:R> • 👥 **${guild.memberCount}** membres`))
            .setFooter({ text: `ShieldGuard v10.0 • InviteLogger • ID: ${member.id}` })
            .setTimestamp();
        await sendInviteLoggerEmbed(guild, unknownEmbed);
        return null;
    }

    const inviterId = usedInvite.inviter.id;
    const inviterTag = usedInvite.inviter.tag;
    const accountAgeDays = (Date.now() - member.user.createdTimestamp) / (1000 * 60 * 60 * 24);
    const isFake = accountAgeDays < 3 || inviterId === member.id;

    const all = loadStats();
    if (!all[guild.id]) all[guild.id] = { users: {}, joinedBy: {} };
    if (!all[guild.id].users[inviterId]) {
        all[guild.id].users[inviterId] = { regular: 0, left: 0, fake: 0 };
    }

    if (isFake) {
        all[guild.id].users[inviterId].fake += 1;
    } else {
        all[guild.id].users[inviterId].regular += 1;
    }

    all[guild.id].joinedBy[member.id] = { inviterId, isFake, code: usedInvite.code };
    saveStats(all);

    const stats = getUserInvites(guild.id, inviterId);
    const joinEmbed = new EmbedBuilder()
        .setColor(isFake ? 0xF59E0B : 0x22C55E)
        .setAuthor({ name: isEn ? '📥 Member Joined (InviteLogger)' : '📥 Arrivée Membre (InviteLogger)', iconURL: member.user.displayAvatarURL() })
        .setDescription(
            (isEn
                ? `${member} just joined! Invited by **${inviterTag}** (<@${inviterId}>) who now has **${stats.total} invite(s)**!`
                : `${member} vient de rejoindre ! Invité par **${inviterTag}** (<@${inviterId}>) qui a désormais **${stats.total} invitation(s)** !`) +
            (isFake ? (isEn ? '\n⚠️ *Flagged as Fake/Alt (account < 3 days old)*' : '\n⚠️ *Marqué comme Fake/Alt (compte < 3 jours)*') : '')
        )
        .addFields(
            { name: isEn ? '🔗 Code' : '🔗 Code', value: `\`discord.gg/${usedInvite.code}\``, inline: true },
            { name: isEn ? '📊 Inviter Stats' : '📊 Stats Inviteur', value: `✅ \`${stats.regular}\` • 🚪 \`${stats.left}\` • ⚠️ \`${stats.fake}\``, inline: true },
            { name: isEn ? '📅 Account Age' : '📅 Création compte', value: `<t:${createdTs}:R>`, inline: true }
        )
        .setFooter({ text: `ShieldGuard v10.0 • InviteLogger • 👥 ${guild.memberCount} membres` })
        .setTimestamp();
    await sendInviteLoggerEmbed(guild, joinEmbed);

    return { inviterId, inviterTag, code: usedInvite.code, isFake, total: stats.total };
}

/**
 * Met à jour le compteur "left" lorsque le membre invité quitte le serveur (et log InviteLogger)
 */
async function trackMemberLeave(member) {
    const guild = member?.guild;
    if (!guild || member.user?.bot) return;
    const isEn = getLanguage(guild.id) === 'en';

    const all = loadStats();
    const gData = all[guild.id];
    const joinInfo = gData?.joinedBy?.[member.id];
    if (!joinInfo || !joinInfo.inviterId) return;

    if (!joinInfo.isFake && gData.users[joinInfo.inviterId]) {
        gData.users[joinInfo.inviterId].left += 1;
    }
    delete gData.joinedBy[member.id];
    saveStats(all);

    const stats = getUserInvites(guild.id, joinInfo.inviterId);
    const leaveEmbed = new EmbedBuilder()
        .setColor(0xEF4444)
        .setAuthor({ name: isEn ? '📤 Member Left (InviteLogger)' : '📤 Départ Membre (InviteLogger)', iconURL: member.user.displayAvatarURL() })
        .setDescription(
            isEn
                ? `**${member.user.tag}** left the server. They were invited by <@${joinInfo.inviterId}> who now has **${stats.total} invite(s)**.`
                : `**${member.user.tag}** a quitté le serveur. Il avait été invité par <@${joinInfo.inviterId}> qui a désormais **${stats.total} invitation(s)**.`
        )
        .setFooter({ text: `ShieldGuard v10.0 • InviteLogger • 👥 ${guild.memberCount} membres` })
        .setTimestamp();
    await sendInviteLoggerEmbed(guild, leaveEmbed);
}

function getUserInvites(guildId, userId) {
    const all = loadStats();
    const u = all[guildId]?.users?.[userId] || { regular: 0, left: 0, fake: 0 };
    const total = Math.max(0, (u.regular || 0) - (u.left || 0));
    return { total, regular: u.regular || 0, left: u.left || 0, fake: u.fake || 0 };
}

function getLeaderboard(guildId, limit = 10) {
    const all = loadStats();
    const users = all[guildId]?.users || {};
    return Object.entries(users)
        .map(([userId, u]) => ({
            userId,
            regular: u.regular || 0,
            left: u.left || 0,
            fake: u.fake || 0,
            total: Math.max(0, (u.regular || 0) - (u.left || 0))
        }))
        .sort((a, b) => b.total - a.total || b.regular - a.regular)
        .slice(0, limit);
}

function resetUserInvites(guildId, userId) {
    const all = loadStats();
    if (all[guildId]?.users?.[userId]) {
        delete all[guildId].users[userId];
        saveStats(all);
        return true;
    }
    return false;
}

module.exports = {
    cacheGuildInvites,
    initInviteTracker,
    onInviteCreate,
    onInviteDelete,
    trackMemberJoin,
    trackMemberLeave,
    getUserInvites,
    getLeaderboard,
    resetUserInvites
};
