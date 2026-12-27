(() => {
  'use strict';

  const RAMP = ' .,:;-~=+*!?#%@08&$';
  const DEFAULT_COLS = 160;
  const MAX_COLS = 200;
  const MIN_COLS = 80;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function sampleCell(data, width, height, x0, y0, x1, y1) {
    let sumL = 0;
    let sumSq = 0;
    let bright = 0;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let count = 0;
    const xa = Math.max(0, Math.floor(x0));
    const ya = Math.max(0, Math.floor(y0));
    const xb = Math.min(width, Math.ceil(x1));
    const yb = Math.min(height, Math.ceil(y1));

    for (let y = ya; y < yb; y++) {
      let row = y * width * 4;
      for (let x = xa; x < xb; x++) {
        const i = row + x * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const a = data[i + 3];
        if (a < 18) continue;
        const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        sumL += luma;
        sumSq += luma * luma;
        sumR += r;
        sumG += g;
        sumB += b;
        if (luma > bright) bright = luma;
        count++;
      }
    }

    if (count === 0) return { active: false };
    const mean = sumL / count;
    const variance = Math.max(0, sumSq / count - mean * mean);
    return {
      mean,
      p90: mean * 0.55 + bright * 0.45,
      contrast: Math.sqrt(variance),
      r: Math.round(sumR / count),
      g: Math.round(sumG / count),
      b: Math.round(sumB / count),
      active: true,
    };
  }

  function pickGridSize(imgW, imgH, targetCols) {
    const aspect = imgW / Math.max(1, imgH);
    const cols = clamp(targetCols, MIN_COLS, MAX_COLS);
    const rows = Math.max(40, Math.round(cols / aspect / 1.85));
    return { cols, rows };
  }

  function estimateFaceCenter(cells, cols, rows) {
    let weightSum = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      const lum = c[3];
      const w = lum > 70 ? lum : 0;
      if (w <= 0) continue;
      cx += c[0] * w;
      cy += c[1] * w;
      weightSum += w;
    }
    if (weightSum < 1) return [0.5, 0.42];
    return [
      clamp((cx / weightSum + 0.5) / cols, 0.2, 0.8),
      clamp((cy / weightSum + 0.5) / rows, 0.2, 0.65),
    ];
  }

  function convertImageData(imageData, options = {}) {
    const width = imageData.width;
    const height = imageData.height;
    const data = imageData.data;
    const targetCols = options.cols || DEFAULT_COLS;
    const { cols, rows } = pickGridSize(width, height, targetCols);
    const cellW = width / cols;
    const cellH = height / rows;
    const invert = Boolean(options.invert);
    const contrastBoost = options.contrast ?? 1.15;
    const threshold = options.threshold ?? 10;
    const colorMode = options.colorMode === 'color' ? 'color' : 'mono';

    const cells = [];
    let subjectMass = 0;
    let subjectX = 0;
    let subjectY = 0;

    for (let r = 0; r < rows; r++) {
      const y0 = r * cellH;
      const y1 = (r + 1) * cellH;
      for (let c = 0; c < cols; c++) {
        const x0 = c * cellW;
        const x1 = (c + 1) * cellW;
        const sample = sampleCell(data, width, height, x0, y0, x1, y1);
        if (!sample.active) continue;

        let v = sample.mean * 0.55 + sample.p90 * 0.45;
        v = clamp((v - 128) * contrastBoost + 128, 0, 255);
        if (invert) v = 255 - v;
        if (v < threshold) continue;

        const shaped = Math.pow(v / 255, 0.9) * 255;
        const idx = shaped < 10
          ? 0
          : clamp(Math.floor(Math.pow(shaped / 255, 0.9) * (RAMP.length - 1)), 1, RAMP.length - 1);
        const lum = clamp(Math.round(48 + shaped * 0.82), 0, 255);

        let cr = sample.r;
        let cg = sample.g;
        let cb = sample.b;
        if (invert) {
          cr = 255 - cr;
          cg = 255 - cg;
          cb = 255 - cb;
        }

        const edgeHint = sample.contrast > 28 ? 1 : 0;
        const hw = clamp(Math.round((1 - r / Math.max(1, rows - 1)) * 35 + sample.contrast * 0.4), 8, 100);
        const hs = (c + r * 3) % 12;
        const hz = r < rows * 0.22 ? 0 : c < cols * 0.45 ? 1 : 2;

        cells.push([c, r, idx, lum, 2, hw, hs, hz, edgeHint, 0, cr, cg, cb]);

        const mass = lum;
        subjectMass += mass;
        subjectX += (c + 0.5) * mass;
        subjectY += (r + 0.5) * mass;
      }
    }

    const faceCenter = subjectMass > 0
      ? [
          clamp(subjectX / subjectMass / cols, 0.2, 0.8),
          clamp(subjectY / subjectMass / rows, 0.2, 0.7),
        ]
      : estimateFaceCenter(cells, cols, rows);

    return {
      cols,
      rows,
      srcW: Math.round(cols * 5.2),
      srcH: Math.round(rows * 9.4),
      ramp: RAMP,
      faceCenter,
      colorMode,
      eyes: {
        left: { cx: faceCenter[0] - 0.06, cy: faceCenter[1] - 0.04, rx: 0.03, ry: 0.025 },
        right: { cx: faceCenter[0] + 0.06, cy: faceCenter[1] - 0.04, rx: 0.03, ry: 0.025 },
      },
      cells,
      source: { width, height },
    };
  }

  async function convertFile(file, options = {}) {
    const bitmap = await createImageBitmap(file);
    const maxSide = options.maxSide || 1280;
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const imageData = ctx.getImageData(0, 0, width, height);
    return convertImageData(imageData, options);
  }

  function toPlainText(portraitData) {
    const grid = Array.from({ length: portraitData.rows }, () => Array(portraitData.cols).fill(' '));
    for (let i = 0; i < portraitData.cells.length; i++) {
      const cell = portraitData.cells[i];
      grid[cell[1]][cell[0]] = portraitData.ramp[cell[2]] || ' ';
    }
    return grid.map((row) => row.join('')).join('\n');
  }

  window.AsciiConverter = {
    RAMP,
    convertFile,
    convertImageData,
    toPlainText,
  };
})();
