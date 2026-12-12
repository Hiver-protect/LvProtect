/**
 * @file verificationEngine.js
 * @description Moteur de vérification Captcha Pro v10.0 :
 * - Panneau permanent Discord Components V2 ultra-pro (3 boutons : Captcha HD, Calcul Rapide, Aide & Statut)
 * - Verrouillage & configuration automatique du salon Captcha (@everyone lecture seule, anti-spam)
 * - Générateur PNG Captcha HD Dark-Cyber (skia-canvas prioritaire, fallback captcha-canvas puis texte obfusqué)
 * - Bouton "🔄 Nouveau code", mode Calcul Rapide anti-bot, sessions sécurisées à usage unique & logs anti-brute-force
 * - 100% bilingue FR/EN
 */

const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    PermissionsBitField,
    AttachmentBuilder,
    ContainerBuilder,
    SectionBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    ThumbnailBuilder,
    MessageFlags
} = require('discord.js');

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getConfig: getGuildConfig, atomicWriteJson } = require('./guildConfig');
const { getLanguage } = require('./i18n');

const configPath = path.join(process.cwd(), 'data', 'verification_config.json');

// Cache mémoire pour la config vérification
let vConfigCache = null;

// Sessions actives côté serveur : token -> { code, userId, guildId, expiresAt, attempts, type, prompt }
const pendingSessions = new Map();
const regenCooldowns = new Map(); // `${guildId}:${userId}` -> timestamp
const guildVerifyStats = new Map(); // guildId -> { verified: 0, failed: 0 }

const SESSION_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_ATTEMPTS = 3;

// Nettoyage périodique anti-fuite mémoire
const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [token, session] of pendingSessions.entries()) {
        if (now > session.expiresAt) pendingSessions.delete(token);
    }
    for (const [k, ts] of regenCooldowns.entries()) {
        if (now - ts > 60000) regenCooldowns.delete(k);
    }
}, 5 * 60 * 1000);
if (typeof cleanupTimer.unref === 'function') cleanupTimer.unref();

// Chargement optionnel de skia-canvas (rendu HD custom) et captcha-canvas (fallback)
let SkiaCanvas = null;
try {
    const skia = require('skia-canvas');
    SkiaCanvas = skia.Canvas || null;
} catch {
    SkiaCanvas = null;
}

let CaptchaGenerator = null;
try {
    const captchaCanvas = require('captcha-canvas');
    CaptchaGenerator = captchaCanvas.CaptchaGenerator || captchaCanvas.Captcha || null;
} catch {
    CaptchaGenerator = null;
}

function readAllConfigs() {
    if (vConfigCache !== null) return vConfigCache;
    try {
        if (!fs.existsSync(configPath)) {
            atomicWriteJson(configPath, {});
            vConfigCache = {};
            return vConfigCache;
        }
        const content = fs.readFileSync(configPath, 'utf8');
        vConfigCache = JSON.parse(content || '{}');
        return vConfigCache;
    } catch (e) {
        console.error('Erreur lecture verification_config:', e.message);
        vConfigCache = {};
        return vConfigCache;
    }
}

function writeAllConfigs(configs) {
    try {
        vConfigCache = configs;
        atomicWriteJson(configPath, configs);
    } catch (e) {
        console.error('Erreur écriture verification_config:', e.message);
    }
}

function bumpVerifyStat(guildId, field) {
    if (!guildId) return;
    if (!guildVerifyStats.has(guildId)) guildVerifyStats.set(guildId, { verified: 0, failed: 0 });
    const st = guildVerifyStats.get(guildId);
    if (typeof st[field] === 'number') st[field] += 1;
}

/**
 * Génère un code captcha lisible (exclut les caractères ambigus 0, O, I, 1)
 */
function generateCaptchaCode(length = 6) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = crypto.randomBytes(length);
    let out = '';
    for (let i = 0; i < length; i++) {
        out += chars[bytes[i] % chars.length];
    }
    return out;
}

/**
 * Génère un défi mathématique anti-bot simple et rapide
 */
function generateMathChallenge() {
    const a = crypto.randomInt(6, 29);
    const b = crypto.randomInt(3, 19);
    const useSub = crypto.randomInt(0, 2) === 1 && a > b;
    if (useSub) {
        return { prompt: `${a} − ${b} = ?`, answer: String(a - b) };
    }
    return { prompt: `${a} + ${b} = ?`, answer: String(a + b) };
}

/**
 * Génère une image PNG Captcha HD Dark-Cyber ShieldGuard (540×190)
 */
