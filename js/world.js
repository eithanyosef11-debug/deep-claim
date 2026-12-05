'use strict';
/* ==========================================================================
   Deep Claim — world layout, ground generation, dug-cell storage
   Layout (tiles): hub to the left of x=0, then plots in ONE horizontal row.
   Each plot (10 wide): [wall][ hole x5 ][shaft][ deck x3 ]
   ========================================================================== */

const HOLE_W = 5;
const PLOT_W = 10;
const HUB_LEFT = -50;
const PLOT_COUNT = PLOTS.length;
const WORLD_RIGHT = PLOT_COUNT * PLOT_W + 8;
/* online "own plots" rooms put each friend's claim row to the right of yours, ROW_SPAN tiles apart */
const ROW_SPAN = WORLD_RIGHT;
const FULL_ROW = (1 << HOLE_W) - 1;
const B32 = '0123456789abcdefghijklmnopqrstuv';

/* hub buildings: x = left edge (tiles), w = width (tiles) */
const BUILDINGS = {
  armory: { x: -46, w: 5, h: 4.4, name: 'Weapon Shop', key: 'armory' },
  upgrades: { x: -37, w: 5, h: 4.2, name: 'Upgrade Station', key: 'upgrades' },
  workshop: { x: -29, w: 6, h: 4.6, name: 'Machine Workshop', key: 'workshop' },
  shop: { x: -20, w: 5, h: 4.4, name: 'Equipment Shop', key: 'shop' },
  sell: { x: -11, w: 4, h: 3.4, name: 'Selling Stand', key: 'sell' },
};

