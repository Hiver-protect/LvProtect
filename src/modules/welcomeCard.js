/**
 * @file welcomeCard.js
 * @description Générateur de cartes graphiques PNG 16:9 AAA (Bienvenue & Départ) — 6 designs Studio Pro 100% fidèles au Dashboard.
 * Utilise @napi-rs/canvas (binaire précompilé Linux/Windows), avec fallback captcha-canvas puis Cloud HD.
 */

let napiCanvas = null;
let napiFailed = false;
let captchaLib = null;
let captchaLoadFailed = false;

function getNapiCanvas() {
    if (napiFailed) return null;
    if (napiCanvas) return napiCanvas;
    try {
        napiCanvas = require('@napi-rs/canvas');
        return napiCanvas;
    } catch {
        napiFailed = true;
        return null;
    }
}

function getCaptchaLib() {
    if (captchaLoadFailed) return null;
    if (captchaLib) return captchaLib;
    try {
        captchaLib = require('captcha-canvas');
        return captchaLib;
    } catch {
        captchaLoadFailed = true;
        return null;
    }
}

const CARD_THEMES = {
    aurora:   ['#0B1622', '#173242', '#265469'],
    crimson:  ['#240710', '#6E1826', '#140D24'],
    cyber:    ['#0A1124', '#26246E', '#173278'],
    sunset:   ['#261026', '#751233', '#BD293E'],
    emerald:  ['#05221A', '#0C462C', '#104440'],
    midnight: ['#080B14', '#131A2E', '#0D1426'],
    obsidian: ['#070709', '#141418', '#0A0A0D'],
    royal:    ['#0E061B', '#27114A', '#170B2A'],
    gold:     ['#140F05', '#332409', '#110D06'],
    ocean:    ['#041320', '#0A314F', '#0B4B6B']
};

const DEFAULT_CLOUD_BG = {
    aurora:   'https://images.unsplash.com/photo-1483347756197-71ef80e95f73?auto=format&fit=crop&w=1024&q=80',
    crimson:  'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=1024&q=80',
    cyber:    'https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1024&q=80',
    sunset:   'https://images.unsplash.com/photo-1495616811223-4d98c6e9c869?auto=format&fit=crop&w=1024&q=80',
    emerald:  'https://images.unsplash.com/photo-1511497584788-876760111969?auto=format&fit=crop&w=1024&q=80',
    midnight: 'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1024&q=80',
    obsidian: 'https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&w=1024&q=80',
    royal:    'https://images.unsplash.com/photo-1534796636912-3b95b3ab5986?auto=format&fit=crop&w=1024&q=80',
    gold:     'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1024&q=80',
    ocean:    'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1024&q=80'
};

function drawRoundedRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
}

function drawCoverImage(ctx, img, w, h) {
    const imgRatio = img.width / img.height;
    const canvasRatio = w / h;
    let dw = w, dh = h, dx = 0, dy = 0;
    if (imgRatio > canvasRatio) {
        dh = h;
        dw = h * imgRatio;
        dx = (w - dw) / 2;
    } else {
        dw = w;
        dh = w / imgRatio;
        dy = (h - dh) / 2;
    }
    ctx.drawImage(img, dx, dy, dw, dh);
}

function drawPillBadge(ctx, text, x, y, align, { bg = 'rgba(10, 14, 24, 0.72)', border = 'rgba(255, 255, 255, 0.2)', color = '#E8EEF9' } = {}) {
    if (!text) return;
    ctx.save();
    ctx.font = 'bold 20px sans-serif';
    const metrics = ctx.measureText(text);
    const padX = 20;
    const bw = Math.min(540, Math.ceil(metrics.width) + padX * 2);
    const bh = 36;
    const bx = align === 'center' ? x - bw / 2 : x;
    const by = y - bh / 2;

    drawRoundedRect(ctx, bx, by, bw, bh, 18);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = border;
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + bw / 2, y + 1, bw - 20);
    ctx.restore();
}

function drawCornerBrackets(ctx, W, H, pad, len, color, width = 4) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    const pts = [
        [[pad, pad + len], [pad, pad], [pad + len, pad]],
        [[W - pad - len, pad], [W - pad, pad], [W - pad, pad + len]],
        [[pad, H - pad - len], [pad, H - pad], [pad + len, H - pad]],
        [[W - pad - len, H - pad], [W - pad, H - pad], [W - pad, H - pad - len]]
    ];
    for (const [p1, p2, p3] of pts) {
        ctx.beginPath();
        ctx.moveTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
        ctx.lineTo(p3[0], p3[1]);
        ctx.stroke();
    }
    ctx.restore();
}

