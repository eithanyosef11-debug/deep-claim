'use strict';
/* ==========================================================================
   Deep Claim — procedural art: block textures, 3D gems, tools, characters,
   machines, and cached UI icons. Everything is drawn in code.
   ========================================================================== */

function poly(x, pts) {
  x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) x.lineTo(pts[i][0], pts[i][1]);
  x.closePath();
}
function blobPts(cx, cy, r, rng, k = 7, j = 0.4) {
  const pts = [], a0 = rng() * TAU;
  for (let i = 0; i < k; i++) {
    const a = a0 + (i / k) * TAU, rr = r * (1 - j / 2 + rng() * j);
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  return pts;
}
function rrect(x, X, Y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  x.beginPath();
  x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r);
  x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath();
}
function circle(x, cx, cy, r) { x.beginPath(); x.arc(cx, cy, r, 0, TAU); }
function star4(x, cx, cy, r) {
  x.beginPath();
  x.moveTo(cx, cy - r); x.quadraticCurveTo(cx, cy, cx + r, cy); x.quadraticCurveTo(cx, cy, cx, cy + r);
  x.quadraticCurveTo(cx, cy, cx - r, cy); x.quadraticCurveTo(cx, cy, cx, cy - r); x.closePath();
}

/* a filled 5-point star (the dizzy stars over a knocked-out head) */
function star(x, cx, cy, r, ri) {
  x.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? ri : r; x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); }
  x.closePath(); x.fill();
}

/* ---------------- gem / ore 2D shapes (used in block textures) ---------------- */
function drawHexGem(x, cx, cy, r, o, rot = 0) {
  const k = 6, outer = [], inner = [];
  for (let j = 0; j < k; j++) {
    const a = rot + (j / k) * TAU;
    outer.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    inner.push([cx + Math.cos(a) * r * 0.52, cy + Math.sin(a) * r * 0.52]);
  }
  poly(x, outer.map(([a, b]) => [a + 1.5, b + 2])); x.fillStyle = 'rgba(0,0,0,0.35)'; x.fill();
  for (let j = 0; j < k; j++) {
    const a = outer[j], b = outer[(j + 1) % k], c = inner[(j + 1) % k], d = inner[j];
    poly(x, [a, b, c, d]);
    const mid = rot + ((j + 0.5) / k) * TAU;
    const light = 0.5 + 0.5 * Math.cos(mid + 2.3);
    x.fillStyle = light > 0.5 ? mixHex(o.c1, o.c3, (light - 0.5) * 1.6) : mixHex(o.c2, o.c1, light * 2);
    x.fill();
  }
  poly(x, inner);
  const g = x.createLinearGradient(cx - r * 0.5, cy - r * 0.5, cx + r * 0.5, cy + r * 0.5);
  g.addColorStop(0, o.c3); g.addColorStop(1, o.c1);
  x.fillStyle = g; x.fill();
  poly(x, outer); x.strokeStyle = shade(o.c2, -0.45); x.lineWidth = 1.3; x.stroke();
  x.fillStyle = 'rgba(255,255,255,0.85)'; star4(x, cx - r * 0.25, cy - r * 0.3, r * 0.28); x.fill();
}
function drawBrilliant(x, cx, cy, r, o) {
  const top = cy - r * 0.55, gird = cy - r * 0.08, bot = cy + r * 0.92, w = r, tw = r * 0.55;
  poly(x, [[cx - w + 1.5, gird + 2], [cx + w + 1.5, gird + 2], [cx + 1.5, bot + 2]]); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fill();
  poly(x, [[cx - tw, top], [cx + tw, top], [cx + w, gird], [cx - w, gird]]);
  let g = x.createLinearGradient(cx, top, cx, gird); g.addColorStop(0, '#ffffff'); g.addColorStop(1, o.c1);
  x.fillStyle = g; x.fill();
  poly(x, [[cx - w, gird], [cx + w, gird], [cx, bot]]);
  g = x.createLinearGradient(cx - w, gird, cx + w, bot); g.addColorStop(0, o.c3); g.addColorStop(0.5, o.c1); g.addColorStop(1, o.c2);
  x.fillStyle = g; x.fill();
  x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 0.9;
  x.beginPath();
  x.moveTo(cx - tw, top); x.lineTo(cx - w * 0.45, gird); x.lineTo(cx, top); x.lineTo(cx + w * 0.45, gird); x.lineTo(cx + tw, top);
  x.moveTo(cx - w, gird); x.lineTo(cx, bot); x.lineTo(cx + w, gird);
  x.moveTo(cx - w * 0.45, gird); x.lineTo(cx, bot); x.lineTo(cx + w * 0.45, gird);
  x.stroke();
  poly(x, [[cx - tw, top], [cx + tw, top], [cx + w, gird], [cx, bot], [cx - w, gird]]);
  x.strokeStyle = shade(o.c2, -0.4); x.lineWidth = 1.2; x.stroke();
  x.fillStyle = '#ffffff'; star4(x, cx - r * 0.3, top + r * 0.15, r * 0.35); x.fill();
}
function drawShard(x, bx, by, len, wid, ang, o) {
  x.save(); x.translate(bx, by); x.rotate(ang);
  const pts = [[-wid, 0], [-wid, -len * 0.72], [0, -len], [wid, -len * 0.72], [wid, 0]];
  poly(x, pts);
  const g = x.createLinearGradient(-wid, 0, wid, 0);
  g.addColorStop(0, o.c2); g.addColorStop(0.5, o.c1); g.addColorStop(1, o.c3);
  x.fillStyle = g; x.fill();
  poly(x, [[0, 0], [0, -len], [wid, -len * 0.72], [wid, 0]]); x.fillStyle = 'rgba(255,255,255,0.2)'; x.fill();
  poly(x, pts); x.strokeStyle = shade(o.c2, -0.4); x.lineWidth = 1.1; x.stroke();
  x.beginPath(); x.moveTo(0, -2); x.lineTo(0, -len + 2); x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = 0.8; x.stroke();
  x.restore();
}
function drawNugget(x, cx, cy, r, o, rng, k = 7, j = 0.45) {
  const pts = blobPts(cx, cy, r, rng, k, j);
  poly(x, pts.map(([a, b]) => [a + 1.5, b + 2])); x.fillStyle = 'rgba(0,0,0,0.35)'; x.fill();
  poly(x, pts);
  const g = x.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  g.addColorStop(0, o.c3); g.addColorStop(0.45, o.c1); g.addColorStop(1, o.c2);
  x.fillStyle = g; x.fill();
  x.strokeStyle = shade(o.c2, -0.35); x.lineWidth = 1.2; x.stroke();
  x.fillStyle = 'rgba(255,255,255,0.55)';
  x.beginPath(); x.ellipse(cx - r * 0.3, cy - r * 0.35, r * 0.3, r * 0.16, -0.6, 0, TAU); x.fill();
}
function drawSingularity(x, cx, cy, r, o) {
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, r * 1.4);
  g.addColorStop(0, '#000000'); g.addColorStop(0.55, '#06000c'); g.addColorStop(0.72, o.c1); g.addColorStop(1, rgba(o.c1, 0));
  x.fillStyle = g; circle(x, cx, cy, r * 1.4); x.fill();
  x.save(); x.translate(cx, cy); x.rotate(-0.4);
  x.strokeStyle = o.c3; x.lineWidth = 1.6; x.beginPath(); x.ellipse(0, 0, r * 1.5, r * 0.45, 0, 0, TAU); x.stroke();
  x.strokeStyle = o.c1; x.lineWidth = 3; x.globalAlpha = 0.6; x.beginPath(); x.ellipse(0, 0, r * 1.3, r * 0.36, 0, 0, TAU); x.stroke();
  x.restore(); x.globalAlpha = 1;
  x.fillStyle = '#000'; circle(x, cx, cy, r * 0.5); x.fill();
}

