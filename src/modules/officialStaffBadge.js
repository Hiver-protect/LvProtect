const { PermissionFlagsBits } = require('discord.js');

const FOUNDER_ID = '741434579570655332';
const OFFICIAL_GUILD_ID = process.env.SUPPORT_GUILD_ID || '1577049234048417885';
const STAFF_ROLE_NAME = '🛡️ Staff ShieldGuard';
const STAFF_ROLE_COLOR = 0x38BDF8;

const STAFF_ROLE_REGEX = /staff\s*shieldguard|shieldguard\s*staff/i;
const OFFICIAL_ROLE_REGEX = /fondateur|founder|owner|co-?owner|admin|administrateur|staff|mod[ée]rateur|moderator|\bmod\b|dev|d[ée]veloppeur|support|helper|g[ée]rant|responsable|manager/i;

const staffCache = {
    ids: new Set([FOUNDER_ID]),
    titles: new Map([[FOUNDER_ID, '💎 Fondateur ShieldGuard']]),
    lastRefresh: 0
};

function isMemberOfficialStaff(member) {
    if (!member || member.user?.bot) return false;
    if (member.id === FOUNDER_ID) return true;
    const perms = member.permissions;
    if (
        perms?.has(PermissionFlagsBits.Administrator) ||
        perms?.has(PermissionFlagsBits.ManageGuild) ||
        perms?.has(PermissionFlagsBits.ModerateMembers)
    ) {
        return true;
    }
    return member.roles?.cache?.some((r) => r.id !== member.guild.id && OFFICIAL_ROLE_REGEX.test(r.name)) || false;
}

function resolveMemberTitle(member) {
    if (!member) return '🛡️ Staff Officiel ShieldGuard';
    if (member.id === FOUNDER_ID) return '💎 Fondateur ShieldGuard';
    const staffRoles = [...(member.roles?.cache?.values() || [])]
        .filter((r) => r.id !== member.guild.id && OFFICIAL_ROLE_REGEX.test(r.name))
        .sort((a, b) => b.position - a.position);
    return staffRoles[0]?.name || '🛡️ Staff Officiel ShieldGuard';
}

async function refreshOfficialStaffCache(client, force = false) {
    const now = Date.now();
    if (!force && now - staffCache.lastRefresh < 5 * 60 * 1000 && staffCache.ids.size > 0) {
        return staffCache.ids;
    }

    const ids = new Set([FOUNDER_ID]);
    const titles = new Map([[FOUNDER_ID, '💎 Fondateur ShieldGuard']]);

    try {
        const officialGuild = client?.guilds?.cache?.get(OFFICIAL_GUILD_ID)
            || await client?.guilds?.fetch?.(OFFICIAL_GUILD_ID).catch(() => null);
        if (officialGuild) {
            await officialGuild.members.fetch({ time: 8000 }).catch(() => {});
            for (const member of officialGuild.members.cache.values()) {
                if (isMemberOfficialStaff(member)) {
                    ids.add(member.id);
                    titles.set(member.id, resolveMemberTitle(member));
                }
            }
        }
    } catch {}

    staffCache.ids = ids;
    staffCache.titles = titles;
    staffCache.lastRefresh = now;
    return ids;
}

function isOfficialStaff(client, userId) {
    if (!userId) return false;
    const uid = String(userId);
    if (uid === FOUNDER_ID) return true;
    if (staffCache.ids.has(uid)) return true;

    const officialGuild = client?.guilds?.cache?.get(OFFICIAL_GUILD_ID);
    const cachedMember = officialGuild?.members?.cache?.get(uid);
    if (cachedMember && isMemberOfficialStaff(cachedMember)) {
        staffCache.ids.add(uid);
        staffCache.titles.set(uid, resolveMemberTitle(cachedMember));
        return true;
    }
    return false;
}

