/**
 * @file verificationEngine.js
 * @description Moteur de vérification haute sécurité : Captcha visuel (captcha-canvas), sessions serveur sécurisées (sans fuite dans customId/placeholder), support DM & Salon, 100% bilingue FR/EN.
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
    AttachmentBuilder
} = require('discord.js');

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getConfig: getGuildConfig, atomicWriteJson } = require('./guildConfig');
const { getLanguage } = require('./i18n');

const configPath = path.join(process.cwd(), 'data', 'verification_config.json');

// Cache mémoire pour la config vérification
let vConfigCache = null;

// Sessions actives côté serveur : token -> { code, userId, guildId, expiresAt, attempts }
const pendingSessions = new Map();
const SESSION_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_ATTEMPTS = 3;

// Nettoyage périodique anti-fuite mémoire
const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [token, session] of pendingSessions.entries()) {
        if (now > session.expiresAt) {
            pendingSessions.delete(token);
        }
    }
}, 5 * 60 * 1000);
if (typeof cleanupTimer.unref === 'function') cleanupTimer.unref();

// Chargement optionnel de captcha-canvas (fallback texte sécurisé si canvas indisponible sur l'hôte)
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
        console.error("Erreur lecture verification_config:", e.message);
        vConfigCache = {};
        return vConfigCache;
    }
}

function writeAllConfigs(configs) {
    try {
        vConfigCache = configs;
        atomicWriteJson(configPath, configs);
    } catch (e) {
        console.error("Erreur écriture verification_config:", e.message);
    }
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
 * Génère une image PNG captcha si captcha-canvas est disponible
 */
async function generateCaptchaImage(code) {
    if (!CaptchaGenerator) return null;
    try {
        const captcha = new CaptchaGenerator()
            .setDimension(150, 400)
            .setCaptcha({ text: code, size: 52, color: '#ED4245' })
            .setDecoy({ opacity: 0.45, total: 22 })
            .setTrace({ color: '#ED4245', size: 2.5, opacity: 0.7 });
        const buffer = await captcha.generate();
        if (Buffer.isBuffer(buffer)) {
            return new AttachmentBuilder(buffer, { name: 'shieldguard-captcha.png' });
        }
    } catch {
        // Fallback propre si le rendu natif échoue
    }
    return null;
}

/**
 * Crée une session sécurisée liée à un utilisateur et un serveur
 */
function createSession(userId, guildId, code) {
    // Nettoie les anciennes sessions du même utilisateur pour ce serveur
    for (const [tok, sess] of pendingSessions.entries()) {
        if (sess.userId === userId && sess.guildId === guildId) {
            pendingSessions.delete(tok);
        }
    }
    const token = crypto.randomBytes(6).toString('hex');
    pendingSessions.set(token, {
        code,
        userId,
        guildId,
        expiresAt: Date.now() + SESSION_TTL_MS,
        attempts: 0
    });
    return token;
}

