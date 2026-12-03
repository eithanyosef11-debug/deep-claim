'use strict';
/* ==========================================================================
   Deep Claim — particles, floating texts, flying items
   ========================================================================== */

const FX = {
  list: [],      // world-space particles
  glow: [],      // world-space additive particles (sparks, glints)
  texts: [],     // world-space floating texts
  items: [],     // flying material items (world-space, with callbacks)
  ui: [],        // screen-space particles (confetti, dollar bursts)
  MAX: 1400,

  add(p) { if (this.list.length < this.MAX) this.list.push(p); },
  addGlow(p) { if (this.glow.length < 700) this.glow.push(p); },

  /* ---------- emitters ---------- */
  chunks(x, y, m, n, power = 1, dirX = 0, dirY = -1) {
    const cols = [m.c1, m.c2, m.c3, shade(m.c1, -0.2)];
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(dirY, dirX) + rand(-1.3, 1.3);
      const sp = rand(120, 420) * power;
      this.add({ t: 'chunk', x: x + rand(-14, 14), y: y + rand(-14, 14), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(80, 200) * power,
        s: rand(3, 8) * (power > 1 ? 1.2 : 1), r: rand(0, TAU), vr: rand(-12, 12), c: pick(cols), life: rand(0.7, 1.4), age: 0, bounce: 0 });
    }
  },
  dust(x, y, col, n, size = 1) {
    for (let i = 0; i < n; i++) {
      this.add({ t: 'dust', x: x + rand(-18, 18), y: y + rand(-14, 14), vx: rand(-60, 60), vy: rand(-70, 10), s: rand(6, 14) * size, c: col, life: rand(0.5, 1.0), age: 0 });
    }
  },
  sparks(x, y, col, n, power = 1) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), sp = rand(150, 520) * power;
      this.addGlow({ t: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, c: col, life: rand(0.18, 0.45), age: 0, w: rand(1.2, 2.4) });
    }
  },
  glints(x, y, col, n, spread = 30) {
    for (let i = 0; i < n; i++) {
      this.addGlow({ t: 'glint', x: x + rand(-spread, spread), y: y + rand(-spread, spread), vx: rand(-20, 20), vy: rand(-40, -5), c: col, life: rand(0.5, 1.1), age: 0, s: rand(4, 10) });
    }
  },
  ring(x, y, col, maxR = 80, life = 0.5, w = 4) {
    this.addGlow({ t: 'ring', x, y, c: col, r: 6, maxR, life, age: 0, w });
  },
  smoke(x, y, n = 1, col = '#888c94', size = 1) {
    for (let i = 0; i < n; i++) this.add({ t: 'smoke', x: x + rand(-4, 4), y, vx: rand(-14, 14), vy: rand(-60, -30), s: rand(6, 10) * size, c: col, life: rand(1.0, 1.8), age: 0 });
  },
  sweat(x, y, facing) {
    this.add({ t: 'drop', x, y, vx: -facing * rand(30, 80), vy: rand(-140, -60), s: 2.4, c: '#bfe8ff', life: 0.6, age: 0 });
  },
  coins(x, y, n, power = 1) {
    for (let i = 0; i < n; i++) {
      const a = rand(-Math.PI * 0.9, -Math.PI * 0.1), sp = rand(200, 520) * power;
      this.add({ t: 'coin', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, s: rand(5, 8), r: rand(0, TAU), vr: rand(6, 14), life: rand(1.0, 1.6), age: 0, bounce: 0 });
    }
  },
  text(x, y, str, col = '#3dff7a', size = 20, life = 1.2, opts = {}) {
    this.texts.push({ x: x + rand(-6, 6), y, str, col, size, life, age: 0, vy: opts.vy ?? -70, outline: opts.outline ?? '#0b2a14', pop: 0 });
    if (this.texts.length > 80) this.texts.shift();
  },
  /* material item that flies from a point to a moving target (fn returns {x,y}) */
  item(x, y, mi, target, onArrive, delay = 0, arc = -120) {
    this.items.push({ x0: x, y0: y, x, y, mi, target, onArrive, age: -delay, dur: rand(0.45, 0.65), arc: arc + rand(-40, 40), spin: rand(0, TAU) });
  },
  uiBurst(x, y, n, cols, power = 1) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), sp = rand(200, 700) * power;
      this.ui.push({ t: 'confetti', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 200, w: rand(6, 12), h: rand(3, 6), r: rand(0, TAU), vr: rand(-10, 10), c: pick(cols), life: rand(1.2, 2.2), age: 0 });
    }
  },
  uiDollars(x, y, n, power = 1) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), sp = rand(150, 600) * power;
      this.ui.push({ t: 'dollar', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 150, s: rand(18, 34), r: rand(-0.5, 0.5), vr: rand(-3, 3), life: rand(1.2, 2.0), age: 0 });
    }
  },

  /* ---------- update ---------- */
  update(dt) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      p.age += dt;
      if (p.age >= p.life) { L[i] = L[L.length - 1]; L.pop(); continue; }
      switch (p.t) {
        case 'chunk': case 'coin': {
          p.vy += 1500 * dt; p.vx *= 1 - 0.8 * dt;
          const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
          if (p.vy > 0 && World.isSolid(Math.floor(nx / TILE), Math.floor(ny / TILE)) && !World.isSolid(Math.floor(p.x / TILE), Math.floor(p.y / TILE))) {
            p.vy *= -0.35; p.vx *= 0.6; p.vr *= 0.5; p.bounce++;
            if (p.bounce > 2) { p.vy = 0; }
          } else { p.x = nx; p.y = ny; }
          p.r += p.vr * dt;
          break;
        }
        case 'dust': p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 2 * dt; p.vy *= 1 - 2 * dt; break;
        case 'smoke': p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 0.6 * dt; break;
        case 'drop': p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; break;
      }
    }
    const Gl = this.glow;
    for (let i = Gl.length - 1; i >= 0; i--) {
      const p = Gl[i];
      p.age += dt;
      if (p.age >= p.life) { Gl[i] = Gl[Gl.length - 1]; Gl.pop(); continue; }
      if (p.t === 'spark') { p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 2 * dt; }
      else if (p.t === 'glint') { p.x += p.vx * dt; p.y += p.vy * dt; }
      else if (p.t === 'ring') { p.r = lerp(6, p.maxR, Ease.outCubic(p.age / p.life)); }
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.age += dt; t.y += t.vy * dt; t.vy *= 1 - 1.5 * dt;
      if (t.age >= t.life) this.texts.splice(i, 1);
    }
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.age += dt;
      if (it.age < 0) continue;
      const k = Math.min(1, it.age / it.dur);
      const tg = it.target();
      const e = Ease.inOutCubic(k);
      it.x = lerp(it.x0, tg.x, e);
      it.y = lerp(it.y0, tg.y, e) + Math.sin(k * Math.PI) * it.arc;
      it.spin += dt * 9;
      if (k >= 1) { this.items.splice(i, 1); if (it.onArrive) it.onArrive(it); }
    }
    for (let i = this.ui.length - 1; i >= 0; i--) {
      const p = this.ui[i];
      p.age += dt;
      if (p.age >= p.life) { this.ui.splice(i, 1); continue; }
      p.vy += (p.t === 'dollar' ? 700 : 500) * dt; p.vx *= 1 - 1.5 * dt; p.vy *= 1 - 0.6 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
    }
  },

  /* ---------- draw (world transform already applied) ---------- */
  draw(x) {
    for (const p of this.list) {
      const k = p.age / p.life, a = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      x.globalAlpha = a;
      switch (p.t) {
        case 'chunk':
          x.save(); x.translate(p.x, p.y); x.rotate(p.r);
          x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 2, p.s, p.s);
          x.fillStyle = 'rgba(255,255,255,0.25)'; x.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.3);
          x.restore();
          break;
        case 'coin':
          x.save(); x.translate(p.x, p.y); x.scale(Math.abs(Math.cos(p.r)) + 0.15, 1);
          circle(x, 0, 0, p.s); x.fillStyle = '#2bd965'; x.fill(); x.strokeStyle = '#0f7a35'; x.lineWidth = 1.5; x.stroke();
          x.fillStyle = '#eafff0'; x.font = `900 ${p.s * 1.3}px Nunito, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('$', 0, 0.5);
          x.restore();
          break;
        case 'dust': {
          const s = p.s * (1 + k * 1.5);
          x.globalAlpha = a * 0.45; x.fillStyle = p.c; circle(x, p.x, p.y, s); x.fill();
          break;
        }
        case 'smoke': {
          const s = p.s * (1 + k * 2.2);
          x.globalAlpha = (1 - k) * 0.35; x.fillStyle = p.c; circle(x, p.x, p.y, s); x.fill();
          break;
        }
        case 'drop':
          x.fillStyle = p.c; x.beginPath(); x.ellipse(p.x, p.y, p.s * 0.8, p.s * 1.3, 0, 0, TAU); x.fill();
          break;
      }
    }
    x.globalAlpha = 1;
    // flying items
    for (const it of this.items) {
      if (it.age < 0) continue;
      const m = MATERIALS[it.mi];
      x.save(); x.translate(it.x, it.y);
      if (m.glow > 0.2) { x.fillStyle = rgba(m.c1, 0.35); circle(x, 0, 0, 14); x.fill(); }
      Gem3D.draw(x, 0, 0, 9, m, it.spin);
      x.restore();
    }
  },
  drawGlow(x) {
    x.save();
    x.globalCompositeOperation = 'lighter';
    for (const p of this.glow) {
      const k = p.age / p.life, a = 1 - k;
      if (p.t === 'spark') {
        x.strokeStyle = rgba(p.c, a); x.lineWidth = p.w; x.lineCap = 'round';
        x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); x.stroke();
      } else if (p.t === 'glint') {
        const s = p.s * Math.sin(k * Math.PI);
        x.fillStyle = rgba(p.c, a); star4(x, p.x, p.y, s); x.fill();
        x.fillStyle = rgba('#ffffff', a * 0.8); star4(x, p.x, p.y, s * 0.45); x.fill();
      } else if (p.t === 'ring') {
        x.strokeStyle = rgba(p.c, a * 0.9); x.lineWidth = p.w * (1 - k * 0.6);
        circle(x, p.x, p.y, p.r); x.stroke();
      }
    }
    x.restore();
  },
  drawTexts(x) {
    x.save();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    for (const t of this.texts) {
      const k = t.age / t.life;
      const pop = t.age < 0.15 ? Ease.outBack(t.age / 0.15) : 1;
      const a = k > 0.65 ? 1 - (k - 0.65) / 0.35 : 1;
      x.globalAlpha = a;
      x.font = `${Math.round(t.size * pop)}px 'Lilita One', Impact, sans-serif`;
      x.lineWidth = Math.max(3, t.size * 0.22); x.strokeStyle = t.outline; x.strokeText(t.str, t.x, t.y);
      x.fillStyle = t.col; x.fillText(t.str, t.x, t.y);
    }
    x.restore();
  },
  drawUI(x) {
    for (const p of this.ui) {
      const k = p.age / p.life, a = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1;
      x.globalAlpha = a;
      x.save(); x.translate(p.x, p.y); x.rotate(p.r);
      if (p.t === 'confetti') { x.scale(1, Math.cos(p.r * 2)); x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
      else {
        x.font = `${p.s}px 'Lilita One', Impact, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.lineWidth = 4; x.strokeStyle = '#0b3d1c'; x.strokeText('$', 0, 0); x.fillStyle = '#3dff7a'; x.fillText('$', 0, 0);
      }
      x.restore();
    }
    x.globalAlpha = 1;
  },
};