/* ---------------- textures ---------------- */
const Tex = {
  cache: new Map(),
  canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; },
  get(key, make) { let c = this.cache.get(key); if (!c) { c = make(); this.cache.set(key, c); } return c; },

  block(p, fi, oi, v) { return this.get(`b${p}|${fi}|${oi}|${v}`, () => this.makeBlock(p, fi, oi, v)); },
  back(p, fi, v) { return this.get(`k${p}|${fi}|${v}`, () => this.makeBack(p, fi, v)); },
  ground(fi, v) { return this.get(`g${fi}|${v}`, () => this.makeGround(fi, v)); },
  wall(v) { return this.get(`w${v}`, () => this.makeWall(v)); },
  crack(stage) { return this.get(`c${stage}`, () => this.makeCrack(stage)); },

  makeBlock(p, fi, oi, v) {
    const c = this.canvas(TILE, TILE), x = c.getContext('2d');
    const rng = mulberry32(hashInt(p * 9973 + fi * 131 + (oi + 1) * 17 + v * 7 + 1));
    this.paintFiller(x, MATERIALS[fi], p >= 0 ? PLOTS[p].tint : null, rng);
    if (oi >= 0) this.paintOre(x, MATERIALS[oi], rng);
    this.bevel(x);
    return c;
  },
  makeBack(p, fi, v) {
    const c = this.canvas(TILE, TILE), x = c.getContext('2d');
    const rng = mulberry32(hashInt(p * 31 + fi * 977 + v * 13 + 99));
    this.paintFiller(x, MATERIALS[fi], p >= 0 ? PLOTS[p].tint : null, rng);
    x.fillStyle = 'rgba(8,6,12,0.55)'; x.fillRect(0, 0, TILE, TILE);
    return c;
  },
  makeGround(fi, v) {
    const c = this.canvas(TILE, TILE), x = c.getContext('2d');
    const rng = mulberry32(hashInt(fi * 4111 + v * 37 + 5));
    this.paintFiller(x, MATERIALS[fi], '#3b3027', rng);
    x.fillStyle = 'rgba(10,8,6,0.22)'; x.fillRect(0, 0, TILE, TILE);
    // embedded stones
    for (let i = 0; i < 2; i++) {
      const pts = blobPts(8 + rng() * 48, 8 + rng() * 48, 3 + rng() * 5, rng, 6, 0.5);
      poly(x, pts); x.fillStyle = 'rgba(120,110,100,0.35)'; x.fill();
    }
    return c;
  },
  makeWall(v) {
    const S = TILE, c = this.canvas(S, S), x = c.getContext('2d');
    const rng = mulberry32(v * 77 + 3);
    const g = x.createLinearGradient(0, 0, S, 0);
    g.addColorStop(0, '#4c5057'); g.addColorStop(0.5, '#6a6e76'); g.addColorStop(1, '#45484e');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 60; i++) { x.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.08)'; x.fillRect(rng() * S, rng() * S, 2, 2); }
    x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, S - 3, S, 3);
    x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(0, 0, S, 2);
    [[10, 12], [S - 10, 12], [10, S - 14], [S - 10, S - 14]].forEach(([bx, by]) => {
      circle(x, bx, by, 3.2); x.fillStyle = '#2f3237'; x.fill();
      circle(x, bx - 0.8, by - 0.8, 1.6); x.fillStyle = '#9aa0a8'; x.fill();
    });
    x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(S / 2 - 2, 0, 4, S);
    return c;
  },
  makeCrack(stage) {
    const S = TILE, c = this.canvas(S, S), x = c.getContext('2d');
    const rng = mulberry32(stage * 1013 + 7);
    const branches = 2 + stage * 2;
    x.lineCap = 'round'; x.lineJoin = 'round';
    for (let b = 0; b < branches; b++) {
      let px = S / 2 + (rng() - 0.5) * 10, py = S / 2 + (rng() - 0.5) * 10;
      let a = rng() * TAU;
      const segs = 2 + stage;
      const pts = [[px, py]];
      for (let s = 0; s < segs; s++) {
        a += (rng() - 0.5) * 1.1;
        const l = 4 + rng() * (3 + stage * 1.5);
        px = clamp(px + Math.cos(a) * l, 1, S - 1); py = clamp(py + Math.sin(a) * l, 1, S - 1);
        pts.push([px, py]);
      }
      x.beginPath(); x.moveTo(pts[0][0] + 1, pts[0][1] + 1);
      pts.forEach(([a1, b1]) => x.lineTo(a1 + 1, b1 + 1));
      x.strokeStyle = 'rgba(255,255,255,0.18)'; x.lineWidth = 1.4; x.stroke();
      x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
      pts.forEach(([a1, b1]) => x.lineTo(a1, b1));
      x.strokeStyle = 'rgba(0,0,0,0.78)'; x.lineWidth = 1.2 + stage * 0.35; x.stroke();
    }
    return c;
  },

  paintFiller(x, m, tint, rng) {
    const S = TILE, st = m.style;
    const glowy = st === 'magma' || st === 'abyss' || st === 'void' || st === 'star';
    const c1 = tint ? mixHex(m.c1, tint, 0.24) : m.c1;
    const c2 = tint ? mixHex(m.c2, tint, 0.18) : m.c2;
    const c3 = glowy ? m.c3 : tint ? mixHex(m.c3, tint, 0.2) : m.c3;
    const spk = glowy ? shade(c1, 0.22) : c3;
    const g = x.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, shade(c1, 0.07)); g.addColorStop(1, shade(c1, -0.1));
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 7; i++) {
      poly(x, blobPts(rng() * S, rng() * S, 5 + rng() * 11, rng));
      x.fillStyle = rgba(rng() < 0.5 ? c2 : shade(c1, 0.14), 0.22); x.fill();
    }
    for (let i = 0; i < 85; i++) {
      const s = 1 + ((rng() * 3) | 0);
      x.fillStyle = rgba(rng() < 0.55 ? c2 : spk, 0.22 + rng() * 0.4);
      x.fillRect((rng() * S) | 0, (rng() * S) | 0, s, s);
    }
    switch (st) {
      case 'dirt': {
        for (let i = 0; i < 4; i++) {
          const px = 6 + rng() * 52, py = 6 + rng() * 52, r = 2 + rng() * 3.5;
          x.fillStyle = mixHex(c2, '#8a8580', 0.55);
          x.beginPath(); x.ellipse(px, py, r * 1.3, r, rng() * 3, 0, TAU); x.fill();
          x.fillStyle = 'rgba(255,255,255,0.25)'; x.beginPath(); x.ellipse(px - r * 0.3, py - r * 0.35, r * 0.5, r * 0.3, 0, 0, TAU); x.fill();
        }
        x.strokeStyle = rgba(c2, 0.7); x.lineWidth = 1.2;
        for (let i = 0; i < 2; i++) {
          let px = rng() * S, py = rng() * S; x.beginPath(); x.moveTo(px, py);
          for (let j = 0; j < 4; j++) { px += (rng() - 0.5) * 14; py += rng() * 8; x.lineTo(px, py); }
          x.stroke();
        }
        break;
      }
      case 'stone': {
        for (let i = 0; i < 4; i++) {
          poly(x, blobPts(rng() * S, rng() * S, 9 + rng() * 10, rng, 5, 0.6));
          x.fillStyle = rgba(rng() < 0.5 ? shade(c1, 0.2) : c2, 0.28); x.fill();
          x.strokeStyle = rgba(c2, 0.35); x.lineWidth = 1; x.stroke();
        }
        break;
      }
      case 'slate': {
        for (let i = 0; i < 6; i++) {
          const y = rng() * S, h = 2 + rng() * 4;
          x.fillStyle = rgba(rng() < 0.5 ? c2 : c3, 0.22); x.fillRect(0, y, S, h);
        }
        x.strokeStyle = rgba(c2, 0.6); x.lineWidth = 1;
        for (let i = 0; i < 3; i++) { const y = rng() * S; x.beginPath(); x.moveTo(rng() * 20, y); x.lineTo(30 + rng() * 34, y + (rng() - 0.5) * 4); x.stroke(); }
        break;
      }
      case 'basalt': {
        x.strokeStyle = rgba(c2, 0.85); x.lineWidth = 1.5;
        const cols = [0, 14 + rng() * 6, 32 + rng() * 6, 50 + rng() * 6];
        cols.forEach((cx) => { x.beginPath(); x.moveTo(cx, 0); x.lineTo(cx + (rng() - 0.5) * 3, S); x.stroke(); });
        for (let i = 0; i < 5; i++) { const cx = rng() * S, cy = rng() * S; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + 10, cy + 2); x.stroke(); }
        x.fillStyle = rgba(c3, 0.15); for (let i = 1; i < 4; i++) x.fillRect(cols[i] + 1, 0, 2, S);
        break;
      }
      case 'magma': {
        x.save(); x.shadowColor = c3; x.shadowBlur = 8; x.strokeStyle = c3; x.lineCap = 'round';
        for (let i = 0; i < 3; i++) {
          let px = rng() * S, py = rng() * S; x.lineWidth = 1.5 + rng() * 2;
          x.beginPath(); x.moveTo(px, py);
          for (let j = 0; j < 4; j++) { px += (rng() - 0.5) * 22; py += (rng() - 0.5) * 22; x.lineTo(px, py); }
          x.stroke();
        }
        x.fillStyle = '#ffd36b';
        for (let i = 0; i < 4; i++) { circle(x, rng() * S, rng() * S, 1 + rng() * 1.5); x.fill(); }
        x.restore();
        break;
      }
      case 'abyss': {
        x.save(); x.shadowColor = c3; x.shadowBlur = 6;
        for (let i = 0; i < 6; i++) { x.fillStyle = rgba(c3, 0.5 + rng() * 0.5); circle(x, rng() * S, rng() * S, 0.8 + rng() * 1.6); x.fill(); }
        x.restore();
        break;
      }
      case 'void': {
        x.strokeStyle = rgba(c3, 0.25); x.lineWidth = 2;
        x.beginPath(); x.arc(rng() * S, rng() * S, 10 + rng() * 14, rng() * 6, rng() * 6 + 2); x.stroke();
        x.save(); x.shadowColor = c3; x.shadowBlur = 5;
        for (let i = 0; i < 7; i++) { x.fillStyle = rng() < 0.4 ? '#ffffff' : c3; circle(x, rng() * S, rng() * S, 0.6 + rng() * 1.2); x.fill(); }
        x.restore();
        break;
      }
      case 'star': {
        for (let i = 0; i < 3; i++) { poly(x, blobPts(rng() * S, rng() * S, 10 + rng() * 10, rng)); x.fillStyle = rgba(rng() < 0.5 ? '#6a4cff' : '#2fb8ff', 0.14); x.fill(); }
        x.save(); x.shadowColor = '#ffffff'; x.shadowBlur = 6; x.fillStyle = '#ffffff';
        for (let i = 0; i < 5; i++) { star4(x, rng() * S, rng() * S, 1.5 + rng() * 2.5); x.fill(); }
        x.restore();
        break;
      }
    }
  },
  paintOre(x, o, rng) {
    const S = TILE;
    if (o.glow > 0.3) {
      const gg = x.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S * 0.6);
      gg.addColorStop(0, rgba(o.c1, 0.5 * o.glow)); gg.addColorStop(1, rgba(o.c1, 0));
      x.fillStyle = gg; x.fillRect(0, 0, S, S);
    }
    const spot = () => [12 + rng() * 40, 12 + rng() * 40];
    switch (o.style) {
      case 'coal': {
        const n = 4 + ((rng() * 3) | 0);
        for (let i = 0; i < n; i++) { const [cx, cy] = spot(); drawNugget(x, cx, cy, 5 + rng() * 4, o, rng, 5, 0.6); }
        break;
      }
      case 'metal': {
        const n = 3 + ((rng() * 3) | 0);
        for (let i = 0; i < n; i++) { const [cx, cy] = spot(); drawNugget(x, cx, cy, 5.5 + rng() * 5.5, o, rng); }
        x.fillStyle = '#ffffff';
        for (let i = 0; i < 3; i++) { const [cx, cy] = spot(); star4(x, cx, cy, 1.5 + rng() * 2); x.fill(); }
        break;
      }
      case 'gem': {
        const n = 2 + ((rng() * 2) | 0);
        const spots = [[20, 22], [44, 26], [30, 44], [16, 46], [46, 46]].sort(() => rng() - 0.5);
        for (let i = 0; i < n; i++) drawHexGem(x, spots[i][0] + (rng() - 0.5) * 5, spots[i][1] + (rng() - 0.5) * 5, 8 + rng() * 4, o, rng());
        break;
      }
      case 'diamond': {
        const spots = [[22, 24], [42, 38], [24, 46]].sort(() => rng() - 0.5);
        drawBrilliant(x, spots[0][0], spots[0][1], 11 + rng() * 2, o);
        drawBrilliant(x, spots[1][0], spots[1][1], 8 + rng() * 2, o);
        break;
      }
      case 'crystal': {
        const bx = 32 + (rng() - 0.5) * 10, by = 52;
        const n = 4 + ((rng() * 2) | 0);
        for (let i = 0; i < n; i++) {
          const a = (i / (n - 1) - 0.5) * 1.5 + (rng() - 0.5) * 0.2;
          drawShard(x, bx + (i - n / 2) * 3, by, 22 + rng() * 18, 4 + rng() * 2.5, a, o);
        }
        break;
      }
      case 'singularity': drawSingularity(x, 32, 32, 11, o); break;
    }
  },
  bevel(x) {
    const S = TILE;
    x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(0, 0, S, 2); x.fillRect(0, 0, 2, S);
    x.fillStyle = 'rgba(0,0,0,0.26)'; x.fillRect(0, S - 3, S, 3); x.fillRect(S - 3, 0, 3, S);
    x.strokeStyle = 'rgba(0,0,0,0.3)'; x.lineWidth = 1; x.strokeRect(0.5, 0.5, S - 1, S - 1);
  },
};

/* ---------------- 3D gem / rock renderer (real-time rotation) ---------------- */
const Gem3D = {
  meshes: {},
  gem() {
    if (this.meshes.gem) return this.meshes.gem;
    const V = [], F = [], n = 8;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; V.push([Math.cos(a) * 0.5, -0.55, Math.sin(a) * 0.5]); }
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU; V.push([Math.cos(a), -0.12, Math.sin(a)]); }
    V.push([0, 0.98, 0]);
    const cul = V.length - 1;
    F.push([...Array(n).keys()]);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      F.push([i, j, n + i]);
      F.push([n + i, j, n + j]);
      F.push([n + i, n + j, cul]);
    }
    // fix: crown triangles between girdle i and the next table vertex
    return (this.meshes.gem = { V, F });
  },
  shard() {
    if (this.meshes.shard) return this.meshes.shard;
    const V = [], F = [], n = 6;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; V.push([Math.cos(a) * 0.42, 0.75, Math.sin(a) * 0.42]); }
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; V.push([Math.cos(a) * 0.48, -0.45, Math.sin(a) * 0.48]); }
    V.push([0, -1.1, 0]); V.push([0, 1.0, 0]);
    const tip = 2 * n, base = 2 * n + 1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      F.push([i, j, n + j, n + i]);
      F.push([n + i, n + j, tip]);
      F.push([i, j, base]);
    }
    return (this.meshes.shard = { V, F });
  },
  rock(seed) {
    const key = 'rock' + seed;
    if (this.meshes[key]) return this.meshes[key];
    const t = (1 + Math.sqrt(5)) / 2;
    let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const rng = mulberry32(seed);
    V = V.map((v) => { const l = Math.hypot(v[0], v[1], v[2]); const s = (0.78 + rng() * 0.38) / l; return [v[0] * s, v[1] * s * 0.86, v[2] * s]; });
    return (this.meshes[key] = { V, F });
  },
  meshFor(m) {
    if (m.style === 'gem' || m.style === 'diamond' || m.style === 'singularity') return this.gem();
    if (m.style === 'crystal') return this.shard();
    return this.rock(hashInt(m.index * 7 + 3));
  },
  draw(x, cx, cy, size, m, angle, silhouette = false, tilt = 0.42) {
    const mesh = this.meshFor(m);
    const ca = Math.cos(angle), sa = Math.sin(angle), ct = Math.cos(tilt), st = Math.sin(tilt);
    const P = mesh.V.map(([vx, vy, vz]) => {
      const x1 = vx * ca + vz * sa, z1 = -vx * sa + vz * ca;
      const y2 = vy * ct - z1 * st, z2 = vy * st + z1 * ct;
      return [x1, y2, z2];
    });
    const metal = m.style === 'metal' || m.style === 'coal';
    const matte = m.kind === 'filler';
    const L = [-0.45, -0.75, -0.5], Ln = Math.hypot(...L); L[0] /= Ln; L[1] /= Ln; L[2] /= Ln;
    const faces = mesh.F.map((f) => {
      let zs = 0, mx = 0, my = 0, mz = 0;
      f.forEach((i) => { zs += P[i][2]; mx += P[i][0]; my += P[i][1]; mz += P[i][2]; });
      const a = P[f[0]], b = P[f[1]], c = P[f[2]];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      if (nx * mx + ny * my + nz * mz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      return { f, z: zs / f.length, nx, ny, nz };
    });
    faces.sort((p, q) => q.z - p.z);
    x.lineJoin = 'round';
    for (const fc of faces) {
      if (fc.nz > 0.15 && !silhouette) continue; // back-facing (viewer looks toward +z)
      x.beginPath();
      fc.f.forEach((i, k) => { const px = cx + P[i][0] * size, py = cy + P[i][1] * size; k ? x.lineTo(px, py) : x.moveTo(px, py); });
      x.closePath();
      if (silhouette) { x.fillStyle = '#0b0e13'; x.fill(); x.strokeStyle = '#1f2630'; x.lineWidth = 1; x.stroke(); continue; }
      const d = Math.max(0, fc.nx * L[0] + fc.ny * L[1] + fc.nz * L[2]);
      let col = d < 0.5 ? mixHex(m.c2, m.c1, d * 2) : mixHex(m.c1, m.c3, (d - 0.5) * 2);
      if (!matte) {
        const hx = L[0], hy = L[1], hz = L[2] - 1, hl = Math.hypot(hx, hy, hz);
        const spec = Math.pow(Math.max(0, (fc.nx * hx + fc.ny * hy + fc.nz * hz) / hl), metal ? 12 : 28);
        if (spec > 0.02) col = mixHex(col, '#ffffff', Math.min(0.85, spec * (metal ? 0.9 : 1.2)));
      }
      x.fillStyle = col; x.fill();
      x.strokeStyle = matte ? rgba(m.c2, 0.6) : metal ? rgba(shade(m.c2, -0.3), 0.7) : 'rgba(255,255,255,0.28)';
      x.lineWidth = 1; x.stroke();
    }
  },
};

