/**
 * @file rankCard.js
 * @description Générateur de Carte de Rang PNG HD AAA (1024x340) — 6 styles custom synchronisés 1:1 avec le Dashboard Web.
 */

let napiCanvas = null;
let napiFailed = false;

function getNapi() {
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

const RANK_STYLE_PRESETS = {
    sapphire: { bg1: '#050914', bg2: '#0D1730', bg3: '#140B1C', a1: '#3B82F6', a2: '#ED4245', border: 'rgba(148, 185, 255, 0.22)' },
    crimson:  { bg1: '#140509', bg2: '#2B0A14', bg3: '#0E0714', a1: '#ED4245', a2: '#FF7B7E', border: 'rgba(237, 66, 69, 0.45)' },
    gold:     { bg1: '#120E05', bg2: '#261C08', bg3: '#0D0B07', a1: '#F5C443', a2: '#FEF08A', border: 'rgba(245, 196, 67, 0.58)' },
    emerald:  { bg1: '#04120C', bg2: '#0A291C', bg3: '#061418', a1: '#10B981', a2: '#34D399', border: 'rgba(16, 185, 129, 0.45)' },
    cyber:    { bg1: '#040B16', bg2: '#0A1E36', bg3: '#190A2E', a1: '#06B6D4', a2: '#A855F7', border: 'rgba(6, 182, 212, 0.48)' },
    minimal:  { bg1: '#08090C', bg2: '#12141B', bg3: '#0A0B0F', a1: '#CBD5E1', a2: '#64748B', border: 'rgba(255, 255, 255, 0.16)' },
    obsidian: { bg1: '#070709', bg2: '#141418', bg3: '#0B0B0E', a1: '#F4F4F5', a2: '#A1A1AA', border: 'rgba(244, 244, 245, 0.22)' },
    aurora:   { bg1: '#04101C', bg2: '#0C283B', bg3: '#131636', a1: '#2DD4BF', a2: '#818CF8', border: 'rgba(45, 212, 191, 0.42)' },
    sunset:   { bg1: '#1A0810', bg2: '#361322', bg3: '#1D120A', a1: '#FB7185', a2: '#F59E0B', border: 'rgba(251, 113, 133, 0.46)' },
    royal:    { bg1: '#0D061A', bg2: '#21103F', bg3: '#150B24', a1: '#A855F7', a2: '#F5C443', border: 'rgba(168, 85, 247, 0.48)' }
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
    if (imgRatio > canvasRatio) { dh = h; dw = h * imgRatio; dx = (w - dw) / 2; }
    else { dw = w; dh = w / imgRatio; dy = (h - dh) / 2; }
    ctx.drawImage(img, dx, dy, dw, dh);
}

async function renderRankCard({
    username = 'Membre',
    avatarUrl = null,
    level = 0,
    rank = null,
    xp = 0,
    neededXp = 100,
    totalXp = 0,
    messages = 0,
    voiceMinutes = 0,
    coins = 0,
    guildName = 'ShieldGuard',
    cardStyle = 'sapphire',
    accentColor = null,
    backgroundUrl = ''
} = {}) {
    const napi = getNapi();
    if (!napi) return null;

    const st = RANK_STYLE_PRESETS[cardStyle] || RANK_STYLE_PRESETS.sapphire;
    const primary = /^#[0-9A-Fa-f]{6}$/.test(accentColor || '') ? accentColor : st.a1;
    const secondary = st.a2;

    const W = 1024;
    const H = 340;
    const canvas = napi.createCanvas(W, H);
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, W, H);
    ctx.save();
    drawRoundedRect(ctx, 0, 0, W, H, 28);
    ctx.clip();

    // 1. Fond HD custom ou dégradé du style choisi
    let bgDrawn = false;
    const rawBg = String(backgroundUrl || '').trim();
    if (rawBg && /^https?:\/\//i.test(rawBg)) {
        try {
            const res = await fetch(rawBg);
            if (res.ok) {
                const img = await napi.loadImage(Buffer.from(await res.arrayBuffer()));
                drawCoverImage(ctx, img, W, H);
                ctx.fillStyle = 'rgba(5, 8, 18, 0.62)';
                ctx.fillRect(0, 0, W, H);
                bgDrawn = true;
            }
        } catch {}
    }

    if (!bgDrawn) {
        const bgGrad = ctx.createLinearGradient(0, 0, W, H);
        bgGrad.addColorStop(0, st.bg1);
        bgGrad.addColorStop(0.55, st.bg2);
        bgGrad.addColorStop(1, st.bg3);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        const g1 = ctx.createRadialGradient(160, 170, 10, 160, 170, 270);
        g1.addColorStop(0, `${primary}44`);
        g1.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g1;
        ctx.fillRect(0, 0, W, H);

        const g2 = ctx.createRadialGradient(W - 140, 80, 10, W - 140, 80, 300);
        g2.addColorStop(0, `${secondary}38`);
        g2.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g2;
        ctx.fillRect(0, 0, W, H);
    }

    // 2. Panneau Verre Intérieur + Micro-grille architecturale
    ctx.save();
    drawRoundedRect(ctx, 22, 22, W - 44, H - 44, 22);
    ctx.fillStyle = 'rgba(8, 12, 24, 0.74)';
    ctx.fill();
    ctx.lineWidth = (cardStyle === 'gold' || cardStyle === 'royal') ? 2.5 : 1.5;
    ctx.strokeStyle = st.border;
    ctx.stroke();

    // Reflet vitré diagonal subtil
    const sheen = ctx.createLinearGradient(22, 22, W * 0.65, H * 0.55);
    sheen.addColorStop(0, 'rgba(255,255,255,0.06)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.015)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fill();

    // Points de grille discrets en arrière-plan
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    for (let gx = 48; gx < W - 44; gx += 32) {
        for (let gy = 48; gy < H - 44; gy += 32) {
            ctx.fillRect(gx, gy, 1.5, 1.5);
        }
    }

    const topLine = ctx.createLinearGradient(40, 22, W - 40, 22);
    topLine.addColorStop(0, 'rgba(255,255,255,0)');
    topLine.addColorStop(0.35, primary);
    topLine.addColorStop(0.65, secondary);
    topLine.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = topLine;
    ctx.fillRect(40, 22, W - 80, 3);
    ctx.restore();

    // 3. Avatar Double Anneau + Pastille En Ligne
    const cx = 148;
    const cy = H / 2;
    const r = 82;

    const ringGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    ringGrad.addColorStop(0, primary);
    ringGrad.addColorStop(1, secondary);

    ctx.save();
    ctx.shadowColor = `${primary}88`;
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 7, 0, Math.PI * 2);
    ctx.fillStyle = ringGrad;
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, r + 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#090E1C';
    ctx.fill();

    let avImg = null;
    if (avatarUrl) {
        try {
            const fixed = String(avatarUrl).replace(/\.webp(\?|$)/i, '.png$1');
            const res = await fetch(fixed);
            if (res.ok) avImg = await napi.loadImage(Buffer.from(await res.arrayBuffer()));
        } catch {}
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    if (avImg) ctx.drawImage(avImg, cx - r, cy - r, r * 2, r * 2);
    else { ctx.fillStyle = '#1B2540'; ctx.fill(); }
    ctx.restore();

    const dx = cx + r * 0.72;
    const dy = cy + r * 0.72;
    ctx.beginPath(); ctx.arc(dx, dy, 16, 0, Math.PI * 2); ctx.fillStyle = '#090E1C'; ctx.fill();
    ctx.beginPath(); ctx.arc(dx, dy, 11.5, 0, Math.PI * 2); ctx.fillStyle = '#2ECC71'; ctx.fill();

    // 4. Infos Utilisateur + Badges Rang & Niveau
    const tx = 274;
    const rightEdge = W - 54;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(String(username || 'Membre').slice(0, 22), tx, 88, 420);

    ctx.font = '600 18px sans-serif';
    ctx.fillStyle = '#8FA4C9';
    ctx.fillText(String(guildName || 'ShieldGuard').toUpperCase().slice(0, 32), tx, 126, 420);

    // Badge LEVEL
    ctx.save();
    drawRoundedRect(ctx, rightEdge - 138, 62, 138, 48, 14);
    const lvlGrad = ctx.createLinearGradient(rightEdge - 138, 62, rightEdge, 110);
    lvlGrad.addColorStop(0, primary);
    lvlGrad.addColorStop(1, secondary);
    ctx.fillStyle = lvlGrad;
    ctx.fill();
    ctx.font = 'bold 24px sans-serif';
    ctx.fillStyle = cardStyle === 'gold' || cardStyle === 'minimal' ? '#090C14' : '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText(`LVL ${level}`, rightEdge - 69, 87);
    ctx.restore();

    // Badge RANK
    const rankStr = rank ? `#${rank}` : '#--';
    const rankColor = rank === 1 ? '#FDE047' : (rank === 2 ? '#E2E8F0' : (rank === 3 ? '#FDBA74' : primary));
    ctx.save();
    drawRoundedRect(ctx, rightEdge - 246, 62, 96, 48, 14);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = rankColor;
    ctx.stroke();
    ctx.font = 'bold 24px sans-serif';
    ctx.fillStyle = rankColor;
    ctx.textAlign = 'center';
    ctx.fillText(rankStr, rightEdge - 198, 87);
    ctx.restore();

    // 5. Barre de Progression XP
    const barX = tx;
    const barY = 178;
    const barW = rightEdge - tx;
    const barH = 26;
    const pct = Math.max(0, Math.min(1, neededXp > 0 ? xp / neededXp : 0));

    ctx.font = 'bold 19px sans-serif';
    ctx.fillStyle = '#E2E8F0';
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.round(pct * 100)}%`, barX, barY - 18);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#9FB2D6';
    ctx.fillText(`${Number(xp).toLocaleString()} / ${Number(neededXp).toLocaleString()} XP`, rightEdge, barY - 18);

    drawRoundedRect(ctx, barX, barY, barW, barH, 13);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.fill();

    const fillW = Math.max(barH, Math.round(barW * pct));
    ctx.save();
    drawRoundedRect(ctx, barX, barY, fillW, barH, 13);
    const barGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    barGrad.addColorStop(0, primary);
    barGrad.addColorStop(1, secondary);
    ctx.fillStyle = barGrad;
    ctx.shadowColor = `${primary}88`;
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.restore();

    // 6. Pilules de Statistiques
    const pills = [
        { label: 'MESSAGES', val: Number(messages || 0).toLocaleString(), col: '#93C5FD' },
        { label: 'VOCAL', val: `${Number(voiceMinutes || 0)} min`, col: '#6EE7B7' },
        { label: 'TOTAL XP', val: Number(totalXp || 0).toLocaleString(), col: '#C4B5FD' },
        { label: 'BANQUE', val: `${Number(coins || 0).toLocaleString()}`, col: '#FDE047' }
    ];
    const gap = 12;
    const pillW = Math.floor((barW - gap * (pills.length - 1)) / pills.length);
    const pillY = 232;
    const pillH = 62;

    pills.forEach((p, idx) => {
        const px = barX + idx * (pillW + gap);
        ctx.save();
        drawRoundedRect(ctx, px, pillY, pillW, pillH, 13);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(148, 185, 255, 0.14)';
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillStyle = '#7E90B2';
        ctx.fillText(p.label, px + 14, pillY + 20);

        ctx.font = 'bold 21px sans-serif';
        ctx.fillStyle = p.col;
        ctx.fillText(p.val, px + 14, pillY + 44, pillW - 24);
        ctx.restore();
    });

    ctx.restore();
    return await canvas.encode('png');
}

module.exports = { renderRankCard, RANK_STYLE_PRESETS };
