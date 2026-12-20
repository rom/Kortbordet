// Vector suit symbols. All shapes are defined in a unit box centred on 0,0
// (height 1, top at y = -0.5) so they can be drawn at any size and angle.

import { lighten, darken } from './util.js';

export function suitPath(ctx, s) {
  ctx.beginPath();
  switch (s) {
    case 'H':
      ctx.moveTo(0, 0.48);
      ctx.bezierCurveTo(-0.08, 0.33, -0.5, 0.1, -0.5, -0.18);
      ctx.bezierCurveTo(-0.5, -0.4, -0.34, -0.5, -0.22, -0.5);
      ctx.bezierCurveTo(-0.1, -0.5, -0.02, -0.42, 0, -0.3);
      ctx.bezierCurveTo(0.02, -0.42, 0.1, -0.5, 0.22, -0.5);
      ctx.bezierCurveTo(0.34, -0.5, 0.5, -0.4, 0.5, -0.18);
      ctx.bezierCurveTo(0.5, 0.1, 0.08, 0.33, 0, 0.48);
      break;
    case 'D':
      ctx.moveTo(0, -0.5);
      ctx.quadraticCurveTo(0.16, -0.22, 0.39, 0);
      ctx.quadraticCurveTo(0.16, 0.22, 0, 0.5);
      ctx.quadraticCurveTo(-0.16, 0.22, -0.39, 0);
      ctx.quadraticCurveTo(-0.16, -0.22, 0, -0.5);
      break;
    case 'S':
      ctx.moveTo(0, -0.5);
      ctx.bezierCurveTo(0.08, -0.34, 0.5, -0.13, 0.5, 0.11);
      ctx.bezierCurveTo(0.5, 0.29, 0.36, 0.39, 0.22, 0.39);
      ctx.bezierCurveTo(0.13, 0.39, 0.06, 0.34, 0.03, 0.27);
      ctx.bezierCurveTo(0.05, 0.38, 0.11, 0.46, 0.21, 0.5);
      ctx.lineTo(-0.21, 0.5);
      ctx.bezierCurveTo(-0.11, 0.46, -0.05, 0.38, -0.03, 0.27);
      ctx.bezierCurveTo(-0.06, 0.34, -0.13, 0.39, -0.22, 0.39);
      ctx.bezierCurveTo(-0.36, 0.39, -0.5, 0.29, -0.5, 0.11);
      ctx.bezierCurveTo(-0.5, -0.13, -0.08, -0.34, 0, -0.5);
      break;
    case 'C': {
      const lobe = (x, y, r) => {
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      };
      lobe(0, -0.255, 0.205);
      lobe(-0.27, 0.06, 0.205);
      lobe(0.27, 0.06, 0.205);
      lobe(0, -0.02, 0.12);
      ctx.moveTo(-0.045, 0.02);
      ctx.bezierCurveTo(-0.045, 0.3, -0.12, 0.44, -0.21, 0.5);
      ctx.lineTo(0.21, 0.5);
      ctx.bezierCurveTo(0.12, 0.44, 0.045, 0.3, 0.045, 0.02);
      ctx.closePath();
      break;
    }
  }
  ctx.closePath();
}

/**
 * Draw a pip. size = height in current units.
 * opts.style: 'classic' (printed, soft sheen), 'flat', 'nordic' (inlay line + curls), 'ornate'
 */