/* ---------------- tools ---------------- */
/* melee weapons, held at the grip (origin), pointing along +x */
function drawWeapon(x, wi, t, active) {
  const W = WEAPONS[wi], B = W.blade, G2 = W.grip;
  x.lineCap = 'round'; x.lineJoin = 'round';
  const stick = (x0, x1, w, c) => { x.strokeStyle = shade(c, -0.4); x.lineWidth = w + 1.8; x.beginPath(); x.moveTo(x0, 0); x.lineTo(x1, 0); x.stroke(); x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(x0, 0); x.lineTo(x1, 0); x.stroke(); };
  const metal = (y0, y1) => { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, shade(B, 0.45)); g.addColorStop(0.5, B); g.addColorStop(1, shade(B, -0.35)); return g; };
  const edge = () => { x.strokeStyle = shade(B, -0.5); x.lineWidth = 1.1; x.stroke(); };
  switch (W.style) {
    case 'knife':
      rrect(x, -7, -3, 15, 6, 2.5); x.fillStyle = G2; x.fill(); x.fillStyle = '#c9ccd2'; circle(x, -3, 0, 1); x.fill(); circle(x, 3, 0, 1); x.fill();
      poly(x, [[8, -3.4], [26, -2.2], [31, 0.6], [8, 3]]); x.fillStyle = metal(-3.4, 3); x.fill(); edge();
      x.strokeStyle = 'rgba(255,255,255,0.7)'; x.lineWidth = 1; x.beginPath(); x.moveTo(10, -1.8); x.lineTo(25, -1.2); x.stroke();
      break;
    case 'pan':
      stick(-7, 20, 4.2, G2);
      x.fillStyle = '#1b1d22'; circle(x, 32, 0, 13); x.fill();
      x.fillStyle = B; circle(x, 32, 0, 10.5); x.fill();
      x.strokeStyle = 'rgba(255,255,255,0.18)'; x.lineWidth = 2; x.beginPath(); x.arc(32, 0, 7, -2.4, -1); x.stroke();
      break;
    case 'bat':
      poly(x, [[-8, -2.6], [14, -3.2], [40, -6.8], [44, -5.5], [45, 0], [44, 5.5], [40, 6.8], [14, 3.2], [-8, 2.6]]);
      { const g = x.createLinearGradient(0, -7, 0, 7); g.addColorStop(0, shade(B, 0.3)); g.addColorStop(0.5, B); g.addColorStop(1, shade(B, -0.3)); x.fillStyle = g; x.fill(); }
      x.strokeStyle = shade(B, -0.5); x.lineWidth = 1.1; x.stroke();
      x.fillStyle = G2; x.fillRect(-8, -3, 12, 6); x.strokeStyle = 'rgba(255,255,255,0.25)'; x.lineWidth = 1; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(-6 + i * 3, -3); x.lineTo(-4 + i * 3, 3); x.stroke(); }
      circle(x, -9, 0, 3.4); x.fillStyle = shade(B, -0.2); x.fill();
      break;
    case 'sword': case 'katana': {
      const kat = W.style === 'katana', L = kat ? 58 : 52;
      stick(-8, 6, 4, G2);
      if (kat) { x.strokeStyle = '#e8e2d0'; x.lineWidth = 1; for (let i = -6; i < 5; i += 3) { x.beginPath(); x.moveTo(i, -2.4); x.lineTo(i + 2, 2.4); x.stroke(); } }
      circle(x, -9, 0, 2.6); x.fillStyle = W.guard; x.fill();
      if (kat) { x.fillStyle = W.guard; rrect(x, 6, -6, 3.5, 12, 1.5); x.fill(); }
      else { x.fillStyle = W.guard; rrect(x, 5, -9, 4.5, 18, 2); x.fill(); x.strokeStyle = shade(W.guard, -0.4); x.lineWidth = 1; x.stroke(); }
      x.beginPath();
      if (kat) { x.moveTo(9.5, -2.6); x.quadraticCurveTo(36, -5, L, -6.5); x.lineTo(L + 3, -4.6); x.quadraticCurveTo(36, 0.6, 9.5, 2.4); }
      else { x.moveTo(9.5, -3.6); x.lineTo(L - 6, -3); x.lineTo(L, 0); x.lineTo(L - 6, 3); x.lineTo(9.5, 3.6); }
      x.closePath(); x.fillStyle = metal(-4, 4); x.fill(); edge();
      x.strokeStyle = kat ? 'rgba(255,255,255,0.8)' : shade(B, -0.25); x.lineWidth = 1; x.beginPath(); x.moveTo(11, kat ? -1.2 : 0); x.lineTo(L - 9, kat ? -4.2 : 0); x.stroke();
      break;
    }
    case 'spear':
      stick(-14, 62, 3.4, G2);
      x.fillStyle = '#5a3b2e'; x.fillRect(58, -3, 5, 6);
      poly(x, [[62, -4.5], [74, -5], [84, 0], [74, 5], [62, 4.5]]); x.fillStyle = metal(-5, 5); x.fill(); edge();
      x.strokeStyle = shade(B, -0.3); x.lineWidth = 1; x.beginPath(); x.moveTo(63, 0); x.lineTo(82, 0); x.stroke();
      break;
    case 'axe':
      stick(-8, 44, 4.4, G2);
      x.beginPath(); x.moveTo(34, -3); x.quadraticCurveTo(26, -16, 33, -22); x.quadraticCurveTo(44, -16, 46, -3); x.closePath();
      x.moveTo(34, 3); x.quadraticCurveTo(26, 16, 33, 22); x.quadraticCurveTo(44, 16, 46, 3); x.closePath();
      x.fillStyle = metal(-22, 22); x.fill(); edge();
      rrect(x, 33, -4, 14, 8, 2); x.fillStyle = shade(B, -0.3); x.fill();
      break;
    case 'mace':
      stick(-8, 30, 4, G2);
      x.fillStyle = shade(B, -0.2);
      for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; poly(x, [[38 + Math.cos(a - 0.25) * 8, Math.sin(a - 0.25) * 8], [38 + Math.cos(a) * 15, Math.sin(a) * 15], [38 + Math.cos(a + 0.25) * 8, Math.sin(a + 0.25) * 8]]); x.fill(); }
      circle(x, 38, 0, 9.5); x.fillStyle = metal(-10, 10); x.fill(); edge();
      break;
    case 'warhammer': case 'thunder': {
      const th = W.style === 'thunder';
      stick(-8, 42, 4.6, G2);
      if (th) { x.strokeStyle = '#8a6d1f'; x.lineWidth = 1.2; for (let i = -6; i < 30; i += 5) { x.beginPath(); x.moveTo(i, -2.6); x.lineTo(i + 3, 2.6); x.stroke(); } }
      rrect(x, 36, -17, 20, 34, 4); x.fillStyle = metal(-17, 17); x.fill(); edge();
      x.fillStyle = th ? '#d9b44a' : shade(B, -0.35); x.fillRect(36, -4, 20, 8); x.fillRect(36, -17, 20, 3); x.fillRect(36, 14, 20, 3);
      if (th) {
        x.save(); x.shadowColor = '#9fd0ff'; x.shadowBlur = 12; x.strokeStyle = '#eaf6ff'; x.lineWidth = 1.6;
        const n = active ? 3 : 1;
        for (let k = 0; k < n; k++) { x.beginPath(); let px = 46, py = -17; x.moveTo(px, py); for (let i = 0; i < 4; i++) { px += (Math.random() - 0.5) * 14; py -= 5 + Math.random() * 4; x.lineTo(px, py); } x.stroke(); }
        x.restore();
      }
      break;
    }
    case 'scythe':
      stick(-14, 58, 3.4, G2);
      x.fillStyle = '#5a3b2e'; x.fillRect(16, -4, 4, 8);
      x.beginPath(); x.moveTo(56, -2); x.quadraticCurveTo(46, -34, 14, -36); x.quadraticCurveTo(40, -24, 52, 3); x.closePath();
      x.fillStyle = metal(-36, 3); x.fill(); edge();
      x.strokeStyle = 'rgba(255,255,255,0.6)'; x.lineWidth = 1; x.beginPath(); x.moveTo(50, -6); x.quadraticCurveTo(42, -30, 20, -34); x.stroke();
      break;
    case 'plasma': {
      rrect(x, -8, -3.4, 18, 6.8, 2); x.fillStyle = '#c9ccd2'; x.fill(); x.strokeStyle = '#5d6370'; x.lineWidth = 1.2; x.stroke();
      x.fillStyle = '#2b2f36'; x.fillRect(-4, -3.4, 2, 6.8); x.fillRect(2, -3.4, 2, 6.8); x.fillStyle = '#ff5d5d'; x.fillRect(6, -1.5, 2, 3);
      const L = 58 + (active ? Math.sin(t * 60) * 1.2 : 0);
      x.save(); x.shadowColor = B; x.shadowBlur = 16;
      x.strokeStyle = B; x.lineWidth = 6.5; x.beginPath(); x.moveTo(11, 0); x.lineTo(L, 0); x.stroke();
      x.strokeStyle = '#f2ffff'; x.lineWidth = 2.6; x.beginPath(); x.moveTo(11, 0); x.lineTo(L - 1, 0); x.stroke();
      x.restore();
      break;
    }
  }
}

