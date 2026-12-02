/**
 * @file rankCard.js
 * @description Générateur de Carte de Rang PNG HD AAA (1024x340) pour /level rank via @napi-rs/canvas.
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
    currencySymbol = 'Coins',
    guildName = 'ShieldGuard'
} = {}) {
    const napi = getNapi();
    if (!napi) return null;

    const W = 1024;
    const H = 340;
    const canvas = napi.createCanvas(W, H);
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, W, H);
    ctx.save();
    drawRoundedRect(ctx, 0, 0, W, H, 28);
    ctx.clip();

    // 1. Fond Midnight Sapphire & Crimson Glow
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#050914');
    bgGrad.addColorStop(0.55, '#0D1730');
    bgGrad.addColorStop(1, '#140B1C');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Auras lumineuses
    const g1 = ctx.createRadialGradient(160, 170, 10, 160, 170, 260);
    g1.addColorStop(0, 'rgba(59, 130, 246, 0.28)');
    g1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(W - 140, 80, 10, W - 140, 80, 300);
    g2.addColorStop(0, 'rgba(237, 66, 69, 0.24)');
    g2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // 2. Panneau Verre Intérieur
    ctx.save();
    drawRoundedRect(ctx, 22, 22, W - 44, H - 44, 22);
    ctx.fillStyle = 'rgba(10, 15, 29, 0.72)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(148, 185, 255, 0.18)';
    ctx.stroke();

    // Ligne lumineuse supérieure
    const topLine = ctx.createLinearGradient(40, 22, W - 40, 22);
    topLine.addColorStop(0, 'rgba(59, 130, 246, 0)');
    topLine.addColorStop(0.35, 'rgba(59, 130, 246, 0.75)');
    topLine.addColorStop(0.65, 'rgba(237, 66, 69, 0.85)');
    topLine.addColorStop(1, 'rgba(237, 66, 69, 0)');
    ctx.fillStyle = topLine;
    ctx.fillRect(40, 22, W - 80, 2.5);
    ctx.restore();

    // 3. Avatar Double Anneau + Pastille En Ligne
    const cx = 148;
    const cy = H / 2;
    const r = 82;

    const ringGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    ringGrad.addColorStop(0, '#3B82F6');
    ringGrad.addColorStop(1, '#ED4245');

    ctx.save();
    ctx.shadowColor = 'rgba(237, 66, 69, 0.45)';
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
    else {
        ctx.fillStyle = '#1B2540';
        ctx.fill();
    }
    ctx.restore();

    // Pastille verte
    const dx = cx + r * 0.72;
    const dy = cy + r * 0.72;
    ctx.beginPath();
    ctx.arc(dx, dy, 16, 0, Math.PI * 2);
    ctx.fillStyle = '#090E1C';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(dx, dy, 11.5, 0, Math.PI * 2);
    ctx.fillStyle = '#2ECC71';
    ctx.fill();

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

    // Badge LEVEL à droite
    const lvlStr = `LVL ${level}`;
    ctx.save();
    drawRoundedRect(ctx, rightEdge - 138, 62, 138, 48, 14);
    const lvlGrad = ctx.createLinearGradient(rightEdge - 138, 62, rightEdge, 110);
    lvlGrad.addColorStop(0, '#ED4245');
    lvlGrad.addColorStop(1, '#B91C1C');
    ctx.fillStyle = lvlGrad;
    ctx.fill();
    ctx.font = 'bold 24px sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText(lvlStr, rightEdge - 69, 87);
    ctx.restore();

    // Badge RANK à gauche du Level
    const rankStr = rank ? `#${rank}` : '#--';
    const rankColor = rank === 1 ? '#FDE047' : (rank === 2 ? '#E2E8F0' : (rank === 3 ? '#FDBA74' : '#93C5FD'));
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
    barGrad.addColorStop(0, '#3B82F6');
    barGrad.addColorStop(0.55, '#8B5CF6');
    barGrad.addColorStop(1, '#ED4245');
    ctx.fillStyle = barGrad;
    ctx.shadowColor = 'rgba(237, 66, 69, 0.45)';
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.restore();

    // 6. Pilules de Statistiques en bas (Messages, Temps Vocal, Coins, Total XP)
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

module.exports = { renderRankCard };