export function drawPip(ctx, s, x, y, size, color, opts = {}) {
  const { style = 'classic', flip = false, detail = true } = opts;
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.rotate(Math.PI);
  ctx.scale(size, size);
  suitPath(ctx, s);
  ctx.fillStyle = color;
  ctx.fill();
  if (detail && style !== 'flat') {
    ctx.save();
    ctx.clip();
    // soft printed-ink sheen: light from top-left
    const g = ctx.createLinearGradient(-0.5, -0.5, 0.45, 0.5);
    g.addColorStop(0, 'rgba(255,255,255,0.28)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.0)');
    g.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = g;
    ctx.fillRect(-0.6, -0.6, 1.2, 1.2);
    if (style === 'nordic' || style === 'ornate') {
      // inlay line
      ctx.save();
      ctx.scale(0.72, 0.72);
      ctx.translate(0, s === 'S' ? -0.06 : s === 'C' ? -0.05 : -0.02);
      suitPath(ctx, s);
      ctx.restore();
      ctx.lineWidth = 0.035;
      ctx.strokeStyle = style === 'nordic' ? 'rgba(255,236,190,0.85)' : 'rgba(255,255,255,0.7)';
      ctx.stroke();
      if (style === 'nordic') {
        // tiny folk flower in the middle
        ctx.fillStyle = 'rgba(255,236,190,0.95)';
        const cy = s === 'H' ? -0.08 : s === 'S' ? 0.04 : s === 'C' ? -0.03 : 0;
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          const a = (i * Math.PI) / 2;
          ctx.ellipse(Math.cos(a) * 0.07, cy + Math.sin(a) * 0.07, 0.06, 0.03, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(0, cy, 0.035, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      }
    }
    ctx.restore();
    // crisp edge
    suitPath(ctx, s);
    ctx.lineWidth = 0.018;
    ctx.strokeStyle = darken(color.startsWith('#') ? color : '#000000', 0.35);
    ctx.stroke();
  }
  ctx.restore();
}

/** Large ace centre with flourishes; ace of spades gets the full engraved treatment. */
export function drawAcePip(ctx, s, cx, cy, size, color, style) {
  const big = s === 'S' && style !== 'modern';
  if (style === 'modern') {
    drawPip(ctx, s, cx, cy, size, color, { style: 'flat' });
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }
  const S = big ? size * 1.3 : size;
  ctx.save();
  // flourishes around the pip
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.globalAlpha = big ? 0.95 : 0.55;
  ctx.lineCap = 'round';
  const scrolls = big ? 4 : 2;
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < scrolls; i++) {
      const yy = cy + (i - (scrolls - 1) / 2) * S * 0.32 + (big ? S * 0.04 : 0);
      const xx = cx + side * S * (0.45 + (i === 0 || i === scrolls - 1 ? 0.0 : 0.08));
      ctx.lineWidth = Math.max(0.6, S * 0.014);
      ctx.beginPath();
      ctx.moveTo(xx, yy);
      ctx.bezierCurveTo(xx + side * S * 0.18, yy - S * 0.12, xx + side * S * 0.25, yy + S * 0.08, xx + side * S * 0.12, yy + S * 0.1);
      ctx.bezierCurveTo(xx + side * S * 0.05, yy + S * 0.11, xx + side * S * 0.06, yy + S * 0.03, xx + side * S * 0.12, yy + S * 0.04);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(xx + side * S * 0.12, yy + S * 0.04, S * 0.018, 0, Math.PI * 2);
      ctx.fill();
      // leaf
      ctx.beginPath();
      ctx.ellipse(xx + side * S * 0.21, yy - S * 0.08, S * 0.05, S * 0.017, side * -0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  if (!big) {
    // soft halo + the pip with inlay
    ctx.save();
    const g = ctx.createRadialGradient(cx, cy, size * 0.1, cx, cy, size * 0.85);
    g.addColorStop(0, 'rgba(255,240,200,0.0)');
    g.addColorStop(0.7, 'rgba(200,170,90,0.10)');
    g.addColorStop(1, 'rgba(200,170,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawPip(ctx, s, cx, cy, size, color, { style: style === 'nordic' ? 'nordic' : 'ornate' });
    return;
  }

  // ---- ornate ace of spades ----
  ctx.save();
  ctx.translate(cx, cy);
  // engraved rays behind
  ctx.save();
  ctx.globalAlpha = 0.18;
  ctx.strokeStyle = color;
  ctx.lineWidth = S * 0.006;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * S * 0.42, Math.sin(a) * S * 0.42);
    ctx.lineTo(Math.cos(a) * S * 0.62, Math.sin(a) * S * 0.62);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = S * 0.008;
  ctx.beginPath();
  ctx.arc(0, 0, S * 0.64, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, S * 0.665, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.scale(S, S);
  suitPath(ctx, 'S');
  const g = ctx.createLinearGradient(-0.5, -0.5, 0.5, 0.5);
  g.addColorStop(0, lighten(color, 0.18));
  g.addColorStop(1, darken(color, 0.1));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // inner engraving
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 0.012;
  ctx.save();
  ctx.scale(0.86, 0.86);
  ctx.translate(0, -0.03);
  suitPath(ctx, 'S');
  ctx.restore();
  ctx.stroke();
  ctx.save();
  ctx.scale(0.8, 0.8);
  ctx.translate(0, -0.04);
  suitPath(ctx, 'S');
  ctx.restore();
  ctx.lineWidth = 0.005;
  ctx.stroke();
  // central rosette
  ctx.translate(0, 0.06);
  for (let i = 0; i < 12; i++) {
    ctx.save();
    ctx.rotate((i / 12) * Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(0.05, -0.04, 0.05, -0.12, 0, -0.17);
    ctx.bezierCurveTo(-0.05, -0.12, -0.05, -0.04, 0, 0);
    ctx.lineWidth = 0.008;
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 0.21, 0, Math.PI * 2);
  ctx.lineWidth = 0.008;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 0.235, 0, Math.PI * 2);
  ctx.lineWidth = 0.004;
  ctx.stroke();
  // scrolls in the lobes
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 0.24, 0.0);
    ctx.bezierCurveTo(side * 0.36, -0.06, side * 0.42, 0.08, side * 0.32, 0.14);
    ctx.bezierCurveTo(side * 0.26, 0.17, side * 0.22, 0.1, side * 0.28, 0.08);
    ctx.lineWidth = 0.01;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 0.08, -0.25);
    ctx.bezierCurveTo(side * 0.18, -0.25, side * 0.22, -0.15, side * 0.16, -0.1);
    ctx.stroke();
  }
  // top palmette
  ctx.beginPath();
  ctx.moveTo(0, -0.42);
  ctx.bezierCurveTo(0.05, -0.36, 0.04, -0.3, 0, -0.26);
  ctx.bezierCurveTo(-0.04, -0.3, -0.05, -0.36, 0, -0.42);
  ctx.fill();
  ctx.restore();
  suitPath(ctx, 'S');
  ctx.lineWidth = 0.01;
  ctx.strokeStyle = darken(color, 0.5);
  ctx.stroke();
  ctx.restore();

  // ribbon banner below
  ctx.save();
  ctx.translate(cx, cy + S * 0.6);
  const bw = S * 0.62, bh = S * 0.085;
  ctx.fillStyle = darken(color, 0.2);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * bw * 0.45, -bh * 0.3);
    ctx.lineTo(side * bw * 0.68, -bh * 0.25);
    ctx.lineTo(side * bw * 0.6, bh * 0.25);
    ctx.lineTo(side * bw * 0.68, bh * 0.75);
    ctx.lineTo(side * bw * 0.45, bh * 0.7);
    ctx.closePath();
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(-bw / 2, -bh / 2);
  ctx.quadraticCurveTo(0, -bh * 1.1, bw / 2, -bh / 2);
  ctx.lineTo(bw / 2, bh / 2);
  ctx.quadraticCurveTo(0, -bh * 0.1, -bw / 2, bh / 2);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.fillStyle = '#f6efe0';
  ctx.font = `bold ${bh * 0.62}px Georgia, "Liberation Serif", "DejaVu Serif", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('K O R T B O R D E T', 0, -bh * 0.18, bw * 0.9);
  ctx.restore();
}
