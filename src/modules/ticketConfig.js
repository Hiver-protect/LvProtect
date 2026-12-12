/**
 * @file ticketConfig.js
 * @description Gestion avancée de la configuration, des catégories et des panels de tickets personnalisables (écritures atomiques).
 */

const fs = require('fs');
const path = require('path');
const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder,
    StringSelectMenuOptionBuilder,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SeparatorSpacingSize,
    SectionBuilder,
    ThumbnailBuilder,
    MediaGalleryBuilder,
    MediaGalleryItemBuilder,
    MessageFlags
} = require('discord.js');
const { getConfig, updateConfig, atomicWriteJson } = require('./guildConfig');
const { getLanguage } = require('./i18n');
const { COLORS, DIVIDER } = require('./uiTheme');

const TICKETS_PATH = path.join(process.cwd(), 'data', 'tickets.json');
let cache = null;

function getDefaultCategories(isEn = false) {
    return [
        {
            id: 'support',
            label: isEn ? 'General Support' : 'Support Général',
            description: isEn ? 'Questions, technical help & server assistance' : 'Questions, aide technique & assistance générale',
            emoji: '🛠️',
            prefix: 'support',
            color: '#5865F2',
            buttonStyle: 'Primary',
            roleId: null
        },
        {
            id: 'report',
            label: isEn ? 'Report / Moderation' : 'Signalement / Plainte',
            description: isEn ? 'Report a member, scam, raid or rule violation' : 'Signaler un membre, arnaque ou infraction',
            emoji: '🚨',
            prefix: 'report',
            color: '#ED4245',
            buttonStyle: 'Danger',
            roleId: null
        },
        {
            id: 'partner',
            label: isEn ? 'Partnership & Staff' : 'Partenariat & Staff',
            description: isEn ? 'Partnerships, collaborations & staff applications' : 'Partenariats, collaborations & candidatures',
            emoji: '🤝',
            prefix: 'partner',
            color: '#2ECC71',
            buttonStyle: 'Success',
            roleId: null
        },
        {
            id: 'other',
            label: isEn ? 'Other Inquiry' : 'Autre Demande',
            description: isEn ? 'Any other private request for our team' : 'Toute autre demande privée auprès du staff',
            emoji: '💬',
            prefix: 'ticket',
            color: '#F39C12',
            buttonStyle: 'Secondary',
            roleId: null
        }
    ];
}