function drawTool(x, ti, t, active) {
  const T = TOOLS[ti], sz = T.size || 0;
  x.lineCap = 'round'; x.lineJoin = 'round';
  switch (T.kind) {
    case 'hands': return;
    case 'shovel': {
      const L = 28 + sz * 4;
      x.strokeStyle = shade(T.handle, -0.35); x.lineWidth = 5; x.beginPath(); x.moveTo(-9, 0); x.lineTo(L, 0); x.stroke();
      x.strokeStyle = T.handle; x.lineWidth = 3.4; x.beginPath(); x.moveTo(-9, 0); x.lineTo(L, 0); x.stroke();
      x.strokeStyle = shade(T.handle, -0.3); x.lineWidth = 3; x.beginPath(); x.moveTo(-10, -4); x.lineTo(-10, 4); x.stroke();
      x.save(); x.translate(L, 0);
      const bw = 6.5 + sz * 1.7, bl = 13 + sz * 2.5;
      poly(x, [[-1, -bw * 0.45], [bl * 0.72, -bw], [bl, 0], [bl * 0.72, bw], [-1, bw * 0.45]]);
      const g = x.createLinearGradient(0, -bw, 0, bw); g.addColorStop(0, shade(T.head, 0.35)); g.addColorStop(0.5, T.head); g.addColorStop(1, shade(T.head, -0.3));
      x.fillStyle = g; x.fill(); x.strokeStyle = shade(T.accent, -0.4); x.lineWidth = 1.2; x.stroke();
      x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = 1; x.beginPath(); x.moveTo(2, -bw * 0.3); x.lineTo(bl * 0.7, -bw * 0.7); x.stroke();
      circle(x, 2, 0, 1.6); x.fillStyle = T.accent; x.fill();
      x.restore();
      break;
    }
    case 'pick': {
      const L = 30 + sz * 3, H = 13 + sz * 2.2;
      x.strokeStyle = shade(T.handle, -0.35); x.lineWidth = 5.5; x.beginPath(); x.moveTo(-7, 0); x.lineTo(L, 0); x.stroke();
      x.strokeStyle = T.handle; x.lineWidth = 3.8; x.beginPath(); x.moveTo(-7, 0); x.lineTo(L, 0); x.stroke();
      if (sz >= 3) { x.strokeStyle = T.accent; x.lineWidth = 2; x.beginPath(); x.moveTo(4, 0); x.lineTo(10, 0); x.moveTo(16, 0); x.lineTo(20, 0); x.stroke(); }
      x.beginPath();
      x.moveTo(L - 7, -H); x.quadraticCurveTo(L + 13, 0, L - 7, H);
      x.lineTo(L - 3, H - 2); x.quadraticCurveTo(L + 5, 0, L - 3, -H + 2); x.closePath();
      const g = x.createLinearGradient(L - 6, -H, L + 8, H); g.addColorStop(0, shade(T.head, 0.4)); g.addColorStop(0.5, T.head); g.addColorStop(1, shade(T.head, -0.35));
      x.fillStyle = g; x.fill(); x.strokeStyle = shade(T.accent, -0.45); x.lineWidth = 1.2; x.stroke();
      rrect(x, L - 4, -4, 7, 8, 2); x.fillStyle = sz >= 3 ? T.accent : shade(T.head, -0.25); x.fill();
      break;
    }
    case 'hammer': {
      const j = active ? (Math.random() - 0.5) * 2 : 0;
      x.save(); x.translate(j, 0); x.scale(1 + sz * 0.16, 1 + sz * 0.16);
      x.strokeStyle = '#1b1d22'; x.lineWidth = 3.5; x.beginPath(); x.moveTo(-6, -11); x.lineTo(-6, 11); x.stroke();
      rrect(x, -5, -7, 26, 14, 3); x.fillStyle = T.head; x.fill(); x.strokeStyle = shade(T.head, -0.5); x.lineWidth = 1.2; x.stroke();
      x.fillStyle = '#1b1d22'; for (let i = 0; i < 3; i++) x.fillRect(1 + i * 6, -7, 3, 14);
      rrect(x, 20, -4, 6, 8, 1.5); x.fillStyle = '#555b66'; x.fill();
      poly(x, [[26, -2.6], [42 + (active ? Math.sin(t * 80) * 2 : 0), -1], [44 + (active ? Math.sin(t * 80) * 2 : 0), 0], [42 + (active ? Math.sin(t * 80) * 2 : 0), 1], [26, 2.6]]);
      x.fillStyle = T.accent; x.fill();
      if (T.glow) {
        x.save(); x.globalCompositeOperation = 'lighter';
        const gg = x.createRadialGradient(8, 0, 0, 8, 0, 22); gg.addColorStop(0, rgba(T.glow, active ? 0.55 : 0.3)); gg.addColorStop(1, rgba(T.glow, 0)); x.fillStyle = gg; x.fillRect(-14, -22, 44, 44);
        if (active) { x.strokeStyle = '#ffffff'; x.lineWidth = 1.5; for (let k = 0; k < 2; k++) { x.beginPath(); x.moveTo(44, 0); let px = 44, py = 0; for (let q = 0; q < 4; q++) { px += 5 + Math.random() * 5; py += (Math.random() - 0.5) * 14; x.lineTo(px, py); } x.stroke(); } }
        x.restore();
      }
      x.restore();
      break;
    }
    case 'drill': {
      const big = 1 + sz * 0.18, spin = t * (active ? 40 : 4);
      x.save(); x.scale(big, big);
      rrect(x, -3, 2, 7, 12, 2.5); x.fillStyle = '#23262d'; x.fill();
      rrect(x, -8, -8, 28, 15, 5);
      const g = x.createLinearGradient(0, -8, 0, 7); g.addColorStop(0, shade(T.handle, 0.3)); g.addColorStop(1, shade(T.handle, -0.3));
      x.fillStyle = g; x.fill(); x.strokeStyle = shade(T.handle, -0.55); x.lineWidth = 1; x.stroke();
      if (sz === 1) { x.fillStyle = '#222'; for (let i = 0; i < 4; i++) { poly(x, [[-4 + i * 6, -8], [-1 + i * 6, -8], [-4 + i * 6, 7], [-7 + i * 6, 7]]); x.fill(); } x.strokeStyle = '#23262d'; x.lineWidth = 3; x.beginPath(); x.moveTo(8, -8); x.lineTo(8, -15); x.lineTo(16, -15); x.stroke(); }
      rrect(x, 19, -5, 6, 10, 1.5); x.fillStyle = '#3a3f47'; x.fill();
      const bitCol = T.head;
      if (T.glow) { x.save(); x.globalCompositeOperation = 'lighter'; x.fillStyle = rgba(T.glow, 0.35 + (active ? 0.3 : 0)); circle(x, 34, 0, 12); x.fill(); x.restore(); }
      poly(x, [[25, -5], [46, 0], [25, 5]]); x.fillStyle = bitCol; x.fill();
      x.save(); poly(x, [[25, -5], [46, 0], [25, 5]]); x.clip();
      x.strokeStyle = T.glow ? '#ffffff' : shade(bitCol, -0.5); x.lineWidth = 1.6;
      for (let i = -2; i < 8; i++) { const ox = 25 + ((i * 4 + spin) % 28); x.beginPath(); x.moveTo(ox, -6); x.lineTo(ox + 4, 6); x.stroke(); }
      x.restore();
      x.fillStyle = T.accent; circle(x, 6, -1, 2); x.fill();
      x.restore();
      break;
    }
    case 'laser': {
      const big = 1 + sz * 0.15;
      x.save(); x.scale(big, big);
      rrect(x, -3, 2, 7, 12, 2.5); x.fillStyle = shade(T.handle, -0.5); x.fill();
      rrect(x, -8, -8, 32, 15, 6);
      const g = x.createLinearGradient(0, -8, 0, 7); g.addColorStop(0, shade(T.handle, 0.25)); g.addColorStop(1, shade(T.handle, -0.25));
      x.fillStyle = g; x.fill(); x.strokeStyle = T.accent; x.lineWidth = 1.2; x.stroke();
      x.fillStyle = T.head; x.fillRect(-2, -3, 18, 2.5);
      rrect(x, 23, -4.5, 13, 9, 2); x.fillStyle = T.accent; x.fill();
      x.save(); x.globalCompositeOperation = 'lighter';
      const pulse = 0.6 + Math.sin(t * 12) * 0.2 + (active ? 0.4 : 0);
      const gg = x.createRadialGradient(38, 0, 0, 38, 0, 12); gg.addColorStop(0, rgba('#ffffff', pulse)); gg.addColorStop(0.3, rgba(T.glow, pulse * 0.8)); gg.addColorStop(1, rgba(T.glow, 0));
      x.fillStyle = gg; circle(x, 38, 0, 12); x.fill();
      x.restore();
      x.restore();
      break;
    }
  }
}

/* ---------------- drivable digging machines ----------------
   s: {facing, t, active, ext (0..1 how far the digging parts reach), phase, alt, moving, walk, blink, pal,
       glow (true = only the additive light pass)} — origin at the floor under the machine's centre */
