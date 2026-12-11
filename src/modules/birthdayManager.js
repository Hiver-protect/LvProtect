/**
 * @file birthdayManager.js
 * @description Système d'anniversaires automatiques ShieldGuard v10.0 avec rappels annuels et écritures atomiques.
 */

const fs = require('fs');
const path = require('path');
const { getConfig, atomicWriteJson } = require('./guildConfig');
const { getLanguage } = require('./i18n');
const { COLORS, DIVIDER, styledEmbed } = require('./uiTheme');

const birthdaysPath = path.join(process.cwd(), 'data', 'birthdays.json');
let cache = null;

const DAYS_IN_MONTH = [0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isValidDate(day, month) {
    if (!Number.isInteger(day) || !Number.isInteger(month)) return false;
    if (month < 1 || month > 12) return false;
    return day >= 1 && day <= DAYS_IN_MONTH[month];
}

function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
}

function loadStore() {
    if (cache !== null) return cache;
    try {
        if (!fs.existsSync(birthdaysPath)) {
            atomicWriteJson(birthdaysPath, {});
            cache = {};
            return cache;
        }
        cache = JSON.parse(fs.readFileSync(birthdaysPath, 'utf8') || '{}');
    } catch {
        cache = {};
    }
    return cache;
}

function saveStore(data) {
    cache = data;
    try {
        atomicWriteJson(birthdaysPath, data);
    } catch (err) {
        console.error('❌ [Birthday] Erreur sauvegarde:', err.message);
    }
}

function setBirthday(guildId, userId, day, month) {
    if (!isValidDate(day, month)) {
        return { ok: false, error: 'INVALID_DATE' };
    }
    const store = loadStore();
    if (!store[guildId]) store[guildId] = {};
    store[guildId][userId] = {
        day,
        month,
        lastCelebratedYear: store[guildId][userId]?.lastCelebratedYear || null,
        updatedAt: Date.now()
    };
    saveStore(store);
    return { ok: true, entry: store[guildId][userId] };
}

function removeBirthday(guildId, userId) {
    const store = loadStore();
    if (!store[guildId] || !store[guildId][userId]) return false;
    delete store[guildId][userId];
    saveStore(store);
    return true;
}

function getBirthday(guildId, userId) {
    const store = loadStore();
    return store[guildId]?.[userId] || null;
}

function daysUntilBirthday(day, month, now = new Date()) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let targetYear = today.getFullYear();
    const effectiveDay = (month === 2 && day === 29 && !isLeapYear(targetYear)) ? 28 : day;
    let next = new Date(targetYear, month - 1, effectiveDay);

    if (next < today) {
        targetYear += 1;
        const nextDay = (month === 2 && day === 29 && !isLeapYear(targetYear)) ? 28 : day;
        next = new Date(targetYear, month - 1, nextDay);
    }

    const diffMs = next.getTime() - today.getTime();
    return Math.round(diffMs / 86400000);
}

function getUpcomingBirthdays(guildId, limit = 10) {
    const store = loadStore();
    const guildMap = store[guildId] || {};
    const now = new Date();
    return Object.entries(guildMap)
        .map(([userId, data]) => ({
            userId,
            day: data.day,
            month: data.month,
            daysUntil: daysUntilBirthday(data.day, data.month, now)
        }))
        .sort((a, b) => a.daysUntil - b.daysUntil)
        .slice(0, limit);
}

async function checkAndCelebrateBirthdays(client) {
    const store = loadStore();
    const now = new Date();
    const todayDay = now.getDate();
    const todayMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();
    const leap = isLeapYear(currentYear);
    let dirty = false;

    for (const [guildId, users] of Object.entries(store)) {
        const guild = client.guilds.cache.get(guildId);
        if (!guild) continue;

        const config = getConfig(guildId);
        if (!config.birthdayChannel) continue;

        const channel = guild.channels.cache.get(config.birthdayChannel)
            || await guild.channels.fetch(config.birthdayChannel).catch(() => null);
        if (!channel || !channel.isTextBased()) continue;

        const isEn = getLanguage(guildId) === 'en';

        for (const [userId, entry] of Object.entries(users)) {
            if (!entry || entry.lastCelebratedYear === currentYear) continue;

            const isMatch = (entry.month === todayMonth && entry.day === todayDay)
                || (!leap && entry.month === 2 && entry.day === 29 && todayMonth === 2 && todayDay === 28);

            if (!isMatch) continue;

            const member = guild.members.cache.get(userId)
                || await guild.members.fetch(userId).catch(() => null);
            if (!member) continue;

            const embed = styledEmbed(client, {
                title: isEn ? '🎂 Happy Birthday!' : '🎂 Joyeux Anniversaire !',
                description: isEn
                    ? `🎉 Everyone wish a wonderful birthday to **${member}**!\n${DIVIDER}\nMay this new year bring you joy, health and success on **${guild.name}**! 🥳`
                    : `🎉 Toute la communauté souhaite un magnifique anniversaire à **${member}** !\n${DIVIDER}\nQue cette nouvelle année t'apporte joie, réussite et plein de bons moments sur **${guild.name}** ! 🥳`,
                color: COLORS.GOLD
            })
                .setThumbnail(member.user.displayAvatarURL({ size: 256 }));

            await channel.send({
                content: isEn ? `🎈 Happy Birthday ${member}!` : `🎈 Joyeux anniversaire ${member} !`,
                embeds: [embed]
            }).catch(() => {});

            entry.lastCelebratedYear = currentYear;
            dirty = true;
        }
    }

    if (dirty) {
        saveStore(store);
    }
}

function startBirthdayWatcher(client) {
    const initialTimer = setTimeout(() => {
        checkAndCelebrateBirthdays(client).catch(() => {});
    }, 15000);
    if (typeof initialTimer.unref === 'function') initialTimer.unref();

    const interval = setInterval(() => {
        checkAndCelebrateBirthdays(client).catch(() => {});
    }, 60 * 60 * 1000);
    if (typeof interval.unref === 'function') interval.unref();

    if (client._intervals) {
        if (typeof client._intervals.add === 'function') client._intervals.add(interval);
        else if (Array.isArray(client._intervals)) client._intervals.push(interval);
    }
    return interval;
}

module.exports = {
    isValidDate,
    setBirthday,
    removeBirthday,
    getBirthday,
    getUpcomingBirthdays,
    checkAndCelebrateBirthdays,
    startBirthdayWatcher
};