function parseHexColor(input, fallback = COLORS.ACCENT) {
    if (typeof input === 'number' && Number.isFinite(input)) return input;
    if (typeof input !== 'string') return fallback;
    const clean = input.trim().replace(/^#/, '').replace(/^0x/i, '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
    return parseInt(clean, 16);
}

function formatHexColor(input) {
    const num = parseHexColor(input, COLORS.ACCENT);
    return `#${num.toString(16).padStart(6, '0').toUpperCase()}`;
}

function isValidUrl(str) {
    if (!str || typeof str !== 'string') return false;
    try {
        const u = new URL(str.trim());
        return u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
        return false;
    }
}

function loadStore() {
    if (cache !== null) return cache;
    try {
        if (!fs.existsSync(TICKETS_PATH)) {
            atomicWriteJson(TICKETS_PATH, {});
            cache = {};
            return cache;
        }
        cache = JSON.parse(fs.readFileSync(TICKETS_PATH, 'utf8') || '{}');
    } catch {
        cache = {};
    }
    return cache;
}

function saveStore(data) {
    cache = data;
    try {
        atomicWriteJson(TICKETS_PATH, data);
    } catch (err) {
        console.error('❌ [TicketConfig] Erreur sauvegarde:', err.message);
    }
}

function getTicketConfig(guildId) {
    const store = loadStore();
    const gConf = getConfig(guildId) || {};
    const isEn = getLanguage(guildId) === 'en';
    const existing = store[guildId] || {};

    return {
        categoryId: existing.categoryId || gConf.ticketCategory || null,
        supportRoleId: existing.supportRoleId || gConf.supportRole || null,
        logChannelId: existing.logChannelId || gConf.logChannel || null,
        panelChannelId: existing.panelChannelId || null,
        panelMessageId: existing.panelMessageId || null,
        panelStyle: existing.panelStyle === 'buttons' ? 'buttons' : 'menu',
        panelTemplate: existing.panelTemplate || (existing.panelLayout === 'classic' ? 'classic_embed' : 'v2_dashboard'),
        panelLayout: existing.panelLayout || (existing.panelTemplate === 'classic_embed' ? 'classic' : 'v2'),
        useComponentsV2: typeof existing.useComponentsV2 === 'boolean'
            ? existing.useComponentsV2
            : (existing.panelTemplate !== 'classic_embed' && existing.panelLayout !== 'classic'),
        panelTitle: existing.panelTitle || null,
        panelDescription: existing.panelDescription || null,
        panelColor: existing.panelColor || '#ED4245',
        panelBanner: existing.panelBanner || null,
        panelThumbnail: existing.panelThumbnail || 'auto',
        panelFooter: existing.panelFooter || null,
        welcomeMessage: existing.welcomeMessage || null,
        maxTicketsPerUser: Number.isInteger(existing.maxTicketsPerUser) ? existing.maxTicketsPerUser : 1,
        ticketCounter: Number.isInteger(existing.ticketCounter) ? existing.ticketCounter : 0,
        categories: Array.isArray(existing.categories) && existing.categories.length > 0
            ? existing.categories
            : getDefaultCategories(isEn)
    };
}

function updateTicketConfig(guildId, patch) {
    const store = loadStore();
    const current = getTicketConfig(guildId);
    const updated = { ...current, ...patch };
    store[guildId] = updated;
    saveStore(store);

    // Synchronisation rétro-compatible avec /setting (guildConfig)
    if (Object.prototype.hasOwnProperty.call(patch, 'categoryId') && patch.categoryId) {
        updateConfig(guildId, 'ticketCategory', patch.categoryId);
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'supportRoleId') && patch.supportRoleId) {
        updateConfig(guildId, 'supportRole', patch.supportRoleId);
    }
    return updated;
}

function nextTicketNumber(guildId) {
    const current = getTicketConfig(guildId);
    const next = (current.ticketCounter || 0) + 1;
    updateTicketConfig(guildId, { ticketCounter: next });
    return next;
}

function addCategory(guildId, { label, description, emoji = '🎫', roleId = null, color = '#ED4245', prefix = null, buttonStyle = 'Primary' }) {
    const current = getTicketConfig(guildId);
    if (current.categories.length >= 10) {
        return { ok: false, error: 'MAX_REACHED' };
    }
    const baseId = label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 18) || 'cat';
    let id = baseId;
    let suffix = 2;
    while (current.categories.some(c => c.id === id)) {
        id = `${baseId.slice(0, 15)}-${suffix++}`;
    }

    const cleanPrefix = (prefix || baseId).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 14) || 'ticket';
    const validStyles = ['Primary', 'Secondary', 'Success', 'Danger'];
    const entry = {
        id,
        label: label.trim().slice(0, 40),
        description: (description || '').trim().slice(0, 90),
        emoji: (emoji || '🎫').trim().slice(0, 32),
        prefix: cleanPrefix,
        color: formatHexColor(color),
        buttonStyle: validStyles.includes(buttonStyle) ? buttonStyle : 'Primary',
        roleId: roleId || null
    };

    const categories = [...current.categories, entry];
    updateTicketConfig(guildId, { categories });
    return { ok: true, category: entry, categories };
}

function removeCategory(guildId, categoryId) {
    const current = getTicketConfig(guildId);
    const before = current.categories.length;
    const remaining = current.categories.filter(c => c.id !== categoryId && c.label.toLowerCase() !== categoryId.toLowerCase());
    if (remaining.length === before) return { ok: false, error: 'NOT_FOUND' };
    if (remaining.length === 0) return { ok: false, error: 'LAST_CATEGORY' };
    updateTicketConfig(guildId, { categories: remaining });
    return { ok: true, categories: remaining };
}