async function generateCaptchaImage(code, subtitle = 'SHIELDGUARD SECURITY CAPTCHA') {
    if (SkiaCanvas) {
        try {
            const width = 540;
            const height = 190;
            const canvas = new SkiaCanvas(width, height);
            const ctx = canvas.getContext('2d');

            // 1. Fond Dark-Cyber dégradé
            const bg = ctx.createLinearGradient(0, 0, width, height);
            bg.addColorStop(0, '#070B14');
            bg.addColorStop(0.5, '#0D1526');
            bg.addColorStop(1, '#09111E');
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, width, height);

            // 2. Halo néon cyan & indigo
            const glow1 = ctx.createRadialGradient(110, 45, 10, 110, 45, 190);
            glow1.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
            glow1.addColorStop(1, 'rgba(56, 189, 248, 0)');
            ctx.fillStyle = glow1;
            ctx.fillRect(0, 0, width, height);

            const glow2 = ctx.createRadialGradient(440, 150, 10, 440, 150, 180);
            glow2.addColorStop(0, 'rgba(99, 102, 241, 0.22)');
            glow2.addColorStop(1, 'rgba(99, 102, 241, 0)');
            ctx.fillStyle = glow2;
            ctx.fillRect(0, 0, width, height);

            // 3. Grille cyber discrète
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
            ctx.lineWidth = 1;
            for (let x = 24; x < width; x += 28) {
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, height);
                ctx.stroke();
            }
            for (let y = 24; y < height; y += 28) {
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(width, y);
                ctx.stroke();
            }

            // 4. Bordure néon
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
            ctx.lineWidth = 2;
            ctx.strokeRect(4, 4, width - 8, height - 8);

            // 5. En-tête discret ShieldGuard
            ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
            ctx.font = 'bold 12px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(subtitle, width / 2, 26);

            // 6. Points de bruit anti-OCR
            for (let i = 0; i < 65; i++) {
                ctx.fillStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.24)' : 'rgba(244, 63, 94, 0.2)';
                const rx = crypto.randomInt(16, width - 16);
                const ry = crypto.randomInt(36, height - 16);
                ctx.beginPath();
                ctx.arc(rx, ry, crypto.randomInt(1, 3), 0, Math.PI * 2);
                ctx.fill();
            }

            // 7. Courbes d'interférence anti-OCR
            for (let i = 0; i < 4; i++) {
                ctx.strokeStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.32)' : 'rgba(168, 85, 247, 0.28)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(20, crypto.randomInt(45, height - 25));
                ctx.bezierCurveTo(
                    width * 0.33, crypto.randomInt(30, height - 20),
                    width * 0.66, crypto.randomInt(30, height - 20),
                    width - 20, crypto.randomInt(45, height - 25)
                );
                ctx.stroke();
            }

            // 8. Rendu des caractères avec rotation & couleurs vives contrastées
            const palette = ['#38BDF8', '#F8FAFC', '#34D399', '#FBBF24', '#A78BFA', '#FB7185'];
            const chars = String(code).split('');
            const startX = 76;
            const stepX = (width - 152) / Math.max(1, chars.length - 1);

            chars.forEach((ch, idx) => {
                const cx = chars.length === 1 ? width / 2 : startX + idx * stepX;
                const cy = 114 + crypto.randomInt(-14, 15);
                const angle = (crypto.randomInt(-20, 21) * Math.PI) / 180;
                const color = palette[(idx + crypto.randomInt(0, palette.length)) % palette.length];

                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(angle);
                ctx.font = 'bold 58px monospace';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.shadowColor = color;
                ctx.shadowBlur = 14;
                ctx.fillStyle = color;
                ctx.fillText(ch, 0, 0);
                ctx.restore();
            });

            // 9. Pied de carte
            ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
            ctx.font = '11px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('NE PARTAGEZ JAMAIS CE CODE • EXPIRE DANS 5 MIN', width / 2, height - 14);

            const buffer = await canvas.toBuffer('png');
            if (Buffer.isBuffer(buffer)) {
                return new AttachmentBuilder(buffer, { name: 'shieldguard-captcha.png' });
            }
        } catch {
            // Fallback sur captcha-canvas
        }
    }

    if (CaptchaGenerator) {
        try {
            const captcha = new CaptchaGenerator()
                .setDimension(150, 400)
                .setCaptcha({ text: code, size: 52, color: '#38BDF8' })
                .setDecoy({ opacity: 0.45, total: 22 })
                .setTrace({ color: '#38BDF8', size: 2.5, opacity: 0.7 });
            const buffer = await captcha.generate();
            if (Buffer.isBuffer(buffer)) {
                return new AttachmentBuilder(buffer, { name: 'shieldguard-captcha.png' });
            }
        } catch {}
    }

    return null;
}