module.exports = {
    /**
     * Lecture synchrone rapide (utilisée notamment par calculateSecurityScore)
     */
    getConfigSync(guildId) {
        const configs = readAllConfigs();
        const specific = configs[guildId] || {};
        const globalCfg = getGuildConfig(guildId) || {};

        return {
            roleId: specific.roleId || globalCfg.verifiedRole || null,
            mode: specific.mode || 'CHANNEL',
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

    /**
     * Lance la procédure de vérification (Image Captcha + Session sécurisée)
     */
    async startVerification(member, channelOrInteraction) {
        if (!member || !member.guild) return;
        const guildId = member.guild.id;
        const isEn = getLanguage(guildId) === 'en';
        const config = this.getConfigSync(guildId);

        if (!config.roleId) {
            if (channelOrInteraction?.reply) {
                return channelOrInteraction.reply({
                    content: isEn
                        ? "❌ The verification system is not yet configured (verified role missing). An administrator must configure it via `/setting`."
                        : "❌ Le système de vérification n'est pas encore configuré (rôle manquant). Un administrateur doit utiliser `/setting`.",
                    ephemeral: true
                }).catch(() => {});
            }
            return;
        }

        // Vérifie si le membre possède déjà le rôle vérifié
        if (member.roles?.cache?.has(config.roleId)) {
            if (channelOrInteraction?.reply) {
                return channelOrInteraction.reply({
                    content: isEn
                        ? "✅ You are already verified on this server!"
                        : "✅ Tu es déjà vérifié sur ce serveur !",
                    ephemeral: true
                }).catch(() => {});
            }
            return;
        }

        const code = generateCaptchaCode(6);
        const sessionToken = createSession(member.id, guildId, code);
        const attachment = await generateCaptchaImage(code);

        const embed = new EmbedBuilder()
            .setTitle(isEn ? '🛡️ Security Verification • Captcha' : '🛡️ Vérification de Sécurité • Captcha')
            .setColor(0xED4245)
            .setThumbnail(member.guild.iconURL({ dynamic: true }))
            .setFooter({
                text: isEn
                    ? `ShieldGuard Core Security • Expires in 5 min • ${MAX_ATTEMPTS} attempts max`
                    : `ShieldGuard Core Security • Expire dans 5 min • ${MAX_ATTEMPTS} essais max`
            })
            .setTimestamp();

        if (attachment) {
            embed
                .setDescription(
                    isEn
                        ? `👋 Welcome to **${member.guild.name}**!\n\n` +
                          `To access the server channels, read the **6-character code** displayed in the image below, then click the button to submit it.\n\n` +
                          `⏱️ *This challenge expires in 5 minutes.*`
                        : `👋 Bienvenue sur **${member.guild.name}** !\n\n` +
                          `Pour obtenir l'accès aux salons, lis le **code à 6 caractères** affiché dans l'image ci-dessous puis clique sur le bouton pour le valider.\n\n` +
                          `⏱️ *Ce défi expire dans 5 minutes.*`
                )
                .setImage('attachment://shieldguard-captcha.png');
        } else {
            // Fallback sans image : code obfusqué avec espaces insécables pour gêner le copier-coller basique
            const spacedCode = code.split('').join(' ');
            embed.setDescription(
                isEn
                    ? `👋 Welcome to **${member.guild.name}**!\n\n` +
                      `Click the button below and enter the following security code (without spaces):\n\n` +
                      `# \`${spacedCode}\`\n\n` +
                      `⏱️ *This challenge expires in 5 minutes.*`
                    : `👋 Bienvenue sur **${member.guild.name}** !\n\n` +
                      `Clique sur le bouton ci-dessous et saisis le code de sécurité suivant (sans espaces) :\n\n` +
                      `# \`${spacedCode}\`\n\n` +
                      `⏱️ *Ce défi expire dans 5 minutes.*`
            );
        }

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`verify_btn_${sessionToken}`)
                .setLabel(isEn ? 'Enter Security Code' : 'Saisir le code')
                .setStyle(ButtonStyle.Success)
                .setEmoji('🔐')
        );

        const payload = {
            embeds: [embed],
            components: [row],
            ...(attachment ? { files: [attachment] } : {})
        };

        try {
            if (config.mode === 'DM' || !channelOrInteraction?.reply) {
                const dm = await member.send(payload).catch(() => null);
                if (!dm) {
                    if (channelOrInteraction?.reply) {
                        // Bascule en réponse éphémère dans le salon si les MPs sont fermés
                        await channelOrInteraction.reply({ ...payload, ephemeral: true }).catch(() => {});
                    }
                    return;
                }
                if (channelOrInteraction?.reply) {
                    await channelOrInteraction.reply({
                        content: isEn
                            ? "📩 Verification challenge sent to your Direct Messages!"
                            : "📩 Vérification envoyée en message privé !",
                        ephemeral: true
                    }).catch(() => {});
                }
            } else {
                await channelOrInteraction.reply({ ...payload, ephemeral: true }).catch(() => {});
            }
        } catch (error) {
            console.error("Erreur startVerification:", error.message);
        }
    },

    /**
     * Envoie le panneau interactif permanent de vérification dans un salon
     */
    async sendVerificationPanel(channel, customTitle = null, customDesc = null) {
        const isEn = getLanguage(channel.guild?.id) === 'en';
        const embed = new EmbedBuilder()
            .setColor(0xED4245)
            .setTitle(customTitle || (isEn ? '🛡️ Verification Gateway' : '🛡️ Portail de Vérification'))
            .setDescription(
                customDesc ||
                (isEn
                    ? '👋 **Welcome to the server!**\n\n' +
                      'To unlock all channels and join the community, click the button below to complete a quick security captcha.\n\n' +
                      '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n' +
                      '🔒 *Protected by ShieldGuard Anti-Bot Engine*'
                    : '👋 **Bienvenue sur le serveur !**\n\n' +
                      'Pour accéder à l\'ensemble des salons et participer à la communauté, cliquez sur le bouton ci-dessous pour valider votre compte.\n\n' +
                      '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n' +
                      '🔒 *Protégé par le moteur anti-bot ShieldGuard*')
            )
            .setFooter({ text: 'ShieldGuard Core Security • Verification Gateway' })
            .setTimestamp();

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('verify_start_panel')
                .setLabel(isEn ? 'Verify Account' : 'Se Vérifier')
                .setStyle(ButtonStyle.Success)
                .setEmoji('🛡️')
        );

        return await channel.send({ embeds: [embed], components: [row] });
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
                    ? "⏱️ This verification challenge has expired. Please click the **Verify** button on the panel again to generate a new code."
                    : "⏱️ Ce défi de vérification a expiré. Cliquez à nouveau sur le bouton **Se Vérifier** du panneau pour générer un nouveau code.",
                ephemeral: true
            }).catch(() => {});
        }

        if (session.userId !== interaction.user.id) {
            return interaction.reply({
                content: isEn
                    ? "❌ This verification challenge belongs to another user."
                    : "❌ Ce défi de vérification appartient à un autre membre.",
                ephemeral: true
            }).catch(() => {});
        }

        const modal = new ModalBuilder()
            .setCustomId(`verify_modal_${sessionToken}`)
            .setTitle(isEn ? 'Security Verification' : 'Validation de Sécurité');

        const input = new TextInputBuilder()
            .setCustomId('captcha_input')
            .setLabel(isEn ? 'Enter the 6-character code shown' : 'Entrez le code à 6 caractères affiché')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder(isEn ? 'Type the characters from the image...' : 'Saisissez les caractères affichés...')
            .setRequired(true)
            .setMinLength(4)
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
                    ? "⏱️ Your verification session has expired. Please request a new challenge."
                    : "⏱️ Votre session de vérification a expiré. Veuillez relancer la vérification.",
                ephemeral: true
            }).catch(() => {});
        }

        if (session.userId !== interaction.user.id) {
            return interaction.reply({
                content: isEn ? "❌ Unauthorized verification attempt." : "❌ Tentative de vérification non autorisée.",
                ephemeral: true
            }).catch(() => {});
        }

        const rawInput = interaction.fields.getTextInputValue('captcha_input') || '';
        const cleanedInput = rawInput.replace(/\s+/g, '').toUpperCase();

        if (cleanedInput !== session.code.toUpperCase()) {
            session.attempts += 1;
            const remaining = MAX_ATTEMPTS - session.attempts;

            if (remaining <= 0) {
                pendingSessions.delete(sessionToken);
                return interaction.reply({
                    content: isEn
                        ? "❌ Maximum attempts reached! This code has been invalidated. Click **Verify** on the panel to generate a new captcha."
                        : "❌ Nombre maximal d'essais atteint ! Ce code a été invalidé. Cliquez à nouveau sur **Se Vérifier** pour générer un nouveau captcha.",
                    ephemeral: true
                }).catch(() => {});
            }

            return interaction.reply({
                content: isEn
                    ? `❌ Incorrect security code! You have **${remaining}** attempt(s) left.`
                    : `❌ Code de sécurité incorrect ! Il vous reste **${remaining}** essai(s).`,
                ephemeral: true
            }).catch(() => {});
        }

        // Code valide -> invalidation immédiate (usage unique)
        pendingSessions.delete(sessionToken);

        const guild = interaction.guild || await client?.guilds.fetch(guildId).catch(() => null);
        if (!guild) {
            return interaction.reply({
                content: isEn ? "❌ Unable to locate the target server." : "❌ Impossible de retrouver le serveur cible.",
                ephemeral: true
            }).catch(() => {});
        }

        const config = this.getConfigSync(guild.id);
        const role = guild.roles.cache.get(config.roleId) || await guild.roles.fetch(config.roleId).catch(() => null);
        if (!role) {
            return interaction.reply({
                content: isEn
                    ? "⚠️ The verified role could not be found. Please contact an administrator."
                    : "⚠️ Le rôle de vérification n'a pas été trouvé. Veuillez contacter un administrateur.",
                ephemeral: true
            }).catch(() => {});
        }

        const botMember = guild.members.me;
        if (!botMember?.permissions.has(PermissionsBitField.Flags.ManageRoles) || botMember.roles.highest.position <= role.position) {
            return interaction.reply({
                content: isEn
                    ? "❌ The bot lacks permissions to grant this role (check role hierarchy in Server Settings)."
                    : "❌ Le bot n'a pas les permissions suffisantes pour attribuer ce rôle (vérifiez la hiérarchie des rôles).",
                ephemeral: true
            }).catch(() => {});
        }

        const targetMember = interaction.member?.roles
            ? interaction.member
            : await guild.members.fetch(interaction.user.id).catch(() => null);

        if (!targetMember) {
            return interaction.reply({
                content: isEn ? "❌ You are no longer a member of this server." : "❌ Vous n'êtes plus présent sur ce serveur.",
                ephemeral: true
            }).catch(() => {});
        }

        try {
            await targetMember.roles.add(role, '[ShieldGuard] Vérification Captcha validée');

            const successEmbed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle(isEn ? "✅ Verification Successful" : "✅ Vérification Réussie")
                .setDescription(
                    isEn
                        ? `Congratulations! You have been verified and granted the **${role.name}** role. Welcome to **${guild.name}**!`
                        : `Félicitations ! Tu as été vérifié avec succès et as reçu le rôle **${role.name}**. Bienvenue sur **${guild.name}** !`
                )
                .setTimestamp();

            await interaction.reply({ embeds: [successEmbed], ephemeral: true }).catch(() => {});

            if (config.logChannelId) {
                const logChan = guild.channels.cache.get(config.logChannelId);
                if (logChan && logChan.isTextBased()) {
                    const logEmbed = new EmbedBuilder()
                        .setColor(0x2ecc71)
                        .setTitle(isEn ? "🛡️ Member Verified (Captcha)" : "🛡️ Nouveau membre vérifié (Captcha)")
                        .addFields(
                            { name: isEn ? "👤 Member" : "👤 Membre", value: `${interaction.user.tag} (\`${interaction.user.id}\`)`, inline: true },
                            { name: isEn ? "✅ Role Granted" : "✅ Rôle attribué", value: `${role.name}`, inline: true }
                        )
                        .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
                        .setTimestamp();

                    await logChan.send({ embeds: [logEmbed] }).catch(() => {});
                }
            }
        } catch (err) {
            console.error("Erreur lors de l'ajout du rôle de vérification:", err.message);
            await interaction.reply({
                content: isEn
                    ? "❌ An error occurred while granting your verified role."
                    : "❌ Une erreur est survenue lors de l'attribution de ton rôle.",
                ephemeral: true
            }).catch(() => {});
        }
    }
};