function resetCategories(guildId) {
    const isEn = getLanguage(guildId) === 'en';
    const defaults = getDefaultCategories(isEn);
    updateTicketConfig(guildId, { categories: defaults });
    return defaults;
}

function resetPanelAppearance(guildId) {
    return updateTicketConfig(guildId, {
        panelTitle: null,
        panelDescription: null,
        panelColor: '#ED4245',
        panelBanner: null,
        panelThumbnail: 'auto',
        panelFooter: null,
        welcomeMessage: null,
        panelStyle: 'menu',
        maxTicketsPerUser: 1
    });
}

function getCategoryById(guildId, categoryId) {
    const conf = getTicketConfig(guildId);
    return conf.categories.find(c => c.id === categoryId) || conf.categories[0];
}

function safeEmoji(raw, fallback = '🎫') {
    if (!raw || typeof raw !== 'string') return fallback;
    const trimmed = raw.trim();
    if (!trimmed) return fallback;
    // Custom Discord emoji <:name:id> or <a:name:id>
    const customMatch = trimmed.match(/^<a?:[a-zA-Z0-9_]+:(\d{17,20})>$/);
    if (customMatch) return trimmed;
    // Basic Unicode emoji check (avoid plain ASCII letters that crash Discord API)
    if (/^[a-zA-Z0-9\s]+$/.test(trimmed)) return fallback;
    return trimmed;
}

function mapButtonStyle(styleName) {
    switch (styleName) {
        case 'Success': return ButtonStyle.Success;
        case 'Danger': return ButtonStyle.Danger;
        case 'Secondary': return ButtonStyle.Secondary;
        default: return ButtonStyle.Primary;
    }
}

/**
 * Construit l'embed et les composants du Panel de Tickets officiel (ultra-clean & 100% custom)
 */