function mechExt(M) { return M && M.active ? 0.35 + 0.65 * (0.5 - 0.5 * Math.cos(((M.phase || 0) - 0.05) * TAU)) : 0; }
function drawMech(x, ti, s) {
  const T = TOOLS[ti], W = T.mw * TILE - 14, t = s.t || 0, e = s.ext || 0, glow = !!s.glow, act = !!s.active;
  const reach = T.md * TILE, body = T.body, trim = T.trim, gl = T.glow;
  x.save(); x.scale(s.facing || 1, 1);
  x.lineJoin = 'round'; x.lineCap = 'round';
  if (glow) x.globalCompositeOperation = 'lighter';
  const grad = (y0, y1, c) => { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, shade(c, 0.28)); g.addColorStop(1, shade(c, -0.28)); return g; };
  const panel = (X, Y, w, h, r, c) => { rrect(x, X, Y, w, h, r); x.fillStyle = grad(Y, Y + h, c); x.fill(); x.strokeStyle = shade(c, -0.6); x.lineWidth = 2.5; x.stroke(); };
  const halo = (X, Y, r, c, a) => { const g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, rgba(c, a)); g.addColorStop(1, rgba(c, 0)); x.fillStyle = g; x.fillRect(X - r, Y - r, r * 2, r * 2); };
  const track = (X, w, h = 28) => {
    rrect(x, X, -h, w, h, h / 2); x.fillStyle = '#1b1d22'; x.fill();
    const n = Math.max(2, Math.round(w / 28)), r = h / 2 - 4, roll = (s.walk || 0) * 1.2;
    for (let k = 0; k < n; k++) {
      const cx = X + h / 2 + (k * (w - h)) / (n - 1);
      circle(x, cx, -h / 2, r); x.fillStyle = '#4a505a'; x.fill();
      x.save(); x.translate(cx, -h / 2); x.rotate(roll); x.fillStyle = '#23262d'; x.fillRect(-1.5, -r, 3, r * 2); x.fillRect(-r, -1.5, r * 2, 3); x.restore();
      circle(x, cx, -h / 2, 3); x.fillStyle = '#c9ced6'; x.fill();
    }
    x.save(); rrect(x, X, -h, w, h, h / 2); x.clip(); x.strokeStyle = '#3a3f47'; x.lineWidth = 3;
    const off = (((s.walk || 0) * 9) % 12 + 12) % 12;
    for (let q = X - 12 + off; q < X + w + 12; q += 12) { x.beginPath(); x.moveTo(q, -h); x.lineTo(q, -h + 4); x.moveTo(q, 0); x.lineTo(q, -4); x.stroke(); }
    x.restore();
  };
  const miner = (mx, my) => {
    x.save(); x.translate(mx, my); x.scale(0.8, 0.8);
    drawMiner(x, { facing: 1, pal: s.pal || MINER_PAL[4], armAng: 0.45 + (act ? Math.sin(t * 22) * 0.12 : 0), backAng: 0.75, t, blink: s.blink, strain: 0 });
    x.restore();
  };
  const cab = (X, Y, w, h, mx, my, c = body) => {
    panel(X, Y, w, h, 9, c);
    const wy = Y + 6, wh = h * 0.64;
    rrect(x, X + 6, wy, w - 12, wh, 6); x.fillStyle = '#121a24'; x.fill();
    x.save(); rrect(x, X + 6, wy, w - 12, wh, 6); x.clip();
    miner(mx, my);
    x.fillStyle = 'rgba(150,215,255,0.2)'; x.fillRect(X, Y, w, h);
    x.strokeStyle = 'rgba(255,255,255,0.45)'; x.lineWidth = 4; x.beginPath(); x.moveTo(X + 12, wy + wh * 0.85); x.lineTo(X + w * 0.45, wy + 4); x.stroke();
    x.restore();
    rrect(x, X + 6, wy, w - 12, wh, 6); x.strokeStyle = '#0c0f14'; x.lineWidth = 2.5; x.stroke();
  };
  const beacon = (X, Y) => { x.fillStyle = '#2b2f36'; x.fillRect(X - 4, Y, 8, 6); circle(x, X, Y, 5); x.fillStyle = Math.sin(t * 8) > 0 ? '#ffb43a' : '#7a4a10'; x.fill(); };
  const spiral = (pts, sp, col) => { // moving stripes across a drill cone
    x.save(); poly(x, pts); x.clip(); x.strokeStyle = col; x.lineWidth = 3;
    const y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1])), L = y1 - y0 + 12;
    for (let q = 0; q < L / 9 + 1; q++) { const yy = y0 - 6 + ((q * 9 + sp) % L + L) % L; x.beginPath(); x.moveTo(-200, yy); x.lineTo(200, yy + 7); x.stroke(); }
    x.restore();
  };

  switch (T.style) {
    case 'excavator': {
      const B = [W * 0.08, -66], E = [W * 0.4, -118 + e * 34], K = [W * 0.5 + 4, -30 + e * (reach + 14)];
      if (glow) { if (act && e > 0.8) halo(K[0], K[1] + 14, 40, '#ffd27a', 0.35); break; }
      track(-W / 2 + 4, W * 0.8);
      panel(-W / 2, -64, W * 0.72, 36, 8, body);
      panel(-W / 2 - 6, -60, 32, 30, 6, trim);
      x.fillStyle = '#ffcc00'; x.fillRect(-W / 2 + 30, -40, W * 0.5, 4);
      cab(-W * 0.2, -122, 60, 58, -W * 0.2 + 28, -70);
      x.strokeStyle = shade(body, -0.55); x.lineWidth = 17; x.beginPath(); x.moveTo(...B); x.lineTo(...E); x.lineTo(...K); x.stroke();
      x.strokeStyle = body; x.lineWidth = 12; x.stroke();
      x.strokeStyle = '#d6dbe2'; x.lineWidth = 4; x.beginPath(); x.moveTo(B[0] + 6, B[1] + 12); x.lineTo(lerp(B[0], E[0], 0.62), lerp(B[1], E[1], 0.62) + 8); x.stroke();
      x.strokeStyle = '#d6dbe2'; x.beginPath(); x.moveTo(E[0] - 4, E[1] + 8); x.lineTo(lerp(E[0], K[0], 0.7) - 8, lerp(E[1], K[1], 0.7)); x.stroke();
      circle(x, E[0], E[1], 7); x.fillStyle = trim; x.fill();
      x.save(); x.translate(K[0], K[1]); x.rotate(-0.35 + e * 1.0);
      poly(x, [[-16, -16], [16, -16], [22, 8], [8, 22], [-16, 14]]); x.fillStyle = shade(trim, 0.25); x.fill(); x.strokeStyle = '#0c0f14'; x.lineWidth = 2; x.stroke();
      x.fillStyle = '#d6dbe2'; for (let k = 0; k < 4; k++) { const bx = -14 + k * 6.5, by = 15 + k * 2; poly(x, [[bx, by], [bx + 5, by + 1.5], [bx + 1, by + 8]]); x.fill(); }
      x.restore();
      beacon(-W * 0.2 + 30, -128);
      break;
    }
    case 'drilltank': {
      const xs = [-2, -1, 0, 1, 2].map((k) => k * 50), tip = 4 + (act ? e * (reach - 12) : 0);
      if (glow) { if (act) xs.forEach((dx) => halo(dx, tip - 8, 30, gl, 0.55)); halo(W / 2 - 18, -70, 26, '#fff6c8', 0.5); break; }
      xs.forEach((dx, k) => {
        x.fillStyle = '#3a3f47'; x.fillRect(dx - 7, -44, 14, 24);
        const pts = [[dx - 16, -22], [dx + 16, -22], [dx, tip]];
        poly(x, pts); x.fillStyle = '#c9ced6'; x.fill();
        spiral(pts, t * (act ? 260 : 12) + k * 5, '#6b737c');
        poly(x, pts); x.strokeStyle = '#23262d'; x.lineWidth = 1.5; x.stroke();
        x.fillStyle = gl; x.fillRect(dx - 16, -26, 32, 5);
      });
      track(-W / 2, 50, 34); track(W / 2 - 50, 50, 34);
      panel(-W / 2 + 8, -96, W - 16, 60, 12, body);
      x.save(); rrect(x, -W / 2 + 8, -50, W - 16, 13, 4); x.clip(); x.fillStyle = '#1b1d22'; x.fillRect(-W / 2, -50, W, 13);
      x.fillStyle = '#ffcc00'; for (let q = -W / 2; q < W / 2; q += 20) { poly(x, [[q, -37], [q + 10, -37], [q + 23, -50], [q + 13, -50]]); x.fill(); } x.restore();
      x.fillStyle = shade(body, -0.45); for (let q = -W / 2 + 22; q < W / 2 - 14; q += 26) { circle(x, q, -88, 2.4); x.fill(); }
      [-W / 2 + 44, W / 2 - 44].forEach((ex, k) => {
        x.fillStyle = '#3a3f47'; x.fillRect(ex - 7, -128, 14, 34); x.fillStyle = '#23262d'; x.fillRect(ex - 9, -130, 18, 6);
        const pf = (t * 1.3 + k * 0.5) % 1; x.fillStyle = `rgba(110,110,120,${0.55 * (1 - pf)})`; circle(x, ex - pf * 10, -136 - pf * 34, 7 + pf * 12); x.fill();
      });
      cab(-42, -146, 84, 54, 0, -96);
      beacon(-30, -152); beacon(30, -152);
      circle(x, W / 2 - 18, -70, 7); x.fillStyle = '#fff6c8'; x.fill(); x.strokeStyle = '#23262d'; x.lineWidth = 2; x.stroke();
      break;
    }
    case 'bucketwheel': {
      const R = 62, wx = W / 2 - R + 4, wy = -R - 18 + (act ? e * (reach - 6) : 0), ang = t * (act ? 3.4 : 0.5);
      if (glow) { if (act) halo(wx, wy + R, 46, '#ffd27a', 0.3); break; }
      track(-W / 2 + 4, W * 0.62);
      panel(-W / 2 + 8, -72, W * 0.56, 44, 8, body);
      x.strokeStyle = shade(trim, 0.15); x.lineWidth = 10; x.beginPath(); x.moveTo(-W * 0.08, -104); x.lineTo(-W / 2 - 6, -86); x.stroke();
      panel(-W / 2 - 24, -98, 34, 30, 5, trim);
      panel(-W * 0.12, -156, 38, 86, 6, shade(body, -0.08));
      cab(-W * 0.4, -128, 64, 56, -W * 0.4 + 30, -76);
      x.strokeStyle = shade(body, -0.55); x.lineWidth = 15; x.beginPath(); x.moveTo(-W * 0.05, -144); x.lineTo(wx, wy); x.stroke(); x.strokeStyle = body; x.lineWidth = 10; x.stroke();
      x.strokeStyle = '#23262d'; x.lineWidth = 2; x.beginPath(); x.moveTo(-W * 0.05, -158); x.lineTo(wx, wy - R * 0.7); x.moveTo(-W * 0.05, -158); x.lineTo(-W / 2 - 6, -96); x.stroke();
      x.save(); x.translate(wx, wy);
      circle(x, 0, 0, R); x.strokeStyle = shade(trim, 0.35); x.lineWidth = 8; x.stroke();
      x.rotate(ang);
      for (let k = 0; k < 8; k++) {
        x.save(); x.rotate((k * TAU) / 8);
        x.strokeStyle = shade(body, -0.25); x.lineWidth = 4; x.beginPath(); x.moveTo(0, 0); x.lineTo(R - 4, 0); x.stroke();
        x.translate(R, 0);
        poly(x, [[-8, -13], [10, -15], [16, 0], [10, 15], [-8, 13]]); x.fillStyle = body; x.fill(); x.strokeStyle = '#0c0f14'; x.lineWidth = 1.6; x.stroke();
        x.fillStyle = '#d6dbe2'; poly(x, [[10, -15], [19, -10], [13, -6]]); x.fill(); poly(x, [[16, -2], [23, 2], [16, 6]]); x.fill();
        x.restore();
      }
      circle(x, 0, 0, 15); x.fillStyle = trim; x.fill(); circle(x, 0, 0, 6); x.fillStyle = gl; x.fill();
      x.restore();
      beacon(-W * 0.12 + 19, -160);
      break;
    }
    case 'tbm': {
      const dc = -24 + (act ? e * (reach - 40) : 0), dr = 34, dw = W * 0.8;
      if (glow) { if (act) halo(0, dc + dr, 130, gl, 0.3); [-60, 0, 60].forEach((vx) => halo(vx, -88, 18, gl, 0.6)); break; }
      [-W * 0.36, W * 0.36].forEach((ax) => { x.strokeStyle = shade(trim, 0.25); x.lineWidth = 13; x.beginPath(); x.moveTo(ax, -64); x.lineTo(ax * 0.96, dc); x.stroke(); });
      rrect(x, -dw / 2, dc - dr, dw, dr * 2, dr);
      { const g = x.createLinearGradient(0, dc - dr, 0, dc + dr); g.addColorStop(0, '#5f666e'); g.addColorStop(0.45, '#c9ced6'); g.addColorStop(1, '#3a3f47'); x.fillStyle = g; x.fill(); }
      x.save(); rrect(x, -dw / 2, dc - dr, dw, dr * 2, dr); x.clip();
      const sp = (t * (act ? 300 : 18)) % 24; x.fillStyle = '#f2f5f9';
      for (let q = -dw / 2 - 24 + sp; q < dw / 2 + 24; q += 24) for (let row = 0; row < 3; row++) { const yy = dc - dr + 12 + row * 22, o = row % 2 ? 12 : 0; poly(x, [[q + o, yy - 7], [q + o + 9, yy], [q + o, yy + 7]]); x.fill(); }
      { const g = x.createLinearGradient(0, dc - dr, 0, dc + dr); g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.5)'); x.fillStyle = g; x.fillRect(-dw / 2, dc - dr, dw, dr * 2); }
      x.restore();
      [-dw / 2, dw / 2].forEach((ex) => { circle(x, ex, dc, dr - 2); x.fillStyle = trim; x.fill(); circle(x, ex, dc, 9); x.fillStyle = gl; x.fill(); });
      track(-W / 2, 64, 32); track(W / 2 - 64, 64, 32);
      panel(-W / 2 + 10, -126, W - 20, 72, 32, body);
      x.strokeStyle = shade(body, -0.4); x.lineWidth = 3; for (let q = -W / 2 + 54; q < W / 2 - 30; q += 46) { x.beginPath(); x.moveTo(q, -124); x.lineTo(q, -56); x.stroke(); }
      x.strokeStyle = '#ffcc33'; x.lineWidth = 6; x.beginPath(); x.moveTo(-W / 2 + 24, -66); x.lineTo(W / 2 - 24, -66); x.stroke();
      [-60, 0, 60].forEach((vx) => { rrect(x, vx - 14, -94, 28, 10, 4); x.fillStyle = gl; x.fill(); });
      cab(-38, -176, 76, 52, 0, -128);
      beacon(-28, -182); beacon(28, -182);
      break;
    }
    case 'melter': {
      const xs = [-2, -1, 0, 1, 2].map((k) => k * 54), jet = act ? 14 + e * (reach - 8) : 0;
      if (glow) {
        [-104, 104].forEach((tx2) => halo(tx2, -104, 50, '#ff8a2a', 0.4 + 0.1 * Math.sin(t * 3)));
        if (act) xs.forEach((dx, k) => {
          const w = 11 + Math.sin(t * 22 + k) * 2.5, g = x.createLinearGradient(0, -24, 0, jet);
          g.addColorStop(0, rgba('#fff2a0', 0.95)); g.addColorStop(0.45, rgba('#ff8a2a', 0.85)); g.addColorStop(1, rgba('#ff3a1a', 0.25));
          x.fillStyle = g; poly(x, [[dx - w / 2, -24], [dx + w / 2, -24], [dx + w, jet], [dx - w, jet]]); x.fill();
          halo(dx, jet, 34, '#ff7a1f', 0.6);
        });
        break;
      }
      track(-W / 2, 52, 30); track(W / 2 - 52, 52, 30);
      xs.forEach((dx, k) => {
        x.fillStyle = '#23262d'; poly(x, [[dx - 11, -42], [dx + 11, -42], [dx + 7, -22], [dx - 7, -22]]); x.fill();
        x.fillStyle = trim; x.fillRect(dx - 6, -25, 12, 3);
        if (act) { const dy = -20 + ((t * 140 + k * 23) % 70); x.fillStyle = '#ffb03a'; x.beginPath(); x.ellipse(dx + Math.sin(k) * 4, dy, 2.5, 4, 0, 0, TAU); x.fill(); }
      });
      panel(-W / 2 + 6, -82, W - 12, 44, 10, body);
      x.strokeStyle = trim; x.lineWidth = 3; x.beginPath(); x.moveTo(-W / 2 + 16, -48); x.lineTo(W / 2 - 16, -48); x.stroke();
      [-104, 104].forEach((tx2, k) => {
        x.strokeStyle = shade(trim, -0.3); x.lineWidth = 7; x.beginPath(); x.moveTo(tx2, -76); x.lineTo(tx2 * 0.5, -42); x.stroke();
        circle(x, tx2, -106, 32); x.fillStyle = '#23262d'; x.fill(); x.strokeStyle = trim; x.lineWidth = 3; x.stroke();
        circle(x, tx2, -106, 24);
        const g = x.createRadialGradient(tx2 - 6, -112, 2, tx2, -106, 24); g.addColorStop(0, '#fff2a0'); g.addColorStop(0.5, '#ff6a1f'); g.addColorStop(1, '#8a1a08'); x.fillStyle = g; x.fill();
        x.save(); circle(x, tx2, -106, 24); x.clip();
        for (let q = 0; q < 4; q++) { const by = -86 - ((t * 22 + q * 13 + k * 7) % 44); circle(x, tx2 + Math.sin(q * 2.3 + t) * 10, by, 2.5 + (q % 2)); x.fillStyle = 'rgba(255,240,180,0.85)'; x.fill(); }
        x.restore();
        x.strokeStyle = 'rgba(255,255,255,0.4)'; x.lineWidth = 3; x.beginPath(); x.arc(tx2, -106, 18, 3.6, 4.4); x.stroke();
      });
      cab(-38, -150, 76, 56, 0, -102);
      beacon(0, -156);
      break;
    }
    case 'titan': {
      const step = (s.moving || 0) > 0.1 ? Math.sin(s.walk || 0) : 0;
      const pk = act ? Math.sin(Math.min(1, (s.phase || 0) / 0.6) * Math.PI * 0.5 + (s.phase > 0.6 ? (s.phase - 0.6) / 0.4 * Math.PI * 0.5 : 0)) : 0;
      const pL = s.alt ? 0.15 * pk : pk, pR = s.alt ? pk : 0.15 * pk;
      const fistY = (p) => -66 + p * (reach + 46);
      if (glow) {
        halo(0, -132, 40, gl, 0.6); halo(0, -228, 30, gl, 0.5);
        [[-1, pL], [1, pR]].forEach(([sd, p]) => { if (p > 0.75) halo(sd * 120, fistY(p) + 18, 60, gl, 0.5 * p); });
        break;
      }
      const hipY = -118, footX = W / 2 - 36;
      [[-1, step], [1, -step]].forEach(([sd, st]) => {
        const lift = Math.max(0, st) * 12, fx = sd * footX, kx = sd * (footX - 18), ky = -58 - lift;
        x.strokeStyle = shade(trim, 0.2); x.lineWidth = 28; x.beginPath(); x.moveTo(sd * 66, hipY); x.lineTo(kx, ky); x.lineTo(fx, -14 - lift); x.stroke();
        x.strokeStyle = body; x.lineWidth = 19; x.stroke();
        circle(x, kx, ky, 13); x.fillStyle = trim; x.fill(); circle(x, kx, ky, 5); x.fillStyle = gl; x.fill();
        rrect(x, fx - 32, -18 - lift, 64, 18, 7); x.fillStyle = shade(trim, 0.25); x.fill(); x.strokeStyle = '#000'; x.lineWidth = 2; x.stroke();
      });
      poly(x, [[-92, -214], [92, -214], [114, -164], [84, -104], [-84, -104], [-114, -164]]);
      x.fillStyle = grad(-214, -104, body); x.fill(); x.strokeStyle = shade(body, -0.6); x.lineWidth = 3; x.stroke();
      x.strokeStyle = shade(body, -0.35); x.lineWidth = 2; x.beginPath(); x.moveTo(-84, -116); x.lineTo(84, -116); x.stroke();
      circle(x, 0, -132, 15); x.fillStyle = trim; x.fill(); circle(x, 0, -132, 9); x.fillStyle = gl; x.fill();
      cab(-46, -208, 92, 62, 0, -154, shade(body, -0.15));
      rrect(x, -28, -252, 56, 38, 11); x.fillStyle = grad(-252, -214, body); x.fill(); x.strokeStyle = shade(body, -0.6); x.lineWidth = 2.5; x.stroke();
      rrect(x, -20, -240, 40, 10, 5); x.fillStyle = gl; x.fill();
      x.strokeStyle = trim; x.lineWidth = 3; x.beginPath(); x.moveTo(14, -252); x.lineTo(20, -270); x.stroke(); circle(x, 20, -272, 4); x.fillStyle = Math.sin(t * 6) > 0 ? '#ff4d5e' : '#5a1a20'; x.fill();
      [[-1, pL], [1, pR]].forEach(([sd, p]) => {
        const sx2 = sd * 106, sy2 = -190, fx = sd * 120, fy = fistY(p), ex = sd * 146, ey = lerp(sy2, fy, 0.45) - 10;
        x.strokeStyle = shade(trim, 0.2); x.lineWidth = 24; x.beginPath(); x.moveTo(sx2, sy2); x.lineTo(ex, ey); x.lineTo(fx, fy); x.stroke();
        x.strokeStyle = body; x.lineWidth = 15; x.stroke();
        circle(x, sx2, sy2, 22); x.fillStyle = grad(sy2 - 22, sy2 + 22, trim); x.fill(); x.strokeStyle = '#000'; x.lineWidth = 2; x.stroke();
        circle(x, ex, ey, 11); x.fillStyle = trim; x.fill();
        rrect(x, fx - 26, fy - 16, 52, 42, 11); x.fillStyle = grad(fy - 16, fy + 26, body); x.fill(); x.strokeStyle = shade(body, -0.6); x.lineWidth = 2.5; x.stroke();
        x.strokeStyle = shade(body, -0.45); x.lineWidth = 2; for (let k = 1; k < 4; k++) { x.beginPath(); x.moveTo(fx - 26 + k * 13, fy + 12); x.lineTo(fx - 26 + k * 13, fy + 26); x.stroke(); }
      });
      break;
    }
    case 'colossus': {
      const hov = -26 - Math.sin(t * 2) * 5, beam = act ? 3 * TILE * (0.55 + 0.45 * e) + 10 : 0, ems = [-92, 0, 92];
      if (glow) {
        halo(0, hov - 70, 200, gl, 0.16);
        ems.forEach((dx, k) => {
          if (act) {
            const w = 22 + Math.sin(t * 16 + k) * 5, g = x.createLinearGradient(0, hov - 22, 0, beam);
            g.addColorStop(0, rgba('#ffffff', 0.95)); g.addColorStop(0.35, rgba(gl, 0.7)); g.addColorStop(1, rgba(gl, 0.08));
            x.fillStyle = g; poly(x, [[dx - w / 2, hov - 22], [dx + w / 2, hov - 22], [dx + w, beam], [dx - w, beam]]); x.fill();
            halo(dx, beam, 44, '#ffffff', 0.5);
          } else halo(dx, hov - 14, 26, gl, 0.5);
        });
        break;
      }
      x.save(); x.translate(0, hov);
      x.strokeStyle = rgba(gl, 0.75); x.lineWidth = 5; x.beginPath(); x.ellipse(0, -72, 164, 30, 0, Math.PI, TAU); x.stroke();
      [[1], [-1]].forEach(([sd]) => { poly(x, [[sd * 128, -84], [sd * 178, -66], [sd * 128, -50]]); x.fillStyle = trim; x.fill(); x.strokeStyle = '#0c2a38'; x.lineWidth = 2; x.stroke(); });
      x.beginPath(); x.ellipse(0, -66, 140, 40, 0, 0, TAU); x.fillStyle = grad(-106, -26, body); x.fill(); x.strokeStyle = trim; x.lineWidth = 3; x.stroke();
      x.strokeStyle = rgba(trim, 0.55); x.lineWidth = 2; x.beginPath(); x.ellipse(0, -66, 100, 25, 0, 0, TAU); x.stroke();
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + t * 0.3; circle(x, Math.cos(a) * 118, -66 + Math.sin(a) * 30, 3); x.fillStyle = Math.sin(t * 5 + k) > 0 ? gl : '#ffffff'; x.fill(); }
      ems.forEach((dx) => { poly(x, [[dx - 17, -34], [dx + 17, -34], [dx + 10, -16], [dx - 10, -16]]); x.fillStyle = trim; x.fill(); circle(x, dx, -18, 6); x.fillStyle = gl; x.fill(); });
      x.save(); x.beginPath(); x.ellipse(0, -100, 46, 42, 0, Math.PI, TAU); x.closePath(); x.fillStyle = '#121a24'; x.fill(); x.clip();
      miner(0, -84);
      x.fillStyle = 'rgba(160,240,255,0.25)'; x.fillRect(-50, -150, 100, 52);
      x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = 4; x.beginPath(); x.arc(0, -100, 34, 3.5, 4.3); x.stroke();
      x.restore();
      x.beginPath(); x.ellipse(0, -100, 46, 42, 0, Math.PI, TAU); x.strokeStyle = trim; x.lineWidth = 3; x.stroke();
      x.strokeStyle = gl; x.lineWidth = 5; x.beginPath(); x.ellipse(0, -72, 164, 30, 0, 0, Math.PI); x.stroke();
      for (let k = 0; k < 4; k++) { const a = t * 1.4 + (k * TAU) / 4; if (Math.sin(a) < 0) continue; const sx2 = Math.cos(a) * 164, sy2 = -72 + Math.sin(a) * 30; x.fillStyle = '#ffffff'; poly(x, [[sx2, sy2 - 7], [sx2 + 2, sy2 - 2], [sx2 + 7, sy2], [sx2 + 2, sy2 + 2], [sx2, sy2 + 7], [sx2 - 2, sy2 + 2], [sx2 - 7, sy2], [sx2 - 2, sy2 - 2]]); x.fill(); }
      x.restore();
      break;
    }
  }
  x.restore();
}

