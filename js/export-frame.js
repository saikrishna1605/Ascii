(() => {
  'use strict';

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function roundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawSparkle(ctx, x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.lineTo(Math.cos(a) * size, Math.sin(a) * size);
      ctx.lineTo(Math.cos(a + Math.PI / 4) * size * 0.28, Math.sin(a + Math.PI / 4) * size * 0.28);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function renderAsciiStatic(portrait, colorMode) {
    const cols = portrait.cols;
    const rows = portrait.rows;
    const cellW = 8;
    const cellH = 14;
    const padX = 28;
    const padY = 28;
    const artW = cols * cellW;
    const artH = rows * cellH;
    const canvas = document.createElement('canvas');
    canvas.width = artW + padX * 2;
    canvas.height = artH + padY * 2;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#070712';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = `600 ${cellH * 0.95}px "IBM Plex Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const useColor = colorMode === 'color';
    for (let i = 0; i < portrait.cells.length; i++) {
      const cell = portrait.cells[i];
      const ch = portrait.ramp[cell[2]] || ' ';
      if (ch === ' ') continue;
      const x = padX + (cell[0] + 0.5) * cellW;
      const y = padY + (cell[1] + 0.5) * cellH;
      if (useColor && cell.length >= 13) {
        const lum = cell[3] / 255;
        const boost = 0.55 + lum * 0.7;
        const r = clamp(Math.round(cell[10] * boost), 40, 255);
        const g = clamp(Math.round(cell[11] * boost), 40, 255);
        const b = clamp(Math.round(cell[12] * boost), 40, 255);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
      } else {
        const t = cell[3] / 255;
        const v = Math.round(40 + t * 215);
        ctx.fillStyle = `rgb(${v},${Math.round(v * 0.98)},${Math.min(255, v + 8)})`;
      }
      ctx.fillText(ch, x, y);
    }
    return canvas;
  }

  function exportFramedPortrait(portrait, options = {}) {
    const colorMode = options.colorMode || portrait.colorMode || 'mono';
    const format = options.format === 'jpeg' || options.format === 'jpg' ? 'image/jpeg' : 'image/png';
    const quality = options.quality ?? 0.92;
    const art = renderAsciiStatic(portrait, colorMode);

    const frame = 72;
    const topBanner = 64;
    const bottomBanner = 52;
    const outW = art.width + frame * 2;
    const outH = art.height + frame * 2 + topBanner + bottomBanner;
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');

    const bg = ctx.createLinearGradient(0, 0, outW, outH);
    bg.addColorStop(0, '#1a1030');
    bg.addColorStop(0.45, '#0d1b2a');
    bg.addColorStop(1, '#2a1040');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, outW, outH);

    roundedRect(ctx, 18, 18, outW - 36, outH - 36, 28);
    const border = ctx.createLinearGradient(0, 0, outW, outH);
    border.addColorStop(0, '#00f5d4');
    border.addColorStop(0.35, '#ff2bd6');
    border.addColorStop(0.7, '#ffe66d');
    border.addColorStop(1, '#7b61ff');
    ctx.strokeStyle = border;
    ctx.lineWidth = 6;
    ctx.stroke();

    roundedRect(ctx, 34, 34, outW - 68, outH - 68, 22);
    ctx.fillStyle = 'rgba(8, 8, 18, 0.92)';
    ctx.fill();

    ctx.fillStyle = '#ffe66d';
    ctx.font = '700 28px "Space Grotesk", "IBM Plex Mono", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Living ASCII Portrait', outW / 2, 62);

    ctx.fillStyle = '#9be7ff';
    ctx.font = '500 14px "IBM Plex Mono", monospace';
    ctx.fillText(colorMode === 'color' ? 'color mode · made with love' : 'mono mode · made with love', outW / 2, 88);

    const artX = frame;
    const artY = frame + topBanner;
    roundedRect(ctx, artX - 8, artY - 8, art.width + 16, art.height + 16, 16);
    ctx.fillStyle = '#05050c';
    ctx.fill();
    ctx.drawImage(art, artX, artY);

    drawSparkle(ctx, 48, 48, 10, '#ff2bd6');
    drawSparkle(ctx, outW - 52, 56, 12, '#00f5d4');
    drawSparkle(ctx, 56, outH - 48, 9, '#ffe66d');
    drawSparkle(ctx, outW - 58, outH - 54, 11, '#7b61ff');

    ctx.fillStyle = '#c4b5fd';
    ctx.font = '500 13px "IBM Plex Mono", monospace';
    ctx.fillText('✿ framed keepsake ✿', outW / 2, outH - 36);

    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), format, quality);
    });
  }

  window.AsciiExport = {
    exportFramedPortrait,
  };
})();