async function renderCloudWelcomeCard({ username, title, subtitle, avatarUrl, backgroundUrl, backgroundTheme }) {
    try {
        const bg = (backgroundUrl && /^https?:\/\//i.test(String(backgroundUrl).trim()))
            ? String(backgroundUrl).trim()
            : (DEFAULT_CLOUD_BG[backgroundTheme] || DEFAULT_CLOUD_BG.aurora);
        const av = (avatarUrl && /^https?:\/\//i.test(String(avatarUrl).trim()))
            ? String(avatarUrl).trim().replace(/\.webp(\?|$)/i, '.png$1')
            : 'https://cdn.discordapp.com/embed/avatars/0.png';
        const t1 = String(title || 'BIENVENUE').trim().slice(0, 28).toUpperCase();
        const t2 = String(username || 'MEMBRE').trim().slice(0, 28).toUpperCase();
        const t3 = String(subtitle || '').trim().slice(0, 50) || 'ShieldGuard';

        const url = `https://api.popcat.xyz/welcomecard?background=${encodeURIComponent(bg)}&text1=${encodeURIComponent(t1)}&text2=${encodeURIComponent(t2)}&text3=${encodeURIComponent(t3)}&avatar=${encodeURIComponent(av)}`;
        const res = await fetch(url);
        if (!res.ok) return null;
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('image')) return null;
        const buf = Buffer.from(await res.arrayBuffer());
        return buf.length > 2000 ? buf : null;
    } catch {
        return null;
    }
}

async function fetchImageBuffer(src) {
    if (!src) return null;
    if (Buffer.isBuffer(src)) return src;
    const s = String(src).trim();
    if (s.startsWith('data:image/')) {
        return Buffer.from(s.split(',')[1], 'base64');
    }
    if (/^https?:\/\//i.test(s)) {
        const fixedUrl = s.replace(/\.webp(\?|$)/i, '.png$1');
        const res = await fetch(fixedUrl);
        if (!res.ok) return null;
        return Buffer.from(await res.arrayBuffer());
    }
    return null;
}

async function renderWelcomeCard({
    username = 'Membre',
    title = 'BIENVENUE',
    subtitle = '',
    avatarUrl = null,
    backgroundUrl = '',
    backgroundTheme = 'aurora',
    accentColor = '#FFFFFF',
    titleColor = '#FFFFFF',
    cardStyle = 'classic',
    overlayOpacity = 42
} = {}) {
    const W = 1024;
    const H = 450;

    let canvas = null;
    let ctx = null;
    let loadImgFn = null;
    let exportPngFn = null;

    const napi = getNapiCanvas();
    if (napi) {
        canvas = napi.createCanvas(W, H);
        ctx = canvas.getContext('2d');
        loadImgFn = async (src) => {
            const buf = await fetchImageBuffer(src);
            if (!buf) return null;
            return await napi.loadImage(buf);
        };
        exportPngFn = async () => canvas.encode('png');
    } else {
        const lib = getCaptchaLib();
        if (!lib) {
            return await renderCloudWelcomeCard({ username, title, subtitle, avatarUrl, backgroundUrl, backgroundTheme });
        }
        const cap = new lib.Captcha(W, H);
        ctx = cap._ctx;
        loadImgFn = async (src) => {
            const buf = await fetchImageBuffer(src);
            if (!buf) return null;
            return await lib.resolveImage(buf);
        };
        exportPngFn = async () => await cap.png;
    }

    const style = ['classic', 'glass', 'neon', 'gold', 'minimal', 'esports'].includes(cardStyle) ? cardStyle : 'classic';
    const safeAccent = style === 'gold'
        ? '#F5C443'
        : (/^#[0-9A-Fa-f]{6}$/.test(accentColor || '') ? accentColor : '#FFFFFF');
    const safeTitleColor = style === 'gold'
        ? '#FDE047'
        : (/^#[0-9A-Fa-f]{6}$/.test(titleColor || '') ? titleColor : '#FFFFFF');

    ctx.clearRect(0, 0, W, H);
    ctx.save();
    drawRoundedRect(ctx, 0, 0, W, H, 30);
    ctx.clip();

    // 1. Fond HD ou dégradé studio
    let bgDrawn = false;
    const rawBg = String(backgroundUrl || '').trim();
    if (rawBg) {
        try {
            const bgImg = await loadImgFn(rawBg);
            if (bgImg) {
                drawCoverImage(ctx, bgImg, W, H);
                bgDrawn = true;
            }
        } catch { /* fallback */ }
    }

    if (!bgDrawn) {
        const stops = CARD_THEMES[backgroundTheme] || CARD_THEMES.aurora;
        const grad = ctx.createLinearGradient(0, 0, W, H);
        grad.addColorStop(0, stops[0]);
        grad.addColorStop(0.55, stops[1]);
        grad.addColorStop(1, stops[2]);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);
    }

    // 2. Voile cinématique & vignette
    const alpha = Math.max(0, Math.min(85, Number(overlayOpacity ?? 42))) / 100;
    const ov = ctx.createLinearGradient(0, 0, 0, H);
    if (style === 'minimal') {
        ov.addColorStop(0, `rgba(6, 9, 16, ${Math.max(0.05, alpha * 0.25)})`);
        ov.addColorStop(0.55, `rgba(6, 9, 16, ${Math.max(0.18, alpha * 0.55)})`);
        ov.addColorStop(1, `rgba(6, 9, 16, ${Math.min(0.92, alpha + 0.38)})`);
    } else {
        ov.addColorStop(0, `rgba(6, 9, 16, ${Math.max(0.16, alpha * 0.58)})`);
        ov.addColorStop(1, `rgba(6, 9, 16, ${Math.min(0.9, alpha + 0.26)})`);
    }
    ctx.fillStyle = ov;
    ctx.fillRect(0, 0, W, H);

    // 3. Architecture visuelle propre à chaque style
    if (style === 'classic') {
        // Fin cadre verre élégant + halo doux
        ctx.save();
        drawRoundedRect(ctx, 18, 18, W - 36, H - 36, 22);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.stroke();
        ctx.restore();
    } else if (style === 'neon') {
        ctx.save();
        drawRoundedRect(ctx, 18, 18, W - 36, H - 36, 22);
        ctx.lineWidth = 3;
        ctx.strokeStyle = safeAccent;
        ctx.shadowColor = safeAccent;
        ctx.shadowBlur = 24;
        ctx.stroke();
        ctx.restore();
        drawCornerBrackets(ctx, W, H, 32, 34, safeAccent, 4);
    } else if (style === 'gold') {
        const goldGrad = ctx.createLinearGradient(0, 0, W, H);
        goldGrad.addColorStop(0, '#FEF08A');
        goldGrad.addColorStop(0.5, '#D97706');
        goldGrad.addColorStop(1, '#FDE047');
        ctx.save();
        drawRoundedRect(ctx, 16, 16, W - 32, H - 32, 22);
        ctx.lineWidth = 4;
        ctx.strokeStyle = goldGrad;
        ctx.stroke();
        drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 16);
        ctx.lineWidth = 1.25;
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.42)';
        ctx.stroke();
        ctx.restore();
    } else if (style === 'esports') {
        // Barre supérieure tricolore + bande diagonale subtile
        ctx.save();
        const barGrad = ctx.createLinearGradient(0, 0, W, 0);
        barGrad.addColorStop(0, '#ED4245');
        barGrad.addColorStop(0.5, '#3B82F6');
        barGrad.addColorStop(1, '#ED4245');
        ctx.fillStyle = barGrad;
        ctx.fillRect(0, 0, W, 9);
        ctx.fillRect(0, H - 5, W, 5);

        ctx.fillStyle = 'rgba(237, 66, 69, 0.12)';
        ctx.beginPath();
        ctx.moveTo(W * 0.62, 0);
        ctx.lineTo(W, 0);
        ctx.lineTo(W, H);
        ctx.lineTo(W * 0.46, H);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        drawCornerBrackets(ctx, W, H, 24, 28, '#ED4245', 3.5);
    } else if (style === 'glass') {
        ctx.save();
        drawRoundedRect(ctx, 58, 66, W - 116, H - 132, 26);
        ctx.fillStyle = 'rgba(9, 14, 28, 0.66)';
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.stroke();

        // Barre verticale d'accent sur le bord gauche du panneau verre
        drawRoundedRect(ctx, 58, 110, 6, H - 220, 3);
        ctx.fillStyle = safeAccent;
        ctx.fill();
        ctx.restore();
    }

    // 4. Chargement Avatar + fonction de rendu double anneau + point statut
    let avImg = null;
    if (avatarUrl) {
        try { avImg = await loadImgFn(avatarUrl); } catch {}
    }

    const drawProAvatar = (cx, cy, r, showOnlineDot = true) => {
        // Halo ambiant derrière l'avatar
        ctx.save();
        const aura = ctx.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 1.65);
        aura.addColorStop(0, style === 'neon' || style === 'gold' ? `${safeAccent}55` : 'rgba(255, 255, 255, 0.16)');
        aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 1.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Anneau extérieur accent
        ctx.save();
        ctx.shadowColor = style === 'neon' ? safeAccent : 'rgba(0, 0, 0, 0.65)';
        ctx.shadowBlur = 24;
        ctx.shadowOffsetY = 6;
        ctx.beginPath();
        ctx.arc(cx, cy, r + 8, 0, Math.PI * 2);
        ctx.fillStyle = safeAccent;
        ctx.fill();
        ctx.restore();

        // Séparateur sombre 3px entre anneau et photo
        ctx.beginPath();
        ctx.arc(cx, cy, r + 3, 0, Math.PI * 2);
        ctx.fillStyle = '#0B0F1A';
        ctx.fill();

        // Photo circulaire
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        if (avImg) {
            ctx.drawImage(avImg, cx - r, cy - r, r * 2, r * 2);
        } else {
            ctx.fillStyle = '#1E2538';
            ctx.fill();
        }
        ctx.restore();

        // Pastille verte "En ligne" style Discord
        if (showOnlineDot) {
            const dx = cx + r * 0.72;
            const dy = cy + r * 0.72;
            ctx.beginPath();
            ctx.arc(dx, dy, Math.max(10, r * 0.17) + 4, 0, Math.PI * 2);
            ctx.fillStyle = '#0B0F1A';
            ctx.fill();
            ctx.beginPath();
            ctx.arc(dx, dy, Math.max(10, r * 0.17), 0, Math.PI * 2);
            ctx.fillStyle = '#2ECC71';
            ctx.fill();
        }
    };

    const cleanTitle = String(title || 'BIENVENUE').trim().slice(0, 28).toUpperCase();
    const cleanUser = String(username || 'Membre').trim().slice(0, 28).toUpperCase();
    const cleanSub = String(subtitle || '').trim().slice(0, 56);

    // 5. Placement typographique AAA par style
    if (style === 'glass') {
        drawProAvatar(212, H / 2, 84, true);

        // Séparateur vertical discret
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.fillRect(326, 128, 2, H - 256);
        ctx.restore();

        const tx = 362;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        ctx.save();
        ctx.font = 'bold 54px sans-serif';
        ctx.fillStyle = safeTitleColor;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
        ctx.shadowBlur = 12;
        ctx.fillText(cleanTitle, tx, H / 2 - 48, 560);

        ctx.font = 'bold 34px sans-serif';
        ctx.fillStyle = 'rgba(245, 248, 255, 0.94)';
        ctx.fillText(cleanUser, tx, H / 2 + 6, 560);
        ctx.restore();

        if (cleanSub) {
            drawPillBadge(ctx, cleanSub, tx, H / 2 + 62, 'left', {
                bg: 'rgba(255, 255, 255, 0.1)',
                border: 'rgba(255, 255, 255, 0.22)',
                color: '#E2E8F0'
            });
        }
    } else if (style === 'minimal') {
        // Éditorial moderne : avatar + texte alignés proprement en bas à gauche
        drawProAvatar(118, H - 102, 56, true);
        const tx = 202;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        ctx.save();
        ctx.font = 'bold 48px sans-serif';
        ctx.fillStyle = safeTitleColor;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
        ctx.shadowBlur = 14;
        ctx.fillText(cleanTitle, tx, H - 126, 760);

        ctx.font = 'bold 28px sans-serif';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.fillText(cleanUser, tx, H - 78, 760);
        ctx.restore();

        if (cleanSub) {
            drawPillBadge(ctx, cleanSub, tx, H - 36, 'left', {
                bg: 'rgba(10, 14, 24, 0.76)',
                border: 'rgba(255, 255, 255, 0.22)',
                color: '#CBD5E1'
            });
        }
    } else {
        // classic, neon, gold, esports
        drawProAvatar(W / 2, 148, 84, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        ctx.save();
        ctx.font = style === 'esports' ? 'italic bold 58px sans-serif' : 'bold 56px sans-serif';
        ctx.fillStyle = safeTitleColor;
        ctx.shadowColor = style === 'neon' ? safeAccent : 'rgba(0, 0, 0, 0.75)';
        ctx.shadowBlur = style === 'neon' ? 24 : 14;
        ctx.shadowOffsetY = 4;
        ctx.fillText(cleanTitle, W / 2, 282, 900);

        ctx.font = 'bold 32px sans-serif';
        ctx.fillStyle = 'rgba(248, 250, 255, 0.94)';
        ctx.shadowBlur = 10;
        ctx.fillText(cleanUser, W / 2, 334, 900);
        ctx.restore();

        if (cleanSub) {
            drawPillBadge(ctx, cleanSub, W / 2, 390, 'center', {
                bg: style === 'gold' ? 'rgba(245, 196, 67, 0.16)' : (style === 'esports' ? 'rgba(237, 66, 69, 0.24)' : 'rgba(10, 14, 24, 0.72)'),
                border: style === 'gold' ? 'rgba(253, 224, 71, 0.55)' : (style === 'neon' ? safeAccent : 'rgba(255, 255, 255, 0.22)'),
                color: style === 'gold' ? '#FEF08A' : '#F1F5F9'
            });
        }
    }

    ctx.restore();
    return await exportPngFn();
}

module.exports = { renderWelcomeCard, CARD_THEMES };
