'use strict';
/* ==========================================================================
   Deep Claim — renderer. The world is a 2D side-view slice with real depth:
   everything recedes toward a vanishing point at the camera (one-point
   perspective), so tunnels, buildings and machines read as 3D.
   ========================================================================== */

const DEPTH_K = 0.06;
/* what grows out of the ground on each plot (pal = light, main, shadow) */
const PLOT_THEMES = [
  { kind: 'garden' },
  { kind: 'crystal', pal: ['#ffd9b5', '#ee8643', '#8f3f16'], nug: true, glow: 0.25, spark: '#ffe2c4' },
  { kind: 'crystal', pal: ['#ffffff', '#d3dcec', '#6f7d96'], tall: true, glow: 0.2, spark: '#ffffff' },
  { kind: 'gold', pal: ['#fff6b8', '#ffc72e', '#a86f12'], glow: 0.3, spark: '#fff6c0' },
  { kind: 'crystal', pal: ['#c8ffe2', '#22d67e', '#0b6a3b'], glow: 0.55, spark: '#c8ffe2', fireflies: true },
  { kind: 'crystal', pal: ['#ffc4ce', '#ff2b4f', '#7a0e22'], glow: 0.5, spark: '#ffd0d8', lava: true },
  { kind: 'gem', pal: ['#ffffff', '#c8f8ff', '#5fb8d6'], glow: 0.45, spark: '#ffffff' },
  { kind: 'crystal', pal: ['#ffe2b8', '#ff9a3c', '#7a3fc4'], tall: true, glow: 0.6, spark: '#ffcf8a' },
  { kind: 'float', pal: ['#ecd6ff', '#a05cff', '#2c1052'], glow: 0.7, spark: '#d9b8ff', aura: '#6a2fd0' },
  { kind: 'float', pal: ['#ffffff', '#8dfcff', '#2a8fb8'], glow: 0.75, spark: '#ffffff', stars: true, ring: true },
];