/* ---------------- characters ---------------- */
const MINER_PAL = [
  { skin: '#f1c27d', shirt: '#e9e4d8', pants: '#3d5a8a', boots: '#4a3020', glove: '#f1c27d', hat: 'cap', hatColor: '#d64545', belt: '#5a3a22' },
  { skin: '#f1c27d', shirt: '#c0392b', pants: '#34495e', boots: '#3b2a1a', glove: '#c99a5b', hat: 'hardhat', hatColor: '#f2c12e', belt: '#4a3020', plaid: true },
  { skin: '#f1c27d', shirt: '#6b7a8f', pants: '#2e5a9c', over: '#2e5a9c', boots: '#2b1d12', glove: '#8b5a2b', hat: 'miner', hatColor: '#f2c12e', belt: '#2b2b2b' },
  { skin: '#f1c27d', shirt: '#2b3440', pants: '#232a33', vest: '#c6f432', boots: '#1d1d1d', glove: '#ff8a00', hat: 'miner', hatColor: '#ff7a00', goggles: true, belt: '#111111' },
  { skin: '#f1c27d', shirt: '#20242e', pants: '#1a1d25', suit: '#62f0ff', boots: '#111318', glove: '#2a2f3a', hat: 'visor', hatColor: '#2a2f3a', belt: '#62f0ff' },
];

/* the player's look: all-black gangster outfit, black cap, gold chain, shades, white sneakers */
function arsPal(tier = 0, cap) {
  const skin = (MINER_PAL[tier] || MINER_PAL[0]).skin;
  return { skin, shirt: '#1a1a1f', pants: '#111115', boots: '#f2f2f2', glove: skin, hat: 'snap', hatColor: cap || '#0d0d10', belt: '#0d0d10', ars: true };
}

function drawLimb(x, X, Y, ang, len, w, col, endCol, endR) {
  x.save(); x.translate(X, Y); x.rotate(ang);
  x.strokeStyle = shade(col, -0.35); x.lineWidth = w + 1.6; x.lineCap = 'round';
  x.beginPath(); x.moveTo(0, 0); x.lineTo(len, 0); x.stroke();
  x.strokeStyle = col; x.lineWidth = w;
  x.beginPath(); x.moveTo(0, 0); x.lineTo(len, 0); x.stroke();
  if (endCol) { circle(x, len, 0, endR); x.fillStyle = endCol; x.fill(); x.strokeStyle = shade(endCol, -0.35); x.lineWidth = 1; x.stroke(); }
  x.restore();
}

/* s: {facing, walk, moving, grounded, tier, pal, toolIdx, armAng, armExt, toolRot, backAng, backExt,
       strain, blink, carrying, t, active, wave, prop} — origin at the feet. */