/**
 * Crée une session sécurisée liée à un utilisateur et un serveur
 */
function createSession(userId, guildId, code, type = 'image', prompt = null) {
    for (const [tok, sess] of pendingSessions.entries()) {
        if (sess.userId === userId && sess.guildId === guildId) {
            pendingSessions.delete(tok);
        }
    }
    const token = crypto.randomBytes(6).toString('hex');
    pendingSessions.set(token, {
        code: String(code),
        userId,
        guildId,
        type,
        prompt,
        expiresAt: Date.now() + SESSION_TTL_MS,
        attempts: 0
    });
    return token;
}

/**
 * Configure et sécurise automatiquement le salon Captcha (lecture seule @everyone, anti-spam)
 */
async function configureCaptchaChannel(channel, verifiedRoleId = null) {
    if (!channel || !channel.guild || typeof channel.permissionOverwrites?.edit !== 'function') return false;
    const guild = channel.guild;
    const me = guild.members.me;
    if (!me?.permissions.has(PermissionsBitField.Flags.ManageChannels)) return false;

    try {
        await channel.permissionOverwrites.edit(guild.roles.everyone, {
            ViewChannel: true,
            ReadMessageHistory: true,
            SendMessages: false,
            AddReactions: false,
            CreatePublicThreads: false,
            CreatePrivateThreads: false
        }, { reason: '[ShieldGuard Captcha] Sécurisation automatique du salon de vérification' }).catch(() => {});

        await channel.permissionOverwrites.edit(me.id, {
            ViewChannel: true,
            SendMessages: true,
            EmbedLinks: true,
            AttachFiles: true,
            ManageMessages: true
        }, { reason: '[ShieldGuard Captcha] Permissions bot sur le salon de vérification' }).catch(() => {});

        if (typeof channel.setTopic === 'function' && (!channel.topic || !channel.topic.includes('ShieldGuard'))) {
            const isEn = getLanguage(guild.id) === 'en';
            await channel.setTopic(
                isEn
                    ? '🛡️ ShieldGuard Verification Gateway • Click "Verify Account" below to unlock all server channels.'
                    : '🛡️ Portail de Vérification ShieldGuard • Cliquez sur "Se Vérifier" ci-dessous pour accéder aux salons.'
            ).catch(() => {});
        }
        return true;
    } catch {
        return false;
    }
}

async function sendVerifySecurityLog(guild, embed, config) {
    try {
        const { sendCategoryLog } = require('./advancedLogger');
        const sent = await sendCategoryLog(guild, 'security', embed, guild.client).then(() => true).catch(() => false);
        if (sent) return;
    } catch {}
    if (config?.logChannelId) {
        const logChan = guild.channels.cache.get(config.logChannelId);
        if (logChan?.isTextBased()) {
            await logChan.send({ embeds: [embed] }).catch(() => {});
        }
    }
}