function buildTicketPanel(guild, client, override = {}) {
    const isEn = getLanguage(guild.id) === 'en';
    const conf = { ...getTicketConfig(guild.id), ...override };

    const defaultTitle = isEn ? '🎫 Support & Assistance Center' : '🎫 Centre de Support & Assistance';
    const defaultDesc = isEn
        ? `Welcome to **${guild.name}**'s official support desk.\nSelect a category below to open a private, encrypted ticket directly with our staff team.`
        : `Bienvenue sur le centre d'assistance officiel de **${guild.name}**.\nSélectionnez une catégorie ci-dessous pour ouvrir un salon privé directement avec notre équipe.`;

    const rawDesc = (conf.panelDescription || defaultDesc)
        .replace(/\\n/g, '\n')
        .replace(/{server}/g, guild.name)
        .replace(/{support}/g, conf.supportRoleId ? `<@&${conf.supportRoleId}>` : (isEn ? 'Staff' : 'Équipe'));

    const categoryLines = conf.categories.map(c => {
        const roleTag = c.roleId ? ` • <@&${c.roleId}>` : '';
        return `> ${safeEmoji(c.emoji)} **${c.label}** — *${c.description || (isEn ? 'Private support' : 'Support privé')}*${roleTag}`;
    }).join('\n');

    const guideBlock = isEn
        ? `• ⏱️ **Response:** Our team responds as fast as possible\n• 🔒 **Privacy:** Only you and authorized staff can read your ticket\n• 📂 **Transcript:** Full conversation archived automatically on closure`
        : `• ⏱️ **Réactivité :** Notre équipe vous répond dans les meilleurs délais\n• 🔒 **Confidentialité :** Seuls vous et le staff avez accès au salon\n• 📂 **Archive :** Transcription complète sauvegardée à la fermeture`;

    const embed = new EmbedBuilder()
        .setColor(parseHexColor(conf.panelColor, COLORS.ACCENT))
        .setAuthor({
            name: `${guild.name.toUpperCase()} • ${isEn ? 'TICKET DESK' : 'ESPACE SUPPORT'}`,
            iconURL: guild.iconURL({ dynamic: true }) || client?.user?.displayAvatarURL?.() || undefined
        })
        .setTitle((conf.panelTitle || defaultTitle).replace(/\{server\}/gi, guild.name).slice(0, 256))
        .setDescription(`${rawDesc}\n\n${DIVIDER}`)
        .addFields(
            {
                name: isEn ? '📂 Available Categories' : '📂 Catégories Disponibles',
                value: categoryLines.slice(0, 1024),
                inline: false
            }
        )
        .setFooter({
            text: (conf.panelFooter || (isEn
                ? `ShieldGuard Tickets • Secure Support System`
                : `ShieldGuard Tickets • Billetterie Sécurisée 24/7`)).replace(/\{server\}/gi, guild.name),
            iconURL: client?.user?.displayAvatarURL?.() || undefined
        })
        .setTimestamp();

    if (conf.panelThumbnail === 'auto') {
        const icon = guild.iconURL({ dynamic: true, size: 256 });
        if (icon) embed.setThumbnail(icon);
    } else if (conf.panelThumbnail && conf.panelThumbnail !== 'none' && isValidUrl(conf.panelThumbnail)) {
        embed.setThumbnail(conf.panelThumbnail);
    }

    if (conf.panelBanner && isValidUrl(conf.panelBanner)) {
        embed.setImage(conf.panelBanner);
    }

    const components = [];
    if (conf.panelStyle === 'buttons') {
        const cats = conf.categories.slice(0, 5);
        const row = new ActionRowBuilder();
        for (const cat of cats) {
            row.addComponents(
                new ButtonBuilder()
                    .setCustomId(`ticket_open_${cat.id}`)
                    .setLabel(cat.label.slice(0, 80))
                    .setEmoji(safeEmoji(cat.emoji))
                    .setStyle(mapButtonStyle(cat.buttonStyle))
            );
        }
        components.push(row);
    } else {
        const select = new StringSelectMenuBuilder()
            .setCustomId('ticket_select_category')
            .setPlaceholder(isEn ? '🎫 Choose a ticket category to open...' : '🎫 Choisissez une catégorie pour ouvrir un ticket...')
            .addOptions(
                conf.categories.slice(0, 10).map(cat =>
                    new StringSelectMenuOptionBuilder()
                        .setLabel(cat.label.slice(0, 100))
                        .setDescription((cat.description || (isEn ? 'Open a ticket in this category' : 'Ouvrir un ticket dans cette catégorie')).slice(0, 100))
                        .setValue(cat.id)
                        .setEmoji(safeEmoji(cat.emoji))
                )
            );
        components.push(new ActionRowBuilder().addComponents(select));
    }

    // ✨ 5 MODÈLES MODERNES DISCORD COMPONENTS V2 DISTINCTS (v2_dashboard par défaut, rp_dispatch, shop_store, esport_arena, minimal_pro)
    const tpl = conf.panelTemplate || (conf.panelLayout === 'classic' ? 'classic_embed' : 'v2_dashboard');
    const isV2 = !override.forceLegacyEmbed && tpl !== 'classic_embed';
    if (isV2) {
        const accentColor = parseHexColor(conf.panelColor, 0x38BDF8);
        const titleText = (conf.panelTitle || defaultTitle).replace(/\{server\}/gi, guild.name).slice(0, 200);
        const footerText = (conf.panelFooter || (isEn
            ? `ShieldGuard Tickets v10.0 • Secure Support System`
            : `ShieldGuard Tickets v10.0 • Billetterie Sécurisée 24/7`)).replace(/\{server\}/gi, guild.name);

        let thumbUrl = null;
        if (conf.panelThumbnail === 'auto') {
            thumbUrl = guild.iconURL({ extension: 'png', size: 256 }) || client?.user?.displayAvatarURL?.({ extension: 'png', size: 256 }) || null;
        } else if (conf.panelThumbnail && conf.panelThumbnail !== 'none' && isValidUrl(conf.panelThumbnail)) {
            thumbUrl = conf.panelThumbnail;
        }

        const container = new ContainerBuilder().setAccentColor(accentColor);

        if (tpl === 'minimal_pro') {
            // 🧊 Modèle Minimaliste Épuré (zéro surcharge)
            const inlineCats = conf.categories.map(c => `${safeEmoji(c.emoji)} **${c.label}**`).join('  •  ');
            container
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${titleText}\n${rawDesc.slice(0, 600)}`))
                .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(inlineCats.slice(0, 1000)));
            if (conf.panelBanner && isValidUrl(conf.panelBanner)) {
                container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(conf.panelBanner)));
            }
            for (const row of components) container.addActionRowComponents(row);
            container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${footerText}`));
        } else if (tpl === 'rp_dispatch') {
            // 🚔 Modèle FiveM / Roleplay Dispatch
            const headerText =
                `## 🚔 ${titleText.replace(/^[^\wÀ-ÿ]+/, '')}\n` +
                `🟢 **DISPATCH RP ACTIF**  •  ⏱️ **Réponse < 5 min**  •  📂 **${conf.categories.length} Services**`;
            if (thumbUrl) {
                container.addSectionComponents(
                    new SectionBuilder()
                        .addTextDisplayComponents(new TextDisplayBuilder().setContent(headerText))
                        .setThumbnailAccessory(new ThumbnailBuilder({ media: { url: thumbUrl } }))
                );
            } else {
                container.addTextDisplayComponents(new TextDisplayBuilder().setContent(headerText));
            }
            const rpList = conf.categories.map((c, idx) => `\`[${String(idx + 1).padStart(2, '0')}]\` ${safeEmoji(c.emoji)} **${c.label}** — *${c.description || 'Service RP'}*`).join('\n');
            container
                .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`${rawDesc.slice(0, 900)}\n\n### 📋 Services & Départements\n${rpList.slice(0, 1500)}`));
            if (conf.panelBanner && isValidUrl(conf.panelBanner)) {
                container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(conf.panelBanner)));
            }
            container
                .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`> ⚠️ **Protocole RP :** Préparez votre ID, vos clips/preuves et respectez le règlement sans HRP.`));
            for (const row of components) container.addActionRowComponents(row);
            container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# 🚔 ${guild.name} • Dispatch RP • ${footerText}`));
        } else if (tpl === 'shop_store') {
            // 💎 Modèle Boutique & Commandes VIP
            const headerText =
                `## 💎 ${titleText.replace(/^[^\wÀ-ÿ]+/, '')}\n` +
                `✅ **Livraison Rapide**  •  🔒 **Paiement Vérifié**  •  🛡️ **Garantie Staff 24/7**`;
            if (thumbUrl) {
                container.addSectionComponents(
                    new SectionBuilder()
                        .addTextDisplayComponents(new TextDisplayBuilder().setContent(headerText))
                        .setThumbnailAccessory(new ThumbnailBuilder({ media: { url: thumbUrl } }))
                );
            } else {
                container.addTextDisplayComponents(new TextDisplayBuilder().setContent(headerText));
            }
            const shopList = conf.categories.map(c => `✦ ${safeEmoji(c.emoji)} **${c.label}**\n> ${c.description || 'Service VIP & Boutique'}`).join('\n');
            container
                .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`${rawDesc.slice(0, 900)}\n\n### 🛍️ Services Disponibles\n${shopList.slice(0, 1500)}`));
            if (conf.panelBanner && isValidUrl(conf.panelBanner)) {
                container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(conf.panelBanner)));
            }
            container.addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
            for (const row of components) container.addActionRowComponents(row);
            container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# 💎 ${footerText} • ${guild.name}`));
        } else if (tpl === 'esport_arena') {
            // 🎮 Modèle Gaming & Esport Arena
            const headerText =
                `## 🏆 ${titleText.replace(/^[^\wÀ-ÿ]+/, '')}\n` +
                `⚔️ **ARENA HUB**  •  🎯 **Staff Gaming En Ligne**  •  ⚡ **Traitement Express**`;
            container
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(headerText))
                .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`${rawDesc.slice(0, 800)}\n\n${conf.categories.map(c => `▸ ${safeEmoji(c.emoji)} **${c.label.toUpperCase()}** — ${c.description || 'Support Gaming'}`).join('\n').slice(0, 1500)}`));
            if (conf.panelBanner && isValidUrl(conf.panelBanner)) {
                container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(conf.panelBanner)));
            }
            container.addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
            for (const row of components) container.addActionRowComponents(row);
            container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# 🎮 ${guild.name} Arena • ${footerText}`));
        } else {
            // ✨ Modèle Dashboard V2 Pro (Style Panel Statut)
            const headerText =
                `## ${titleText}\n` +
                `🟢 **${isEn ? 'Support Online' : 'Support en ligne'}**  •  📂 **${conf.categories.length}** ${isEn ? 'categories' : 'catégories'}  •  🔒 **${isEn ? 'Private & Archived' : 'Privé & Archivé'}**`;
            if (thumbUrl) {
                container.addSectionComponents(
                    new SectionBuilder()
                        .addTextDisplayComponents(new TextDisplayBuilder().setContent(headerText))
                        .setThumbnailAccessory(new ThumbnailBuilder({ media: { url: thumbUrl } }))
                );
            } else {
                container.addTextDisplayComponents(new TextDisplayBuilder().setContent(headerText));
            }
            container
                .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(rawDesc.slice(0, 1200)));
            if (conf.panelBanner && isValidUrl(conf.panelBanner)) {
                container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(conf.panelBanner)));
            }
            container
                .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `### ${isEn ? '📂 Available Categories' : '📂 Catégories Disponibles'}\n` +
                        `${categoryLines.slice(0, 1800)}`
                    )
                )
                .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
            for (const row of components) container.addActionRowComponents(row);
            container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# 🛡️ ${footerText} • ${guild.name}`));
        }

        return {
            components: [container],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { parse: [] }
        };
    }

    return { embeds: [embed], components };
}