function drawMiner(x, s) {
  const tier = s.tier || 0;
  const pal = s.pal || MINER_PAL[tier];
  const bulk = s.pal ? 1 : 1 + tier * 0.06;
  x.save();
  x.scale(s.facing || 1, 1);
  let bob = 0;
  if (s.moving > 0.1 && s.grounded !== false) bob = -Math.abs(Math.sin(s.walk)) * (s.swag ? 3.8 : 2.2);
  else if (s.swag) bob = -Math.abs(Math.sin((s.t || 0) * 3.4)) * 1.3; // nodding to the beat
  const sh = s.strain > 0.2 ? (Math.random() - 0.5) * s.strain * 2.4 : 0;
  x.translate(sh, bob + (s.strain > 0.5 ? 1.5 : 0));
  // gangster walk: lean back, rock side to side
  if (s.swag) x.rotate(-0.1 * (s.moving || 0) + Math.sin((s.walk || 0) * 0.5) * 0.07 * (s.moving || 0));
  const sw = Math.sin(s.walk || 0) * (s.swag ? 0.9 : 0.75) * (s.moving || 0);
  if (s.swag && !s.carrying && s.backAng === undefined) s = { ...s, backAng: 1.3 + Math.sin(s.walk || 0) * 0.95 * (s.moving || 0) };

  // legs (back then front)
  const legW = 5 * bulk;
  [[-3.2 * bulk, sw, 0.18], [3.2 * bulk, -sw, 0]].forEach(([hx, a, dk]) => {
    x.save(); x.translate(hx, -18); x.rotate(a);
    x.fillStyle = shade(pal.pants, -dk); rrect(x, -legW / 2, -1, legW, 15, 2); x.fill();
    x.fillStyle = shade(pal.boots, -dk); rrect(x, -legW / 2 - 0.5, 12, legW + 4, 5.5, 2); x.fill();
    x.restore();
  });

  // back arm
  const armW = 4.6 * bulk;
  if (s.carrying) drawLimb(x, -3, -33, -1.9, 13, armW, shade(pal.shirt, -0.15), pal.glove, 2.8);
  else drawLimb(x, -3, -33, s.backAng ?? 1.45 + sw * 0.5, 11 * (s.backExt || 1), armW, shade(pal.shirt, -0.15), pal.glove, 2.8);

  // torso
  const tw = 15 * bulk;
  rrect(x, -tw / 2, -37.5, tw, 21, 5);
  const tg = x.createLinearGradient(0, -37, 0, -17); tg.addColorStop(0, shade(pal.shirt, 0.12)); tg.addColorStop(1, shade(pal.shirt, -0.15));
  x.fillStyle = tg; x.fill();
  x.save(); rrect(x, -tw / 2, -37.5, tw, 21, 5); x.clip();
  if (pal.plaid) { x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 1.5; for (let i = -10; i < 12; i += 5) { x.beginPath(); x.moveTo(i, -38); x.lineTo(i, -16); x.stroke(); x.beginPath(); x.moveTo(-10, -36 + (i + 10)); x.lineTo(10, -36 + (i + 10)); x.stroke(); } }
  if (pal.over) { x.fillStyle = pal.over; x.fillRect(-tw / 2 + 2.5, -30, tw - 5, 14); x.fillRect(-tw / 2 + 2.5, -37, 3, 8); x.fillRect(tw / 2 - 5.5, -37, 3, 8); x.fillStyle = '#f2c12e'; circle(x, -tw / 2 + 4, -30, 1.2); x.fill(); circle(x, tw / 2 - 4, -30, 1.2); x.fill(); }
  if (pal.vest) { x.fillStyle = pal.vest; x.fillRect(-tw / 2, -37, tw, 20); x.fillStyle = '#e8eef5'; x.fillRect(-tw / 2, -30, tw, 2.2); x.fillRect(-tw / 2, -24, tw, 2.2); x.fillStyle = 'rgba(0,0,0,0.15)'; x.fillRect(-1, -37, 2, 20); }
  if (pal.suit) { x.strokeStyle = pal.suit; x.lineWidth = 1.4; x.shadowColor = pal.suit; x.shadowBlur = 4; x.beginPath(); x.moveTo(-tw / 2 + 3, -36); x.lineTo(-2, -27); x.lineTo(-2, -18); x.moveTo(tw / 2 - 3, -36); x.lineTo(2, -27); x.stroke(); x.shadowBlur = 0; circle(x, 0, -30, 2.2); x.fillStyle = pal.suit; x.fill(); }
  if (pal.apron) { x.fillStyle = pal.apron; x.fillRect(-tw / 2 + 2, -31, tw - 4, 16); }
  x.restore();
  if (pal.dress) {
    poly(x, [[-tw / 2 + 0.5, -22], [tw / 2 - 0.5, -22], [tw / 2 + 5, -7], [-tw / 2 - 5, -7]]);
    x.fillStyle = pal.dress; x.fill(); x.strokeStyle = shade(pal.dress, -0.25); x.lineWidth = 1; x.stroke();
    x.fillStyle = shade(pal.dress, 0.25); x.fillRect(-tw / 2 - 4, -10, tw + 8, 2);
  } else { x.fillStyle = pal.belt; x.fillRect(-tw / 2, -20, tw, 3); x.fillStyle = '#d9b44a'; x.fillRect(-1.5, -20, 3, 3); }
  if (pal.ars) { // gold chain with a big medallion
    x.strokeStyle = '#f5c542'; x.lineWidth = 2.2; x.beginPath(); x.moveTo(-5, -37); x.quadraticCurveTo(0.5, -26, 6, -37); x.stroke();
    x.strokeStyle = '#b8862a'; x.lineWidth = 0.8; x.setLineDash([1.5, 1.5]); x.beginPath(); x.moveTo(-5, -37); x.quadraticCurveTo(0.5, -26, 6, -37); x.stroke(); x.setLineDash([]);
    circle(x, 0.5, -30, 3); x.fillStyle = '#ffd84a'; x.fill(); x.strokeStyle = '#a0741e'; x.lineWidth = 0.8; x.stroke();
    x.fillStyle = '#a0741e'; x.font = "900 4px sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('$', 0.5, -29.8);
    if (Math.sin((s.t || 0) * 2.3) > 0.97) { x.fillStyle = '#fff'; star(x, 2.2, -31.5, 2.6, 0.8); }
  }

  // head
  const hy = -45.5;
  if (pal.hairLong) { // long hair hanging behind
    x.fillStyle = pal.hairLong; x.beginPath(); x.moveTo(-6, hy - 6); x.quadraticCurveTo(-14, hy + 4, -10, hy + 17); x.lineTo(-1, hy + 14); x.lineTo(1, hy - 4); x.closePath(); x.fill();
  }
  if (pal.pony) { // ponytail that bounces
    x.save(); x.translate(-7, hy - 3); x.rotate(0.5 + Math.sin((s.walk || 0) * 2) * 0.25 * (s.moving || 0) + Math.sin((s.t || 0) * 2) * 0.06);
    x.fillStyle = pal.pony; x.beginPath(); x.ellipse(-2, 7, 3.4, 8, 0.2, 0, TAU); x.fill();
    x.fillStyle = '#ff5d9e'; circle(x, 0, 0, 1.8); x.fill(); x.restore();
  }
  x.fillStyle = pal.skin; circle(x, 0.5, hy, 8.6); x.fill();
  x.strokeStyle = shade(pal.skin, -0.3); x.lineWidth = 1; x.stroke();
  if (s.strain > 0.35) { x.fillStyle = `rgba(255,60,40,${(s.strain - 0.35) * 0.45})`; circle(x, 0.5, hy, 8.6); x.fill(); }
  if (pal.beard) { x.fillStyle = pal.beard; x.beginPath(); x.arc(1, hy + 2, 7.6, 0.15, Math.PI - 0.6); x.fill(); }
  if (pal.hair && pal.hat === 'none') { x.fillStyle = pal.hair; x.beginPath(); x.arc(0, hy - 1, 9, Math.PI * 0.9, Math.PI * 2.05); x.fill(); }
  // eyes
  x.fillStyle = '#1b1b22';
  if (s.blink) x.fillRect(2.4, hy - 1.4, 3.2, 1.1);
  else if (s.strain > 0.5) { x.fillRect(2.2, hy - 1.6, 3.6, 1.4); }
  else { circle(x, 4, hy - 1, 1.5); x.fill(); x.fillStyle = '#fff'; circle(x, 4.5, hy - 1.5, 0.5); x.fill(); }
  if (pal.glasses) { x.strokeStyle = '#222'; x.lineWidth = 1; circle(x, 4, hy - 1, 2.6); x.stroke(); }
  if (pal.lashes && !s.blink) { x.strokeStyle = '#1b1b22'; x.lineWidth = 0.9; x.beginPath(); x.moveTo(5.3, hy - 2.2); x.lineTo(7, hy - 3.2); x.stroke(); }
  if (pal.lashes) { x.fillStyle = 'rgba(255,110,140,0.35)'; circle(x, 3.2, hy + 2.4, 2); x.fill(); }
  if (pal.ars) {
    x.fillStyle = 'rgba(40,25,15,0.28)'; x.beginPath(); x.arc(1.5, hy + 2, 7.4, 0.1, Math.PI - 0.9); x.fill(); // stubble
    rrect(x, 0.5, hy - 3.2, 8.6, 3.8, 1.6); x.fillStyle = '#0b0b0e'; x.fill(); // shades
    x.fillStyle = '#0b0b0e'; x.fillRect(-6, hy - 2.6, 7, 1.1);
    x.fillStyle = 'rgba(255,255,255,0.7)'; x.fillRect(5.5, hy - 2.6, 2, 0.9);
  }
  // brow
  x.strokeStyle = '#2a1d14'; x.lineWidth = 1.2; x.beginPath();
  if (s.strain > 0.3) { x.moveTo(1.8, hy - 5.2); x.lineTo(6, hy - 3.6); } else { x.moveTo(2, hy - 4.4); x.lineTo(6, hy - 4.6); }
  x.stroke();
  // mouth
  if (s.strain > 0.4) { x.fillStyle = '#fff'; x.fillRect(3, hy + 3, 4.5, 2.2); x.strokeStyle = '#3a1f1f'; x.lineWidth = 0.7; x.strokeRect(3, hy + 3, 4.5, 2.2); x.beginPath(); x.moveTo(3, hy + 4.1); x.lineTo(7.5, hy + 4.1); x.stroke(); }
  else if (pal.ars) { // smirk and a toothpick
    x.strokeStyle = '#5a2b20'; x.lineWidth = 1.1; x.beginPath(); x.moveTo(3, hy + 4); x.quadraticCurveTo(5.5, hy + 4.6, 7.4, hy + 2.8); x.stroke();
    x.strokeStyle = '#e8d3a0'; x.lineWidth = 0.9; x.beginPath(); x.moveTo(6.5, hy + 3.6); x.lineTo(11.5, hy + 1.6 + Math.sin((s.t || 0) * 3) * 0.6); x.stroke();
  }
  else { x.strokeStyle = pal.lashes ? '#d6456b' : '#7a3b2b'; x.lineWidth = pal.lashes ? 1.4 : 1.1; x.beginPath(); x.arc(4.6, hy + 2.6, 2, 0.2, Math.PI - 0.6); x.stroke(); }
  if (pal.goggles) { x.fillStyle = '#2b2f36'; x.fillRect(-7, hy - 7, 14, 2); rrect(x, 1.5, hy - 8, 7, 4.5, 2); x.fillStyle = '#7fd1ff'; x.fill(); x.strokeStyle = '#1b1d22'; x.stroke(); }

  // headgear
  const hc = pal.hatColor || '#555';
  x.lineWidth = 1;
  switch (pal.hat) {
    case 'cap':
      x.fillStyle = hc; x.beginPath(); x.arc(0.5, hy - 2, 8.8, Math.PI, 0); x.fill();
      rrect(x, 2, hy - 3.4, 11, 2.6, 1.2); x.fillStyle = shade(hc, -0.2); x.fill();
      break;
    case 'hardhat':
    case 'miner':
      x.fillStyle = hc; x.beginPath(); x.arc(0.5, hy - 2.5, 9.6, Math.PI, 0); x.fill();
      x.fillStyle = shade(hc, 0.3); x.fillRect(-1, hy - 11.5, 2.5, 9);
      rrect(x, -10, hy - 3.6, 22, 2.8, 1.4); x.fillStyle = shade(hc, -0.2); x.fill();
      break;
    case 'visor':
      x.fillStyle = hc; x.beginPath(); x.arc(0.5, hy - 0.5, 10.8, Math.PI * 0.9, Math.PI * 2.25); x.fill();
      rrect(x, -1, hy - 4.5, 11.5, 6, 3); x.fillStyle = pal.suit || '#62f0ff'; x.shadowColor = x.fillStyle; x.shadowBlur = 8; x.fill(); x.shadowBlur = 0;
      break;
    case 'snap': // flat-brim snapback
      x.fillStyle = hc; x.beginPath(); x.arc(0.5, hy - 2.2, 9.2, Math.PI, 0); x.fill();
      x.fillStyle = shade(hc, 0.18); x.fillRect(-8.6, hy - 3.6, 18.2, 1.6);
      x.fillStyle = shade(hc, -0.25); x.fillRect(2, hy - 3.6, 13, 2.2);
      x.fillStyle = '#f5c542'; circle(x, 3.5, hy - 7, 1.5); x.fill();
      break;
    case 'bandana':
      x.fillStyle = hc; x.beginPath(); x.arc(0.5, hy - 2, 9, Math.PI, 0); x.fill();
      poly(x, [[-8, hy - 3], [-13, hy - 1], [-11, hy + 2]]); x.fill();
      break;
  }
  if (s.lamp) {
    const lx = 7.5, ly = hy - 6.5;
    circle(x, lx, ly, 2.8); x.fillStyle = '#3a3f47'; x.fill();
    circle(x, lx + 0.6, ly, 1.8); x.fillStyle = '#fff6c8'; x.fill();
  }

  // front arm + tool
  if (s.carrying) {
    drawLimb(x, 3, -33, -1.65, 13, armW, pal.shirt, pal.glove, 3);
  } else {
    x.save(); x.translate(3, -33); x.rotate(s.armAng ?? 1.2);
    const L = 11 * (s.armExt || 1);
    x.strokeStyle = shade(pal.shirt, -0.35); x.lineWidth = armW + 1.6; x.lineCap = 'round';
    x.beginPath(); x.moveTo(0, 0); x.lineTo(L, 0); x.stroke();
    x.strokeStyle = pal.shirt; x.lineWidth = armW; x.beginPath(); x.moveTo(0, 0); x.lineTo(L, 0); x.stroke();
    x.translate(L, 0);
    if (s.weaponIdx !== undefined && s.weaponIdx >= 0) { x.save(); x.rotate(s.toolRot || 0); drawWeapon(x, s.weaponIdx, s.t || 0, s.active); x.restore(); }
    else if (s.toolIdx !== undefined && s.toolIdx > 0) { x.save(); x.rotate(s.toolRot || 0); drawTool(x, s.toolIdx, s.t || 0, s.active); x.restore(); }
    if (s.prop) s.prop(x);
    circle(x, 0, 0, s.toolIdx === 0 ? 3.6 : 3); x.fillStyle = pal.glove; x.fill(); x.strokeStyle = shade(pal.glove, -0.35); x.lineWidth = 1; x.stroke();
    x.restore();
  }
  x.restore();
}