module.exports = {
    getConfigSync(guildId) {
        const configs = readAllConfigs();
        const specific = configs[guildId] || {};
        const globalCfg = getGuildConfig(guildId) || {};

        return {
            roleId: specific.roleId || globalCfg.verifiedRole || null,
            channelId: specific.channelId || null,
            mode: specific.mode || 'CHANNEL',
            difficulty: specific.difficulty || 'medium',
            logChannelId: specific.logChannelId || globalCfg.logChannel || null,
            enabled: specific.enabled !== undefined ? specific.enabled : Boolean(specific.roleId || globalCfg.verifiedRole)
        };
    },

    async getConfig(guildId) {
        return this.getConfigSync(guildId);
    },

    async saveConfig(guildId, newConfig) {
        const configs = readAllConfigs();
        configs[guildId] = { ...configs[guildId], ...newConfig };
        writeAllConfigs(configs);
    },

    generateCaptcha(length = 6) {
        return generateCaptchaCode(length);
    },

    configureCaptchaChannel,

    getVerifyStats(guildId) {
        return guildVerifyStats.get(guildId) || { verified: 0, failed: 0 };
    },

    /**
     * Construit le défi visuel Captcha HD (ou Calcul Rapide) + boutons Saisir / Nouveau code
     */
    async buildChallengePayload(member, mode = 'image') {
        const guild = member.guild;
        const guildId = guild.id;
        const isEn = getLanguage(guildId) === 'en';

        let code;
        let promptText = null;
        let attachment = null;

        if (mode === 'math') {
            const m = generateMathChallenge();
            code = m.answer;
            promptText = m.prompt;
            attachment = await generateCaptchaImage(m.prompt, isEn ? 'SHIELDGUARD QUICK MATH CHECK' : 'SHIELDGUARD CALCUL RAPIDE ANTI-BOT');
        } else {
            code = generateCaptchaCode(6);
            attachment = await generateCaptchaImage(code, isEn ? 'SHIELDGUARD HD VISUAL CAPTCHA' : 'SHIELDGUARD CAPTCHA VISUEL HD');
        }

        const sessionToken = createSession(member.id, guildId, code, mode, promptText);

        const embed = new EmbedBuilder()
            .setTitle(
                mode === 'math'
                    ? (isEn ? '🧮 Quick Math Verification' : '🧮 Vérification Calcul Rapide')
                    : (isEn ? '🛡️ HD Security Verification • Captcha' : '🛡️ Vérification de Sécurité • Captcha HD')
            )
            .setColor(0x38BDF8)
            .setThumbnail(guild.iconURL({ dynamic: true }))
            .setFooter({
                text: isEn
                    ? `ShieldGuard v10.0 • Expires in 5 min • ${MAX_ATTEMPTS} attempts max`
                    : `ShieldGuard v10.0 • Expire dans 5 min • ${MAX_ATTEMPTS} essais max`
            })
            .setTimestamp();

        if (attachment) {
            embed
                .setDescription(
                    mode === 'math'
                        ? (isEn
                            ? `👋 Welcome to **${guild.name}**!\nSolve the quick calculation shown in the image below, then click **Enter Answer**.\n\n⏱️ *Expires in 5 minutes • Case-insensitive.*`
                            : `👋 Bienvenue sur **${guild.name}** !\nRésous le calcul affiché dans l'image ci-dessous, puis clique sur **Saisir la réponse**.\n\n⏱️ *Expire dans 5 minutes.*`)
                        : (isEn
                            ? `👋 Welcome to **${guild.name}**!\nRead the **6-character code** in the HD image below, then click **Enter Code** to unlock all channels.\n\n💡 *Hard to read? Click **New Code** to regenerate instantly.*`
                            : `👋 Bienvenue sur **${guild.name}** !\nLis le **code à 6 caractères** dans l'image HD ci-dessous, puis clique sur **Saisir le code** pour débloquer tous les salons.\n\n💡 *Difficile à lire ? Clique sur **Nouveau code** pour régénérer.*`)
                )
                .setImage('attachment://shieldguard-captcha.png');
        } else {
            const displayVal = mode === 'math' ? promptText : code.split('').join(' ');
            embed.setDescription(
                isEn
                    ? `👋 Welcome to **${guild.name}**!\nClick the button below and submit:\n\n# \`${displayVal}\`\n\n⏱️ *Expires in 5 minutes.*`
                    : `👋 Bienvenue sur **${guild.name}** !\nClique sur le bouton ci-dessous et valide :\n\n# \`${displayVal}\`\n\n⏱️ *Expire dans 5 minutes.*`
            );
        }

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`verify_btn_${sessionToken}`)
                .setLabel(mode === 'math' ? (isEn ? 'Enter Answer' : 'Saisir la réponse') : (isEn ? 'Enter Security Code' : 'Saisir le code'))
                .setStyle(ButtonStyle.Success)
                .setEmoji('🔐'),
            new ButtonBuilder()
                .setCustomId(`verify_regen_${mode}_${sessionToken}`)
                .setLabel(isEn ? 'New Code' : 'Nouveau code')
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('🔄')
        );

        return {
            embeds: [embed],
            components: [row],
            ...(attachment ? { files: [attachment] } : {})
        };
    },

    /**
     * Lance la procédure de vérification (Image Captcha HD ou Calcul Rapide + Session sécurisée)
     */
    async startVerification(member, channelOrInteraction, mode = 'image') {
        if (!member || !member.guild) return;
        const guildId = member.guild.id;
        const isEn = getLanguage(guildId) === 'en';
        const config = this.getConfigSync(guildId);

        if (!config.roleId) {
            if (channelOrInteraction?.reply) {
                return channelOrInteraction.reply({
                    content: isEn
                        ? '❌ The verification system is not yet configured (verified role missing). An administrator must configure it via `/setting`.'
                        : '❌ Le système de vérification n\'est pas encore configuré (rôle manquant). Un administrateur doit utiliser `/setting`.',
                    flags: 64
                }).catch(() => {});
            }
            return;
        }

        if (member.roles?.cache?.has(config.roleId)) {
            if (channelOrInteraction?.reply) {
                return channelOrInteraction.reply({
                    content: isEn
                        ? '✅ You are already verified on this server and have full access!'
                        : '✅ Tu es déjà vérifié sur ce serveur et tu as déjà accès aux salons !',
                    flags: 64
                }).catch(() => {});
            }
            return;
        }

        const payload = await this.buildChallengePayload(member, mode);

        try {
            if (config.mode === 'DM' || !channelOrInteraction?.reply) {
                const dm = await member.send(payload).catch(() => null);
                if (!dm) {
                    if (channelOrInteraction?.reply) {
                        await channelOrInteraction.reply({ ...payload, flags: 64 }).catch(() => {});
                    }
                    return;
                }
                if (channelOrInteraction?.reply) {
                    await channelOrInteraction.reply({
                        content: isEn
                            ? '📩 Verification challenge sent to your Direct Messages!'
                            : '📩 Défi de vérification envoyé en message privé !',
                        flags: 64
                    }).catch(() => {});
                }
            } else {
                await channelOrInteraction.reply({ ...payload, flags: 64 }).catch(() => {});
            }
        } catch (error) {
            console.error('Erreur startVerification:', error.message);
        }
    },

    /**
     * Régénère un nouveau code Captcha / Calcul directement sur le message éphémère
     */
    async handleRegenButton(interaction) {
        if (!interaction.customId.startsWith('verify_regen_')) return;
        const member = interaction.member;
        if (!member || !interaction.guild) return;

        const guildId = interaction.guild.id;
        const isEn = getLanguage(guildId) === 'en';
        const cdKey = `${guildId}:${interaction.user.id}`;
        const now = Date.now();
        if (now - (regenCooldowns.get(cdKey) || 0) < 3500) {
            return interaction.reply({
                content: isEn ? '⏳ Please wait a couple seconds before regenerating.' : '⏳ Patiente 3 secondes avant de régénérer un nouveau code.',
                flags: 64
            }).catch(() => {});
        }
        regenCooldowns.set(cdKey, now);

        const parts = interaction.customId.split('_');
        const mode = parts[2] === 'math' ? 'math' : 'image';
        const payload = await this.buildChallengePayload(member, mode);

        await interaction.update(payload).catch(async () => {
            await interaction.reply({ ...payload, flags: 64 }).catch(() => {});
        });
    },

    /**
     * Bouton "❓ Aide & Statut" du panneau Captcha
     */
    async handleInfoButton(interaction) {
        const guild = interaction.guild;
        if (!guild) return;
        const isEn = getLanguage(guild.id) === 'en';
        const config = this.getConfigSync(guild.id);
        const alreadyVerified = Boolean(config.roleId && interaction.member?.roles?.cache?.has(config.roleId));
        const st = this.getVerifyStats(guild.id);

        const embed = new EmbedBuilder()
            .setColor(alreadyVerified ? 0x10B981 : 0x38BDF8)
            .setTitle(isEn ? '❓ Verification Help & Status' : '❓ Aide & Statut de Vérification')
            .setDescription(
                isEn
                    ? `**Your Status:** ${alreadyVerified ? '✅ **Verified**' : '🔒 **Not yet verified**'}\n` +
                      `**Reward Role:** ${config.roleId ? `<@&${config.roleId}>` : '`Not configured`'}\n\n` +
                      `• Click **🛡️ Verify (HD Captcha)** to solve a 6-character visual image.\n` +
                      `• On mobile or hard to read? Click **🧮 Quick Math** for a fast addition/subtraction.\n` +
                      `• You have **${MAX_ATTEMPTS} attempts** and **5 minutes** per challenge.`
                    : `**Ton Statut :** ${alreadyVerified ? '✅ **Vérifié**' : '🔒 **Non encore vérifié**'}\n` +
                      `**Rôle débloqué :** ${config.roleId ? `<@&${config.roleId}>` : '`Non configuré`'}\n\n` +
                      `• Clique sur **🛡️ Se Vérifier (Captcha HD)** pour lire le code visuel à 6 caractères.\n` +
                      `• Sur mobile ou code difficile à lire ? Utilise **🧮 Calcul Rapide**.\n` +
                      `• Tu disposes de **${MAX_ATTEMPTS} essais** et **5 minutes** par défi.`
            )
            .setFooter({ text: `ShieldGuard v10.0 • ${st.verified} vérifié(s) cette session` })
            .setTimestamp();

        return interaction.reply({ embeds: [embed], flags: 64 }).catch(() => {});
    },

    /**
     * Envoie le panneau interactif permanent Components V2 dans le salon Captcha + verrouille le salon automatiquement
     */
    async sendVerificationPanel(channel, customTitle = null, customDesc = null) {
        const guild = channel.guild;
        const guildId = guild?.id;
        const isEn = getLanguage(guildId) === 'en';
        const config = this.getConfigSync(guildId);

        // Sauvegarde le salon et sécurise automatiquement ses permissions (@everyone lecture seule)
        if (guildId) {
            await this.saveConfig(guildId, { channelId: channel.id, enabled: true });
            await configureCaptchaChannel(channel, config.roleId);
        }

        const roleDisplay = config.roleId ? `<@&${config.roleId}>` : (isEn ? '`Verified Member`' : '`Membre Vérifié`');
        const iconUrl = guild?.iconURL({ extension: 'png', size: 256 }) || guild?.client?.user?.displayAvatarURL({ extension: 'png', size: 256 });

        const actionRow = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('verify_start_panel')
                .setLabel(isEn ? 'Verify Account (HD Captcha)' : 'Se Vérifier (Captcha HD)')
                .setStyle(ButtonStyle.Success)
                .setEmoji('🛡️'),
            new ButtonBuilder()
                .setCustomId('verify_start_math')
                .setLabel(isEn ? 'Quick Math' : 'Calcul Rapide')
                .setStyle(ButtonStyle.Primary)
                .setEmoji('🧮'),
            new ButtonBuilder()
                .setCustomId('verify_info_panel')
                .setLabel(isEn ? 'Help & Status' : 'Aide & Statut')
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('❓')
        );

        try {
            const container = new ContainerBuilder().setAccentColor(0x38BDF8);

            const headerSection = new SectionBuilder()
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `## ${customTitle || (isEn ? `🛡️ Verification Gateway • ${guild?.name || 'Server'}` : `🛡️ Portail de Vérification • ${guild?.name || 'Serveur'}`)}\n` +
                        `-# 🔒 ShieldGuard v10.0 • Anti-Bot • Anti-Raid • Captcha HD`
                    )
                );
            if (iconUrl) {
                headerSection.setThumbnailAccessory(new ThumbnailBuilder().setURL(iconUrl));
            }
            container.addSectionComponents(headerSection);
            container.addSeparatorComponents(new SeparatorBuilder());

            container.addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    customDesc || (
                        isEn
                            ? `👋 **Welcome to ${guild?.name || 'the server'}!**\n` +
                              `To protect our community against raids and selfbots, please complete a quick human verification to unlock all channels.\n\n` +
                              `**How to verify (10 seconds):**\n` +
                              `> **1.** Click **🛡️ Verify Account (HD Captcha)** (or **🧮 Quick Math** on mobile)\n` +
                              `> **2.** Read the security code & click **🔐 Enter Security Code**\n` +
                              `> **3.** Receive ${roleDisplay} and enjoy full access immediately!\n\n` +
                              `-# 🛡️ Role granted: ${roleDisplay} • 👥 **${(guild?.memberCount || 0).toLocaleString()}** members protected`
                            : `👋 **Bienvenue sur ${guild?.name || 'le serveur'} !**\n` +
                              `Pour protéger la communauté contre les raids et les bots malveillants, complète une vérification rapide pour débloquer l'accès à tous les salons.\n\n` +
                              `**Comment te vérifier (10 secondes) :**\n` +
                              `> **1.** Clique sur **🛡️ Se Vérifier (Captcha HD)** (ou **🧮 Calcul Rapide** sur mobile)\n` +
                              `> **2.** Lis le code de sécurité puis clique sur **🔐 Saisir le code**\n` +
                              `> **3.** Reçois automatiquement ${roleDisplay} et accède à tout le serveur !\n\n` +
                              `-# 🛡️ Rôle débloqué : ${roleDisplay} • 👥 **${(guild?.memberCount || 0).toLocaleString()}** membres protégés`
                    )
                )
            );

            container.addSeparatorComponents(new SeparatorBuilder());
            container.addActionRowComponents(actionRow);

            return await channel.send({
                components: [container],
                flags: MessageFlags.IsComponentsV2
            });
        } catch {
            // Fallback Embed classique si Components V2 refusé
            const embed = new EmbedBuilder()
                .setColor(0x38BDF8)
                .setTitle(customTitle || (isEn ? '🛡️ Verification Gateway' : '🛡️ Portail de Vérification'))
                .setThumbnail(iconUrl || null)
                .setDescription(
                    customDesc || (
                        isEn
                            ? `👋 **Welcome to ${guild?.name || 'the server'}!**\nClick **Verify Account** below to unlock ${roleDisplay} and access all channels.`
                            : `👋 **Bienvenue sur ${guild?.name || 'le serveur'} !**\nClique sur **Se Vérifier** ci-dessous pour recevoir ${roleDisplay} et accéder à tous les salons.`
                    )
                )
                .setFooter({ text: 'ShieldGuard v10.0 • Verification Gateway' })
                .setTimestamp();
            return await channel.send({ embeds: [embed], components: [actionRow] });
        }
    },

    /**
     * Gère le clic sur le bouton de vérification (Affiche le Modal SANS exposer le code)
     */
    async handleButton(interaction) {
        if (!interaction.customId.startsWith('verify_btn_')) return;

        const sessionToken = interaction.customId.slice('verify_btn_'.length);
        const session = pendingSessions.get(sessionToken);
        const guildId = session?.guildId || interaction.guildId;
        const isEn = getLanguage(guildId) === 'en';

        if (!session || Date.now() > session.expiresAt) {
            pendingSessions.delete(sessionToken);
            return interaction.reply({
                content: isEn
                    ? '⏱️ This verification challenge has expired. Click **Verify Account** on the panel again to generate a new code.'
                    : '⏱️ Ce défi de vérification a expiré. Clique à nouveau sur **Se Vérifier** sur le panneau pour générer un nouveau code.',
                flags: 64
            }).catch(() => {});
        }

        if (session.userId !== interaction.user.id) {
            return interaction.reply({
                content: isEn
                    ? '❌ This verification challenge belongs to another user.'
                    : '❌ Ce défi de vérification appartient à un autre membre.',
                flags: 64
            }).catch(() => {});
        }

        const isMath = session.type === 'math';
        const modal = new ModalBuilder()
            .setCustomId(`verify_modal_${sessionToken}`)
            .setTitle(isEn ? 'ShieldGuard Verification' : 'Validation ShieldGuard');

        const input = new TextInputBuilder()
            .setCustomId('captcha_input')
            .setLabel(
                isMath
                    ? (isEn ? `Solve: ${session.prompt}` : `Résous : ${session.prompt}`)
                    : (isEn ? 'Enter the 6-character code shown' : 'Entre le code à 6 caractères affiché')
            )
            .setStyle(TextInputStyle.Short)
            .setPlaceholder(isMath ? (isEn ? 'Enter the number...' : 'Entre le résultat...') : (isEn ? 'Type the characters from the image...' : 'Saisis les caractères de l\'image...'))
            .setRequired(true)
            .setMinLength(1)
            .setMaxLength(12);

        modal.addComponents(new ActionRowBuilder().addComponents(input));
        await interaction.showModal(modal);
    },

    /**
     * Gère la validation du formulaire Modal (compatible Salon & DM)
     */
    async handleModal(interaction, client) {
        if (!interaction.customId.startsWith('verify_modal_')) return;

        const sessionToken = interaction.customId.slice('verify_modal_'.length);
        const session = pendingSessions.get(sessionToken);
        const guildId = session?.guildId || interaction.guildId;
        const isEn = getLanguage(guildId) === 'en';

        if (!session || Date.now() > session.expiresAt) {
            pendingSessions.delete(sessionToken);
            return interaction.reply({
                content: isEn
                    ? '⏱️ Your verification session has expired. Please request a new challenge.'
                    : '⏱️ Ta session de vérification a expiré. Relance la vérification depuis le panneau.',
                flags: 64
            }).catch(() => {});
        }

        if (session.userId !== interaction.user.id) {
            return interaction.reply({
                content: isEn ? '❌ Unauthorized verification attempt.' : '❌ Tentative de vérification non autorisée.',
                flags: 64
            }).catch(() => {});
        }

        const rawInput = interaction.fields.getTextInputValue('captcha_input') || '';
        const cleanedInput = rawInput.replace(/\s+/g, '').toUpperCase();

        if (cleanedInput !== session.code.toUpperCase()) {
            session.attempts += 1;
            const remaining = MAX_ATTEMPTS - session.attempts;

            if (remaining <= 0) {
                pendingSessions.delete(sessionToken);
                bumpVerifyStat(guildId, 'failed');

                // Log anti-brute-force dans le salon Sécurité
                const guild = interaction.guild || await client?.guilds.fetch(guildId).catch(() => null);
                if (guild) {
                    const failEmbed = new EmbedBuilder()
                        .setColor(0xF59E0B)
                        .setTitle(isEn ? '⚠️ Captcha Failed (3/3 Attempts)' : '⚠️ Échec Captcha (3/3 Essais)')
                        .setDescription(
                            isEn
                                ? `**${interaction.user.tag}** (\`${interaction.user.id}\`) failed 3 verification attempts.`
                                : `**${interaction.user.tag}** (\`${interaction.user.id}\`) a échoué 3 tentatives de vérification Captcha.`
                        )
                        .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
                        .setTimestamp();
                    await sendVerifySecurityLog(guild, failEmbed, this.getConfigSync(guild.id));
                }

                return interaction.reply({
                    content: isEn
                        ? '❌ Maximum attempts reached! This code has been invalidated. Click **Verify Account** on the panel to generate a new captcha.'
                        : '❌ Nombre maximal d\'essais atteint ! Ce code a été invalidé. Clique à nouveau sur **Se Vérifier** pour générer un nouveau captcha.',
                    flags: 64
                }).catch(() => {});
            }

            return interaction.reply({
                content: isEn
                    ? `❌ Incorrect security code! You have **${remaining}** attempt(s) left.`
                    : `❌ Code incorrect ! Il te reste **${remaining}** essai(s).`,
                flags: 64
            }).catch(() => {});
        }

        // Code valide -> invalidation immédiate (usage unique)
        pendingSessions.delete(sessionToken);

        const guild = interaction.guild || await client?.guilds.fetch(guildId).catch(() => null);
        if (!guild) {
            return interaction.reply({
                content: isEn ? '❌ Unable to locate the target server.' : '❌ Impossible de retrouver le serveur cible.',
                flags: 64
            }).catch(() => {});
        }

        const config = this.getConfigSync(guild.id);
        const role = guild.roles.cache.get(config.roleId) || await guild.roles.fetch(config.roleId).catch(() => null);
        if (!role) {
            return interaction.reply({
                content: isEn
                    ? '⚠️ The verified role could not be found. Please contact an administrator.'
                    : '⚠️ Le rôle de vérification n\'a pas été trouvé. Contacte un administrateur.',
                flags: 64
            }).catch(() => {});
        }

        const botMember = guild.members.me;
        if (!botMember?.permissions.has(PermissionsBitField.Flags.ManageRoles) || botMember.roles.highest.position <= role.position) {
            return interaction.reply({
                content: isEn
                    ? '❌ The bot lacks permissions to grant this role (check role hierarchy in Server Settings).'
                    : '❌ Le bot n\'a pas les permissions suffisantes pour attribuer ce rôle (vérifiez la hiérarchie des rôles).',
                flags: 64
            }).catch(() => {});
        }

        const targetMember = interaction.member?.roles
            ? interaction.member
            : await guild.members.fetch(interaction.user.id).catch(() => null);

        if (!targetMember) {
            return interaction.reply({
                content: isEn ? '❌ You are no longer a member of this server.' : '❌ Tu n\'es plus présent sur ce serveur.',
                flags: 64
            }).catch(() => {});
        }

        try {
            await targetMember.roles.add(role, '[ShieldGuard] Vérification Captcha validée');
            bumpVerifyStat(guild.id, 'verified');

            const successEmbed = new EmbedBuilder()
                .setColor(0x10B981)
                .setTitle(isEn ? '✅ Verification Successful!' : '✅ Vérification Réussie !')
                .setDescription(
                    isEn
                        ? `Congratulations **${interaction.user.username}**! You have been verified and granted **${role.name}**.\nWelcome to **${guild.name}**!`
                        : `Félicitations **${interaction.user.username}** ! Tu es maintenant vérifié et tu as reçu le rôle **${role.name}**.\nBienvenue sur **${guild.name}** !`
                )
                .setFooter({ text: 'ShieldGuard v10.0 • Accès débloqué' })
                .setTimestamp();

            await interaction.reply({ embeds: [successEmbed], flags: 64 }).catch(() => {});

            const logEmbed = new EmbedBuilder()
                .setColor(0x10B981)
                .setTitle(isEn ? '🛡️ Member Verified (Captcha Pro)' : '🛡️ Membre Vérifié (Captcha Pro)')
                .addFields(
                    { name: isEn ? '👤 Member' : '👤 Membre', value: `${interaction.user.tag} (\`${interaction.user.id}\`)`, inline: true },
                    { name: isEn ? '✅ Role Granted' : '✅ Rôle attribué', value: `<@&${role.id}>`, inline: true },
                    { name: isEn ? '🔐 Method' : '🔐 Méthode', value: session.type === 'math' ? '🧮 Calcul Rapide' : '🖼️ Captcha HD PNG', inline: true }
                )
                .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
                .setTimestamp();

            await sendVerifySecurityLog(guild, logEmbed, config);
        } catch (err) {
            console.error('Erreur lors de l\'ajout du rôle de vérification:', err.message);
            await interaction.reply({
                content: isEn
                    ? '❌ An error occurred while granting your verified role.'
                    : '❌ Une erreur est survenue lors de l\'attribution de ton rôle.',
                flags: 64
            }).catch(() => {});
        }
    }
};
