'use strict';
/* ==========================================================================
   Deep Claim — shared helpers: math, hashing/noise, colors, number formatting
   ========================================================================== */

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const approach = (v, target, step) => (v < target ? Math.min(v + step, target) : Math.max(v - step, target));
const smoothstep = (t) => t * t * (3 - 2 * t);
const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));

const Ease = {
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inCubic: (t) => t * t * t,
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  outElastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inQuad: (t) => t * t,
};

/* ---------- deterministic hashing & value noise ---------- */
function hashInt(x) {
  x |= 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}
function hash3(a, b, c) {
  return hashInt(hashInt(hashInt(a | 0) + Math.imul(b | 0, 0x9e3779b1)) + Math.imul(c | 0, 0x85ebca6b)) / 4294967296;
}
function noise1(x, seed) {
  const i = Math.floor(x), f = x - i;
  const a = hash3(i, seed, 17), b = hash3(i + 1, seed, 17);
  return a + (b - a) * smoothstep(f);
}
function noise2(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const a = hash3(ix, iy, seed), b = hash3(ix + 1, iy, seed);
  const c = hash3(ix, iy + 1, seed), d = hash3(ix + 1, iy + 1, seed);
  const u = smoothstep(fx), v = smoothstep(fy);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- colors ---------- */
const _rgbCache = new Map();
function hexToRgb(hex) {
  let v = _rgbCache.get(hex);
  if (!v) {
    let h = hex.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    _rgbCache.set(hex, v);
  }
  return v;
}
function rgbToHex(r, g, b) {
  const c = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}
function mixHex(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}
function shade(hex, f) { return f >= 0 ? mixHex(hex, '#ffffff', f) : mixHex(hex, '#000000', -f); }
function rgba(hex, a) { const c = hexToRgb(hex); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }

/* ---------- numbers ---------- */
const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc', 'UDc', 'DDc', 'TDc', 'QaDc', 'QiDc', 'SxDc'];
function fmtNum(n, fullBelow = 1e12) {
  if (!isFinite(n)) return '∞';
  n = Math.floor(n);
  const a = Math.abs(n);
  if (a < fullBelow) return n.toLocaleString('en-US');
  const i = Math.min(Math.floor(Math.log10(a) / 3), SUFFIXES.length - 1);
  const v = n / Math.pow(10, i * 3);
  const s = Math.abs(v) >= 100 ? v.toFixed(1) : Math.abs(v) >= 10 ? v.toFixed(2) : v.toFixed(3);
  return s + SUFFIXES[i];
}
const fmtStat = (n) => (n < 100 ? String(+n.toFixed(1)) : fmtNum(n, 1e6));
const money = (n) => fmtNum(n) + '$';
const moneyShort = (n) => fmtNum(n, 1e6) + '$';
function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${s}s`;
  return `${s}s`;
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
