const fs = require('fs');
const path = require('path');
const { PermissionsBitField } = require('discord.js');

const DATA_FILE = path.join(__dirname, '../../data/stickyRoles.json');

function isAdminRole(role) {
    if (!role?.permissions) return false;
    return role.permissions.has(PermissionsBitField.Flags.Administrator) ||
        role.permissions.has(PermissionsBitField.Flags.ManageGuild) ||
        role.permissions.has(PermissionsBitField.Flags.ManageRoles) ||
        role.permissions.has(PermissionsBitField.Flags.BanMembers) ||
        role.permissions.has(PermissionsBitField.Flags.KickMembers);
}

function loadStore() {
    try {
        if (!fs.existsSync(DATA_FILE)) return {};
        return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) || {};
    } catch {
        return {};
    }
}

function saveStore(store) {
    try {
        const dir = path.dirname(DATA_FILE);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
    } catch (err) {
        console.error('❌ Erreur sauvegarde stickyRoles:', err.message);
    }
}

/**
 * Sauvegarde les rôles d'un membre lorsqu'il quitte le serveur
 */
function saveMemberRoles(member) {
    if (!member?.guild || member.user?.bot) return;
    const roleIds = member.roles.cache
        .filter(r => r.id !== member.guild.id && !r.managed && !isAdminRole(r))
        .map(r => r.id);
    if (roleIds.length === 0) return;

    const store = loadStore();
    if (!store[member.guild.id]) store[member.guild.id] = {};
    store[member.guild.id][member.id] = {
        roles: roleIds,
        savedAt: Date.now()
    };
    saveStore(store);
}

/**
 * Restaure les rôles sauvegardés d'un membre lorsqu'il rejoint le serveur
 */
async function restoreMemberRoles(member) {
    if (!member?.guild || member.user?.bot) return 0;
    const store = loadStore();
    const entry = store[member.guild.id]?.[member.id];
    if (!entry?.roles?.length) return 0;

    const me = member.guild.members.me;
    const maxPos = me?.roles?.highest?.position ?? 0;

    const validRoles = entry.roles.filter(id => {
        const role = member.guild.roles.cache.get(id);
        return role && !role.managed && !isAdminRole(role) && role.id !== member.guild.id && role.position < maxPos;
    });

    if (validRoles.length === 0) return 0;

    try {
        await member.roles.add(validRoles, 'ShieldGuard Sticky Roles (Restauration automatique)');
        return validRoles.length;
    } catch (err) {
        console.error('❌ Erreur restauration stickyRoles:', err.message);
        return 0;
    }
}

module.exports = {
    saveMemberRoles,
    restoreMemberRoles
};