const World = {
  plots: [],
  luckMult: 1,

  init() { this.plots = PLOTS.map(() => this.newPlot()); },
  /* right edge of the walkable world: grows when friends' claims sit beside yours */
  right() { return typeof Net !== 'undefined' && Net.swapping ? ROW_SPAN : ROW_SPAN * (1 + (typeof Net !== 'undefined' ? Net.rowCount() : 0)); },
  newPlot() { return { dug: new Uint8Array(256), clearedTo: 0, maxDug: -1, cache: [] }; },

  x0: (i) => i * PLOT_W,
  hole0: (i) => i * PLOT_W + 1,
  shaft: (i) => i * PLOT_W + 1 + HOLE_W,
  plotOfX(tx) { if (tx < 0) return -1; const i = Math.floor(tx / PLOT_W); return i < PLOT_COUNT ? i : -1; },
  holeAt(tx) {
    if (tx < 0) return -1;
    const i = Math.floor(tx / PLOT_W);
    if (i >= PLOT_COUNT) return -1;
    const c = tx - i * PLOT_W - 1;
    return c >= 0 && c < HOLE_W ? i : -1;
  },
  isShaft(tx) { if (tx < 0) return -1; const i = Math.floor(tx / PLOT_W); return i < PLOT_COUNT && tx - i * PLOT_W === 1 + HOLE_W ? i : -1; },

  isDug(p, c, r) {
    if (r < 0) return true;
    const pl = this.plots[p];
    if (r >= pl.dug.length) return false;
    return (pl.dug[r] >> c) & 1;
  },
  setDug(p, c, r) {
    const pl = this.plots[p];
    if (r >= pl.dug.length) {
      let n = pl.dug.length;
      while (n <= r) n *= 2;
      const a = new Uint8Array(n); a.set(pl.dug); pl.dug = a;
    }
    pl.dug[r] |= 1 << c;
    if (r > pl.maxDug) pl.maxDug = r;
    while (pl.clearedTo < pl.dug.length && pl.dug[pl.clearedTo] === FULL_ROW) pl.clearedTo++;
  },
  /* solidity used by player physics */
  isSolid(tx, ty) {
    if (tx < HUB_LEFT || tx >= this.right()) return true;
    if (ty < 0) return false;
    if (tx >= ROW_SPAN) return Net.solidAt(tx, ty);
    const p = this.holeAt(tx);
    if (p < 0) return true;
    return !this.isDug(p, tx - this.hole0(p), ty);
  },
  /* a cell the player may mine */
  isMinable(tx, ty, owned) {
    if (ty < 0) return false;
    const p = this.holeAt(tx);
    if (p < 0 || p >= owned) return false;
    return !this.isDug(p, tx - this.hole0(p), ty);
  },

  /* ---------- generation (deterministic, cached per row) ---------- */
  row(p, r) {
    const pl = this.plots[p];
    let row = pl.cache[r];
    if (!row) { row = pl.cache[r] = new Int8Array(HOLE_W * 2).fill(-1); }
    return row;
  },
  matAt(p, c, r) {
    const row = this.row(p, r);
    if (row[c] < 0) row[c] = this.gen(p, c, r);
    return row[c];
  },
  fillerAt(p, c, r) {
    const row = this.row(p, r);
    const k = HOLE_W + c;
    if (row[k] < 0) row[k] = this.fillerGen(p * 7 + 3, c, r);
    return row[k];
  },
  fillerGen(seed, c, r) {
    if (r < 3) return FILLER_IDX[0];
    const d = r + (noise1(r * 0.08 + c * 0.9, 300 + seed) - 0.5) * 7;
    let res = FILLER_IDX[0];
    for (const fi of FILLER_IDX) if (d >= MATERIALS[fi].from) res = fi;
    return res;
  },
  gen(p, c, r) {
    const fi = this.fillerAt(p, c, r);
    if (r < 3) return fi;
    const P = PLOTS[p];
    const h = hash3(p * 7919 + 13, c, r);
    let acc = 0;
    for (const oi of ORE_ROLL) {
      const o = MATERIALS[oi];
      const md = Math.max(3, o.min * P.depthScale);
      if (r < md) continue;
      let ch = o.chance * Math.min(1, 0.35 + ((r - md) / 40) * 0.65);
      const fade = o.fade * P.depthScale;
      if (r > fade) ch *= Math.max(0.12, 1 - (r - fade) / fade);
      if (P.bias === o.id) ch *= 3;
      ch *= 0.35 + 1.3 * noise2(c * 0.55 + oi * 31.7, r * 0.22 + oi * 17.3, 900 + p);
      acc += ch * this.luckMult;
      if (h < acc) return oi;
    }
    return fi;
  },
  setLuck(level) {
    const m = (1 + 0.08 * level);
    if (m !== this.luckMult) { this.luckMult = m; this.plots.forEach((pl) => { pl.cache = []; }); }
  },
  blockHP(p, c, r) {
    const m = MATERIALS[this.matAt(p, c, r)];
    const base = MATERIALS[this.fillerAt(p, c, r)].hp * hpDepthFactor(r) * PLOTS[p].hard;
    return m.kind === 'ore' ? base * m.hpMul : base;
  },
  blockValue(p, c, r) {
    return MATERIALS[this.matAt(p, c, r)].value * valueDepthFactor(r) * PLOTS[p].valueMult;
  },
  /* filler used to paint non-diggable ground around the plots */
  groundFiller(tx, r) { return this.fillerGen(11, tx, r); },
  layerName(r) {
    let res = MATERIALS[FILLER_IDX[0]];
    for (const fi of FILLER_IDX) if (r >= MATERIALS[fi].from) res = MATERIALS[fi];
    return res.layer;
  },

  /* ---------- save / load ---------- */
  serialize() {
    return this.plots.map((pl) => {
      let s = '';
      for (let r = pl.clearedTo; r <= pl.maxDug; r++) s += B32[pl.dug[r] || 0];
      return { c: pl.clearedTo, m: s };
    });
  },
  load(arr) { this.plots = this.buildPlots(arr); },
  /* plots from saved data (also used for friends' claims online) */
  buildPlots(arr) {
    const plots = PLOTS.map(() => this.newPlot());
    if (!Array.isArray(arr)) return plots;
    arr.forEach((d, p) => {
      if (!d || p >= PLOT_COUNT) return;
      const pl = plots[p];
      const cleared = Math.min(100000, Math.max(0, d.c | 0));
      const s = typeof d.m === 'string' ? d.m : '';
      const need = cleared + s.length + 1;
      let n = 256; while (n <= need) n *= 2;
      pl.dug = new Uint8Array(n);
      for (let r = 0; r < cleared; r++) pl.dug[r] = FULL_ROW;
      for (let i = 0; i < s.length; i++) pl.dug[cleared + i] = Math.max(0, B32.indexOf(s[i])) & FULL_ROW;
      pl.maxDug = -1;
      for (let r = need - 1; r >= 0; r--) if (pl.dug[r]) { pl.maxDug = r; break; }
      pl.clearedTo = 0;
      while (pl.clearedTo < pl.dug.length && pl.dug[pl.clearedTo] === FULL_ROW) pl.clearedTo++;
    });
    return plots;
  },
  /* compact text form of the dug cells, sent to friends online: "cleared.rows|cleared.rows|..." */
  dugText(plots = this.plots, budget = 2400) {
    const parts = plots.map((pl) => {
      let s = '';
      for (let r = pl.clearedTo; r <= pl.maxDug; r++) s += B32[pl.dug[r] || 0];
      return [pl.clearedTo, s];
    });
    // keep it small: trim the deepest loose rows of the longest plots first
    let total = parts.reduce((n, q) => n + q[1].length, 0);
    while (total > budget) {
      let big = parts[0];
      for (const q of parts) if (q[1].length > big[1].length) big = q;
      const cut = Math.min(big[1].length, Math.max(16, total - budget));
      big[1] = big[1].slice(0, big[1].length - cut); total -= cut;
    }
    let n = parts.length; while (n > 1 && !parts[n - 1][0] && !parts[n - 1][1]) n--;
    return parts.slice(0, n).map((q) => q[0] + '.' + q[1]).join('|');
  },
  parseDug(txt) {
    if (typeof txt !== 'string' || txt.length > 20000) return [];
    return txt.split('|').slice(0, PLOT_COUNT).map((q) => {
      const i = q.indexOf('.');
      return i < 0 ? null : { c: parseInt(q.slice(0, i), 10) || 0, m: q.slice(i + 1).replace(/[^0-9a-v]/g, '') };
    });
  },
  /* add a friend's dug cells to these plots (dug cells only ever grow, so order never matters) */
  mergeDug(arr, plots = this.plots) {
    const saved = this.plots; this.plots = plots;
    let changed = false;
    try {
      arr.forEach((d, p) => {
        if (!d || p >= PLOT_COUNT) return;
        const pl = plots[p], cleared = Math.min(100000, Math.max(0, d.c | 0));
        const bitsAt = (r) => (r < cleared ? FULL_ROW : r - cleared < d.m.length ? Math.max(0, B32.indexOf(d.m[r - cleared])) & FULL_ROW : 0);
        const end = cleared + d.m.length;
        for (let r = pl.clearedTo; r < end; r++) {
          const have = r < pl.dug.length ? pl.dug[r] : 0, add = bitsAt(r) & ~have;
          if (!add) continue;
          for (let c = 0; c < HOLE_W; c++) if ((add >> c) & 1) this.setDug(p, c, r);
          changed = true;
        }
      });
    } finally { this.plots = saved; }
    return changed;
  },
};
