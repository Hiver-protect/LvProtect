/**
 * @file reminderManager.js
 * @description Système persistant de rappels personnels (survit aux redémarrages Pterodactyl).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { atomicWriteJson } = require('./guildConfig');
const { getLanguage } = require('./i18n');
const { COLORS, styledEmbed } = require('./uiTheme');

const STORAGE_PATH = path.join(process.cwd(), 'data', 'reminders.json');
let cache = null;

function loadAll() {
    if (cache !== null) return cache;
    try {
        if (!fs.existsSync(STORAGE_PATH)) {
            atomicWriteJson(STORAGE_PATH, {});
            cache = {};
            return cache;
        }
        cache = JSON.parse(fs.readFileSync(STORAGE_PATH, 'utf8') || '{}');
        return cache;
    } catch {
        cache = {};
        return cache;
    }
}

function saveAll(data) {
    try {
        cache = data;
        atomicWriteJson(STORAGE_PATH, data);
    } catch (e) {
        console.error('❌ Erreur save reminders:', e.message);
    }
}

function createReminder({ userId, guildId, channelId, message, durationMs }) {
    const all = loadAll();
    const userCount = Object.values(all).filter(r => r.userId === userId).length;
    if (userCount >= 10) {
        throw new Error('Maximum 10 rappels actifs par utilisateur / Max 10 active reminders per user.');
    }

    const id = `RM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const reminder = {
        id,
        userId,
        guildId,
        channelId,
        message,
        createdAt: Date.now(),
        remindAt: Date.now() + durationMs
    };

    all[id] = reminder;
    saveAll(all);
    return reminder;
}

function listUserReminders(userId) {
    const all = loadAll();
    return Object.values(all)
        .filter(r => r.userId === userId)
        .sort((a, b) => a.remindAt - b.remindAt);
}

function cancelReminder(userId, id) {
    const all = loadAll();
    const rem = all[id];
    if (!rem || rem.userId !== userId) return false;
    delete all[id];
    saveAll(all);
    return true;
}

let reminderWatcherRunning = false;
function startReminderWatcher(client) {
    const timer = setInterval(async () => {
        if (reminderWatcherRunning) return;
        reminderWatcherRunning = true;
        try {
            const all = loadAll();
            const now = Date.now();
            let changed = false;

            for (const [id, rem] of Object.entries(all)) {
                if (now >= rem.remindAt) {
                    delete all[id];
                    changed = true;

                    const isEn = getLanguage(rem.guildId) === 'en';
                    const embed = styledEmbed(client, {
                        color: COLORS.INFO,
                        title: isEn ? '⏰ Personal Reminder!' : '⏰ Rappel Personnel !',
                        description:
                            `> ${rem.message}\n\n` +
                            `📅 *${isEn ? 'Set' : 'Programmé'} <t:${Math.floor(rem.createdAt / 1000)}:R>*`,
                        footer: `ShieldGuard Reminders • ID: ${rem.id}`
                    });

                    const channel = await client.channels.fetch(rem.channelId).catch(() => null);
                    let sent = false;
                    if (channel && channel.isTextBased()) {
                        sent = await channel.send({
                            content: `<@${rem.userId}>`,
                            embeds: [embed],
                            allowedMentions: { users: [rem.userId] }
                        }).then(() => true).catch(() => false);
                    }

                    if (!sent) {
                        const user = await client.users.fetch(rem.userId).catch(() => null);
                        if (user) {
                            await user.send({ embeds: [embed] }).catch(() => {});
                        }
                    }
                }
            }

            if (changed) saveAll(all);
        } finally {
            reminderWatcherRunning = false;
        }
    }, 10000);

    if (client?._intervals) client._intervals.add(timer);
    if (typeof timer.unref === 'function') timer.unref();
}

module.exports = {
    createReminder,
    listUserReminders,
    cancelReminder,
    startReminderWatcher
};