const R = {
  cv: null, x: null, W: 1, H: 1, dpr: 1, scale: 1,
  cam: { x: -3 * TILE, y: -2.3 * TILE },
  shake: 0, sx: 0, sy: 0, flash: { c: '#ffffff', a: 0 },
  light: null, lx: null, lights: [], glowOres: [],
  lastHit: { tx: 0, ty: 0, t: -9 },
  standBounce: 0, gate: null, decor: [], stars: [], clouds: [], birds: [],
  faceCache: new Map(), dayness: 1, vignette: null,

  init() {
    this.cv = document.getElementById('cv');
    this.x = this.cv.getContext('2d');
    this.light = document.createElement('canvas');
    this.lx = this.light.getContext('2d');
    this.resize();
    window.addEventListener('resize', () => this.resize());
    const rng = mulberry32(4242);
    for (let i = 0; i < 140; i++) this.stars.push({ x: rng(), y: rng() * 0.75, s: rng() * 1.6 + 0.4, p: rng() * TAU });
    for (let i = 0; i < 14; i++) this.clouds.push({ x: rng() * 5000 - 2500, y: 40 + rng() * 170, s: 0.6 + rng() * 0.9, v: 4 + rng() * 8, seed: (rng() * 1000) | 0 });
    this.initDecor();
  },
  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.W = window.innerWidth; this.H = window.innerHeight;
    this.cv.width = Math.round(this.W * this.dpr); this.cv.height = Math.round(this.H * this.dpr);
    this.light.width = Math.ceil(this.W / 2); this.light.height = Math.ceil(this.H / 2);
    this.scale = clamp(Math.min(this.H / (TILE * 11.2), this.W / (TILE * 8.5)), 0.45, 2.2);
    const v = document.createElement('canvas'); v.width = 256; v.height = 256;
    const vx = v.getContext('2d'), g = vx.createRadialGradient(128, 128, 60, 128, 128, 182);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)');
    vx.fillStyle = g; vx.fillRect(0, 0, 256, 256);
    this.vignette = v;
  },
  addShake(v) { this.shake = Math.min(1, this.shake + v); },
  addFlash(c, a) { this.flash.c = c; this.flash.a = Math.max(this.flash.a, a); },
  wx2sx(wx) { return (wx - this.cam.x) * this.scale + this.W / 2 + this.sx; },
  wy2sy(wy) { return (wy - this.cam.y) * this.scale + this.H / 2 + this.sy; },
  sx2wx(sx) { return (sx - this.W / 2) / this.scale + this.cam.x; },
  sy2wy(sy) { return (sy - this.H / 2) / this.scale + this.cam.y; },
  isVisible(wx, wy, m = 0) {
    const hw = this.W / 2 / this.scale + m, hh = this.H / 2 / this.scale + m;
    return Math.abs(wx - this.cam.x) < hw && Math.abs(wy - this.cam.y) < hh;
  },
  /* draw friends' claims (online, own plots): same code, shifted into each row and clipped to it */
  forRows(wt, fn) {
    const n = Net.rowCount();
    if (!n) return;
    const span = ROW_SPAN * TILE, x = this.x;
    for (let k = 1; k <= n; k++) {
      const r = Net.rowRemote(k), off = k * span;
      if (!r) continue;
      const vx0 = this.sx2wx(-40), vx1 = this.sx2wx(this.W + 40);
      if (vx1 < off - 4 * TILE || vx0 > off + span) continue;
      const l0 = this.lights.length, g0 = this.glowOres.length;
      this.cam.x -= off;
      try {
        wt();
        x.save(); x.beginPath(); x.rect(0, -1e5, span, 2e5); x.clip();
        const vb = { x0: this.sx2wx(-40), x1: this.sx2wx(this.W + 40), y0: this.sy2wy(-40), y1: this.sy2wy(this.H + 40) };
        Net.withRow(r, () => fn(vb));
        x.restore();
      } finally { this.cam.x += off; wt(); }
      for (let i = l0; i < this.lights.length; i++) this.lights[i] = { ...this.lights[i], x: this.lights[i].x + off };
      for (let i = g0; i < this.glowOres.length; i += 3) this.glowOres[i] += off;
    }
  },
  P(px, py, f) { const k = DEPTH_K * f; return [px + (this.cam.x - px) * k, py + (this.cam.y - py) * k]; },
  atDepth(x, f, fn) {
    const s = 1 - DEPTH_K * f;
    x.save(); x.translate(this.cam.x * (1 - s), this.cam.y * (1 - s)); x.scale(s, s); fn(); x.restore();
  },
  quad(x, a, b, c, d, fill) { x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.lineTo(c[0], c[1]); x.lineTo(d[0], d[1]); x.closePath(); x.fillStyle = fill; x.fill(); },
  /* a box standing in the slice: front face at depth d0, back at d1 */
  box(x, X, Y, w, h, d0, d1, cf, cs, ct) {
    const A = this.P(X, Y, d0), B = this.P(X + w, Y, d0), C = this.P(X + w, Y + h, d0), D = this.P(X, Y + h, d0);
    const A2 = this.P(X, Y, d1), B2 = this.P(X + w, Y, d1), C2 = this.P(X + w, Y + h, d1), D2 = this.P(X, Y + h, d1);
    if (B2[0] > B[0]) this.quad(x, B, B2, C2, C, cs);
    if (A2[0] < A[0]) this.quad(x, A, A2, D2, D, cs);
    if (A2[1] < A[1]) this.quad(x, A, B, B2, A2, ct);
    if (D2[1] > D[1]) this.quad(x, D, C, C2, D2, cs);
    this.quad(x, A, B, C, D, cf);
    return { A, B, C, D };
  },
  text(x, str, cx, cy, size, col, o = {}) {
    x.font = `${o.weight || ''} ${size}px ${o.font || "'Lilita One', Impact, sans-serif"}`;
    x.textAlign = o.align || 'center'; x.textBaseline = 'middle';
    if (o.stroke) { x.lineJoin = 'round'; x.lineWidth = o.sw || size * 0.2; x.strokeStyle = o.stroke; x.strokeText(str, cx, cy); }
    x.fillStyle = col; x.fillText(str, cx, cy);
  },

  /* ---------------- decor layout ---------------- */
  initDecor() {
    const D = this.decor, rng = mulberry32(777);
    const add = (type, x, f, extra = {}) => D.push({ type, x: x * TILE, f, s: extra.s || 1, seed: (rng() * 1e6) | 0, ...extra });
    // trees behind the hub and plots
    for (let x = HUB_LEFT - 2; x < ROW_SPAN * NET_MAX + 4; x += 1.6 + rng() * 2.2) {
      add(rng() < 0.35 ? 'pine' : 'tree', x, 0.88 + rng() * 0.12, { s: 0.85 + rng() * 0.6 });
    }
    // hub foreground-ish details
    for (let x = HUB_LEFT + 1; x < -1; x += 2 + rng() * 3) add(rng() < 0.5 ? 'bush' : 'flowers', x, 0.35 + rng() * 0.4, { s: 0.7 + rng() * 0.5 });
    [-39.2, -31, -21.6, -16.2, -4.6].forEach((x) => add('lamp', x, 0.18));
    add('crate', -22.7, 0.3); add('barrel', -22.1, 0.45); add('crate', -22.6, 0.55, { s: 0.8 });
    add('barrel', -11.6, 0.35); add('crate', -6.6, 0.3, { s: 0.8 });
    add('cart', -40.2, 0.55); add('rock', -26.2, 0.3, { s: 1.2 }); add('rock', -34.6, 0.5);
    add('sign', -5.6, 0.22); add('arch', -2.2, 0.32);
    for (let k = 0; k < NET_MAX; k++) {
      for (let p = 0; p < PLOT_COUNT; p++) {
        add('rock', k * ROW_SPAN + World.x0(p) + 9.3, 0.6, { s: 0.8 });
        if (p % 2 === 0) add('bush', k * ROW_SPAN + World.x0(p) + 8.2, 0.75);
      }
    }
    D.sort((a, b) => b.f - a.f);
  },

  /* ---------------- camera ---------------- */
  updateCamera(dt) {
    const P = Player;
    let tx = P.x + P.vx * 0.18, ty;
    const blend = clamp(P.y / (3 * TILE), 0, 1);
    ty = P.y - lerp(2.3 * TILE, 0.85 * TILE, blend);
    const rate = P.inElev >= 0 ? 14 : P.vy > 600 ? 11 : 6;
    this.cam.x = damp(this.cam.x, tx, 6, dt);
    this.cam.y = damp(this.cam.y, ty, rate, dt);
    const hw = this.W / 2 / this.scale;
    const lo = HUB_LEFT * TILE + hw - 3 * TILE, hi = World.right() * TILE - hw + 3 * TILE;
    if (lo < hi) this.cam.x = clamp(this.cam.x, lo, hi);
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const s2 = this.shake * this.shake * 20;
    this.sx = (Math.random() - 0.5) * 2 * s2; this.sy = (Math.random() - 0.5) * 2 * s2;
    this.flash.a = Math.max(0, this.flash.a - dt * 2.2);
    this.standBounce = Math.max(0, this.standBounce - dt * 3);
    if (this.gate) { this.gate.t += dt; if (this.gate.t > 2) this.gate = null; }
    // birds
    if (Math.random() < dt * 0.08 && this.birds.length < 3) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      this.birds.push({ x: this.cam.x - dir * (hw + 100), y: -rand(6, 9.5) * TILE, v: dir * rand(70, 120), n: randi(2, 5), t: 0 });
    }
    for (let i = this.birds.length - 1; i >= 0; i--) {
      const b = this.birds[i]; b.x += b.v * dt; b.t += dt;
      if (b.t > 40) this.birds.splice(i, 1);
    }
  },

  /* ---------------- frame ---------------- */
  draw(t) {
    const x = this.x, s = this.scale, d = this.dpr;
    this.lights.length = 0; this.glowOres.length = 0; this.mechGlows = [];
    const sun = Math.sin(G.time * TAU);
    this.dayness = clamp(sun * 2.2 + 0.55, 0, 1);
    x.setTransform(d, 0, 0, d, 0, 0);
    const surfY = this.wy2sy(0);
    this.drawSky(x, surfY, t);
    const wt = () => x.setTransform(s * d, 0, 0, s * d, (this.W / 2 - this.cam.x * s + this.sx) * d, (this.H / 2 - this.cam.y * s + this.sy) * d);
    wt();
    const vb = { x0: this.sx2wx(-40), x1: this.sx2wx(this.W + 40), y0: this.sy2wy(-40), y1: this.sy2wy(this.H + 40) };
    const rows = (fn) => { fn(vb); this.forRows(wt, fn); };
    if (vb.y0 < 40) {
      this.drawCliffs(x, vb);
      rows((v) => this.drawGroundTop(x, v));
      this.drawDecor(x, vb, t, 0.6, 1.01);
      this.drawBuildings(x, vb, t);
      rows((v) => this.drawPlotsSurface(x, v, t));
      this.drawDecor(x, vb, t, -1, 0.6);
    }
    rows((v) => this.drawUnderground(x, v, t));
    rows((v) => this.drawShafts(x, v, t));
    rows((v) => this.drawCatwalks(x, v));
    rows((v) => this.drawMachines(x, v, t));
    Net.drawMachinesShared(x, vb, t);
    this.drawNPCs(x, vb, t);
    Net.drawPlayers(x, t);
    if (Player.inElev < 0) this.drawPlayer(x, t);
    this.drawCarried(x, t);
    FX.draw(x);
    x.setTransform(d, 0, 0, d, 0, 0);
    this.drawLighting(x);
    wt();
    this.drawGlows(x, t);
    FX.drawGlow(x);
    this.drawTargets(x, t);
    FX.drawTexts(x);
    Net.drawTags(x);
    this.drawBubbles(x, t);
    x.setTransform(d, 0, 0, d, 0, 0);
    this.drawSpeedLines(x, t);
    x.globalAlpha = Player.y > TILE ? 1 : 0.6;
    x.drawImage(this.vignette, 0, 0, this.W, this.H);
    x.globalAlpha = 1;
    this.drawNav(x, t);
    FX.drawUI(x);
    if (this.flash.a > 0.01) { x.globalAlpha = this.flash.a; x.fillStyle = this.flash.c; x.fillRect(0, 0, this.W, this.H); x.globalAlpha = 1; }
  },

  /* ---------------- sky & parallax ---------------- */
  skyColors() {
    const dn = this.dayness;
    const day = ['#3f97e0', '#a9dcff'], dusk = ['#3b3a7a', '#ff9e6b'], night = ['#060a1c', '#18213f'];
    if (dn > 0.5) { const k = (dn - 0.5) * 2; return [mixHex(dusk[0], day[0], k), mixHex(dusk[1], day[1], k)]; }
    const k = dn * 2; return [mixHex(night[0], dusk[0], k), mixHex(night[1], dusk[1], k)];
  },
  drawSky(x, surfY, t) {
    const W = this.W, H = this.H;
    x.fillStyle = '#0a0706'; x.fillRect(0, 0, W, H);
    if (surfY <= -60) return;
    const [top, bot] = this.skyColors();
    const horizon = this.wy2sy(this.cam.y * DEPTH_K);
    const g = x.createLinearGradient(0, 0, 0, Math.max(10, horizon));
    g.addColorStop(0, top); g.addColorStop(1, bot);
    x.fillStyle = g; x.fillRect(0, 0, W, Math.min(H, horizon + 60));
    const night = 1 - this.dayness;
    if (night > 0.05) {
      for (const st of this.stars) {
        const a = night * (0.55 + 0.45 * Math.sin(t * 2 + st.p));
        const sy = st.y * horizon;
        if (sy > horizon - 20) continue;
        x.fillStyle = `rgba(255,255,255,${a})`; x.fillRect(st.x * W, sy, st.s, st.s);
      }
    }
    // sun / moon
    const isDay = G.time < 0.5, frac = isDay ? G.time / 0.5 : (G.time - 0.5) / 0.5;
    const bx = lerp(W * 0.08, W * 0.92, frac), by = horizon - Math.sin(frac * Math.PI) * Math.min(H * 0.55, horizon * 0.9) + 30;
    if (isDay) {
      const sg = x.createRadialGradient(bx, by, 10, bx, by, 120); sg.addColorStop(0, 'rgba(255,240,190,0.85)'); sg.addColorStop(1, 'rgba(255,220,150,0)');
      x.fillStyle = sg; x.fillRect(bx - 120, by - 120, 240, 240);
      x.fillStyle = '#fff6d8'; circle(x, bx, by, 30); x.fill();
    } else {
      const mg = x.createRadialGradient(bx, by, 6, bx, by, 80); mg.addColorStop(0, 'rgba(200,220,255,0.4)'); mg.addColorStop(1, 'rgba(200,220,255,0)');
      x.fillStyle = mg; x.fillRect(bx - 80, by - 80, 160, 160);
      x.fillStyle = '#e8eefc'; circle(x, bx, by, 22); x.fill();
      x.fillStyle = 'rgba(160,175,205,0.6)'; circle(x, bx - 7, by - 4, 5); x.fill(); circle(x, bx + 6, by + 6, 3.5); x.fill();
    }
    // clouds (very far)
    const cc = mixHex('#ffffff', '#3a4466', night * 0.85);
    for (const c of this.clouds) {
      const cx = ((c.x + t * c.v - this.cam.x * 0.08) % 5200 + 5200) % 5200 - 2600 + W / 2;
      const cy = horizon - 120 - c.y * 1.2;
      if (cx < -300 || cx > W + 300 || cy < -100) continue;
      x.globalAlpha = 0.85;
      x.fillStyle = cc;
      const r = mulberry32(c.seed);
      for (let i = 0; i < 6; i++) { circle(x, cx + (r() - 0.5) * 120 * c.s, cy + (r() - 0.5) * 22 * c.s, (24 + r() * 26) * c.s); x.fill(); }
      x.globalAlpha = 1;
    }
    // mountain layers
    const layers = [
      { f: 0.06, h: 230, c: mixHex('#7b9cc4', '#1a2240', night * 0.8), seed: 1, sharp: true, snow: true },
      { f: 0.14, h: 150, c: mixHex('#5f8f6a', '#122218', night * 0.8), seed: 2 },
      { f: 0.25, h: 90, c: mixHex('#3f7a4c', '#0d1a10', night * 0.8), seed: 3, trees: true },
    ];
    for (const L of layers) {
      x.beginPath(); x.moveTo(0, horizon + 4);
      const off = this.cam.x * L.f;
      const pts = [];
      for (let sx = -10; sx <= W + 10; sx += 10) {
        const u = (sx + off) / 260;
        let n = noise1(u, L.seed * 13) * 0.65 + noise1(u * 3.1, L.seed * 7) * 0.35;
        if (L.sharp) n = 1 - Math.abs(n * 2 - 1) * 0.55;
        const yy = horizon - n * L.h * Math.min(1.3, this.scale + 0.3);
        pts.push([sx, yy]); x.lineTo(sx, yy);
      }
      x.lineTo(W + 10, horizon + 4); x.closePath();
      x.fillStyle = L.c; x.fill();
      if (L.snow) {
        x.fillStyle = rgba('#ffffff', 0.75 - night * 0.45);
        for (let i = 1; i < pts.length - 1; i++) {
          const [px, py] = pts[i];
          if (py < horizon - L.h * 0.78 && py <= pts[i - 1][1] && py <= pts[i + 1][1]) {
            x.beginPath(); x.moveTo(px - 26, py + 22); x.lineTo(px, py); x.lineTo(px + 26, py + 22); x.lineTo(px + 8, py + 16); x.lineTo(px, py + 24); x.lineTo(px - 9, py + 16); x.closePath(); x.fill();
          }
        }
      }
      if (L.trees) {
        x.fillStyle = shade(L.c, -0.25);
        for (let i = 0; i < pts.length; i += 2) {
          const [px, py] = pts[i], hh = 12 + noise1((px + off) * 0.05, 9) * 14;
          x.beginPath(); x.moveTo(px - 6, py + 4); x.lineTo(px, py - hh); x.lineTo(px + 6, py + 4); x.fill();
        }
      }
    }
    // birds
    x.strokeStyle = mixHex('#2a2f3a', '#9aa6c4', night); x.lineWidth = 1.6;
    for (const b of this.birds) {
      for (let i = 0; i < b.n; i++) {
        const bx2 = this.wx2sx(b.x - i * 26 * Math.sign(b.v)), by2 = this.wy2sy(b.y + (i % 2) * 12 + i * 6);
        const fl = Math.sin(b.t * 9 + i) * 5;
        x.beginPath(); x.moveTo(bx2 - 7, by2 - fl); x.quadraticCurveTo(bx2 - 3, by2 - 2, bx2, by2); x.quadraticCurveTo(bx2 + 3, by2 - 2, bx2 + 7, by2 - fl); x.stroke();
      }
    }
  },

  /* ---------------- cliffs at the world edges ---------------- */
  drawCliffs(x, vb) {
    const edges = [{ from: HUB_LEFT - 14, to: HUB_LEFT, inner: HUB_LEFT, seed: 5 }, { from: World.right(), to: World.right() + 14, inner: World.right(), seed: 6 }];
    for (const e of edges) {
      if (e.to * TILE < vb.x0 || e.from * TILE > vb.x1) continue;
      const top = (tx) => -(6 + noise1(tx * 0.35, e.seed) * 5) * TILE;
      const ix = e.inner * TILE;
      const it = top(e.inner);
      const a = this.P(ix, it, 0), b = this.P(ix, it, 1), c = this.P(ix, 0, 1), dd = this.P(ix, 0, 0);
      this.quad(x, a, b, c, dd, '#4a4038');
      x.beginPath(); x.moveTo(e.from * TILE, 0);
      for (let tx = e.from; tx <= e.to; tx += 0.5) x.lineTo(tx * TILE, top(tx));
      x.lineTo(e.to * TILE, 0); x.closePath();
      const g = x.createLinearGradient(0, -11 * TILE, 0, 0); g.addColorStop(0, '#7d6e60'); g.addColorStop(1, '#4b4038');
      x.fillStyle = g; x.fill();
      x.strokeStyle = 'rgba(0,0,0,0.18)'; x.lineWidth = 3;
      for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo(e.from * TILE, -i * 1.6 * TILE); x.lineTo(e.to * TILE, -i * 1.6 * TILE + 20); x.stroke(); }
      x.fillStyle = '#4f8f3a';
      for (let tx = e.from; tx <= e.to; tx += 0.5) { const y = top(tx); x.fillRect(tx * TILE - 2, y - 6, TILE / 2 + 4, 10); }
    }
  },

  /* ---------------- ground top face ---------------- */
  drawGroundTop(x, vb) {
    if (this.cam.y >= 0) return;
    const tx0 = Math.max(HUB_LEFT, Math.floor(vb.x0 / TILE)), tx1 = Math.min(World.right() - 1, Math.floor(vb.x1 / TILE));
    for (let tx = tx0; tx <= tx1; tx++) {
      const X = tx * TILE;
      const a = [X, 0], b = [X + TILE + 0.6, 0], c = this.P(X + TILE + 0.6, 0, 1), d = this.P(X, 0, 1);
      let col = '#5aa34a';
      const p = World.holeAt(tx), sh = World.isShaft(tx);
      if (p >= 0) col = World.isDug(p, tx - World.hole0(p), 0) ? '#140e0b' : p < G.plotsOwned ? '#6a9c3e' : '#5aa34a';
      else if (sh >= 0 && sh < G.plotsOwned) col = '#3a3f47';
      else if (tx >= 0 && tx % PLOT_W === 0) col = '#7a7e86';
      else if (tx >= 0 && World.plotOfX(tx) < G.plotsOwned) col = '#8c8a7e';
      const tint = tx >= 0 && tx % PLOT_W !== 0 && col !== '#140e0b' && col !== '#3a3f47' ? (PLOTS[World.plotOfX(tx)] || {}).tint : null;
      if (tint) col = mixHex(col, tint, 0.32);
      this.quad(x, a, b, c, d, col);
      if (tx < 0 && tx > HUB_LEFT) {
        const pa = this.P(X, 0, 0.35), pb = this.P(X + TILE + 0.6, 0, 0.35), pc = this.P(X + TILE + 0.6, 0, 0.7), pd = this.P(X, 0, 0.7);
        this.quad(x, pa, pb, pc, pd, '#b39a72');
      }
      if (sh >= 0 && sh < G.plotsOwned) {
        x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 1;
        for (let i = 1; i < 4; i++) { const q1 = this.P(X, 0, i / 4), q2 = this.P(X + TILE, 0, i / 4); x.beginPath(); x.moveTo(q1[0], q1[1]); x.lineTo(q2[0], q2[1]); x.stroke(); }
      }
    }
  },

  /* ---------------- decor ---------------- */
  drawDecor(x, vb, t, fMin, fMax) {
    const night = 1 - this.dayness;
    for (const d of this.decor) {
      if (d.f <= fMin || d.f > fMax) continue;
      if (d.x < vb.x0 - 300 || d.x > vb.x1 + 300) continue;
      const [px, py] = this.P(d.x, 0, d.f);
      const sc = (1 - DEPTH_K * d.f) * d.s;
      x.save(); x.translate(px, py); x.scale(sc, sc);
      const r = mulberry32(d.seed);
      switch (d.type) {
        case 'tree': {
          const sway = Math.sin(t * 1.2 + d.seed) * 2;
          x.fillStyle = '#5b3a22'; x.fillRect(-6, -70, 12, 70);
          const greens = ['#2f7d3b', '#3c9147', '#4aa652'];
          for (let i = 0; i < 6; i++) { x.fillStyle = mixHex(greens[i % 3], '#0b1a10', night * 0.6); circle(x, (r() - 0.5) * 60 + sway, -95 - r() * 50, 28 + r() * 16); x.fill(); }
          break;
        }
        case 'pine': {
          x.fillStyle = '#4a2f1c'; x.fillRect(-5, -40, 10, 40);
          for (let i = 0; i < 4; i++) { x.fillStyle = mixHex(i % 2 ? '#2b6b3a' : '#235c31', '#08140c', night * 0.6); x.beginPath(); x.moveTo(-44 + i * 8, -30 - i * 34); x.lineTo(0, -95 - i * 34); x.lineTo(44 - i * 8, -30 - i * 34); x.fill(); }
          break;
        }
        case 'bush':
          for (let i = 0; i < 4; i++) { x.fillStyle = mixHex(i % 2 ? '#3f9a48' : '#348a3e', '#0b1a10', night * 0.6); circle(x, (i - 1.5) * 14, -14 - r() * 8, 14 + r() * 6); x.fill(); }
          break;
        case 'flowers':
          for (let i = 0; i < 7; i++) {
            const fx = (r() - 0.5) * 70, fh = 8 + r() * 12;
            x.strokeStyle = '#3c8a3c'; x.lineWidth = 2; x.beginPath(); x.moveTo(fx, 0); x.lineTo(fx, -fh); x.stroke();
            x.fillStyle = pick(['#ff6b9a', '#ffd23f', '#ffffff', '#b06bff', '#ff8a3d']); circle(x, fx, -fh, 4); x.fill();
          }
          break;
        case 'rock':
          poly(x, blobPts(0, -12, 20, r, 7, 0.4).map(([a, b]) => [a, Math.min(0, b)])); x.fillStyle = '#7f8086'; x.fill();
          x.fillStyle = 'rgba(255,255,255,0.15)'; circle(x, -6, -18, 6); x.fill();
          break;
        case 'lamp': {
          x.fillStyle = '#2b2f36'; x.fillRect(-3, -150, 6, 150); x.fillRect(-10, -6, 20, 6);
          x.fillRect(-2, -152, 26, 4);
          rrect(x, 16, -150, 16, 20, 4); x.fillStyle = '#3a3f47'; x.fill();
          const on = night > 0.3;
          rrect(x, 18, -144, 12, 12, 3); x.fillStyle = on ? '#ffe8a3' : '#c9cfd6'; x.fill();
          if (on) this.lights.push({ x: px + 24 * sc, y: py - 138 * sc, r: 3.2 * TILE, i: 0.85 * night, lamp: [px + 24 * sc, py - 138 * sc] });
          break;
        }
        case 'crate':
          x.fillStyle = '#9a6a3a'; x.fillRect(-22, -44, 44, 44); x.strokeStyle = '#5c3a1c'; x.lineWidth = 3; x.strokeRect(-22, -44, 44, 44);
          x.beginPath(); x.moveTo(-22, -44); x.lineTo(22, 0); x.moveTo(22, -44); x.lineTo(-22, 0); x.stroke();
          break;
        case 'barrel':
          rrect(x, -18, -46, 36, 46, 10); x.fillStyle = '#7a4a26'; x.fill();
          x.fillStyle = '#3a3f47'; x.fillRect(-18, -38, 36, 4); x.fillRect(-18, -12, 36, 4);
          break;
        case 'cart': {
          x.fillStyle = '#4a3a2a'; x.fillRect(-70, -4, 140, 4);
          rrect(x, -34, -46, 68, 34, 4); x.fillStyle = '#5d6168'; x.fill();
          ['#ffcc33', '#d9773a', '#c9a48a', '#3274ff'].forEach((c, i) => { x.fillStyle = c; circle(x, -18 + i * 12, -48 - (i % 2) * 4, 9); x.fill(); });
          x.fillStyle = '#2b2f36'; circle(x, -20, -8, 7); x.fill(); circle(x, 20, -8, 7); x.fill();
          break;
        }
        case 'sign': {
          x.fillStyle = '#6b4423'; x.fillRect(-4, -120, 8, 120);
          poly(x, [[-70, -112], [40, -112], [56, -98], [40, -84], [-70, -84]]); x.fillStyle = '#c8a06a'; x.fill(); x.strokeStyle = '#6b4423'; x.lineWidth = 2; x.stroke();
          poly(x, [[70, -76], [-40, -76], [-56, -62], [-40, -48], [70, -48]]); x.fill(); x.stroke();
          this.text(x, 'PLOTS', -10, -98, 15, '#3a2412');
          this.text(x, 'SHOPS', 12, -62, 15, '#3a2412');
          break;
        }
        case 'arch': {
          x.fillStyle = '#6b4423'; x.fillRect(-92, -190, 12, 190); x.fillRect(80, -190, 12, 190);
          rrect(x, -120, -232, 240, 52, 8); x.fillStyle = '#2b2f36'; x.fill(); x.strokeStyle = '#ffb43a'; x.lineWidth = 3; x.stroke();
          this.text(x, 'DEEP CLAIM', 0, -214, 24, '#ffb43a');
          this.text(x, 'MINING CO.  EST. 2026', 0, -192, 11, '#e8e2d4', { font: 'Nunito, sans-serif', weight: 800 });
          break;
        }
      }
      x.restore();
    }
  },

  /* ---------------- hub buildings ---------------- */
  drawBuildings(x, vb, t) {
    const vis = (B) => (B.x + B.w + 2) * TILE > vb.x0 && (B.x - 2) * TILE < vb.x1;
    if (vis(BUILDINGS.armory)) this.drawArmory(x, t);
    if (vis(BUILDINGS.upgrades)) this.drawUpgradeStation(x, t);
    if (vis(BUILDINGS.workshop)) this.drawWorkshop(x, t);
    if (vis(BUILDINGS.shop)) this.drawShop(x, t);
    if (vis(BUILDINGS.sell)) this.drawSellStand(x, t);
  },
  windowGlow(x, X, Y, w, h) {
    const night = 1 - this.dayness;
    const g = x.createLinearGradient(X, Y, X, Y + h);
    g.addColorStop(0, mixHex('#9ec9e8', '#ffcf6b', night)); g.addColorStop(1, mixHex('#5f8fb5', '#ff9a3c', night));
    x.fillStyle = g; x.fillRect(X, Y, w, h);
    if (night > 0.3) this.lights.push({ x: X + w / 2, y: Y + h / 2, r: 2.2 * TILE, i: 0.6 * night });
  },
  drawSellStand(x, t) {
    const B = BUILDINGS.sell, X0 = B.x * TILE, W = B.w * TILE, bo = this.standBounce;
    this.box(x, X0 + 14, -176, W - 28, 176, 0.82, 1, '#7a4d2b', '#5c3a20', '#8f5c35');
    this.atDepth(x, 0.82, () => {
      x.fillStyle = '#5c3a20';
      for (let i = 0; i < 3; i++) x.fillRect(X0 + 22, -150 + i * 48, W - 44, 6);
      const cols = ['#ffcc33', '#d9773a', '#1fd67a', '#ff2b4f', '#3274ff', '#d8dde6', '#c4f7ff'];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) {
        x.fillStyle = cols[(i * 3 + j) % cols.length]; circle(x, X0 + 40 + j * 34, -158 + i * 48 - (j % 2) * 3, 6); x.fill();
      }
    });
    const mer = NPCs.byId('merchant');
    if (mer && !mer.gone) this.atDepth(x, 0.5, () => {
      x.save(); x.translate(mer.x, -40 + (mer.ko ? Ease.inQuad(clamp(mer.ko / 0.5, 0, 1)) * 60 : 0)); // knocked out: drops behind the counter
      const hurt = mer.ko || mer.hurtT > 0;
      this.npcPose(x, { ...mer, ko: 0 }, t, () => drawMiner(x, { facing: mer.facing, pal: mer.pal, walk: 0, moving: 0, armAng: hurt ? -2.4 + Math.sin(t * 18) * 0.4 : 1.3 - bo * 1.4, backAng: hurt ? -2.2 : undefined, t, blink: mer.ko ? true : Math.sin(t * 1.3 + 2) > 0.98 }));
      x.restore();
      if (mer.ko && mer.ko < 2.2) { x.fillStyle = '#ffd23f'; for (let i = 0; i < 3; i++) { const a = t * 5 + (i * TAU) / 3; star(x, mer.x + Math.cos(a) * 16, -56 + Math.sin(a) * 5, 5, 2.2); } }
    });
    // posts
    this.atDepth(x, 0.92, () => { x.fillStyle = '#5c3a20'; x.fillRect(X0 + 4, -214, 8, 214); x.fillRect(X0 + W - 12, -214, 8, 214); });
    // counter
    this.box(x, X0 + 8, -76, W - 16, 76, 0.06, 0.48, '#a36b3a', '#7a4d2b', '#c48a52');
    this.atDepth(x, 0.06, () => {
      x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 2;
      for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(X0 + 8, -76 + i * 19); x.lineTo(X0 + W - 8, -76 + i * 19); x.stroke(); }
      rrect(x, X0 + W / 2 - 30, -64, 60, 46, 8); x.fillStyle = '#1f6b3a'; x.fill(); x.strokeStyle = '#ffd23f'; x.lineWidth = 3; x.stroke();
      this.text(x, '$', X0 + W / 2, -40, 34, '#3dff7a', { stroke: '#0b2a14', sw: 5 });
    });
    this.atDepth(x, 0.26, () => {
      // scale
      const sx = X0 + 46, sy = -78, tilt = Math.sin(t * 2) * 0.05 + bo * 0.35;
      x.fillStyle = '#c9a227'; x.fillRect(sx - 2, sy - 40, 4, 40); x.fillRect(sx - 12, sy - 3, 24, 3);
      x.save(); x.translate(sx, sy - 40); x.rotate(tilt);
      x.strokeStyle = '#c9a227'; x.lineWidth = 3; x.beginPath(); x.moveTo(-26, 0); x.lineTo(26, 0); x.stroke();
      [[-24, 1], [24, -1]].forEach(([px2]) => { x.beginPath(); x.moveTo(px2, 0); x.lineTo(px2, 16); x.stroke(); x.fillStyle = '#e0b92e'; x.beginPath(); x.ellipse(px2, 17, 11, 4, 0, 0, TAU); x.fill(); });
      x.restore();
      // register
      const rx = X0 + W - 74;
      rrect(x, rx, sy - 32, 44, 32, 4); x.fillStyle = '#3a3f47'; x.fill();
      rrect(x, rx + 6, sy - 46 - bo * 8, 32, 16, 3); x.fillStyle = '#2b2f36'; x.fill();
      x.fillStyle = '#3dff7a'; x.fillRect(rx + 10, sy - 42 - bo * 8, 24, 8);
      // gem pile
      for (let i = 0; i < 8; i++) { x.fillStyle = ['#ffcc33', '#1fd67a', '#ff2b4f', '#3274ff'][i % 4]; circle(x, X0 + W / 2 - 18 + (i % 4) * 12, sy - 6 - Math.floor(i / 4) * 9 - bo * 6 * ((i % 3) + 1) / 3, 6); x.fill(); }
    });
    // front posts + awning
    x.fillStyle = '#6e4526'; x.fillRect(X0 + 2, -210, 9, 134); x.fillRect(X0 + W - 11, -210, 9, 134);
    const a1 = [X0 - 14, -206], a2 = [X0 + W + 14, -206], b2 = this.P(X0 + W + 14, -230, 1), b1 = this.P(X0 - 14, -230, 1);
    const n = 8;
    for (let i = 0; i < n; i++) {
      const f0 = i / n, f1 = (i + 1) / n;
      const q = [[lerp(a1[0], a2[0], f0), -206], [lerp(a1[0], a2[0], f1), -206], [lerp(b1[0], b2[0], f1), lerp(b1[1], b2[1], f1)], [lerp(b1[0], b2[0], f0), lerp(b1[1], b2[1], f0)]];
      this.quad(x, q[0], q[1], q[2], q[3], i % 2 ? '#f4f1e8' : '#2fa35a');
    }
    for (let i = 0; i < n; i++) {
      x.fillStyle = i % 2 ? '#f4f1e8' : '#2fa35a';
      const cx = lerp(a1[0], a2[0], (i + 0.5) / n), rw = (a2[0] - a1[0]) / n / 2;
      x.beginPath(); x.moveTo(cx - rw, -206); x.arc(cx, -206, rw, Math.PI, 0, true); x.fill();
    }
    // sign
    const sgx = X0 + W / 2, sgy = -258 - bo * 6;
    rrect(x, sgx - 78, sgy - 22, 156, 44, 8); x.fillStyle = '#17331f'; x.fill(); x.strokeStyle = '#ffd23f'; x.lineWidth = 3; x.stroke();
    this.text(x, 'SELL', sgx + 14, sgy + 1, 30, '#3dff7a', { stroke: '#0b2a14', sw: 5 });
    circle(x, sgx - 44, sgy, 13); x.fillStyle = '#ffd23f'; x.fill(); x.strokeStyle = '#b8860b'; x.lineWidth = 2; x.stroke();
    this.text(x, '$', sgx - 44, sgy + 1, 16, '#8a5a00');
    x.fillStyle = '#6e4526'; x.fillRect(sgx - 50, sgy + 22, 5, 14); x.fillRect(sgx + 45, sgy + 22, 5, 14);
  },
  /* the Weapon Shop: a little stone keep with battlements, torches, a shield sign and a weapon rack */
  drawArmory(x, t) {
    const B = BUILDINGS.armory, X0 = B.x * TILE + 8, W = B.w * TILE - 16, H = 250, mid = X0 + W / 2;
    const night = 1 - this.dayness;
    for (let i = 0; i < 5; i++) this.box(x, X0 + 2 + i * ((W - 30) / 4), -H - 24, 26, 24, 0.1, 0.55, '#757a85', '#50545d', '#8a8f99');
    this.box(x, X0, -H, W, H, 0.1, 1, '#6b6f78', '#4a4e57', '#7d828c');
    this.atDepth(x, 0.1, () => {
      x.strokeStyle = 'rgba(0,0,0,0.22)'; x.lineWidth = 2;
      for (let y = -H + 22, r = 0; y < 0; y += 24, r++) {
        x.beginPath(); x.moveTo(X0, y); x.lineTo(X0 + W, y); x.stroke();
        for (let bx = X0 + (r % 2 ? 22 : 0) + 22; bx < X0 + W; bx += 44) { x.beginPath(); x.moveTo(bx, y); x.lineTo(bx, y + 24); x.stroke(); }
      }
      // name board
      rrect(x, X0 + 16, -H + 14, W - 32, 30, 6); x.fillStyle = '#2b1416'; x.fill(); x.strokeStyle = '#d9b44a'; x.lineWidth = 2; x.stroke();
      this.text(x, 'WEAPON SHOP', mid, -H + 30, 18, '#ff6b5d');
      // display window: knife, axe, katana
      const wx = X0 + 18, wy = -160, ww = 124, wh = 86;
      this.windowGlow(x, wx, wy, ww, wh);
      [[0, -1.0], [5, -1.25], [7, -1.05]].forEach(([wi, a], i) => { x.save(); x.translate(wx + 22 + i * 40, wy + 70); x.rotate(a); x.scale(0.55, 0.55); drawWeapon(x, wi, t, false); x.restore(); });
      x.strokeStyle = '#2b2f36'; x.lineWidth = 6; x.strokeRect(wx, wy, ww, wh);
      x.lineWidth = 2; for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(wx + (ww / 4) * i, wy); x.lineTo(wx + (ww / 4) * i, wy + wh); x.stroke(); }
      // arched door with iron studs
      const dx = X0 + W - 94, dw = 62;
      x.beginPath(); x.moveTo(dx, 0); x.lineTo(dx, -118); x.arc(dx + dw / 2, -118, dw / 2, Math.PI, 0); x.lineTo(dx + dw, 0); x.closePath();
      x.fillStyle = '#5a3424'; x.fill(); x.strokeStyle = '#2b2f36'; x.lineWidth = 5; x.stroke();
      x.strokeStyle = '#3a2016'; x.lineWidth = 2; for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(dx + (dw / 4) * i, -140); x.lineTo(dx + (dw / 4) * i, 0); x.stroke(); }
      x.fillStyle = '#2b2f36'; x.fillRect(dx + 2, -100, dw - 4, 6); x.fillRect(dx + 2, -40, dw - 4, 6);
      x.fillStyle = '#9aa3ad'; for (let i = 0; i < 5; i++) { circle(x, dx + 8 + i * 11.5, -97, 1.8); x.fill(); circle(x, dx + 8 + i * 11.5, -37, 1.8); x.fill(); }
      circle(x, dx + dw - 12, -66, 3.5); x.fillStyle = '#d9b44a'; x.fill();
      // shield sign with crossed swords over the door
      const sx = dx + dw / 2, sy = -186;
      x.save(); x.translate(sx, sy); x.rotate(-0.78); x.scale(0.62, 0.62); x.translate(-30, 0); drawWeapon(x, 3, t, false); x.restore();
      x.save(); x.translate(sx, sy); x.rotate(-2.36); x.scale(0.62, 0.62); x.translate(-30, 0); x.scale(1, -1); drawWeapon(x, 3, t, false); x.restore();
      x.beginPath(); x.moveTo(sx - 16, sy - 18); x.lineTo(sx + 16, sy - 18); x.lineTo(sx + 16, sy + 2); x.quadraticCurveTo(sx + 14, sy + 16, sx, sy + 22); x.quadraticCurveTo(sx - 14, sy + 16, sx - 16, sy + 2); x.closePath();
      x.fillStyle = '#b8322a'; x.fill(); x.strokeStyle = '#d9b44a'; x.lineWidth = 3; x.stroke();
      x.fillStyle = '#d9b44a'; x.fillRect(sx - 1.5, sy - 14, 3, 30); x.fillRect(sx - 12, sy - 3, 24, 3);
      // torches beside the door
      [dx - 14, dx + dw + 14].forEach((tx, i) => {
        x.fillStyle = '#2b2f36'; x.fillRect(tx - 3, -104, 6, 22); x.fillRect(tx - 6, -106, 12, 4);
        const fl = 1 + Math.sin(t * 13 + i * 2) * 0.12 + Math.sin(t * 29 + i) * 0.08;
        x.fillStyle = '#ff7a1a'; x.beginPath(); x.ellipse(tx, -114, 6 * fl, 10 * fl, 0, 0, TAU); x.fill();
        x.fillStyle = '#ffd23f'; x.beginPath(); x.ellipse(tx, -112, 3.2 * fl, 6 * fl, 0, 0, TAU); x.fill();
        this.lights.push({ x: tx, y: -114, r: 2.4 * TILE, i: 0.35 + 0.55 * night });
      });
    });
    // weapon rack beside the shop
    const rx = (B.x + B.w + 0.9) * TILE;
    this.atDepth(x, 0.18, () => {
      x.fillStyle = '#5a3b2e'; x.fillRect(rx - 34, -78, 6, 78); x.fillRect(rx + 30, -78, 6, 78); x.fillRect(rx - 36, -70, 74, 6); x.fillRect(rx - 36, -26, 74, 5);
      [[4, -1.45, -22], [9, -1.5, -2], [3, -1.52, 18], [8, -1.5, 30]].forEach(([wi, a, ox]) => { x.save(); x.translate(rx + ox, -6); x.rotate(a); x.scale(0.62, 0.62); drawWeapon(x, wi, t, false); x.restore(); });
    });
  },
  drawShop(x, t) {
    const B = BUILDINGS.shop, X0 = B.x * TILE + 8, W = B.w * TILE - 16, H = 214, ridge = -H - 86;
    const eL = X0 - 16, eR = X0 + W + 16, mid = X0 + W / 2;
    const fl = this.P(eL, -H, 0.1), fr = this.P(eR, -H, 0.1), fm = this.P(mid, ridge, 0.1);
    const bl = this.P(eL, -H, 1), br = this.P(eR, -H, 1), bm = this.P(mid, ridge, 1);
    this.quad(x, fl, fm, bm, bl, '#8f2f2a'); this.quad(x, fm, fr, br, bm, '#a83a33');
    // chimney
    this.box(x, X0 + W - 70, ridge + 10, 26, 70, 0.45, 0.7, '#7a4a3a', '#5a3428', '#8a5a48');
    if (Math.random() < 0.06) { const c = this.P(X0 + W - 57, ridge + 6, 0.57); FX.smoke(c[0], c[1], 1, '#c9ccd2', 1); }
    this.box(x, X0, -H, W, H, 0.1, 1, '#9b5a3c', '#6e3f29', '#b06a48');
    this.atDepth(x, 0.1, () => {
      x.strokeStyle = 'rgba(0,0,0,0.18)'; x.lineWidth = 2;
      for (let y = -H + 14; y < 0; y += 16) { x.beginPath(); x.moveTo(X0, y); x.lineTo(X0 + W, y); x.stroke(); }
      x.beginPath(); x.moveTo(eL, -H); x.lineTo(mid, ridge); x.lineTo(eR, -H); x.closePath(); x.fillStyle = '#7d4630'; x.fill();
      x.strokeStyle = '#5a2a1f'; x.lineWidth = 6; x.stroke();
      circle(x, mid, -H - 34, 18); x.fillStyle = '#2b2f36'; x.fill(); x.strokeStyle = '#d9b44a'; x.lineWidth = 3; x.stroke();
      // crossed tools emblem
      x.save(); x.translate(mid, -H - 34); x.rotate(-0.8); x.scale(0.45, 0.45); x.translate(-20, 0); drawTool(x, 5, 0, false); x.restore();
      x.save(); x.translate(mid, -H - 34); x.rotate(-2.35); x.scale(0.45, 0.45); x.translate(-24, 0); drawTool(x, 2, 0, false); x.restore();
      // name board
      rrect(x, X0 + 18, -H + 14, W - 36, 30, 6); x.fillStyle = '#2b2f36'; x.fill(); x.strokeStyle = '#d9b44a'; x.lineWidth = 2; x.stroke();
      this.text(x, 'EQUIPMENT SHOP', mid, -H + 30, 18, '#ffb43a');
      // display window
      const wx = X0 + 20, wy = -150, ww = 132, wh = 84;
      this.windowGlow(x, wx, wy, ww, wh);
      [1, 4, 9].forEach((ti, i) => { x.save(); x.translate(wx + 26 + i * 40, wy + 60); x.rotate(-1.2); x.scale(0.62, 0.62); drawTool(x, ti, t, false); x.restore(); });
      x.strokeStyle = '#4a2a1a'; x.lineWidth = 6; x.strokeRect(wx, wy, ww, wh);
      x.lineWidth = 3; x.beginPath(); x.moveTo(wx + ww / 2, wy); x.lineTo(wx + ww / 2, wy + wh); x.stroke();
      // door
      const dx = X0 + W - 96;
      rrect(x, dx, -124, 60, 124, 4); x.fillStyle = '#5a3424'; x.fill(); x.strokeStyle = '#3a2016'; x.lineWidth = 4; x.stroke();
      this.windowGlow(x, dx + 12, -110, 36, 30);
      circle(x, dx + 48, -60, 3.5); x.fillStyle = '#d9b44a'; x.fill();
      // hanging sign
      x.fillStyle = '#2b2f36'; x.fillRect(X0 + W - 6, -184, 52, 5);
      x.save(); x.translate(X0 + W + 34, -180); x.rotate(Math.sin(t * 1.5) * 0.06);
      x.strokeStyle = '#2b2f36'; x.lineWidth = 2; x.beginPath(); x.moveTo(-20, 0); x.lineTo(-20, 12); x.moveTo(20, 0); x.lineTo(20, 12); x.stroke();
      rrect(x, -34, 12, 68, 44, 6); x.fillStyle = '#c8a06a'; x.fill(); x.strokeStyle = '#6b4423'; x.lineWidth = 2.5; x.stroke();
      x.save(); x.translate(0, 34); x.rotate(-0.8); x.scale(0.5, 0.5); x.translate(-22, 0); drawTool(x, 6, 0, false); x.restore();
      x.restore();
    });
    // anvil
    const ax = (B.x + B.w + 1.5) * TILE;
    this.atDepth(x, 0.15, () => {
      x.fillStyle = '#6b4423'; rrect(x, ax - 18, -34, 36, 34, 4); x.fill();
      x.fillStyle = '#3a3f47'; poly(x, [[ax - 26, -52], [ax + 30, -52], [ax + 18, -44], [ax + 12, -34], [ax - 12, -34], [ax - 18, -44]]); x.fill();
      x.fillStyle = '#5d6370'; x.fillRect(ax - 26, -52, 56, 4);
    });
  },
  drawWorkshop(x, t) {
    const B = BUILDINGS.workshop, X0 = B.x * TILE + 6, W = B.w * TILE - 12, H = 250;
    // crane
    const mx = X0 + W - 34;
    this.atDepth(x, 0.5, () => {
      x.strokeStyle = '#e0a020'; x.lineWidth = 6; x.beginPath(); x.moveTo(mx, -H); x.lineTo(mx, -H - 96); x.lineTo(mx + 120, -H - 92); x.stroke();
      x.lineWidth = 2; for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(mx + i * 20, -H - 94); x.lineTo(mx + i * 20 + 10, -H - 84); x.stroke(); }
      const sw = Math.sin(t * 0.9) * 10;
      x.strokeStyle = '#2b2f36'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(mx + 110, -H - 92); x.lineTo(mx + 110 + sw, -H - 10); x.stroke();
      x.strokeStyle = '#555'; x.lineWidth = 3; x.beginPath(); x.arc(mx + 110 + sw, -H - 4, 6, 0, Math.PI); x.stroke();
    });
    this.box(x, X0, -H, W, H, 0.1, 1, '#5d6b7d', '#434e5c', '#77869a');
    const next = Math.min(G.machines.length, MACHINE_MODELS.length - 1);
    const dX = X0 + 22, dW = 220, dH = 176;
    this.atDepth(x, 0.1, () => {
      x.strokeStyle = 'rgba(0,0,0,0.2)'; x.lineWidth = 2;
      for (let xx = X0 + 8; xx < X0 + W; xx += 10) { x.beginPath(); x.moveTo(xx, -H); x.lineTo(xx, 0); x.stroke(); }
      x.fillStyle = '#0d1116'; x.fillRect(dX, -dH, dW, dH);
    });
    // display machine inside the garage
    x.save();
    const c1 = this.P(dX, -dH, 0.1), c2 = this.P(dX + dW, 0, 0.1);
    x.beginPath(); x.rect(c1[0], c1[1], c2[0] - c1[0], c2[1] - c1[1]); x.clip();
    this.atDepth(x, 0.6, () => {
      const g = x.createLinearGradient(0, -dH, 0, 0); g.addColorStop(0, '#1b2230'); g.addColorStop(1, '#2a3344');
      x.fillStyle = g; x.fillRect(dX - 40, -dH - 20, dW + 80, dH + 20);
      x.save(); x.translate(dX + dW / 2, -6); drawMachine(x, next, { t, lights: 0.6 + 0.4 * Math.sin(t * 2), ext: 0, scale: 0.95, bx: 6, by: -4 }); x.restore();
      x.fillStyle = 'rgba(255,220,120,0.08)'; x.beginPath(); x.moveTo(dX + dW / 2 - 20, -dH); x.lineTo(dX + dW / 2 + 20, -dH); x.lineTo(dX + dW / 2 + 110, 0); x.lineTo(dX + dW / 2 - 110, 0); x.fill();
    });
    x.restore();
    this.atDepth(x, 0.1, () => {
      // shutter (partly open)
      const sh = 54;
      x.fillStyle = '#8a96a6'; x.fillRect(dX, -dH, dW, sh);
      x.strokeStyle = 'rgba(0,0,0,0.3)'; x.lineWidth = 2; for (let y = -dH + 8; y < -dH + sh; y += 8) { x.beginPath(); x.moveTo(dX, y); x.lineTo(dX + dW, y); x.stroke(); }
      // hazard frame
      x.save(); x.beginPath(); x.rect(dX - 10, -dH - 10, dW + 20, dH + 10); x.rect(dX, -dH, dW, dH); x.clip('evenodd');
      x.fillStyle = '#1b1d22'; x.fillRect(dX - 10, -dH - 10, dW + 20, dH + 10);
      x.fillStyle = '#ffcc00'; for (let i = -20; i < 40; i++) { poly(x, [[dX - 10 + i * 16, -dH - 10], [dX - 2 + i * 16, -dH - 10], [dX - 2 + i * 16 + 200, 190], [dX - 10 + i * 16 + 200, 190]]); x.fill(); }
      x.restore();
      // side window
      this.windowGlow(x, X0 + W - 112, -196, 80, 56);
      x.strokeStyle = '#2b3440'; x.lineWidth = 5; x.strokeRect(X0 + W - 112, -196, 80, 56);
      // roof sign
      rrect(x, X0 + 16, -H - 50, W - 140, 42, 6); x.fillStyle = '#1b1f26'; x.fill(); x.strokeStyle = '#ffb43a'; x.lineWidth = 3; x.stroke();
      this.text(x, 'AUTO-MINER WORKSHOP', X0 + 16 + (W - 140) / 2 + 14, -H - 29, 17, '#ffb43a');
      x.save(); x.translate(X0 + 38, -H - 29); x.rotate(t * 0.8);
      x.fillStyle = '#ffb43a'; for (let i = 0; i < 8; i++) { x.rotate(TAU / 8); x.fillRect(-3, -14, 6, 6); } circle(x, 0, 0, 10); x.fill(); x.fillStyle = '#1b1f26'; circle(x, 0, 0, 4); x.fill();
      x.restore();
      x.fillStyle = '#3a4350'; x.fillRect(X0 + 40, -H - 8, 6, 8); x.fillRect(X0 + W - 150, -H - 8, 6, 8);
    });
  },
  drawUpgradeStation(x, t) {
    const B = BUILDINGS.upgrades, X0 = B.x * TILE + 8, W = B.w * TILE - 16, H = 196, mid = X0 + W / 2;
    // dome (stacked slices)
    for (const f of [1, 0.8, 0.6, 0.4, 0.2, 0.1]) {
      this.atDepth(x, f, () => {
        x.fillStyle = mixHex('#7ad8e0', '#2b6d78', f * 0.8);
        x.beginPath(); x.ellipse(mid, -H, W / 2 - 14, 74, 0, Math.PI, 0); x.fill();
      });
    }
    this.atDepth(x, 0.1, () => {
      x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 3;
      x.beginPath(); x.ellipse(mid, -H, W / 2 - 30, 58, 0, Math.PI * 1.15, Math.PI * 1.45); x.stroke();
    });
    // dish
    this.atDepth(x, 0.5, () => {
      x.fillStyle = '#9aa3ad'; x.fillRect(mid - 3, -H - 104, 6, 34);
      x.save(); x.translate(mid, -H - 108); x.scale(Math.cos(t * 0.5), 1);
      x.fillStyle = '#dfe6ee'; x.beginPath(); x.ellipse(0, 0, 30, 12, -0.2, 0, TAU); x.fill(); x.strokeStyle = '#7d8792'; x.lineWidth = 2; x.stroke();
      x.restore();
      x.fillStyle = Math.sin(t * 4) > 0 ? '#ff3b3b' : '#6b1a1a'; circle(x, mid, -H - 122, 4); x.fill();
    });
    this.box(x, X0, -H, W, H, 0.1, 1, '#e8eef3', '#b9c4cf', '#ffffff');
    this.atDepth(x, 0.1, () => {
      x.fillStyle = '#2bb5c2'; x.fillRect(X0, -H + 26, W, 8); x.fillRect(X0, -26, W, 6);
      // door
      rrect(x, mid - 34, -116, 68, 116, 6); x.fillStyle = '#2b3440'; x.fill();
      this.windowGlow(x, mid - 26, -108, 52, 70);
      x.strokeStyle = '#1b2230'; x.lineWidth = 3; x.beginPath(); x.moveTo(mid, -108); x.lineTo(mid, 0); x.stroke();
      // tubes
      [X0 + 26, X0 + W - 52].forEach((tx2, i) => {
        rrect(x, tx2, -150, 26, 110, 12); x.fillStyle = 'rgba(30,40,55,0.9)'; x.fill();
        const lvl = 0.55 + 0.1 * Math.sin(t * 1.3 + i);
        rrect(x, tx2 + 4, -146 + 102 * (1 - lvl), 18, 102 * lvl, 9); x.fillStyle = i ? '#b26bff' : '#62f0ff'; x.fill();
        x.fillStyle = 'rgba(255,255,255,0.6)';
        for (let k = 0; k < 3; k++) { const by = -50 - ((t * 30 + k * 30 + i * 13) % (102 * lvl)); circle(x, tx2 + 10 + (k % 2) * 6, by, 2); x.fill(); }
        x.strokeStyle = '#9aa3ad'; x.lineWidth = 3; rrect(x, tx2, -150, 26, 110, 12); x.stroke();
      });
      // neon sign
      rrect(x, mid - 84, -H + 40, 168, 34, 8); x.fillStyle = '#121821'; x.fill();
      this.text(x, 'UPGRADES', mid + 8, -H + 58, 20, '#62f0ff', { stroke: '#0d3a40', sw: 3 });
      x.fillStyle = '#62f0ff'; poly(x, [[mid - 70, -H + 64], [mid - 60, -H + 48], [mid - 50, -H + 64]]); x.fill();
    });
  },

  /* ---------------- plots on the surface ---------------- */
  drawPlotsSurface(x, vb, t) {
    for (let p = 0; p < PLOT_COUNT; p++) {
      const X0 = World.x0(p) * TILE;
      if (X0 + PLOT_W * TILE + 200 < vb.x0 || X0 - 300 > vb.x1) continue;
      this.drawPlotTheme(x, p, t, p < G.plotsOwned);
      if (p < G.plotsOwned) this.drawOwnedPlot(x, p, t);
      else this.drawLockedPlot(x, p, t);
    }
  },

  /* ---------------- per-plot surface themes ---------------- */
  drawPlotTheme(x, p, t, owned) {
    const TH = PLOT_THEMES[p], X0 = World.x0(p) * TILE, night = 1 - this.dayness, grow = 1 + p * 0.06;
    // glowing cracks in the ground (deck + wall only, so they never sit on a dug hole)
    if (TH.lava) {
      const pulse = 0.6 + 0.4 * Math.sin(t * 2.2);
      x.save(); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round'; x.lineJoin = 'round';
      const cracks = [[X0 + 20, 0.12], [X0 + 470, 0.08], [X0 + 540, 0.3], [X0 + 600, 0.1]];
      cracks.forEach(([cx, f0], i) => {
        const rr = mulberry32(p * 31 + i), pts = [];
        for (let k = 0; k <= 5; k++) pts.push(this.P(cx + (rr() - 0.5) * 34, 0, Math.min(0.95, f0 + k * 0.15)));
        [[6, rgba('#ff3a1a', 0.35 * pulse)], [2.5, rgba('#ff8a2a', 0.8 * pulse)], [1, rgba('#ffe7a0', 0.9 * pulse)]].forEach(([w, c]) => {
          x.strokeStyle = c; x.lineWidth = w; x.beginPath(); pts.forEach(([a, b], k) => (k ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke();
        });
      });
      x.restore();
    }
    const back = [[44, 0.8], [158, 1.15], [292, 0.9], [410, 1.05], [602, 0.85]];
    const front = [[30, 0.5], [484, 0.45], [574, 0.55]];
    const layer = (spots, f, k, i0) => this.atDepth(x, f, () => {
      x.save(); x.beginPath(); x.rect(X0 - 60, -2000, PLOT_W * TILE + 120, 2000); x.clip();
      if (!owned) x.globalAlpha = 0.92;
      spots.forEach(([ox, sz], i) => this.themeSpot(x, TH, X0 + ox, sz * k * grow, t, i0 + i, p));
      x.restore();
    });
    layer(back, 0.97, 1, 0);
    layer(front, 0.06, 1, 10);
    // the glow keeps the formations visible at night
    if (TH.glow && night > 0.2) {
      for (const [ox, sz] of back) { const [lx, ly] = this.P(X0 + ox, -40 * sz * grow, 0.97); this.lights.push({ x: lx, y: ly, r: 1.9 * TILE * sz, i: TH.glow * night }); }
    }
  },
  themeSpot(x, TH, cx, s, t, i, p) {
    const rng = mulberry32(p * 977 + i * 131 + 7), pal = TH.pal, night = 1 - this.dayness;
    if (TH.glow) {
      const pulse = 0.8 + 0.2 * Math.sin(t * 2 + i * 1.3), r = 80 * s, gy = TH.kind === 'float' ? -70 * s : -30 * s;
      x.save(); x.globalCompositeOperation = 'lighter';
      const g = x.createRadialGradient(cx, gy, 0, cx, gy, r);
      g.addColorStop(0, rgba(TH.aura || pal[1], TH.glow * 0.42 * pulse * (0.55 + 0.45 * night))); g.addColorStop(1, rgba(TH.aura || pal[1], 0));
      x.fillStyle = g; x.fillRect(cx - r, gy - r, r * 2, r * 2); x.restore();
    }
    switch (TH.kind) {
      case 'garden': {
        x.strokeStyle = '#3c8a3c'; x.lineWidth = 2;
        for (let k = 0; k < 9; k++) { const gx = cx + (rng() - 0.5) * 80 * s, gh = (8 + rng() * 14) * s, sw = Math.sin(t * 1.6 + gx * 0.05) * 2; x.beginPath(); x.moveTo(gx, 0); x.quadraticCurveTo(gx, -gh * 0.5, gx + sw, -gh); x.stroke(); }
        for (let k = 0; k < 6; k++) {
          const fx = cx + (rng() - 0.5) * 76 * s, fh = (12 + rng() * 16) * s, sw = Math.sin(t * 1.4 + fx * 0.03) * 2.5;
          x.strokeStyle = '#2f7a32'; x.beginPath(); x.moveTo(fx, 0); x.lineTo(fx + sw, -fh); x.stroke();
          const col = ['#ff6b9a', '#ffd23f', '#ffffff', '#b06bff', '#ff8a3d'][Math.floor(rng() * 5)];
          x.fillStyle = col; for (let q = 0; q < 5; q++) { const a = q * TAU / 5; circle(x, fx + sw + Math.cos(a) * 3.6 * s, -fh + Math.sin(a) * 3.6 * s, 2.8 * s); x.fill(); }
          x.fillStyle = '#ffcf33'; circle(x, fx + sw, -fh, 2.2 * s); x.fill();
        }
        if (i % 2 === 0) { // mushroom
          const mx = cx + 26 * s;
          x.fillStyle = '#f2e6cf'; x.fillRect(mx - 3 * s, -12 * s, 6 * s, 12 * s);
          x.beginPath(); x.ellipse(mx, -12 * s, 11 * s, 8 * s, 0, Math.PI, 0); x.fillStyle = '#e8402f'; x.fill();
          x.fillStyle = '#ffffff'; circle(x, mx - 4 * s, -15 * s, 1.8 * s); x.fill(); circle(x, mx + 4 * s, -14 * s, 1.5 * s); x.fill(); circle(x, mx, -18 * s, 1.4 * s); x.fill();
        }
        if (i < 10) { // butterfly
          const bx = cx + Math.sin(t * 0.7 + i * 2.1) * 46 * s, by = -48 * s - Math.sin(t * 1.3 + i) * 16 * s, fl = 0.25 + Math.abs(Math.sin(t * 13 + i));
          const wc = ['#ffb43a', '#7dd3ff', '#ff7ac8'][i % 3];
          x.fillStyle = wc; x.beginPath(); x.ellipse(bx - 4, by, 5 * fl, 4, -0.4, 0, TAU); x.ellipse(bx + 4, by, 5 * fl, 4, 0.4, 0, TAU); x.fill();
          x.fillStyle = '#2b1d14'; x.fillRect(bx - 0.8, by - 4, 1.6, 8);
        }
        break;
      }
      case 'crystal': {
        const H = (TH.tall ? 92 : 70) * s, W = (TH.tall ? 22 : 26) * s;
        const side = [[-0.9, 0.55, -16], [0.85, 0.62, 14], [-0.45, 0.38, -26], [1.45, 0.34, 24]];
        side.forEach(([ox, hk, ln], k) => { if (k < 2 || s > 0.7) this.crystal(x, cx + ox * W, hk * H * (0.85 + rng() * 0.3), W * (0.6 + hk * 0.4), ln * s, pal); });
        this.crystal(x, cx, H, W, (rng() - 0.5) * 8 * s, pal, (t * 0.45 + i * 0.37) % 2);
        if (TH.nug) for (let k = 0; k < 3; k++) this.nugget(x, cx + (k - 1) * 26 * s + (rng() - 0.5) * 8, (5 + rng() * 4) * s, pal, rng);
        this.sparkle(x, cx, -H, 9 * s, TH.spark, Math.pow(Math.max(0, Math.sin(t * 1.8 + i * 1.7)), 8));
        this.motes(x, cx, s, t, i, TH.spark, TH.fireflies ? 5 : 3, TH.fireflies);
        break;
      }
      case 'gold': {
        if (i === 2) { // a cart heaped with gold
          x.fillStyle = '#4a3a2a'; x.fillRect(cx - 62 * s, -4, 124 * s, 4);
          for (let k = 0; k < 9; k++) this.nugget(x, cx + (k - 4) * 9 * s, (8 + (4 - Math.abs(k - 4)) * 1.6) * s, pal, rng, -34 * s);
          rrect(x, cx - 34 * s, -42 * s, 68 * s, 32 * s, 4); x.fillStyle = '#5d6168'; x.fill(); x.strokeStyle = '#2b2f36'; x.lineWidth = 2; x.stroke();
          x.fillStyle = '#7a8088'; x.fillRect(cx - 34 * s, -36 * s, 68 * s, 3 * s); x.fillRect(cx - 34 * s, -20 * s, 68 * s, 3 * s);
          x.fillStyle = '#2b2f36'; circle(x, cx - 20 * s, -8 * s, 7 * s); x.fill(); circle(x, cx + 20 * s, -8 * s, 7 * s); x.fill();
        } else {
          const n = i < 10 ? 7 : 4;
          for (let k = 0; k < n; k++) { const row = k < 4 ? 0 : k < 6 ? 1 : 2, col = row === 0 ? k : row === 1 ? k - 4 : 0, per = 4 - row; this.nugget(x, cx + (col - (per - 1) / 2) * 18 * s, (9 - row) * s, pal, rng, -row * 13 * s); }
        }
        for (let k = 0; k < 3; k++) this.sparkle(x, cx + (rng() - 0.5) * 60 * s, -(10 + rng() * 40) * s, 7 * s, TH.spark, Math.pow(Math.max(0, Math.sin(t * 2.3 + i * 1.9 + k * 2.1)), 10));
        this.motes(x, cx, s, t, i, TH.spark, 3);
        break;
      }
      case 'gem': {
        const big = i % 2 === 0 ? 1 : 0.7;
        this.gem(x, cx, 0, 58 * s * big, 0.25 * (rng() - 0.5), pal, t, i);
        if (s > 0.6) { this.gem(x, cx - 34 * s, 0, 26 * s, -0.5, pal, t, i + 3); this.gem(x, cx + 32 * s, 0, 22 * s, 0.45, pal, t, i + 5); }
        for (let k = 0; k < 3; k++) {
          const a = Math.pow(Math.max(0, Math.sin(t * 2 + i * 1.3 + k * 2.2)), 10);
          this.sparkle(x, cx + (rng() - 0.5) * 56 * s, -(14 + rng() * 52) * s * big, 10 * s, `hsl(${(t * 90 + k * 120 + i * 40) % 360},100%,80%)`, a);
        }
        this.motes(x, cx, s, t, i, '#ffffff', 3);
        break;
      }
      case 'float': {
        // shadow on the ground, a grounded shard, then the floating ones
        x.fillStyle = 'rgba(0,0,0,0.22)'; x.beginPath(); x.ellipse(cx, 0, 34 * s, 5 * s, 0, 0, TAU); x.fill();
        this.crystal(x, cx - 20 * s, 26 * s, 14 * s, -8 * s, pal);
        this.crystal(x, cx + 16 * s, 20 * s, 12 * s, 6 * s, pal);
        const fl = [[0, 1, -78], [-30, 0.55, -52], [32, 0.6, -60]];
        fl.forEach(([ox, k, oy], q) => {
          const bob = Math.sin(t * 1.6 + i + q * 2) * 7 * s, rot = Math.sin(t * 0.9 + q + i) * 0.25;
          x.save(); x.translate(cx + ox * s, oy * s + bob); x.rotate(rot);
          this.shard(x, 16 * s * k, 40 * s * k, pal); x.restore();
        });
        // orbiting specks
        for (let q = 0; q < 5; q++) {
          const a = t * 1.2 + q * TAU / 5 + i, ox = Math.cos(a) * 46 * s, oy = Math.sin(a) * 12 * s;
          x.fillStyle = rgba(TH.spark, 0.5 + 0.5 * Math.sin(a)); circle(x, cx + ox, -70 * s + oy, (1.5 + (Math.sin(a) + 1)) * s); x.fill();
        }
        if (TH.ring) { x.strokeStyle = rgba(pal[1], 0.45 + 0.2 * Math.sin(t * 2 + i)); x.lineWidth = 2; x.beginPath(); x.ellipse(cx, -78 * s, 34 * s, 9 * s, Math.sin(t * 0.6 + i) * 0.2, 0, TAU); x.stroke(); }
        if (TH.stars && i < 10) { // falling stars
          for (let q = 0; q < 2; q++) {
            const ph = (t * 0.32 + i * 0.29 + q * 0.5) % 1, sx = cx + (70 - ph * 110) * s, sy = (-260 + ph * 200) * s, a = Math.sin(ph * Math.PI);
            const g = x.createLinearGradient(sx, sy, sx + 40 * s, sy - 70 * s); g.addColorStop(0, rgba('#ffffff', a)); g.addColorStop(1, rgba(pal[1], 0));
            x.strokeStyle = g; x.lineWidth = 2.5; x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + 40 * s, sy - 70 * s); x.stroke();
            this.sparkle(x, sx, sy, 6 * s, '#ffffff', a);
          }
        }
        this.sparkle(x, cx, -78 * s - 40 * s + Math.sin(t * 1.6 + i) * 7 * s, 8 * s, TH.spark, Math.pow(Math.max(0, Math.sin(t * 1.7 + i * 1.5)), 8));
        break;
      }
    }
  },
  /* a hexagonal crystal standing on y=0; shine (0..2) sweeps a glint up it */
  crystal(x, cx, h, w, lean, pal, shine = -1) {
    const sx = cx + lean * 0.75, tx = cx + lean, sy = -h * 0.74, m = w * 0.1;
    const outline = [[cx - w / 2, 2], [sx - w / 2, sy], [tx, -h], [sx + w / 2, sy], [cx + w / 2, 2]];
    poly(x, [[cx - w / 2, 2], [sx - w / 2, sy], [tx, -h], [sx + m, sy], [cx + m, 2]]); x.fillStyle = pal[1]; x.fill();
    poly(x, [[cx + m, 2], [sx + m, sy], [tx, -h], [sx + w / 2, sy], [cx + w / 2, 2]]); x.fillStyle = pal[2]; x.fill();
    poly(x, [[cx - w * 0.34, 2], [sx - w * 0.34, sy], [tx, -h], [sx - w * 0.16, sy], [cx - w * 0.16, 2]]); x.fillStyle = rgba(pal[0], 0.7); x.fill();
    if (shine >= 0 && shine < 1.2) {
      x.save(); poly(x, outline); x.clip();
      const yy = 10 - shine * (h + 30);
      x.fillStyle = 'rgba(255,255,255,0.6)'; poly(x, [[cx - w, yy + w * 0.5], [cx + w, yy - w * 0.3], [cx + w, yy - w * 0.05], [cx - w, yy + w * 0.75]]); x.fill();
      x.restore();
    }
    poly(x, outline); x.strokeStyle = shade(pal[2], -0.45); x.lineWidth = 1.5; x.stroke();
  },
  /* a double-pointed floating shard centred on 0,0 */
  shard(x, w, h, pal) {
    poly(x, [[0, -h / 2], [-w / 2, -h * 0.15], [-w * 0.3, h * 0.2], [0, h / 2], [0, -h / 2]]); x.fillStyle = pal[1]; x.fill();
    poly(x, [[0, -h / 2], [w / 2, -h * 0.15], [w * 0.3, h * 0.2], [0, h / 2]]); x.fillStyle = pal[2]; x.fill();
    poly(x, [[0, -h / 2], [-w * 0.25, -h * 0.12], [-w * 0.1, h * 0.1]]); x.fillStyle = rgba(pal[0], 0.85); x.fill();
    poly(x, [[0, -h / 2], [-w / 2, -h * 0.15], [-w * 0.3, h * 0.2], [0, h / 2], [w * 0.3, h * 0.2], [w / 2, -h * 0.15]]); x.strokeStyle = shade(pal[2], -0.4); x.lineWidth = 1.2; x.stroke();
  },
  nugget(x, cx, r, pal, rng, by = 0) {
    const cy = by - r * 0.7, pts = blobPts(cx, cy, r, rng, 8, 0.28);
    poly(x, pts); x.fillStyle = pal[2]; x.fill();
    poly(x, pts.map(([a, b]) => [cx + (a - cx) * 0.8 - r * 0.1, cy + (b - cy) * 0.8 - r * 0.12])); x.fillStyle = pal[1]; x.fill();
    circle(x, cx - r * 0.35, cy - r * 0.35, r * 0.24); x.fillStyle = rgba(pal[0], 0.95); x.fill();
  },
  /* a cut gem half sunk in the ground, tip down */
  gem(x, cx, by, h, rot, pal, t, i) {
    const w = h * 0.95;
    x.save(); x.translate(cx, by + h * 0.18); x.rotate(rot);
    const crown = -h * 0.62, top = -h;
    poly(x, [[-w / 2, crown], [-w * 0.28, top], [w * 0.28, top], [w / 2, crown], [0, 0]]); x.fillStyle = pal[1]; x.fill();
    poly(x, [[0, 0], [w * 0.14, crown], [w / 2, crown]]); x.fillStyle = pal[2]; x.fill();
    poly(x, [[0, 0], [-w / 2, crown], [-w * 0.16, crown]]); x.fillStyle = rgba(pal[0], 0.9); x.fill();
    poly(x, [[-w * 0.28, top], [w * 0.28, top], [w * 0.16, crown], [-w * 0.16, crown]]); x.fillStyle = rgba(pal[0], 0.8); x.fill();
    poly(x, [[w * 0.28, top], [w / 2, crown], [w * 0.16, crown]]); x.fillStyle = rgba(pal[2], 0.8); x.fill();
    x.strokeStyle = shade(pal[2], -0.35); x.lineWidth = 1.4;
    poly(x, [[-w / 2, crown], [-w * 0.28, top], [w * 0.28, top], [w / 2, crown], [0, 0]]); x.stroke();
    x.beginPath(); x.moveTo(-w / 2, crown); x.lineTo(w / 2, crown); x.moveTo(-w * 0.16, crown); x.lineTo(0, 0); x.lineTo(w * 0.16, crown); x.stroke();
    // rainbow fire glint
    const ph = (t * 0.5 + i * 0.41) % 2;
    if (ph < 1) { x.globalAlpha *= Math.sin(ph * Math.PI) * 0.7; x.fillStyle = `hsl(${(t * 120 + i * 60) % 360},100%,75%)`; poly(x, [[-w * 0.3 + ph * w * 0.6, top], [-w * 0.2 + ph * w * 0.6, top], [-w * 0.05 + ph * w * 0.3, crown], [-w * 0.15 + ph * w * 0.3, crown]]); x.fill(); }
    x.restore();
  },
  sparkle(x, sx, sy, r, col, a) {
    if (a < 0.03) return;
    x.save(); x.globalAlpha *= a; x.fillStyle = col; x.translate(sx, sy);
    poly(x, [[0, -r], [r * 0.18, -r * 0.18], [r, 0], [r * 0.18, r * 0.18], [0, r], [-r * 0.18, r * 0.18], [-r, 0], [-r * 0.18, -r * 0.18]]); x.fill();
    circle(x, 0, 0, r * 0.22); x.fillStyle = '#ffffff'; x.fill();
    x.restore();
  },
  /* little specks drifting up out of the ground (or blinking fireflies) */
  motes(x, cx, s, t, i, col, n, blink) {
    for (let k = 0; k < n; k++) {
      const ph = (t * (blink ? 0.12 : 0.28) + k / n + i * 0.13) % 1, a = Math.sin(ph * Math.PI) * (blink ? Math.max(0, Math.sin(t * 3 + k * 2 + i)) : 1);
      const mx = cx + Math.sin(ph * 6 + k * 2 + i) * 22 * s + (k - n / 2) * 12 * s, my = -(8 + ph * (blink ? 70 : 110)) * s;
      x.fillStyle = rgba(col, 0.85 * a); circle(x, mx, my, (blink ? 2.4 : 1.8) * s); x.fill();
    }
  },
  drawOwnedPlot(x, p, t) {
    const X0 = World.x0(p) * TILE, HX = World.hole0(p) * TILE, SX = World.shaft(p) * TILE, P = PLOTS[p];
    // back railing
    this.atDepth(x, 0.92, () => {
      x.fillStyle = '#c9a227';
      for (let xx = HX; xx <= SX; xx += 32) x.fillRect(xx - 2, -40, 4, 40);
      x.fillRect(HX, -42, SX - HX, 4); x.fillRect(HX, -22, SX - HX, 3);
    });
    // plot sign
    this.atDepth(x, 0.55, () => {
      const sx = X0 - 10;
      x.fillStyle = '#5c3a20'; x.fillRect(sx + 12, -100, 6, 100); x.fillRect(sx + 110, -100, 6, 100);
      rrect(x, sx, -158, 128, 62, 6); x.fillStyle = '#1b1f26'; x.fill(); x.strokeStyle = P.flag; x.lineWidth = 3; x.stroke();
      this.text(x, `PLOT ${p + 1}`, sx + 64, -142, 18, '#ffb43a');
      this.text(x, P.name, sx + 64, -123, 11, '#e8eef5', { font: 'Nunito, sans-serif', weight: 800 });
      this.text(x, `${Math.max(0, World.plots[p].maxDug + 1)} m deep`, sx + 64, -107, 10, '#94a3b8', { font: 'Nunito, sans-serif', weight: 700 });
    });
    // winch house on the deck
    const wx = SX + TILE + 26;
    this.box(x, wx, -66, 76, 66, 0.35, 0.95, '#c94f2f', '#8f3520', '#df6a48');
    this.atDepth(x, 0.35, () => {
      rrect(x, wx + 8, -54, 26, 40, 3); x.fillStyle = '#2b2f36'; x.fill();
      const mach = Machines.inPlot(p);
      const on = !!mach;
      circle(x, wx + 56, -40, 13); x.fillStyle = '#3a3f47'; x.fill();
      x.save(); x.translate(wx + 56, -40); x.rotate(t * (on ? 3 : 0));
      x.strokeStyle = '#9aa3ad'; x.lineWidth = 2; for (let i = 0; i < 4; i++) { x.rotate(Math.PI / 4); x.beginPath(); x.moveTo(-10, 0); x.lineTo(10, 0); x.stroke(); }
      x.restore();
      circle(x, wx + 20, -60, 3); x.fillStyle = on ? (Math.sin(t * 6) > 0 ? '#3dff7a' : '#127a35') : '#7a2020'; x.fill();
      this.text(x, 'WINCH', wx + 38, -6, 9, '#ffe2c8', { font: 'Nunito, sans-serif', weight: 900 });
    });
    // gantry over the hole when an Auto-Miner is installed
    if (Machines.inPlot(p) || G.machines.some((m) => m.state === 'raising' && m.y > -60 && Math.abs(m.x - Machines.holeCenter(p)) < 10)) {
      this.atDepth(x, 0.5, () => {
        x.fillStyle = '#e0a020'; x.fillRect(HX + 4, -118, 8, 118); x.fillRect(SX - 12, -118, 8, 118);
        x.fillRect(HX, -124, SX - HX, 10);
        x.fillStyle = '#1b1d22'; for (let xx = HX + 6; xx < SX - 6; xx += 20) x.fillRect(xx, -124, 10, 10);
        circle(x, Machines.holeCenter(p), -108, 9); x.fillStyle = '#3a3f47'; x.fill();
      });
    }
    // headframe
    this.drawHeadframe(x, p, t);
    // flag
    const fx = X0 + PLOT_W * TILE - 30;
    this.atDepth(x, 0.4, () => {
      x.fillStyle = '#c9cfd6'; x.fillRect(fx - 2, -176, 4, 176);
      x.beginPath(); x.moveTo(fx + 2, -174);
      for (let i = 0; i <= 10; i++) x.lineTo(fx + 2 + i * 6, -174 + Math.sin(t * 4 + i * 0.7) * 3 * (i / 10));
      for (let i = 10; i >= 0; i--) x.lineTo(fx + 2 + i * 6, -140 + Math.sin(t * 4 + i * 0.7) * 3 * (i / 10));
      x.closePath(); x.fillStyle = P.flag; x.fill();
      this.text(x, String(p + 1), fx + 30, -157, 16, '#1b1f26');
    });
    // unlock celebration: fence panels falling away
    if (this.gate && this.gate.plot === p) {
      const k = this.gate.t / 2;
      for (let i = 0; i < 5; i++) {
        const px = X0 + i * 128 + 64, fall = Ease.inQuad(Math.min(1, this.gate.t * 1.4)) * 200;
        x.save(); x.globalAlpha = 1 - k; x.translate(px, -60 + fall * 0.4); x.rotate((i % 2 ? 1 : -1) * fall * 0.006);
        x.strokeStyle = '#9aa3ad'; x.lineWidth = 3; x.strokeRect(-60, -60, 120, 110); x.restore();
      }
    }
  },
  drawHeadframe(x, p, t) {
    const SX = World.shaft(p) * TILE, car = Elevators.cars[p], cx = SX + TILE / 2, topY = -5.2 * TILE;
    const legs = (f, col) => this.atDepth(x, f, () => {
      x.strokeStyle = col; x.lineWidth = 7; x.lineCap = 'round';
      x.beginPath(); x.moveTo(SX - 16, 0); x.lineTo(cx - 14, topY + 10); x.moveTo(SX + TILE + 16, 0); x.lineTo(cx + 14, topY + 10); x.stroke();
      x.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        const y1 = -i * (Math.abs(topY) / 4), y2 = -(i + 1) * (Math.abs(topY) / 4);
        const l1 = lerp(SX - 16, cx - 14, -y1 / -topY), r1 = lerp(SX + TILE + 16, cx + 14, -y1 / -topY);
        const l2 = lerp(SX - 16, cx - 14, -y2 / -topY), r2 = lerp(SX + TILE + 16, cx + 14, -y2 / -topY);
        x.beginPath(); x.moveTo(l1, y1); x.lineTo(r2, y2); x.moveTo(r1, y1); x.lineTo(l2, y2); x.moveTo(l2, y2); x.lineTo(r2, y2); x.stroke();
      }
      x.fillStyle = col; x.fillRect(cx - 36, topY - 4, 72, 12);
    });
    legs(0.95, '#6b2e22');
    // depth beams at the top
    x.strokeStyle = '#7d3628'; x.lineWidth = 5;
    [[cx - 34, topY], [cx + 34, topY]].forEach(([bx, by]) => { const a = this.P(bx, by, 0.05), b = this.P(bx, by, 0.95); x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); });
    // sheave wheel + cable
    this.atDepth(x, 0.5, () => {
      const wy = topY - 8;
      x.strokeStyle = '#1b1d22'; x.lineWidth = 2;
      x.beginPath(); x.moveTo(cx + 22, wy); x.lineTo(cx + 22, (car.y) * TILE / (1 - DEPTH_K * 0.5) + 2); x.stroke();
      circle(x, cx, wy, 24); x.strokeStyle = '#3a3f47'; x.lineWidth = 6; x.stroke();
      x.save(); x.translate(cx, wy); x.rotate(car.wheel);
      x.strokeStyle = '#7d8792'; x.lineWidth = 3; for (let i = 0; i < 3; i++) { x.rotate(Math.PI / 3); x.beginPath(); x.moveTo(-22, 0); x.lineTo(22, 0); x.stroke(); }
      x.restore();
      circle(x, cx, wy, 5); x.fillStyle = '#ffb43a'; x.fill();
    });
    legs(0.05, '#a8402e');
    // elevator sign
    this.atDepth(x, 0.05, () => {
      rrect(x, SX + TILE + 18, -120, 64, 24, 4); x.fillStyle = '#1b1f26'; x.fill(); x.strokeStyle = '#ffb43a'; x.lineWidth = 2; x.stroke();
      this.text(x, 'LIFT', SX + TILE + 50, -107, 13, '#ffb43a');
    });
  },
  drawLockedPlot(x, p, t) {
    const X0 = World.x0(p) * TILE, P = PLOTS[p], isGate = p === G.plotsOwned, Wd = PLOT_W * TILE;
    // props in the distance
    this.atDepth(x, 0.7, () => {
      if (p % 2 === 1) {
        const ex = X0 + Wd * 0.62;
        x.fillStyle = '#e0a020'; rrect(x, ex - 60, -70, 90, 46, 6); x.fill();
        x.fillStyle = '#2b2f36'; rrect(x, ex - 70, -26, 110, 24, 10); x.fill();
        x.fillStyle = '#9ec9e8'; x.fillRect(ex - 50, -64, 30, 24);
        x.strokeStyle = '#e0a020'; x.lineWidth = 9; x.beginPath(); x.moveTo(ex + 20, -60); x.lineTo(ex + 70, -120); x.lineTo(ex + 110, -50); x.stroke();
        x.fillStyle = '#c98a10'; poly(x, [[ex + 98, -56], [ex + 128, -50], [ex + 118, -28], [ex + 96, -34]]); x.fill();
      } else {
        for (let i = 0; i < 4; i++) { const sx = X0 + 120 + i * 120; x.fillStyle = '#d9b44a'; x.fillRect(sx, -34, 4, 34); x.fillStyle = '#ff5a3c'; x.fillRect(sx, -34, 14, 8); }
      }
    });
    this.atDepth(x, 0.3, () => {
      for (let i = 0; i < 3; i++) {
        const cx = X0 + 260 + i * 140;
        x.fillStyle = '#ff7a1f'; poly(x, [[cx - 12, 0], [cx - 4, -34], [cx + 4, -34], [cx + 12, 0]]); x.fill();
        x.fillStyle = '#ffffff'; x.fillRect(cx - 8, -20, 16, 5);
      }
    });
    // FOR SALE sign
    this.atDepth(x, 0.22, () => {
      const sx = X0 + 110, sw = 250;
      x.fillStyle = '#5c3a20'; x.fillRect(sx + 30, -150, 8, 150); x.fillRect(sx + sw - 38, -150, 8, 150);
      rrect(x, sx, -236, sw, 96, 8); x.fillStyle = isGate ? '#fff3d6' : '#d9d2c2'; x.fill(); x.strokeStyle = '#c0392b'; x.lineWidth = 4; x.stroke();
      rrect(x, sx, -236, sw, 26, 8); x.fillStyle = '#c0392b'; x.fill();
      this.text(x, isGate ? 'FOR SALE' : 'LOCKED', sx + sw / 2, -222, 18, '#ffffff');
      this.text(x, `PLOT ${p + 1} · ${P.name}`, sx + sw / 2, -194, 15, '#2b1d14');
      this.text(x, money(P.price), sx + sw / 2, -167, isGate ? 22 : 17, isGate ? '#12803a' : '#5a5a5a');
      this.text(x, isGate ? 'Buy at the gate' : `Unlock plot ${p} first`, sx + sw / 2, -149, 10, '#6b5a4a', { font: 'Nunito, sans-serif', weight: 800 });
    });
    // perpendicular fence at the boundary (blocks the way)
    const fa = this.P(X0, -150, 0), fb = this.P(X0, -150, 1), fc = this.P(X0, 0, 1), fd = this.P(X0, 0, 0);
    this.quad(x, fa, fb, fc, fd, 'rgba(150,160,170,0.35)');
    // front chain-link fence
    this.atDepth(x, 0.04, () => {
      const fh = 130;
      x.save(); x.beginPath(); x.rect(X0, -fh, Wd, fh); x.clip();
      x.strokeStyle = 'rgba(190,200,210,0.45)'; x.lineWidth = 1.2;
      for (let i = -fh; i < Wd + fh; i += 12) { x.beginPath(); x.moveTo(X0 + i, -fh); x.lineTo(X0 + i + fh, 0); x.moveTo(X0 + i + fh, -fh); x.lineTo(X0 + i, 0); x.stroke(); }
      x.restore();
      x.fillStyle = '#8a939e';
      for (let px = X0; px <= X0 + Wd; px += 128) x.fillRect(px - 3, -fh - 8, 6, fh + 8);
      x.fillRect(X0, -fh - 4, Wd, 4);
      x.save(); x.beginPath(); x.rect(X0, -16, Wd, 12); x.clip();
      x.fillStyle = '#1b1d22'; x.fillRect(X0, -16, Wd, 12);
      x.fillStyle = '#ffcc00'; for (let i = 0; i < Wd / 14 + 2; i++) { poly(x, [[X0 + i * 28, -4], [X0 + i * 28 + 14, -4], [X0 + i * 28 + 26, -16], [X0 + i * 28 + 12, -16]]); x.fill(); }
      x.restore();
      if (isGate) {
        x.strokeStyle = '#ffb43a'; x.lineWidth = 6; x.strokeRect(X0 + 6, -fh + 6, 92, fh - 10);
        x.beginPath(); x.moveTo(X0 + 6, -fh + 6); x.lineTo(X0 + 98, -4); x.moveTo(X0 + 98, -fh + 6); x.lineTo(X0 + 6, -4); x.stroke();
        const bob = Math.sin(t * 3) * 2;
        rrect(x, X0 + 40, -76 + bob, 26, 22, 4); x.fillStyle = '#ffcc33'; x.fill(); x.strokeStyle = '#8a5a00'; x.lineWidth = 2.5; x.stroke();
        x.beginPath(); x.arc(X0 + 53, -78 + bob, 8, Math.PI, 0); x.strokeStyle = '#c9cfd6'; x.lineWidth = 4; x.stroke();
        circle(x, X0 + 53, -66 + bob, 3); x.fillStyle = '#3a2600'; x.fill();
      }
    });
  },

  /* ---------------- underground ---------------- */
  isCavity(tx, ty) {
    if (ty < 0) return true;
    const p = World.holeAt(tx);
    if (p >= 0) return !!World.isDug(p, tx - World.hole0(p), ty);
    const s = World.isShaft(tx);
    return s >= 0 && s < G.plotsOwned && ty <= World.plots[s].maxDug;
  },
  baseColor(tx, ty) {
    const p = World.holeAt(tx);
    if (p >= 0) { const m = MATERIALS[World.fillerAt(p, tx - World.hole0(p), ty)]; return PLOTS[p].tint ? mixHex(m.c1, PLOTS[p].tint, 0.24) : m.c1; }
    if (tx >= 0 && tx < PLOT_COUNT * PLOT_W && tx % PLOT_W === 0) return '#5f636b';
    return shade(MATERIALS[World.groundFiller(tx, ty)].c1, -0.25);
  },
  faceCol(base, kind) {
    const key = base + kind;
    let c = this.faceCache.get(key);
    if (!c) { c = shade(base, { f: 0.06, c: -0.55, l: -0.28, r: -0.34 }[kind]); this.faceCache.set(key, c); }
    return c;
  },
  drawUnderground(x, vb, t) {
    if (vb.y1 < 0) return;
    const tx0 = Math.floor(vb.x0 / TILE), tx1 = Math.floor(vb.x1 / TILE);
    const ty0 = Math.max(0, Math.floor(vb.y0 / TILE)), ty1 = Math.floor(vb.y1 / TILE);
    const k = DEPTH_K, cx = this.cam.x, cy = this.cam.y;
    const cav = [];
    // pass 1: cavity back walls
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        if (!this.isCavity(tx, ty)) continue;
        const X = tx * TILE, Y = ty * TILE;
        const bx0 = X + (cx - X) * k, by0 = Y + (cy - Y) * k, bx1 = X + TILE + (cx - X - TILE) * k, by1 = Y + TILE + (cy - Y - TILE) * k;
        const p = World.holeAt(tx);
        let tex;
        if (p >= 0) tex = Tex.back(p, World.fillerAt(p, tx - World.hole0(p), ty), (hash3(p, tx, ty) * 3) | 0);
        else tex = Tex.get('shaftback', () => { const c = Tex.canvas(TILE, TILE), g = c.getContext('2d'); g.drawImage(Tex.wall(0), 0, 0); g.fillStyle = 'rgba(5,6,10,0.72)'; g.fillRect(0, 0, TILE, TILE); return c; });
        x.drawImage(tex, bx0 - 0.5, by0 - 0.5, bx1 - bx0 + 1, by1 - by0 + 1);
        cav.push(tx, ty, bx0, by0, bx1, by1);
      }
    }
    // pass 2: inner faces
    for (let i = 0; i < cav.length; i += 6) {
      const tx = cav[i], ty = cav[i + 1], bx0 = cav[i + 2], by0 = cav[i + 3], bx1 = cav[i + 4], by1 = cav[i + 5];
      const X = tx * TILE, Y = ty * TILE, X1 = X + TILE, Y1 = Y + TILE;
      if (!this.isCavity(tx, ty + 1) && by1 < Y1) this.quad(x, [X, Y1], [X1, Y1], [bx1, by1], [bx0, by1], this.faceCol(this.baseColor(tx, ty + 1), 'f'));
      if (!this.isCavity(tx, ty - 1) && by0 > Y) this.quad(x, [X, Y], [X1, Y], [bx1, by0], [bx0, by0], this.faceCol(this.baseColor(tx, ty - 1), 'c'));
      if (!this.isCavity(tx - 1, ty) && bx0 > X) this.quad(x, [X, Y], [X, Y1], [bx0, by1], [bx0, by0], this.faceCol(this.baseColor(tx - 1, ty), 'l'));
      if (!this.isCavity(tx + 1, ty) && bx1 < X1) this.quad(x, [X1, Y], [X1, Y1], [bx1, by1], [bx1, by0], this.faceCol(this.baseColor(tx + 1, ty), 'r'));
    }
    // mine timbers on the back wall of dug-out holes
    for (let i = 0; i < cav.length; i += 6) {
      const tx = cav[i], ty = cav[i + 1], p = World.holeAt(tx);
      if (p < 0) continue;
      const c = tx - World.hole0(p), bx0 = cav[i + 2], by0 = cav[i + 3], bx1 = cav[i + 4], by1 = cav[i + 5];
      x.fillStyle = '#5a3b22';
      if (c === 0) x.fillRect(bx0 + 2, by0, 7, by1 - by0 + 0.5);
      if (c === HOLE_W - 1) x.fillRect(bx1 - 9, by0, 7, by1 - by0 + 0.5);
      if (ty % 6 === 3 && World.plots[p].maxDug > ty) {
        x.fillRect(bx0, by0 + 2, bx1 - bx0 + 0.5, 8);
        x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(bx0, by0 + 10, bx1 - bx0 + 0.5, 2);
        if (c === 2 && ty % 12 === 3) {
          const lx = (bx0 + bx1) / 2, ly = by0 + 22;
          x.strokeStyle = '#2b2f36'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(lx, by0 + 10); x.lineTo(lx, ly - 5); x.stroke();
          rrect(x, lx - 5, ly - 6, 10, 11, 3); x.fillStyle = '#ffe9a8'; x.fill();
          this.lights.push({ x: lx, y: ly, r: 2.4 * TILE, i: 0.75 });
          this.glowOres.push(lx, ly, -1);
        }
      }
    }
    // pass 3: solid front blocks
    const owned = G.plotsOwned, lh = this.lastHit, hitNow = G.clock - lh.t < 0.08;
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        if (this.isCavity(tx, ty)) continue;
        const X = tx * TILE, Y = ty * TILE;
        const p = World.holeAt(tx);
        if (p >= 0) {
          const c = tx - World.hole0(p), mi = World.matAt(p, c, ty), m = MATERIALS[mi];
          const fi = World.fillerAt(p, c, ty);
          const tex = Tex.block(p, fi, m.kind === 'ore' ? mi : -1, (hash3(p * 3 + 1, c, ty) * 3) | 0);
          let ox = 0, oy = 0;
          if (hitNow && lh.tx === tx && lh.ty === ty) { ox = rand(-2.5, 2.5); oy = rand(-2.5, 2.5); }
          x.drawImage(tex, X + ox, Y + oy, TILE + 0.5, TILE + 0.5);
          if (hitNow && lh.tx === tx && lh.ty === ty) { x.fillStyle = 'rgba(255,255,255,0.25)'; x.fillRect(X + ox, Y + oy, TILE, TILE); }
          if (p >= owned) { x.fillStyle = 'rgba(10,10,14,0.35)'; x.fillRect(X, Y, TILE + 0.5, TILE + 0.5); }
          else if (m.kind === 'ore' && m.glow > 0) this.glowOres.push(X + TILE / 2, Y + TILE / 2, mi);
          if (ty === 0) this.grassLip(x, X, tx);
        } else if (tx >= 0 && tx < PLOT_COUNT * PLOT_W && tx % PLOT_W === 0) {
          x.drawImage(Tex.wall((tx / PLOT_W + ty) % 2), X, Y, TILE + 0.5, TILE + 0.5);
          if (ty === 0) { x.fillStyle = '#8a8f98'; x.fillRect(X, Y, TILE, 6); }
        } else {
          x.drawImage(Tex.ground(World.groundFiller(tx, ty), (hash3(tx, ty, 5) * 3) | 0), X, Y, TILE + 0.5, TILE + 0.5);
          if (ty === 0) this.grassLip(x, X, tx);
        }
      }
    }
    // cracks on damaged blocks
    for (const [key, e] of Player.dmg) {
      const p = Math.floor(key / 1e8), rem = key - p * 1e8, r = Math.floor(rem / 8), c = rem - r * 8;
      if (World.isDug(p, c, r)) continue;
      const frac = e.d / World.blockHP(p, c, r);
      const stage = clamp(Math.ceil(frac * 5), 1, 5);
      x.drawImage(Tex.crack(stage), (World.hole0(p) + c) * TILE, r * TILE, TILE, TILE);
    }
    for (const m of G.machines) {
      if (m.state !== 'working' || m.tc < 0 || m.drillT <= 0) continue;
      const stage = clamp(Math.ceil((m.drillT / m.need) * 5), 1, 5);
      x.drawImage(Tex.crack(stage), (World.hole0(m.plot) + m.tc) * TILE, m.tr * TILE, TILE, TILE);
    }
  },
  grassLip(x, X, tx) {
    const sh = World.isShaft(tx);
    if (sh >= 0 && sh < G.plotsOwned) { x.fillStyle = '#3a3f47'; x.fillRect(X, 0, TILE, 5); return; }
    x.fillStyle = '#4f9a3c'; x.fillRect(X, 0, TILE + 0.5, 7);
    x.fillStyle = '#62b44b';
    const r = hashInt(tx * 31 + 7);
    for (let i = 0; i < 6; i++) { const gx = X + ((r >> (i * 3)) & 63); x.fillRect(gx, -4 - ((r >> i) & 3), 3, 6); }
  },

  /* ---------------- elevator shafts & cars ---------------- */
  drawShafts(x, vb, t) {
    for (let p = 0; p < G.plotsOwned; p++) {
      const SX = World.shaft(p) * TILE;
      if (SX + TILE < vb.x0 - 100 || SX > vb.x1 + 100) continue;
      const max = World.plots[p].maxDug;
      const r0 = Math.max(0, Math.floor(vb.y0 / TILE)), r1 = Math.min(max, Math.floor(vb.y1 / TILE));
      // rails on the back wall
      for (let r = r0; r <= r1; r++) {
        const Y = r * TILE;
        const a = this.P(SX + 14, Y, 1), b = this.P(SX + 14, Y + TILE, 1), c = this.P(SX + TILE - 14, Y, 1), d = this.P(SX + TILE - 14, Y + TILE, 1);
        x.strokeStyle = '#7d8792'; x.lineWidth = 3;
        x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.moveTo(c[0], c[1]); x.lineTo(d[0], d[1]); x.stroke();
        x.strokeStyle = '#3a3f47'; x.lineWidth = 2; x.beginPath(); x.moveTo(a[0], a[1] + 30); x.lineTo(c[0], c[1] + 30); x.stroke();
        if (r % 8 === 4) {
          const l = this.P(SX + TILE - 10, Y + 20, 0.6);
          rrect(x, l[0] - 5, l[1] - 6, 10, 12, 3); x.fillStyle = '#fff3c4'; x.fill();
          this.lights.push({ x: l[0], y: l[1], r: 2.6 * TILE, i: 0.8 });
          this.glowOres.push(l[0], l[1], -1);
        }
        if (r % 10 === 9) {
          rrect(x, SX + TILE - 30, Y + TILE - 22, 28, 14, 3); x.fillStyle = '#ffb43a'; x.fill();
          this.text(x, `${r + 1}m`, SX + TILE - 16, Y + TILE - 15, 9, '#1b1f26', { font: 'Nunito, sans-serif', weight: 900 });
        }
      }
      // front frame beams
      if (max >= 0) {
        const yb = Math.min((max + 1) * TILE, vb.y1 + 40), ya = Math.max(0, vb.y0 - 40);
        if (yb > ya) {
          x.fillStyle = '#c9a227'; x.fillRect(SX - 2, ya, 6, yb - ya); x.fillRect(SX + TILE - 4, ya, 6, yb - ya);
          x.fillStyle = '#7a6114';
          for (let y = Math.ceil(ya / 32) * 32; y < yb; y += 32) { circle(x, SX + 1, y, 1.6); x.fill(); circle(x, SX + TILE - 1, y, 1.6); x.fill(); }
        }
      }
      this.drawCar(x, p, t);
    }
  },
  drawCar(x, p, t) {
    const SX = World.shaft(p) * TILE, car = Elevators.cars[p], Y = car.y * TILE;
    const X = SX + 3, w = TILE - 6, h = TILE;
    // back + sides
    const k = DEPTH_K;
    const B = (px, py, f) => this.P(px, py, f);
    const a = B(X, Y, 0.9), b = B(X + w, Y, 0.9), c = B(X + w, Y + h, 0.9), d = B(X, Y + h, 0.9);
    this.quad(x, a, b, c, d, '#2b3240');
    const fa = B(X, Y, 0.12), fb = B(X + w, Y, 0.12), fc = B(X + w, Y + h, 0.12), fd = B(X, Y + h, 0.12);
    if (a[0] > fa[0]) this.quad(x, fa, a, d, fd, '#39414f');
    if (b[0] < fb[0]) this.quad(x, b, fb, fc, c, '#39414f');
    if (d[1] < fd[1]) this.quad(x, fd, fc, c, d, '#5d6675');
    // inner lamp
    const lamp = B(X + w / 2, Y + 8, 0.6);
    x.fillStyle = '#fff3c4'; x.fillRect(lamp[0] - 8, lamp[1] - 2, 16, 4);
    this.lights.push({ x: lamp[0], y: lamp[1] + 14, r: 2.4 * TILE, i: 0.9 });
    if (Player.inElev === p) this.drawPlayer(x, t);
    // front frame and door
    x.fillStyle = '#c9a227';
    x.fillRect(fa[0] - 3, fa[1] - 4, fb[0] - fa[0] + 6, 7);
    x.fillRect(fd[0] - 3, fd[1] - 4, fc[0] - fd[0] + 6, 6);
    x.fillRect(fa[0] - 3, fa[1], 5, fd[1] - fa[1]); x.fillRect(fb[0] - 2, fb[1], 5, fc[1] - fb[1]);
    const closed = 1 - car.door;
    if (closed > 0.02) {
      x.save(); x.beginPath(); x.rect(fa[0] + 2, fa[1] + 3, (fb[0] - fa[0] - 4) * closed, fd[1] - fa[1] - 6); x.clip();
      x.strokeStyle = 'rgba(200,205,215,0.85)'; x.lineWidth = 1.5;
      for (let i = -8; i < 12; i++) { x.beginPath(); x.moveTo(fa[0] + i * 9, fa[1]); x.lineTo(fa[0] + i * 9 + 40, fd[1]); x.moveTo(fa[0] + i * 9 + 40, fa[1]); x.lineTo(fa[0] + i * 9, fd[1]); x.stroke(); }
      x.restore();
    }
    // roof
    x.fillStyle = '#3a3f47'; x.fillRect(fa[0] - 4, fa[1] - 10, fb[0] - fa[0] + 8, 7);
    rrect(x, (fa[0] + fb[0]) / 2 - 6, fa[1] - 16, 12, 8, 2); x.fill();
  },
  drawCatwalks(x, vb) {
    for (let p = 0; p < G.plotsOwned; p++) {
      const HX = World.hole0(p) * TILE, w = HOLE_W * TILE;
      if (HX + w < vb.x0 || HX > vb.x1 || vb.y0 > 40 || vb.y1 < -20) continue;
      x.fillStyle = '#3a3f47'; x.fillRect(HX, -3, w, 7);
      x.fillStyle = '#5d6370';
      for (let xx = HX + 4; xx < HX + w; xx += 10) x.fillRect(xx, -2, 6, 4);
      x.fillStyle = '#c9a227'; x.fillRect(HX, -4, w, 2);
    }
  },

  /* ---------------- machines ---------------- */
  drawMachines(x, vb, t) {
    for (const m of G.machines) {
      if (m.state === 'storage' || m.state === 'carried' || m.state === 'away') continue;
      if (!this.isVisible(m.x, m.y - 60, 200) && !(m.plot >= 0 && this.isVisible(Machines.holeCenter(m.plot), 0, 200))) continue;
      const M = MACHINE_MODELS[Math.min(m.mk, MACHINE_MODELS.length - 1)];
      // cable to the gantry pulley
      if (m.state !== 'lowering' || m.phaseT >= 0.6) {
        const hx = m.plot >= 0 ? Machines.holeCenter(m.plot) : m.x;
        const top = this.P(hx, -108, 0.5);
        x.strokeStyle = '#1b1d22'; x.lineWidth = 2.2;
        x.beginPath(); x.moveTo(top[0], top[1]); x.lineTo(m.x, m.y - 74); x.stroke();
        x.strokeStyle = 'rgba(255,255,255,0.2)'; x.lineWidth = 0.8;
        x.beginPath(); x.moveTo(top[0] + 1, top[1]); x.lineTo(m.x + 1, m.y - 74); x.stroke();
      }
      const bx = (this.cam.x - m.x) * DEPTH_K * 0.7, by = (this.cam.y - (m.y - 40)) * DEPTH_K * 0.7;
      x.save(); x.translate(m.x, m.y);
      drawMachine(x, m.mk, { spin: m.spin, ext: m.ext, t: m.t, lights: m.lights, track: m.track, beacon: m.state === 'working' || m.state === 'starting' ? 1 : 0, bx, by });
      x.restore();
      if (m.lights > 0.1) {
        this.lights.push({ x: m.x, y: m.y - 30, r: 3.6 * TILE, i: 0.9 * m.lights });
      }
    }
  },
  drawCarried(x, t) {
    const m = Player.carrying;
    if (!m || m.state !== 'carried') return;
    const bob = Player.moving > 0.2 ? Math.abs(Math.sin(Player.walk)) * 2 : 0;
    x.save(); x.translate(Player.x, Player.y - 58 - bob);
    drawMachine(x, m.mk, { scale: 0.62, t, lights: 0.2, ext: 0 });
    x.restore();
  },

  /* ---------------- characters ---------------- */
  /* a driven digging machine (you or a friend): body now, its glow later in drawGlows */
  drawMechAt(x, t, ti, px, py, facing, M, moving, walk, blink, pal) {
    const T = TOOLS[ti], mx = Player.mechX(px, py, ti);
    const s = { facing, t, active: !!(M && M.active), ext: mechExt(M), phase: M ? M.phase : 0, alt: M ? M.alt : false, moving, walk, blink, pal };
    const shake = s.active ? (Math.random() - 0.5) * 2.2 : 0;
    x.save(); x.translate(mx + shake, py); drawMech(x, ti, s); x.restore();
    this.mechGlows.push({ ti, x: mx + shake, y: py, s: { ...s, glow: true } });
    if (s.active && Math.random() < 0.5) FX.dust(mx + rand(-T.mw, T.mw) * TILE * 0.45, py + 4, '#a89478', 1, 0.7);
    const lr = (4.2 + 0.6 * G.up.lamp) * TILE;
    this.lights.push({ x: mx, y: py - 80, r: lr * 1.25, i: 1 });
    this.lights.push({ x: mx + facing * T.mw * TILE * 0.45, y: py - 40, r: lr * 0.7, i: 0.8 });
    if (s.active) this.lights.push({ x: mx, y: py + T.md * TILE * 0.5, r: T.mw * TILE * 0.7, i: 0.7 });
  },
  drawPlayer(x, t) {
    const P = Player, pose = P.pose();
    if (TOOLS[G.equipped].kind === 'mech' && !P.carrying && P.inElev < 0 && !P.heldWeapon() && !P.ko) {
      this.drawMechAt(x, t, G.equipped, P.x, P.y, P.facing, P.mine, P.moving, P.walk, P.blink);
      if (P.newToolT > 0 && Math.random() < 0.7) FX.glints(P.mechX() + rand(-120, 120), P.y - rand(20, 140), '#ffe680', 1, 30);
      return;
    }
    x.save(); x.translate(P.x, P.y);
    if (P.iv > 0 && Math.floor(P.iv * 10) % 2) x.globalAlpha *= 0.35; // just respawned: can't be hit
    if (P.ko) this.koTurn(x, P.koLanded ? 2 : 1, P.ko, P.koDir || -P.facing, t);
    drawMiner(x, {
      facing: P.facing, walk: P.walk, moving: P.moving, grounded: P.grounded, tier: gearTier(G.equipped), pal: arsPal(gearTier(G.equipped)), swag: true, toolIdx: G.equipped, weaponIdx: P.heldWeapon() ? G.weapon : -1,
      armAng: pose.armAng, armExt: pose.armExt, toolRot: pose.toolRot, backAng: pose.backAng, backExt: pose.backExt,
      strain: P.strain, blink: P.blink, carrying: !!P.carrying && P.carrying.state === 'carried', t, active: pose.active,
    });
    x.restore();
    if (P.ko && P.koLanded) this.koStars(x, P.x, P.y, P.koDir || -P.facing, t);
    else if (!P.ko && P.hp < PLAYER_HP) { // your own health after a friend's punch
      const w = 44, X = P.x - w / 2, Y = P.y - 100, f = P.hp / PLAYER_HP;
      x.fillStyle = 'rgba(0,0,0,0.6)'; rrect(x, X - 2, Y - 2, w + 4, 9, 4); x.fill();
      x.fillStyle = f > 0.5 ? '#3dff7a' : f > 0.25 ? '#ffd23f' : '#ff5d5d'; rrect(x, X, Y, w * f, 5, 2.5); x.fill();
    }
    if (P.newToolT > 0 && Math.random() < 0.5) FX.glints(P.x, P.y - 30, '#ffe680', 1, 26);
    // headlamp light
    const lr = (4.2 + 0.6 * G.up.lamp) * TILE;
    this.lights.push({ x: P.x + P.facing * 8, y: P.y - 50, r: lr, i: 1 });
    this.lights.push({ x: P.x + P.facing * TILE * 1.4, y: P.y - 34, r: lr * 0.6, i: 0.6 });
  },
  /* a knocked-out player: spinning in the air (1) or flat on their back (2) */
  koTurn(x, st, ko, dir, t) {
    if (st === 1) { x.translate(0, -30); x.rotate(dir * t * 14); x.translate(0, 30); }
    else { x.translate(0, -4); x.rotate(dir * Math.PI / 2); }
  },
  koStars(x, px, py, dir, t) {
    for (let i = 0; i < 3; i++) {
      const a = t * 5 + (i * TAU) / 3;
      x.fillStyle = i % 2 ? '#ffffff' : '#ffd23f';
      star(x, px + dir * 46 + Math.cos(a) * 16, py - 32 + Math.sin(a) * 5, 5, 2.2);
    }
  },
  /* a whacked townsperson: shakes when hit, falls over when knocked out, stars spin over their head */
  npcPose(x, n, t, fn) {
    if (n.gone) return;
    x.save();
    if (n.hurtT > 0) x.translate((Math.random() - 0.5) * 6 * n.hurtT / 0.35, 0);
    if (n.ko && n.air) { x.translate(0, -30); x.rotate(n.spin); x.translate(0, 30); } // flying!
    else if (n.ko) {
      const k = Ease.outCubic(clamp(n.ko / 0.45, 0, 1)), fade = clamp((2.2 - n.ko) / 0.35, 0, 1);
      x.globalAlpha *= fade;
      x.translate(0, -k * 4);
      x.rotate(-n.facing * k * Math.PI / 2); // falls on their back, away from you
    }
    fn();
    x.restore();
    if (n.ko && !n.air && n.ko < 2.2) {
      const k = clamp(n.ko / 0.45, 0, 1), hx = -n.facing * 46 * k, hy = -60 * (1 - k) - 18 * k;
      for (let i = 0; i < 3; i++) {
        const a = t * 5 + (i * TAU) / 3;
        x.fillStyle = i % 2 ? '#ffffff' : '#ffd23f';
        star(x, hx + Math.cos(a) * 16, hy - 14 + Math.sin(a) * 5, 5, 2.2);
      }
    } else if (n.hits > 0 && !n.ko) {
      // how close they are to a knock-out
      const need = npcHitsNeeded(n), left = Math.max(0, need - n.hits), w = 9 * need + 4, y0 = n.d.id === 'merchant' ? -108 : -84;
      x.fillStyle = 'rgba(0,0,0,0.55)'; rrect(x, -w / 2, y0, w, 11, 5); x.fill();
      for (let i = 0; i < need; i++) { x.fillStyle = i < left ? '#ff5d5d' : '#4a4f58'; circle(x, -w / 2 + 6.5 + i * 9, y0 + 5.5, 3.2); x.fill(); }
    }
  },
  drawNPCs(x, vb, t) {
    for (const n of NPCs.list) {
      if (n.d.id === 'merchant' || n.gone) continue;
      if (n.x < vb.x0 - 60 || n.x > vb.x1 + 60) continue;
      let armAng = 1.3, prop = null, backAng;
      if (n.d.id === 'smith') {
        const a = n.act;
        armAng = a < 0.75 ? lerp(0.9, -1.6, Ease.outCubic(a / 0.75)) : lerp(-1.6, 0.95, Ease.inQuad((a - 0.75) / 0.2));
        prop = (g) => { g.fillStyle = '#6b4423'; g.fillRect(0, -2, 16, 4); g.fillStyle = '#3a3f47'; g.fillRect(14, -7, 8, 14); };
      } else if (n.d.id === 'engineer') {
        armAng = 0.6 + Math.sin(t * 2.5) * 0.25;
        prop = (g) => { g.strokeStyle = '#9aa3ad'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(16, 0); g.stroke(); g.beginPath(); g.arc(18, 0, 4, 0.5, TAU - 0.5); g.stroke(); };
      } else if (n.d.id === 'prof') {
        armAng = 0.3; backAng = 0.5;
        prop = (g) => { g.fillStyle = '#c8a06a'; g.fillRect(2, -12, 12, 16); g.fillStyle = '#fff'; g.fillRect(4, -10, 8, 12); };
      } else if (n.moving < 0.2 && n.bubble) armAng = -1.2 + Math.sin(t * 10) * 0.3;
      if (n.ko || n.hurtT > 0 || n.flee > 0) { armAng = -2.4 + Math.sin(t * 18) * 0.4; backAng = -2.2; prop = null; } // arms up!
      x.save(); x.translate(n.x, n.y);
      this.npcPose(x, n, t, () => drawMiner(x, { facing: n.facing, pal: n.pal, walk: n.walk, moving: n.moving, armAng, backAng, prop, t, blink: n.ko ? true : Math.sin(t * 1.1 + n.x) > 0.985 }));
      x.restore();
    }
    const g = NPCs.dog;
    if (g.x > vb.x0 - 60 && g.x < vb.x1 + 60) { x.save(); x.translate(g.x, g.y); drawDog(x, g); x.restore(); }
  },

  /* ---------------- lighting ---------------- */
  drawLighting(x) {
    const lx = this.lx, LW = this.light.width, LH = this.light.height, f = LW / this.W;
    const night = 1 - this.dayness, nightA = night * 0.58;
    const wyTop = this.sy2wy(0), wyBot = this.sy2wy(this.H);
    const dark = (wy) => (wy <= 0 ? nightA : Math.max(nightA, Math.min(0.93, 0.08 + (wy / (15 * TILE)) * 0.85)));
    if (wyBot <= 0 && nightA < 0.02) return;
    lx.setTransform(1, 0, 0, 1, 0, 0);
    lx.globalCompositeOperation = 'source-over';
    lx.clearRect(0, 0, LW, LH);
    const grad = lx.createLinearGradient(0, 0, 0, LH);
    const stops = [wyTop, 0, 3 * TILE, 8 * TILE, 15 * TILE, wyBot].filter((y) => y >= wyTop && y <= wyBot).sort((a, b) => a - b);
    for (const y of stops) grad.addColorStop(clamp((y - wyTop) / (wyBot - wyTop), 0, 1), `rgba(5,5,14,${dark(y).toFixed(3)})`);
    lx.fillStyle = grad; lx.fillRect(0, 0, LW, LH);
    lx.globalCompositeOperation = 'destination-out';
    const sc = this.scale * f;
    let n = 0;
    for (const L of this.lights) {
      if (n++ > 90) break;
      const sx = this.wx2sx(L.x) * f, sy = this.wy2sy(L.y) * f, r = L.r * sc;
      if (sx < -r || sx > LW + r || sy < -r || sy > LH + r) continue;
      const g = lx.createRadialGradient(sx, sy, 0, sx, sy, r);
      g.addColorStop(0, `rgba(0,0,0,${L.i})`); g.addColorStop(0.45, `rgba(0,0,0,${L.i * 0.55})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      lx.fillStyle = g; lx.fillRect(sx - r, sy - r, r * 2, r * 2);
    }
    // glowing ores punch through the dark
    for (let i = 0; i < this.glowOres.length; i += 3) {
      const mi = this.glowOres[i + 2];
      if (mi < 0) continue;
      const m = MATERIALS[mi];
      const sx = this.wx2sx(this.glowOres[i]) * f, sy = this.wy2sy(this.glowOres[i + 1]) * f, r = (0.9 + m.glow * 1.6) * TILE * sc;
      const g = lx.createRadialGradient(sx, sy, 0, sx, sy, r);
      g.addColorStop(0, `rgba(0,0,0,${0.35 + m.glow * 0.45})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      lx.fillStyle = g; lx.fillRect(sx - r, sy - r, r * 2, r * 2);
    }
    x.drawImage(this.light, 0, 0, this.W, this.H);
  },
  drawGlows(x, t) {
    x.save(); x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.glowOres.length; i += 3) {
      const gx = this.glowOres[i], gy = this.glowOres[i + 1], mi = this.glowOres[i + 2];
      if (mi === -1) { const g = x.createRadialGradient(gx, gy, 0, gx, gy, 40); g.addColorStop(0, 'rgba(255,230,160,0.45)'); g.addColorStop(1, 'rgba(255,230,160,0)'); x.fillStyle = g; x.fillRect(gx - 40, gy - 40, 80, 80); continue; }
      if (mi === -2) continue;
      const m = MATERIALS[mi];
      const pulse = 0.75 + 0.25 * Math.sin(t * 2.6 + gx * 0.01 + gy * 0.013);
      const r = 30 + m.glow * 46;
      const g = x.createRadialGradient(gx, gy, 0, gx, gy, r);
      g.addColorStop(0, rgba(m.c1, 0.42 * m.glow * pulse)); g.addColorStop(1, rgba(m.c1, 0));
      x.fillStyle = g; x.fillRect(gx - r, gy - r, r * 2, r * 2);
      if (Math.random() < 0.02 * m.glow) FX.glints(gx, gy, m.c3, 1, 26);
    }
    // laser beam (one per block for the multi-beam cutters)
    const T = TOOLS[G.equipped];
    if (T.kind === 'laser' && Player.mine.active && Player.mine.tgt) {
      const P = Player, sx = P.x + P.facing * 34, sy = P.y - 33 + Math.sin(Player.mine.aim) * 30;
      Player.areaCells(Player.mine.tgt).forEach((tg, i) => {
        const ex = (tg.tx + 0.5) * TILE + rand(-6, 6), ey = (tg.ty + 0.5) * TILE + rand(-6, 6), k = i ? 0.7 : 1;
        x.lineCap = 'round';
        x.strokeStyle = rgba(T.glow, 0.35 * k); x.lineWidth = 14 * k; x.beginPath(); x.moveTo(sx, sy); x.lineTo(ex, ey); x.stroke();
        x.strokeStyle = rgba(T.glow, 0.8 * k); x.lineWidth = 6 * k; x.stroke();
        x.strokeStyle = 'rgba(255,255,255,0.95)'; x.lineWidth = 2; x.stroke();
        const g = x.createRadialGradient(ex, ey, 0, ex, ey, 34); g.addColorStop(0, rgba('#ffffff', 0.8)); g.addColorStop(0.4, rgba(T.glow, 0.5)); g.addColorStop(1, rgba(T.glow, 0));
        x.fillStyle = g; x.fillRect(ex - 34, ey - 34, 68, 68);
      });
    }
    // glowing parts of driven machines
    for (const m of this.mechGlows || []) { x.save(); x.translate(m.x, m.y); drawMech(x, m.ti, m.s); x.restore(); }
    // lamp posts at night
    for (const L of this.lights) if (L.lamp) { const [lx2, ly2] = L.lamp; const g = x.createRadialGradient(lx2, ly2, 0, lx2, ly2, 46); g.addColorStop(0, `rgba(255,220,140,${0.5 * L.i})`); g.addColorStop(1, 'rgba(255,220,140,0)'); x.fillStyle = g; x.fillRect(lx2 - 46, ly2 - 46, 92, 92); }
    x.restore();
  },

  /* ---------------- overlays ---------------- */
  drawTargets(x, t) {
    const P = Player, m = Input.mouse;
    let hover = null;
    if (m.over && !UI.isPanelOpen() && !P.carrying) {
      const mx = Math.floor(m.wx / TILE), my = Math.floor(m.wy / TILE);
      const dx = mx - P.cellX(), dy = my - P.cellY();
      const inElevOk = P.inElev >= 0 && mx === World.shaft(P.inElev) - 1 && my === Math.round(Elevators.cars[P.inElev].y);
      if ((P.inElev < 0 && Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && (dx || dy)) || inElevOk) {
        if (World.isMinable(mx, my, G.plotsOwned)) hover = { tx: mx, ty: my };
      }
    }
    const tg = P.mine.tgt || hover;
    if (!tg || tg.npc) return;
    const X = tg.tx * TILE, Y = tg.ty * TILE, a = P.mine.tgt ? 0.95 : 0.5 + 0.2 * Math.sin(t * 6);
    const s = 14, inset = P.mine.tgt ? 2 + Math.sin(t * 20) : 3;
    x.lineCap = 'round';
    P.areaCells(tg).forEach((c, i) => {
      const X2 = c.tx * TILE, Y2 = c.ty * TILE, s2 = i ? 10 : s;
      x.strokeStyle = `rgba(255,255,255,${i ? a * 0.55 : a})`; x.lineWidth = i ? 2 : 3;
      x.beginPath();
      x.moveTo(X2 + inset, Y2 + inset + s2); x.lineTo(X2 + inset, Y2 + inset); x.lineTo(X2 + inset + s2, Y2 + inset);
      x.moveTo(X2 + TILE - inset - s2, Y2 + inset); x.lineTo(X2 + TILE - inset, Y2 + inset); x.lineTo(X2 + TILE - inset, Y2 + inset + s2);
      x.moveTo(X2 + inset, Y2 + TILE - inset - s2); x.lineTo(X2 + inset, Y2 + TILE - inset); x.lineTo(X2 + inset + s2, Y2 + TILE - inset);
      x.moveTo(X2 + TILE - inset - s2, Y2 + TILE - inset); x.lineTo(X2 + TILE - inset, Y2 + TILE - inset); x.lineTo(X2 + TILE - inset, Y2 + TILE - inset - s2);
      x.stroke();
    });
    // HP bar while mining
    if (P.mine.tgt) {
      const p = World.holeAt(tg.tx);
      if (p >= 0) {
        const c = tg.tx - World.hole0(p), e = P.dmg.get(p * 1e8 + tg.ty * 8 + c);
        const hp = World.blockHP(p, c, tg.ty), frac = e ? clamp(1 - e.d / hp, 0, 1) : 1;
        x.fillStyle = 'rgba(0,0,0,0.6)'; rrect(x, X + 8, Y - 12, TILE - 16, 7, 3); x.fill();
        x.fillStyle = frac > 0.5 ? '#3dff7a' : frac > 0.25 ? '#ffd23f' : '#ff5d5d'; rrect(x, X + 9, Y - 11, (TILE - 18) * frac, 5, 2.5); x.fill();
      }
    }
  },
  drawBubbles(x, t) {
    for (const n of NPCs.list) {
      if (!n.bubble) continue;
      const bx = n.x, by = n.y - (n.d.id === 'merchant' ? 92 : 72);
      this.bubble(x, bx, by, n.bubble.text, Math.min(1, (4.5 - n.bubble.t) * 6, n.bubble.t * 3));
    }
    const pb = Player.bubble;
    if (pb && Player.inElev < 0) this.bubble(x, Player.x, Player.y - 74, pb.text, Math.min(1, (1.9 - pb.t) * 8, pb.t * 4), true);
    const it = Game.interaction;
    if (it && it.wx !== undefined) {
      const bob = Math.sin(t * 5) * 4;
      const X = it.wx, Y = it.wy + bob, hw = Touch.on ? 26 : 15; // phones show "TAP" instead of the E key
      rrect(x, X - hw, Y - 15, hw * 2, 30, 7); x.fillStyle = '#f4f1e8'; x.fill();
      x.fillStyle = '#c9c2b0'; x.fillRect(X - hw, Y + 9, hw * 2, 6);
      x.strokeStyle = '#1b1f26'; x.lineWidth = 2; rrect(x, X - hw, Y - 15, hw * 2, 30, 7); x.stroke();
      this.text(x, Touch.on ? 'TAP' : 'E', X, Y - 1, Touch.on ? 15 : 18, '#1b1f26');
    }
  },
  bubble(x, bx, by, text, a, loud = false) {
    x.save(); x.globalAlpha = clamp(a, 0, 1);
    x.font = loud ? "900 16px Nunito, 'Segoe UI', Arial, sans-serif" : "800 13px Nunito, 'Segoe UI', sans-serif";
    if (/[\u0590-\u05FF]/.test(text)) x.direction = 'rtl'; // Hebrew reads right to left
    const words = text.split(' '), lines = [];
    let cur = '';
    for (const w of words) { const tst = cur ? cur + ' ' + w : w; if (x.measureText(tst).width > 190 && cur) { lines.push(cur); cur = w; } else cur = tst; }
    lines.push(cur);
    const w = Math.max(...lines.map((l) => x.measureText(l).width)) + 22, h = lines.length * 17 + 14;
    rrect(x, bx - w / 2, by - h, w, h, 10); x.fillStyle = loud ? '#ffe45c' : '#fbf8f1'; x.fill();
    x.beginPath(); x.moveTo(bx - 8, by - 1); x.lineTo(bx, by + 10); x.lineTo(bx + 8, by - 1); x.fill();
    x.strokeStyle = '#2b2f36'; x.lineWidth = 2; rrect(x, bx - w / 2, by - h, w, h, 10); x.stroke();
    x.fillStyle = '#1b1f26'; x.textAlign = 'center'; x.textBaseline = 'middle';
    lines.forEach((l, i) => x.fillText(l, bx, by - h + 15 + i * 17));
    x.restore();
  },
  drawSpeedLines(x, t) {
    if (Player.inElev < 0) return;
    const v = Math.abs(Elevators.cars[Player.inElev].v);
    if (v < 9) return;
    const a = clamp((v - 9) / 30, 0, 0.5);
    x.strokeStyle = `rgba(255,255,255,${a})`; x.lineWidth = 2;
    const rng = mulberry32(((t * 30) | 0) + 1);
    for (let i = 0; i < 24; i++) {
      const sx = rng() * this.W, sy = rng() * this.H, len = 40 + rng() * 120 * (v / 30);
      x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx, sy + len); x.stroke();
    }
  },
  drawNav(x, t) {
    const nav = G.nav;
    if (!nav) return;
    const sx = this.wx2sx(nav.x), sy = this.wy2sy(nav.y ?? -40);
    const label = `${nav.label} · ${Math.round(Math.abs(nav.x - Player.x) / TILE)} m`;
    x.font = "900 14px Nunito, 'Segoe UI', sans-serif";
    const tw = x.measureText(label).width + 24;
    if (sx > 60 && sx < this.W - 60 && sy > 60 && sy < this.H - 60) {
      const bob = Math.sin(t * 5) * 6, ay = sy - 120 + bob;
      x.fillStyle = '#ffb43a'; poly(x, [[sx - 16, ay], [sx + 16, ay], [sx, ay + 22]]); x.fill();
      x.strokeStyle = '#1b1f26'; x.lineWidth = 2; x.stroke();
      rrect(x, sx - tw / 2, ay - 36, tw, 26, 13); x.fillStyle = 'rgba(20,25,33,0.9)'; x.fill();
      x.fillStyle = '#ffb43a'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, sx, ay - 23);
    } else {
      const right = sx > this.W / 2, ex = right ? this.W - 30 : 30, ey = this.H * 0.48;
      const bob = Math.sin(t * 6) * 5 * (right ? 1 : -1);
      x.fillStyle = '#ffb43a';
      poly(x, right ? [[ex - 22 + bob, ey - 18], [ex + bob, ey], [ex - 22 + bob, ey + 18]] : [[ex + 22 + bob, ey - 18], [ex + bob, ey], [ex + 22 + bob, ey + 18]]);
      x.fill(); x.strokeStyle = '#1b1f26'; x.lineWidth = 2; x.stroke();
      const lx2 = right ? ex - 34 - tw : ex + 34;
      rrect(x, lx2, ey - 13, tw, 26, 13); x.fillStyle = 'rgba(20,25,33,0.9)'; x.fill();
      x.fillStyle = '#ffb43a'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, lx2 + tw / 2, ey);
    }
  },
};