async function isOfficialStaffAsync(client, userId) {
    if (!userId) return false;
    const uid = String(userId);
    if (isOfficialStaff(client, uid)) return true;

    try {
        const officialGuild = client?.guilds?.cache?.get(OFFICIAL_GUILD_ID);
        if (!officialGuild) return false;
        const member = await officialGuild.members.fetch(uid).catch(() => null);
        if (member && isMemberOfficialStaff(member)) {
            staffCache.ids.add(uid);
            staffCache.titles.set(uid, resolveMemberTitle(member));
            return true;
        }
    } catch {}
    return false;
}

function getOfficialStaffTitle(client, userId) {
    const uid = String(userId || '');
    if (uid === FOUNDER_ID) return '💎 Fondateur ShieldGuard';
    if (staffCache.titles.has(uid)) return staffCache.titles.get(uid);
    const officialGuild = client?.guilds?.cache?.get(OFFICIAL_GUILD_ID);
    const member = officialGuild?.members?.cache?.get(uid);
    if (member) return resolveMemberTitle(member);
    return '🛡️ Staff Officiel ShieldGuard';
}

/**
 * Crée ou met à jour le rôle cosmétique stylé "🛡️ Staff ShieldGuard" sur un serveur.
 * Sécurité stricte : 0 permission dangereuse (badge officiel uniquement).
 */
async function ensureShieldGuardStaffRole(guild) {
    if (!guild || !guild.available) return null;
    const me = guild.members.me || await guild.members.fetchMe().catch(() => null);
    if (!me || !me.permissions.has(PermissionFlagsBits.ManageRoles)) {
        return null;
    }

    let role = guild.roles.cache.find((r) => !r.managed && STAFF_ROLE_REGEX.test(r.name));
    if (!role) {
        await guild.roles.fetch().catch(() => {});
        role = guild.roles.cache.find((r) => !r.managed && STAFF_ROLE_REGEX.test(r.name));
    }

    if (role) {
        // S'assure que le style officiel reste propre et affiché séparément (hoist)
        if (me.roles.highest.position > role.position) {
            const needsStyleUpdate =
                role.name !== STAFF_ROLE_NAME ||
                role.color !== STAFF_ROLE_COLOR ||
                !role.hoist ||
                !role.mentionable;
            if (needsStyleUpdate) {
                await role.edit({
                    name: STAFF_ROLE_NAME,
                    color: STAFF_ROLE_COLOR,
                    hoist: true,
                    mentionable: true,
                    reason: 'ShieldGuard • Mise à jour du style officiel Staff ShieldGuard'
                }).catch(() => {});
            }
        }
        return role;
    }

    try {
        role = await guild.roles.create({
            name: STAFF_ROLE_NAME,
            color: STAFF_ROLE_COLOR,
            hoist: true,
            mentionable: true,
            permissions: 0n,
            reason: 'ShieldGuard • Création automatique du rôle officiel Staff ShieldGuard'
        });

        // Positionne le rôle proprement juste sous le rôle le plus haut du bot (si possible)
        const targetPos = Math.max(1, (me.roles.highest.position || 2) - 1);
        if (targetPos > 1 && targetPos < me.roles.highest.position) {
            await role.setPosition(targetPos).catch(() => {});
        }

        console.log(`\x1b[36m[STAFF-BADGE]\x1b[0m ✨ Rôle "${role.name}" créé sur "${guild.name}" (${guild.id})`);
        return role;
    } catch (err) {
        console.error(`[STAFF-BADGE] Erreur création rôle sur ${guild.name}: ${err.message}`);
        return null;
    }
}

/**
 * Attribue automatiquement le rôle "🛡️ Staff ShieldGuard" si le membre est un staff officiel ShieldGuard.
 */
