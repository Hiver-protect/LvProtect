/**
 * @file welcomeCard.js
 * @description Générateur de cartes graphiques PNG 16:9 personnalisables (Bienvenue & Départ) 100% fidèle aux 6 styles du Dashboard.
 * Utilise @napi-rs/canvas (binaire précompilé cross-platform Linux/Windows), avec fallback captcha-canvas puis Cloud HD.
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
    aurora:   ['#0F2027', '#203A43', '#2C5364'],
    crimson:  ['#2A0812', '#7B1E2B', '#181028'],
    cyber:    ['#0F172A', '#312E81', '#1E3A8A'],
    sunset:   ['#2D142C', '#801336', '#C72C41'],
    emerald:  ['#06281E', '#0F5132', '#134E4A'],
    midnight: ['#0B0D14', '#161B2E', '#0F172A']
};

const DEFAULT_CLOUD_BG = {
    aurora:   'https://images.unsplash.com/photo-1483347756197-71ef80e95f73?auto=format&fit=crop&w=1024&q=80',
    crimson:  'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=1024&q=80',
    cyber:    'https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1024&q=80',
    sunset:   'https://images.unsplash.com/photo-1495616811223-4d98c6e9c869?auto=format&fit=crop&w=1024&q=80',
    emerald:  'https://images.unsplash.com/photo-1511497584788-876760111969?auto=format&fit=crop&w=1024&q=80',
    midnight: 'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1024&q=80'
};

function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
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
    drawRoundedRect(ctx, 0, 0, W, H, 28);
    ctx.clip();

    // 1. Fond : image personnalisée ou dégradé thématique
    let bgDrawn = false;
    const rawBg = String(backgroundUrl || '').trim();
    if (rawBg) {
        try {
            const bgImg = await loadImgFn(rawBg);
            if (bgImg) {
                drawCoverImage(ctx, bgImg, W, H);
                bgDrawn = true;
            }
        } catch { /* fallback to theme gradient */ }
    }

    if (!bgDrawn) {
        const stops = CARD_THEMES[backgroundTheme] || CARD_THEMES.aurora;
        const grad = ctx.createLinearGradient(0, 0, W, H);
        grad.addColorStop(0, stops[0]);
        grad.addColorStop(0.55, stops[1]);
        grad.addColorStop(1, stops[2]);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);

        const rad = ctx.createRadialGradient(W * 0.5, H * 0.36, 20, W * 0.5, H * 0.36, 420);
        rad.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
        rad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, W, H);
    }

    // 2. Voile d'assombrissement
    const alpha = Math.max(0, Math.min(85, Number(overlayOpacity ?? 42))) / 100;
    const ov = ctx.createLinearGradient(0, 0, 0, H);
    ov.addColorStop(0, `rgba(8, 10, 16, ${Math.max(0.12, alpha * 0.55)})`);
    ov.addColorStop(1, `rgba(8, 10, 16, ${Math.min(0.88, alpha + 0.22)})`);
    ctx.fillStyle = ov;
    ctx.fillRect(0, 0, W, H);

    // 3. Décorations de style (6 styles exacts)
    if (style === 'neon') {
        ctx.save();
        drawRoundedRect(ctx, 18, 18, W - 36, H - 36, 22);
        ctx.lineWidth = 5;
        ctx.strokeStyle = safeAccent;
        ctx.shadowColor = safeAccent;
        ctx.shadowBlur = 24;
        ctx.stroke();
        ctx.restore();
    } else if (style === 'gold') {
        ctx.save();
        drawRoundedRect(ctx, 14, 14, W - 28, H - 28, 22);
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#F5C443';
        ctx.stroke();
        drawRoundedRect(ctx, 26, 26, W - 52, H - 52, 16);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(245, 196, 67, 0.45)';
        ctx.stroke();
        ctx.restore();
    } else if (style === 'esports') {
        ctx.save();
        const barGrad = ctx.createLinearGradient(0, 0, W, 0);
        barGrad.addColorStop(0, '#ED4245');
        barGrad.addColorStop(0.5, '#3B82F6');
        barGrad.addColorStop(1, '#ED4245');
        ctx.fillStyle = barGrad;
        ctx.fillRect(0, 0, W, 10);
        ctx.restore();
    } else if (style === 'glass') {
        ctx.save();
        drawRoundedRect(ctx, 74, 82, W - 148, H - 164, 24);
        ctx.fillStyle = 'rgba(10, 15, 28, 0.62)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
        ctx.stroke();
        ctx.restore();
    }

    // 4. Chargement Avatar
    let avImg = null;
    if (avatarUrl) {
        try { avImg = await loadImgFn(avatarUrl); } catch {}
    }

    const drawAvatar = (cx, cy, r, ringWidth = 6) => {
        ctx.save();
        ctx.shadowColor = style === 'neon' ? safeAccent : 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = 26;
        ctx.shadowOffsetY = 6;
        ctx.beginPath();
        ctx.arc(cx, cy, r + ringWidth, 0, Math.PI * 2);
        ctx.fillStyle = safeAccent;
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        if (avImg) {
            ctx.drawImage(avImg, cx - r, cy - r, r * 2, r * 2);
        } else {
            ctx.fillStyle = '#1E2235';
            ctx.fill();
        }
        ctx.restore();
    };

    const cleanTitle = String(title || 'BIENVENUE').trim().slice(0, 28).toUpperCase();
    const cleanUser = String(username || 'Membre').trim().slice(0, 28).toUpperCase();
    const cleanSub = String(subtitle || '').trim().slice(0, 56);

    // 5. Placement selon le style sélectionné (Glass Split / Minimal Editorial / Centré)
    if (style === 'glass') {
        drawAvatar(224, H / 2, 92, 6);
        const tx = 356;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        ctx.save();
        ctx.font = 'bold 54px sans-serif';
        ctx.fillStyle = safeTitleColor;
        ctx.shadowColor = 'rgba(0,0,0,0.65)';
        ctx.shadowBlur = 12;
        ctx.fillText(cleanTitle, tx, H / 2 - 44, 570);

        ctx.font = 'bold 34px sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillText(cleanUser, tx, H / 2 + 12, 570);

        if (cleanSub) {
            ctx.font = '600 22px sans-serif';
            ctx.fillStyle = 'rgba(255,255,255,0.72)';
            ctx.fillText(cleanSub, tx, H / 2 + 54, 570);
        }
        ctx.restore();
    } else if (style === 'minimal') {
        drawAvatar(116, H - 186, 58, 4);
        const tx = 58;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        ctx.save();
        ctx.font = 'bold 52px sans-serif';
        ctx.fillStyle = safeTitleColor;
        ctx.shadowColor = 'rgba(0,0,0,0.7)';
        ctx.shadowBlur = 14;
        ctx.fillText(cleanTitle, tx, H - 96, 880);

        ctx.font = 'bold 28px sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillText(cleanUser + (cleanSub ? `  •  ${cleanSub}` : ''), tx, H - 46, 880);
        ctx.restore();
    } else {
        // classic, neon, gold, esports
        drawAvatar(W / 2, 162, 90, 6);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        ctx.save();
        ctx.font = style === 'esports' ? 'italic bold 60px sans-serif' : 'bold 58px sans-serif';
        ctx.fillStyle = safeTitleColor;
        ctx.shadowColor = style === 'neon' ? safeAccent : 'rgba(0, 0, 0, 0.72)';
        ctx.shadowBlur = style === 'neon' ? 22 : 14;
        ctx.shadowOffsetY = 4;
        ctx.fillText(cleanTitle, W / 2, 304, 920);

        ctx.font = 'bold 34px sans-serif';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.shadowBlur = 10;
        ctx.fillText(cleanUser, W / 2, 358, 920);

        if (cleanSub) {
            ctx.font = '600 22px sans-serif';
            ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
            ctx.fillText(cleanSub, W / 2, 400, 900);
        }
        ctx.restore();
    }

    ctx.restore();
    return await exportPngFn();
}

module.exports = { renderWelcomeCard, CARD_THEMES };