/**
 * Construit le studio de personnalisation interactif (/ticket custom) avec aperçu en direct
 */
function buildCustomizerView(guild, client) {
    const isEn = getLanguage(guild.id) === 'en';
    const conf = getTicketConfig(guild.id);
    const preview = buildTicketPanel(guild, client, { forceLegacyEmbed: true });

    const statusEmbed = new EmbedBuilder()
        .setColor(COLORS.INFO)
        .setTitle(isEn ? '🎨 Ticket Panel Customizer — Live Studio' : '🎨 Studio de Personnalisation — Panel Tickets')
        .setDescription(
            (isEn
                ? `The embed **above** is the live preview of your ticket panel.\nUse the buttons below to customize everything and apply changes instantly.\n${DIVIDER}`
                : `L'embed **ci-dessus** est l'aperçu en direct de votre panneau de tickets.\nUtilisez les boutons ci-dessous pour tout personnaliser et appliquer en 1 clic.\n${DIVIDER}`)
        )
        .addFields(
            {
                name: isEn ? '⚙️ Display Mode' : '⚙️ Mode d\'Affichage',
                value: conf.panelStyle === 'buttons'
                    ? (isEn ? '🔘 `Buttons` (max 5)' : '🔘 `Boutons` (max 5)')
                    : (isEn ? '📋 `Dropdown Menu` (max 10)' : '📋 `Menu Déroulant` (max 10)'),
                inline: true
            },
            {
                name: isEn ? '🎨 Color' : '🎨 Couleur',
                value: `\`${formatHexColor(conf.panelColor)}\``,
                inline: true
            },
            {
                name: isEn ? '📂 Categories' : '📂 Catégories',
                value: `\`${conf.categories.length}/10\` • Max/user: \`${conf.maxTicketsPerUser}\``,
                inline: true
            },
            {
                name: isEn ? '📍 Live Panel' : '📍 Panel Déployé',
                value: conf.panelChannelId ? `<#${conf.panelChannelId}>` : (isEn ? '`Not deployed yet`' : '`Pas encore déployé`'),
                inline: true
            },
            {
                name: isEn ? '📁 Ticket Category' : '📁 Catégorie Tickets',
                value: conf.categoryId ? `<#${conf.categoryId}>` : (isEn ? '🔴 `Not set` (`/ticket auto-setup`)' : '🔴 `Non définie` (`/ticket auto-setup`)'),
                inline: true
            },
            {
                name: isEn ? '🛡️ Support Role' : '🛡️ Rôle Support',
                value: conf.supportRoleId ? `<@&${conf.supportRoleId}>` : (isEn ? '`None`' : '`Aucun`'),
                inline: true
            }
        );

    const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('ticket_custom_text')
            .setLabel(isEn ? 'Title & Text' : 'Titre & Texte')
            .setEmoji('✏️')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId('ticket_custom_visual')
            .setLabel(isEn ? 'Color & Images' : 'Couleur & Images')
            .setEmoji('🎨')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId('ticket_custom_welcome')
            .setLabel(isEn ? 'Welcome & Limit' : 'Accueil & Limite')
            .setEmoji('👋')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId('ticket_custom_toggle_style')
            .setLabel(conf.panelStyle === 'buttons'
                ? (isEn ? 'Switch to Menu' : 'Passer en Menu')
                : (isEn ? 'Switch to Buttons' : 'Passer en Boutons'))
            .setEmoji('🔀')
            .setStyle(ButtonStyle.Secondary)
    );

    const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('ticket_custom_sync')
            .setLabel(isEn ? 'Publish / Update Live Panel' : 'Publier / Mettre à jour le Panel')
            .setEmoji('🚀')
            .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
            .setCustomId('ticket_custom_reset')
            .setLabel(isEn ? 'Reset Design' : 'Réinitialiser Design')
            .setEmoji('🔄')
            .setStyle(ButtonStyle.Danger)
    );

    return {
        embeds: [preview.embeds[0], statusEmbed],
        components: [row1, row2]
    };
}