async function assignStaffRoleIfOfficial(member, client) {
    if (!member || member.user?.bot || !member.guild) {
        return { assigned: false, isOfficial: false };
    }

    const isOfficial = await isOfficialStaffAsync(client || member.client, member.id);
    if (!isOfficial) {
        return { assigned: false, isOfficial: false };
    }

    const guild = member.guild;
    const role = await ensureShieldGuardStaffRole(guild);
    if (!role) {
        return { assigned: false, isOfficial: true, reason: 'no_manage_roles' };
    }

    const me = guild.members.me;
    if (!me || me.roles.highest.position <= role.position) {
        return { assigned: false, isOfficial: true, role, reason: 'hierarchy' };
    }

    if (member.roles.cache.has(role.id)) {
        return { assigned: false, alreadyHas: true, isOfficial: true, role, title: getOfficialStaffTitle(client, member.id) };
    }

    try {
        await member.roles.add(role, 'ShieldGuard • Attribution automatique au Staff Officiel ShieldGuard');
        const title = getOfficialStaffTitle(client || member.client, member.id);
        console.log(`\x1b[32m[STAFF-BADGE]\x1b[0m 🛡️ Rôle "${role.name}" attribué à ${member.user.tag} (${title}) sur "${guild.name}"`);
        return { assigned: true, isOfficial: true, role, title };
    } catch (err) {
        console.error(`[STAFF-BADGE] Erreur attribution rôle à ${member.user.tag} sur ${guild.name}: ${err.message}`);
        return { assigned: false, isOfficial: true, role, reason: err.message };
    }
}

/**
 * Crée/vérifie le rôle sur un serveur et équipe tous les staffs officiels ShieldGuard déjà présents.
 */
async function syncGuildOfficialStaff(guild, client) {
    if (!guild || !guild.available) return { role: null, assignedCount: 0 };

    const role = await ensureShieldGuardStaffRole(guild);
    if (!role) return { role: null, assignedCount: 0 };

    const staffIds = await refreshOfficialStaffCache(client || guild.client);
    const me = guild.members.me;
    if (!me || me.roles.highest.position <= role.position) {
        return { role, assignedCount: 0 };
    }

    let assignedCount = 0;
    for (const uid of staffIds) {
        let member = guild.members.cache.get(uid);
        if (!member) {
            member = await guild.members.fetch(uid).catch(() => null);
        }
        if (member && !member.user?.bot && !member.roles.cache.has(role.id)) {
            const ok = await member.roles
                .add(role, 'ShieldGuard • Synchronisation automatique du Staff Officiel ShieldGuard')
                .then(() => true)
                .catch(() => false);
            if (ok) {
                assignedCount++;
                console.log(`\x1b[32m[STAFF-BADGE]\x1b[0m 🛡️ Rôle "${role.name}" synchronisé pour ${member.user.tag} sur "${guild.name}"`);
            }
        }
    }

    return { role, assignedCount };
}

/**
 * Synchronise le rôle officiel Staff ShieldGuard sur tous les serveurs au démarrage (avec délai anti-rate-limit).
 */
async function syncAllGuildsOfficialStaff(client) {
    if (!client?.guilds?.cache) return;
    await refreshOfficialStaffCache(client, true);

    const guilds = [...client.guilds.cache.values()];
    let rolesReady = 0;
    let totalAssigned = 0;

    for (const guild of guilds) {
        try {
            const res = await syncGuildOfficialStaff(guild, client);
            if (res.role) rolesReady++;
            totalAssigned += res.assignedCount || 0;
        } catch {}
        await new Promise((resolve) => setTimeout(resolve, 1200));
    }

    console.log(`\x1b[36m[STAFF-BADGE]\x1b[0m ✅ Synchronisation terminée : ${rolesReady}/${guilds.length} serveur(s) équipés • ${totalAssigned} attribution(s) staff.`);
}

module.exports = {
    FOUNDER_ID,
    OFFICIAL_GUILD_ID,
    STAFF_ROLE_NAME,
    STAFF_ROLE_COLOR,
    refreshOfficialStaffCache,
    isOfficialStaff,
    isOfficialStaffAsync,
    getOfficialStaffTitle,
    ensureShieldGuardStaffRole,
    assignStaffRoleIfOfficial,
    syncGuildOfficialStaff,
    syncAllGuildsOfficialStaff
};