function drawDog(x, s) {
  x.save(); x.scale(s.facing, 1);
  const bob = s.moving ? Math.abs(Math.sin(s.walk)) * -1.5 : 0;
  x.translate(0, bob);
  const leg = (lx, a) => { x.save(); x.translate(lx, -9); x.rotate(a); x.fillStyle = '#8a5a2b'; x.fillRect(-1.5, 0, 3, 9); x.restore(); };
  const sw = Math.sin(s.walk) * 0.6 * (s.moving ? 1 : 0);
  leg(-7, sw); leg(6, -sw);
  x.fillStyle = '#b07a3c'; x.beginPath(); x.ellipse(0, -12, 11, 6, 0, 0, TAU); x.fill();
  leg(-5, -sw); leg(8, sw);
  x.save(); x.translate(-10, -14); x.rotate(-0.8 + Math.sin(s.t * 14) * 0.5);
  x.strokeStyle = '#b07a3c'; x.lineWidth = 3; x.lineCap = 'round'; x.beginPath(); x.moveTo(0, 0); x.lineTo(-7, 0); x.stroke(); x.restore();
  x.fillStyle = '#c48a48'; circle(x, 11, -18, 6); x.fill();
  x.fillStyle = '#7a4a1c'; x.beginPath(); x.ellipse(8, -21, 2.5, 5, -0.4, 0, TAU); x.fill();
  x.fillStyle = '#d9a066'; x.beginPath(); x.ellipse(16, -16.5, 3.5, 2.6, 0, 0, TAU); x.fill();
  x.fillStyle = '#1b1b1b'; circle(x, 19, -17, 1.2); x.fill(); circle(x, 13, -19.5, 1); x.fill();
  x.fillStyle = '#e04f5f'; x.fillRect(6, -15, 6, 2);
  x.restore();
}

/* ---------------- Auto-Miner machine ----------------
   origin = bottom center of the tracks; drill points down from origin.
   o: {spin, ext, t, lights, track, beacon, bx, by (perspective back offset), scale} */
function drawMachine(x, mk, o) {
  const M = MACHINE_MODELS[Math.min(mk, MACHINE_MODELS.length - 1)];
  const t = o.t || 0, W = 96, bodyTop = -72, bodyBot = -16;
  x.save();
  if (o.scale) x.scale(o.scale, o.scale);
  const bx = o.bx || 0, by = o.by || 0;
  // drill(s)
  const ext = o.ext || 0;
  const drills = mk >= 2 ? [-18, 18] : [0];
  drills.forEach((dx) => {
    const len = 16 + ext * 26;
    rrect(x, dx - 10, -4, 20, 8, 2); x.fillStyle = '#3a3f47'; x.fill();
    if (mk >= 4) { x.save(); x.globalCompositeOperation = 'lighter'; x.fillStyle = rgba(M.glow, 0.25 + ext * 0.3); circle(x, dx, len * 0.6, 14); x.fill(); x.restore(); }
    poly(x, [[dx - 9, 2], [dx + 9, 2], [dx, 2 + len]]);
    const g = x.createLinearGradient(dx - 9, 0, dx + 9, 0); g.addColorStop(0, '#6c737d'); g.addColorStop(0.5, '#e3e8ee'); g.addColorStop(1, '#59606a');
    x.fillStyle = g; x.fill();
    x.save(); poly(x, [[dx - 9, 2], [dx + 9, 2], [dx, 2 + len]]); x.clip();
    x.strokeStyle = '#3a3f47'; x.lineWidth = 2.2;
    const sp = (o.spin || 0) % 8;
    for (let yy = -8; yy < len + 8; yy += 8) { x.beginPath(); x.moveTo(dx - 12, 2 + yy + sp); x.lineTo(dx + 12, 2 + yy + sp + 7); x.stroke(); }
    x.restore();
  });
  // tracks
  const trackY = -16;
  rrect(x, -W / 2 - 2, trackY, W + 4, 16, 8); x.fillStyle = '#1f2228'; x.fill();
  x.strokeStyle = '#0f1114'; x.lineWidth = 1.5; x.stroke();
  for (let i = 0; i < 5; i++) {
    const wx = -W / 2 + 8 + i * ((W - 16) / 4);
    circle(x, wx, trackY + 8, 5.5); x.fillStyle = '#4a4f58'; x.fill();
    x.save(); x.translate(wx, trackY + 8); x.rotate((o.track || 0) + i);
    x.strokeStyle = '#2a2d33'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(-4, 0); x.lineTo(4, 0); x.moveTo(0, -4); x.lineTo(0, 4); x.stroke(); x.restore();
  }
  x.fillStyle = 'rgba(255,255,255,0.08)';
  for (let i = 0; i < 12; i++) x.fillRect(-W / 2 + ((i * 8 + (o.track || 0) * 6) % (W)), trackY + 1, 3, 2);
  // 3D side + top faces of body
  const L = -W / 2 + 4, R = W / 2 - 4;
  if (bx || by) {
    const sideX = bx > 0 ? R : L;
    poly(x, [[sideX, bodyTop + 6], [sideX + bx, bodyTop + 6 + by], [sideX + bx, bodyBot + by], [sideX, bodyBot]]);
    x.fillStyle = shade(M.body, -0.45); x.fill();
    if (by < 0) { poly(x, [[L, bodyTop + 6], [L + bx, bodyTop + 6 + by], [R + bx, bodyTop + 6 + by], [R, bodyTop + 6]]); x.fillStyle = shade(M.body, 0.15); x.fill(); }
  }
  // body
  rrect(x, L, bodyTop + 6, R - L, bodyBot - bodyTop - 6, 8);
  const bg = x.createLinearGradient(0, bodyTop, 0, bodyBot); bg.addColorStop(0, shade(M.body, 0.25)); bg.addColorStop(1, shade(M.body, -0.25));
  x.fillStyle = bg; x.fill(); x.strokeStyle = shade(M.body, -0.6); x.lineWidth = 1.5; x.stroke();
  // hazard band
  x.save(); x.beginPath(); x.rect(L, bodyBot - 11, R - L, 7); x.clip();
  x.fillStyle = '#16181c'; x.fillRect(L, bodyBot - 11, R - L, 7);
  x.fillStyle = '#ffcc00';
  for (let i = -2; i < 14; i++) { poly(x, [[L + i * 10, bodyBot - 4], [L + i * 10 + 5, bodyBot - 4], [L + i * 10 + 12, bodyBot - 11], [L + i * 10 + 7, bodyBot - 11]]); x.fill(); }
  x.restore();
  // cockpit window
  rrect(x, L + 8, bodyTop + 14, 30, 20, 5);
  const wg = x.createLinearGradient(L + 8, bodyTop + 14, L + 38, bodyTop + 34);
  wg.addColorStop(0, '#22303f'); wg.addColorStop(1, '#0d141c'); x.fillStyle = wg; x.fill();
  x.save(); x.globalAlpha = (o.lights || 0) * 0.8; x.fillStyle = M.glow; rrect(x, L + 10, bodyTop + 16, 26, 16, 4); x.fill(); x.restore();
  x.strokeStyle = M.trim; x.lineWidth = 2; rrect(x, L + 8, bodyTop + 14, 30, 20, 5); x.stroke();
  x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 2; x.beginPath(); x.moveTo(L + 13, bodyTop + 30); x.lineTo(L + 22, bodyTop + 18); x.stroke();
  // gauge
  circle(x, R - 16, bodyTop + 22, 8); x.fillStyle = '#f4f1e8'; x.fill(); x.strokeStyle = M.trim; x.lineWidth = 2; x.stroke();
  x.save(); x.translate(R - 16, bodyTop + 22); x.rotate(-2.4 + (o.lights || 0) * 2.6 + Math.sin(t * 9) * 0.1 * (o.lights || 0));
  x.strokeStyle = '#d23'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(0, 0); x.lineTo(6, 0); x.stroke(); x.restore();
  // label plate
  rrect(x, -14, bodyTop + 38, 28, 10, 2); x.fillStyle = M.trim; x.fill();
  x.fillStyle = M.glow; x.font = 'bold 8px Nunito, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('MK ' + ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][Math.min(mk, 9)], 0, bodyTop + 43.5);
  // rivets
  x.fillStyle = shade(M.body, -0.5);
  [[L + 5, bodyTop + 10], [R - 5, bodyTop + 10], [L + 5, bodyBot - 15], [R - 5, bodyBot - 15]].forEach(([a, b]) => { circle(x, a, b, 1.6); x.fill(); });
  // exhaust + beacon + cable ring
  rrect(x, R - 14, bodyTop - 8, 7, 16, 2); x.fillStyle = '#3a3f47'; x.fill();
  rrect(x, -7, bodyTop, 14, 8, 3); x.fillStyle = M.trim; x.fill();
  circle(x, 0, bodyTop - 2, 4); x.strokeStyle = '#9aa3ad'; x.lineWidth = 2; x.stroke();
  const bOn = (o.beacon || 0) > 0 && Math.sin(t * 10) > 0;
  rrect(x, L + 12, bodyTop - 2, 10, 9, 3); x.fillStyle = bOn ? '#ff9a1f' : '#7a3a10'; x.fill();
  if (bOn) { x.save(); x.globalCompositeOperation = 'lighter'; x.fillStyle = 'rgba(255,150,40,0.45)'; circle(x, L + 17, bodyTop + 2, 14); x.fill(); x.restore(); }
  if (mk >= 4) { x.save(); x.globalCompositeOperation = 'lighter'; x.fillStyle = rgba(M.glow, 0.5 + 0.3 * Math.sin(t * 4)); circle(x, 14, bodyTop + 28, 5); x.fill(); x.restore(); }
  x.restore();
}

/* ---------------- cached UI icons ---------------- */
const Icons = {
  cache: new Map(),
  mat(mi, silhouette = false, size = 64) {
    const key = `m${mi}|${silhouette}|${size}`;
    let u = this.cache.get(key);
    if (u) return u;
    const c = Tex.canvas(size, size), x = c.getContext('2d'), m = MATERIALS[mi];
    if (!silhouette && m.glow > 0.2) {
      const g = x.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
      g.addColorStop(0, rgba(m.c1, 0.55 * m.glow)); g.addColorStop(1, rgba(m.c1, 0));
      x.fillStyle = g; x.fillRect(0, 0, size, size);
    }
    Gem3D.draw(x, size / 2, size / 2 + 1, size * 0.33, m, 0.6 + mi * 0.37, silhouette);
    u = c.toDataURL();
    this.cache.set(key, u);
    return u;
  },
  tool(ti, size = 72) {
    const key = `t${ti}|${size}`;
    let u = this.cache.get(key);
    if (u) return u;
    const c = Tex.canvas(size, size), x = c.getContext('2d');
    x.translate(size / 2, size / 2); x.scale(size / 72, size / 72);
    if (TOOLS[ti].kind === 'hands') {
      x.fillStyle = '#e0ac69'; rrect(x, -14, -10, 26, 22, 8); x.fill(); x.strokeStyle = '#a8743e'; x.lineWidth = 2; x.stroke();
      x.strokeStyle = '#b9824a'; x.lineWidth = 1.5; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(-8 + i * 7, -10); x.lineTo(-8 + i * 7, -3); x.stroke(); }
      rrect(x, -18, -4, 8, 12, 4); x.fillStyle = '#e0ac69'; x.fill(); x.stroke();
    } else if (TOOLS[ti].kind === 'mech') {
      const W = TOOLS[ti].mw * TILE, H = TOOLS[ti].style === 'titan' ? 285 : 190, sc = Math.min(64 / (W + 30), 56 / H);
      x.translate(0, (H * sc) / 2); x.scale(sc, sc);
      drawMech(x, ti, { facing: 1, t: 0.4, ext: 0 }); drawMech(x, ti, { facing: 1, t: 0.4, ext: 0, glow: true });
    } else {
      const k = TOOLS[ti].kind;
      x.rotate(k === 'pick' || k === 'shovel' ? -Math.PI / 4 : -0.25);
      x.translate(k === 'pick' ? -22 : k === 'shovel' ? -24 : -16, 0);
      drawTool(x, ti, 0.4, false);
    }
    u = c.toDataURL(); this.cache.set(key, u); return u;
  },
  weapon(wi, size = 72) {
    const key = `w${wi}|${size}`;
    let u = this.cache.get(key);
    if (u) return u;
    const c = Tex.canvas(size, size), x = c.getContext('2d');
    const W = WEAPONS[wi], len = { knife: 38, pan: 46, bat: 54, spear: 98, scythe: 72, plasma: 66, katana: 66, sword: 60 }[W.style] || 58;
    const sc = Math.min(1, 84 / len);
    x.translate(size / 2, size / 2); x.scale(size / 72, size / 72); x.rotate(-Math.PI / 4); x.scale(sc, sc); x.translate(-len / 2 + 4, 0);
    drawWeapon(x, wi, 0.4, false);
    u = c.toDataURL(); this.cache.set(key, u); return u;
  },
  machine(mk, size = 96) {
    const key = `x${mk}|${size}`;
    let u = this.cache.get(key);
    if (u) return u;
    const c = Tex.canvas(size, size), x = c.getContext('2d');
    x.translate(size / 2, size * 0.72);
    drawMachine(x, mk, { scale: size / 120, lights: 1, ext: 0.4, t: 0, bx: 8, by: -6 });
    u = c.toDataURL(); this.cache.set(key, u); return u;
  },
};