/**
 * Met à jour automatiquement le message du panel déployé si celui-ci existe
 */
async function syncLivePanel(guild, client) {
    const conf = getTicketConfig(guild.id);
    if (!conf.panelChannelId || !conf.panelMessageId) return false;
    const channel = guild.channels.cache.get(conf.panelChannelId)
        || await guild.channels.fetch(conf.panelChannelId).catch(() => null);
    if (!channel || !channel.isTextBased()) return false;

    const msg = await channel.messages.fetch(conf.panelMessageId).catch(() => null);
    if (!msg) return false;

    const panelPayload = buildTicketPanel(guild, client);
    try {
        await msg.edit(panelPayload);
    } catch {
        // Migration transparente Embed classique <-> Components V2 (Discord interdit l'edit direct entre les 2 formats)
        try {
            const fresh = await channel.send(panelPayload);
            if (fresh?.id) {
                updateTicketConfig(guild.id, { panelMessageId: fresh.id, panelChannelId: channel.id });
                await msg.delete().catch(() => {});
            }
        } catch {}
    }
    return true;
}

module.exports = {
    getDefaultCategories,
    getTicketConfig,
    updateTicketConfig,
    nextTicketNumber,
    addCategory,
    removeCategory,
    resetCategories,
    resetPanelAppearance,
    getCategoryById,
    parseHexColor,
    formatHexColor,
    isValidUrl,
    safeEmoji,
    buildTicketPanel,
    buildCustomizerView,
    syncLivePanel
};
