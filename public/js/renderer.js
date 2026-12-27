(() => {
  'use strict';

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function smootherstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function hash01(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  class LivingAsciiRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
      this.glowCanvas = document.createElement('canvas');
      this.glowCtx = this.glowCanvas.getContext('2d', { alpha: true });
      this.running = false;
      this.raf = 0;
      this.data = null;
      this.colorMode = 'mono';
      this.onReady = null;

      this.BUCKETS = 16;
      this.PALETTE = new Array(this.BUCKETS);
      for (let i = 0; i < this.BUCKETS; i++) {
        const t = i / (this.BUCKETS - 1);
        const v = Math.round(28 + t * 227);
        const r = Math.min(255, Math.round(v * (0.96 + 0.04 * t)));
        const g = Math.min(255, Math.round(v * (0.98 + 0.02 * t)));
        const b = Math.min(255, Math.round(v + (t > 0.7 ? (t - 0.7) * 12 : 0)));
        this.PALETTE[i] = `rgb(${r},${g},${b})`;
      }

      this.cursor = {
        sx: -9999,
        sy: -9999,
        px: -9999,
        py: -9999,
        prevPx: -9999,
        prevPy: -9999,
        vx: 0,
        vy: 0,
        speed: 0,
        active: false,
        idleTime: 10,
        rippleCooldown: 0,
      };
      this.ripples = [];

      this._onMove = (e) => {
        this.cursor.sx = e.clientX;
        this.cursor.sy = e.clientY;
        this.cursor.active = true;
        this.cursor.idleTime = 0;
      };
      this._onDown = (e) => {
        this._onMove(e);
        if (!this.data) return;
        if (this.ripples.length >= 8) this.ripples.shift();
        this.ripples.push({
          x: this.screenToPortraitX(e.clientX),
          y: this.screenToPortraitY(e.clientY),
          radius: 8,
          maxRadius: 140,
          strength: 1,
          age: 0,
          life: 1.05,
        });
      };
      this._onLeave = () => {
        this.cursor.active = false;
        this.cursor.vx = 0;
        this.cursor.vy = 0;
        this.cursor.speed = 0;
      };
      this._onResize = () => this.resize();

      window.addEventListener('pointermove', this._onMove, { passive: true });
      window.addEventListener('pointerdown', this._onDown, { passive: true });
      window.addEventListener('pointerleave', this._onLeave, { passive: true });
      window.addEventListener('resize', this._onResize);
    }

    setColorMode(mode) {
      this.colorMode = mode === 'color' ? 'color' : 'mono';
    }

    screenToPortraitX(sx) {
      return (sx - this.offsetX) / this.scale;
    }

    screenToPortraitY(sy) {
      return (sy - this.offsetY) / this.scale;
    }

    load(data, options = {}) {
      this.stop();
      this.data = data;
      this.colorMode = options.colorMode || data.colorMode || 'mono';
      const cells = data.cells;
      const N = cells.length;
      const COLS = data.cols;
      const ROWS = data.rows;
      const SRC_W = data.srcW;
      const SRC_H = data.srcH;
      const CELL_W = SRC_W / COLS;
      const CELL_H = SRC_H / ROWS;
      const PHASE1_END = 4.2;

      this.COLS = COLS;
      this.ROWS = ROWS;
      this.SRC_W = SRC_W;
      this.SRC_H = SRC_H;
      this.CELL_W = CELL_W;
      this.CELL_H = CELL_H;
      this.RAMP = data.ramp;
      this.RAMP_LEN = data.ramp.length;
      this.FACE_CX = data.faceCenter[0] * SRC_W;
      this.FACE_CY = data.faceCenter[1] * SRC_H;
      this.PHASE1_END = PHASE1_END;
      this.REVEAL_END = 5.8;
      this.ZOOM_END = 8.6;
      this.N = N;

      this.baseX = new Float32Array(N);
      this.baseY = new Float32Array(N);
      this.baseIdx = new Uint8Array(N);
      this.baseLum = new Uint8Array(N);
      this.baseR = new Uint8Array(N);
      this.baseG = new Uint8Array(N);
      this.baseB = new Uint8Array(N);
      this.hairWeight = new Float32Array(N);
      this.seedA = new Float32Array(N);
      this.seedB = new Float32Array(N);
      this.seedC = new Float32Array(N);
      this.spawnTime = new Float32Array(N);
      this.lockTime = new Float32Array(N);
      this.fallStartY = new Float32Array(N);
      this.fallDriftX = new Float32Array(N);
      this.curOffX = new Float32Array(N);
      this.curOffY = new Float32Array(N);
      this.curVelX = new Float32Array(N);
      this.curVelY = new Float32Array(N);

      this.bucketChar = Array.from({ length: this.BUCKETS }, () => new Uint8Array(N));
      this.bucketX = Array.from({ length: this.BUCKETS }, () => new Float32Array(N));
      this.bucketY = Array.from({ length: this.BUCKETS }, () => new Float32Array(N));
      this.bucketCnt = new Int32Array(this.BUCKETS);
      this.drawChar = new Uint8Array(N);
      this.drawX = new Float32Array(N);
      this.drawY = new Float32Array(N);
      this.drawR = new Uint8Array(N);
      this.drawG = new Uint8Array(N);
      this.drawB = new Uint8Array(N);
      this.glowChar = new Uint8Array(N);
      this.glowX = new Float32Array(N);
      this.glowY = new Float32Array(N);
      this.glowAlpha = new Float32Array(N);

      for (let i = 0; i < N; i++) {
        const cell = cells[i];
        const col = cell[0];
        const row = cell[1];
        this.baseX[i] = (col + 0.5) * CELL_W;
        this.baseY[i] = (row + 0.5) * CELL_H;
        this.baseIdx[i] = cell[2];
        this.baseLum[i] = cell[3];
        this.hairWeight[i] = (cell[5] || 40) / 100;
        if (cell.length >= 13) {
          this.baseR[i] = cell[10];
          this.baseG[i] = cell[11];
          this.baseB[i] = cell[12];
        } else {
          const v = cell[3];
          this.baseR[i] = v;
          this.baseG[i] = v;
          this.baseB[i] = Math.min(255, v + 10);
        }

        const r1 = hash01(i * 1.13 + row * 7.3 + col * 3.1);
        const r2 = hash01(i * 2.71 + col * 11.9 + row * 1.7);
        const r3 = hash01(i * 4.37 + row * 5.9 + col * 13.3);
        this.seedA[i] = r1;
        this.seedB[i] = r2;
        this.seedC[i] = r3;

        const rowFrac = row / Math.max(1, ROWS - 1);
        const colWave = Math.sin(col * 0.08 + row * 0.05) * 0.12 + (r1 - 0.5) * 0.2;
        const targetT = 0.35 + rowFrac * 3.4 + colWave;
        const fallDur = 0.45 + r2 * 0.55;
        this.lockTime[i] = clamp(targetT, 0.2, PHASE1_END - 0.05);
        this.spawnTime[i] = Math.max(0.02, this.lockTime[i] - fallDur);
        this.fallStartY[i] = -(80 + r3 * 180);
        this.fallDriftX[i] = (r1 - 0.5) * 42;
      }

      this.resize();
      this.startTime = performance.now();
      this.lastTime = this.startTime;
      this.running = true;
      this.raf = requestAnimationFrame((t) => this.frame(t));
      if (typeof this.onReady === 'function') this.onReady();
    }

    resize() {
      if (!this.data) return;
      this.vw = window.innerWidth;
      this.vh = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.vw * this.dpr);
      this.canvas.height = Math.round(this.vh * this.dpr);
      this.canvas.style.width = this.vw + 'px';
      this.canvas.style.height = this.vh + 'px';
      this.glowCanvas.width = Math.max(1, Math.round(this.vw * 0.3));
      this.glowCanvas.height = Math.max(1, Math.round(this.vh * 0.3));

      const pad = 0.88;
      this.baseScale = Math.min(
        (this.vw * pad) / this.SRC_W,
        (this.vh * pad) / this.SRC_H
      );
      this.baseOffsetX = (this.vw - this.SRC_W * this.baseScale) * 0.5;
      this.baseOffsetY = (this.vh - this.SRC_H * this.baseScale) * 0.5;
      this.scale = this.baseScale;
      this.offsetX = this.baseOffsetX;
      this.offsetY = this.baseOffsetY;
    }

    updateCamera(elapsed) {
      const zp = smootherstep(this.REVEAL_END, this.ZOOM_END, elapsed);
      const closeScale = this.baseScale * (1 + 0.55 * zp);
      const breath = smoothstep(this.ZOOM_END, this.ZOOM_END + 2, elapsed)
        * Math.sin((elapsed - this.ZOOM_END) * 0.35) * 0.018;
      this.scale = closeScale * (1 + breath);

      const focusX = this.FACE_CX;
      const focusY = this.FACE_CY;
      const closeOX = this.vw * 0.5 - focusX * this.scale;
      const closeOY = this.vh * 0.48 - focusY * this.scale;
      this.offsetX = this.baseOffsetX + (closeOX - this.baseOffsetX) * zp;
      this.offsetY = this.baseOffsetY + (closeOY - this.baseOffsetY) * zp;
    }

    updateCursor(dt) {
      const cursor = this.cursor;
      cursor.idleTime += dt;
      cursor.rippleCooldown = Math.max(0, cursor.rippleCooldown - dt);

      if (cursor.active) {
        const newPx = this.screenToPortraitX(cursor.sx);
        const newPy = this.screenToPortraitY(cursor.sy);
        if (cursor.prevPx < -5000) {
          cursor.prevPx = newPx;
          cursor.prevPy = newPy;
        }
        const rawVx = (newPx - cursor.prevPx) / Math.max(dt, 0.008);
        const rawVy = (newPy - cursor.prevPy) / Math.max(dt, 0.008);
        const damp = 1 - Math.exp(-dt * 12);
        cursor.vx += (clamp(rawVx, -900, 900) - cursor.vx) * damp;
        cursor.vy += (clamp(rawVy, -900, 900) - cursor.vy) * damp;
        cursor.speed = Math.hypot(cursor.vx, cursor.vy);
        cursor.px = newPx;
        cursor.py = newPy;
        cursor.prevPx = newPx;
        cursor.prevPy = newPy;

        if (cursor.speed > 55 && cursor.rippleCooldown <= 0) {
          if (this.ripples.length >= 8) this.ripples.shift();
          this.ripples.push({
            x: newPx,
            y: newPy,
            radius: 10,
            maxRadius: 90 + Math.min(70, cursor.speed * 0.12),
            strength: Math.min(1, 0.35 + cursor.speed / 480),
            age: 0,
            life: 0.9,
          });
          cursor.rippleCooldown = 0.12;
        }
      } else {
        const decay = Math.exp(-dt * 7);
        cursor.vx *= decay;
        cursor.vy *= decay;
        cursor.speed *= decay;
        cursor.prevPx = -9999;
        cursor.prevPy = -9999;
      }

      for (let r = this.ripples.length - 1; r >= 0; r--) {
        const rp = this.ripples[r];
        rp.age += dt;
        const p = rp.age / rp.life;
        if (p >= 1) this.ripples.splice(r, 1);
        else rp.radius = 10 + (rp.maxRadius - 10) * (1 - (1 - p) * (1 - p));
      }
    }

    frame(now) {
      if (!this.running || !this.data) return;
      const rawDt = (now - this.lastTime) * 0.001;
      const dt = clamp(rawDt, 0.001, 0.05);
      this.lastTime = now;
      const elapsed = (now - this.startTime) * 0.001;

      this.updateCamera(elapsed);
      this.updateCursor(dt);

      const N = this.N;
      const bucketCnt = this.bucketCnt;
      bucketCnt.fill(0);
      let glowCnt = 0;
      let drawCnt = 0;
      const colorMode = this.colorMode === 'color';

      const scale = this.scale;
      const offX = this.offsetX;
      const offY = this.offsetY;
      const interactRamp = smoothstep(1.8, 4.5, elapsed);
      const liveRamp = smoothstep(3.2, 5.5, elapsed);
      const breathY = Math.sin(elapsed * 1.1) * 0.55 * liveRamp;
      const breathX = Math.sin(elapsed * 0.4) * 0.18 * liveRamp;
      const curRadius = 88;
      const curRadiusSq = curRadius * curRadius;
      const springK = 28;
      const damping = Math.exp(-dt * 7.8);
      const FALL = '.:;-+*!?';

      for (let i = 0; i < N; i++) {
        const tSpawn = this.spawnTime[i];
        if (elapsed < tSpawn) continue;

        let px = this.baseX[i];
        let py = this.baseY[i];
        let lum = this.baseLum[i];
        let charIdx = this.baseIdx[i];
        let extraGlow = 0;
        const tLock = this.lockTime[i];

        if (elapsed < tLock) {
          const dur = Math.max(0.05, tLock - tSpawn);
          const p = clamp((elapsed - tSpawn) / dur, 0, 1);
          const inv = 1 - p;
          const fallEase = inv * inv * inv;
          py += this.fallStartY[i] * fallEase;
          px += this.fallDriftX[i] * fallEase;
          if (p < 0.8) {
            const gStep = Math.floor(elapsed * 14 + this.seedB[i] * 10) % FALL.length;
            charIdx = clamp(1 + gStep, 1, this.RAMP_LEN - 1);
          }
          lum = Math.max(lum, 140) * (0.4 + 0.6 * p);
        } else {
          const sinceLock = elapsed - tLock;
          if (sinceLock < 0.35) {
            const gleam = 1 - sinceLock / 0.35;
            lum = Math.min(255, lum + gleam * gleam * 55);
            extraGlow += gleam * gleam * 0.4;
          }
        }

        px += breathX;
        py += breathY;

        const hw = this.hairWeight[i];
        if (elapsed >= tLock) {
          const wave = Math.sin(py * 0.02 - elapsed * 1.6 + this.seedA[i] * 6);
          px += wave * 2.8 * hw * liveRamp;
          py += Math.cos(py * 0.018 - elapsed * 1.2 + this.seedB[i]) * 1.1 * hw * liveRamp;
          const flicker = Math.sin(elapsed * (1.7 + this.seedA[i] * 2.5) + this.seedB[i] * 40);
          lum = clamp(lum + flicker * 9 * (lum > 150 ? 1 : 0.4), 20, 255);
        }

        let forceX = 0;
        let forceY = 0;
        if (interactRamp > 0.01 && elapsed >= tLock) {
          const cursor = this.cursor;
          if (cursor.active) {
            const dx = px - cursor.px;
            const dy = py - cursor.py;
            const d2 = dx * dx + dy * dy;
            if (d2 < curRadiusSq && d2 > 0.001) {
              const dist = Math.sqrt(d2);
              const falloff = 1 - dist / curRadius;
              const smoothF = falloff * falloff * (3 - 2 * falloff);
              const nx = dx / dist;
              const ny = dy / dist;
              const push = 260 * smoothF * interactRamp;
              forceX += nx * push;
              forceY += ny * push;
            }
          }

          for (let r = 0; r < this.ripples.length; r++) {
            const rp = this.ripples[r];
            const dx = px - rp.x;
            const dy = py - rp.y;
            const dist = Math.hypot(dx, dy);
            const band = Math.abs(dist - rp.radius);
            if (band < 24 && dist > 1) {
              const wave = Math.cos((band / 24) * Math.PI * 0.5);
              const env = (1 - rp.age / rp.life) * rp.strength * wave * wave;
              forceX += (dx / dist) * 200 * env * interactRamp;
              forceY += (dy / dist) * 200 * env * interactRamp;
              lum = clamp(lum + env * 28, 0, 255);
            }
          }
        }

        let vx = (this.curVelX[i] + (forceX - this.curOffX[i] * springK) * dt) * damping;
        let vy = (this.curVelY[i] + (forceY - this.curOffY[i] * springK) * dt) * damping;
        let ox = this.curOffX[i] + vx * dt;
        let oy = this.curOffY[i] + vy * dt;
        const dMag = Math.hypot(ox, oy);
        if (dMag > 22) {
          ox *= 22 / dMag;
          oy *= 22 / dMag;
        }
        this.curVelX[i] = vx;
        this.curVelY[i] = vy;
        this.curOffX[i] = ox;
        this.curOffY[i] = oy;
        px += ox;
        py += oy;

        if (charIdx <= 0 || lum < 16) continue;

        const sx = offX + px * scale;
        const sy = offY + py * scale;
        if (sx < -24 || sx > this.vw + 24 || sy < -24 || sy > this.vh + 24) continue;

        if (colorMode) {
          const factor = (lum / Math.max(1, this.baseLum[i])) * (0.55 + (lum / 255) * 0.7);
          this.drawChar[drawCnt] = charIdx;
          this.drawX[drawCnt] = sx;
          this.drawY[drawCnt] = sy;
          this.drawR[drawCnt] = clamp(Math.round(this.baseR[i] * factor), 30, 255);
          this.drawG[drawCnt] = clamp(Math.round(this.baseG[i] * factor), 30, 255);
          this.drawB[drawCnt] = clamp(Math.round(this.baseB[i] * factor), 30, 255);
          drawCnt++;
        } else {
          const bIdx = clamp(Math.floor(((lum - 16) / 239) * (this.BUCKETS - 1)), 0, this.BUCKETS - 1);
          const pos = bucketCnt[bIdx]++;
          this.bucketChar[bIdx][pos] = charIdx;
          this.bucketX[bIdx][pos] = sx;
          this.bucketY[bIdx][pos] = sy;
        }

        if (lum > 185 || extraGlow > 0.12) {
          this.glowChar[glowCnt] = charIdx;
          this.glowX[glowCnt] = sx;
          this.glowY[glowCnt] = sy;
          this.glowAlpha[glowCnt] = clamp(((lum - 180) / 75) * 0.55 + extraGlow, 0.1, 1);
          glowCnt++;
        }
      }

      const ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      const bg = ctx.createLinearGradient(0, 0, this.vw, this.vh);
      bg.addColorStop(0, '#07071a');
      bg.addColorStop(0.5, '#0a0614');
      bg.addColorStop(1, '#061018');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, this.vw, this.vh);

      const fontSize = Math.max(5, this.CELL_H * scale * 1.12);
      ctx.font = `500 ${fontSize.toFixed(2)}px "IBM Plex Mono", "SF Mono", Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (colorMode) {
        for (let j = 0; j < drawCnt; j++) {
          ctx.fillStyle = `rgb(${this.drawR[j]},${this.drawG[j]},${this.drawB[j]})`;
          ctx.fillText(this.RAMP[this.drawChar[j]], this.drawX[j], this.drawY[j]);
        }
      } else {
        for (let b = 0; b < this.BUCKETS; b++) {
          const cnt = bucketCnt[b];
          if (!cnt) continue;
          ctx.fillStyle = this.PALETTE[b];
          const chars = this.bucketChar[b];
          const xs = this.bucketX[b];
          const ys = this.bucketY[b];
          for (let j = 0; j < cnt; j++) {
            ctx.fillText(this.RAMP[chars[j]], xs[j], ys[j]);
          }
        }
      }

      if (glowCnt > 0) {
        const gw = this.glowCanvas.width;
        const gh = this.glowCanvas.height;
        const gsx = gw / this.vw;
        const gsy = gh / this.vh;
        const gctx = this.glowCtx;
        gctx.clearRect(0, 0, gw, gh);
        gctx.font = `600 ${Math.max(2.5, fontSize * gsy * 1.15).toFixed(2)}px "IBM Plex Mono", monospace`;
        gctx.textAlign = 'center';
        gctx.textBaseline = 'middle';
        gctx.fillStyle = colorMode ? 'rgba(255, 180, 255, 0.75)' : 'rgba(180, 255, 245, 0.8)';
        for (let j = 0; j < glowCnt; j++) {
          if (this.glowAlpha[j] > 0.2) {
            gctx.fillText(this.RAMP[this.glowChar[j]], this.glowX[j] * gsx, this.glowY[j] * gsy);
          }
        }
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.28;
        if ('filter' in ctx) ctx.filter = 'blur(3px)';
        ctx.drawImage(this.glowCanvas, 0, 0, this.vw, this.vh);
        ctx.restore();
      }

      this.raf = requestAnimationFrame((t) => this.frame(t));
    }

    stop() {
      this.running = false;
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.ripples.length = 0;
    }

    destroy() {
      this.stop();
      window.removeEventListener('pointermove', this._onMove);
      window.removeEventListener('pointerdown', this._onDown);
      window.removeEventListener('pointerleave', this._onLeave);
      window.removeEventListener('resize', this._onResize);
    }

    capturePng() {
      return this.canvas.toDataURL('image/png');
    }
  }

  window.LivingAsciiRenderer = LivingAsciiRenderer;
})();
