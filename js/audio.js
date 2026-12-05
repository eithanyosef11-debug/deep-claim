'use strict';
/* ==========================================================================
   Deep Claim — synthesized sound effects (Web Audio, no files)
   ========================================================================== */

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];
const noteHz = (semi, base = 523.25) => base * Math.pow(2, semi / 12);

const Sfx = {
  ctx: null, out: null, comp: null, noiseBuf: null,
  muted: false, vol: 0.7, last: {}, loops: {},

  init() {
    if (this.ctx) { this.resume(); return; }
    // voices load in the background: ask early, and look again when they arrive
    try { if (window.speechSynthesis) { speechSynthesis.getVoices(); speechSynthesis.addEventListener('voiceschanged', () => { this.heVoice = null; }); } } catch (e) { /* no speech */ }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.out = this.ctx.createGain();
      this.out.gain.value = this.muted ? 0 : this.vol;
      this.comp = this.ctx.createDynamicsCompressor();
      this.comp.threshold.value = -16; this.comp.knee.value = 10; this.comp.ratio.value = 5;
      this.comp.attack.value = 0.003; this.comp.release.value = 0.2;
      this.out.connect(this.comp); this.comp.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      this.loadScreams();
    } catch (e) { this.ctx = null; }
  },
  /* recorded screams for townspeople (sfx/), decoded once */
  screams: {},
  loadScreams() {
    [['m', 'sfx/scream-man.mp3'], ['f', 'sfx/scream-woman.mp3']].forEach(([k, url]) => {
      fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
        .then((ab) => new Promise((ok, no) => this.ctx.decodeAudioData(ab, ok, no)))
        .then((b) => { this.screams[k] = b; }).catch(() => { /* falls back to the made-up scream */ });
    });
  },
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  setMuted(m) { this.muted = m; if (this.out) this.out.gain.setTargetAtTime(m ? 0 : this.vol, this.ctx.currentTime, 0.05); },
  setVolume(v) { this.vol = v; if (this.out && !this.muted) this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); },
  ok(key, gap) {
    if (!this.ctx || this.muted) return false;
    if (key) {
      const now = this.ctx.currentTime;
      if (this.last[key] !== undefined && now - this.last[key] < gap) return false;
      this.last[key] = now;
    }
    return true;
  },
  now() { return this.ctx.currentTime; },

  /* ---------- primitives ---------- */
  osc(type, f, t0, dur, peak, o = {}) {
    const c = this.ctx, osc = c.createOscillator(), g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, f), t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t0 + (o.glide || dur));
    if (o.detune) osc.detune.value = o.detune;
    const a = o.a ?? 0.004;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = osc;
    if (o.lp) { const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = o.lp; node.connect(f2); node = f2; }
    node.connect(g); g.connect(o.dest || this.out);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  },
  noise(t0, dur, peak, o = {}) {
    const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = o.rate || 1;
    f.type = o.type || 'lowpass';
    f.frequency.setValueAtTime(o.f || 1200, t0);
    if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
    f.Q.value = o.q || 0.8;
    const a = o.a ?? 0.003;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(o.dest || this.out);
    src.start(t0, Math.random() * 0.6, dur + 0.1);
  },
  chime(semis, t0, step, peak, base = 523.25, type = 'sine') {
    semis.forEach((s, i) => {
      const t = t0 + i * step, f = noteHz(s, base);
      this.osc(type, f, t, 0.5, peak);
      this.osc('sine', f * 2, t, 0.3, peak * 0.35);
    });
  },

  /* ---------- mining ---------- */
  hit(m, hardness = 0.3) {
    if (!this.ok('hit', 0.035)) return;
    const t = this.now(), p = rand(0.92, 1.08), st = m.style;
    if (st === 'dirt') {
      this.noise(t, 0.09, 0.32, { f: 700 * p, to: 250, q: 0.7 });
      this.osc('sine', 110 * p, t, 0.1, 0.35, { to: 55 });
    } else {
      const bright = clamp(1400 + hardness * 2400, 1200, 4200) * p;
      this.noise(t, 0.07, 0.3, { type: 'bandpass', f: bright, q: 1.4 });
      this.noise(t, 0.05, 0.22, { f: 500, to: 200 });
      this.osc('sine', 140 * p, t, 0.08, 0.3, { to: 70 });
      if (st === 'metal' || st === 'coal') {
        this.osc('triangle', 1250 * p, t, 0.22, 0.07);
        this.osc('sine', 2140 * p, t, 0.18, 0.05);
      } else if (st === 'gem' || st === 'diamond' || st === 'crystal' || st === 'singularity') {
        this.osc('sine', 2600 * p, t, 0.35, 0.07);
        this.osc('sine', 3910 * p, t, 0.28, 0.04);
      }
    }
  },
  grind(m) { // rapid tools
    if (!this.ok('grind', 0.06)) return;
    const t = this.now();
    this.noise(t, 0.06, 0.12, { type: 'bandpass', f: m.style === 'dirt' ? 700 : 2200, q: 2 });
  },
  brk(m, loud = 1) {
    if (!this.ok('brk', 0.04)) return;
    const t = this.now(), p = rand(0.94, 1.06);
    const heavy = m.style === 'dirt' ? 0.8 : 1;
    this.noise(t, 0.22, 0.38 * loud, { f: 2400 * p, to: 180, q: 0.6 });
    this.noise(t + 0.03, 0.12, 0.2 * loud * heavy, { type: 'bandpass', f: 900 * p, q: 1.2 });
    this.osc('sine', 90 * p, t, 0.16, 0.42 * loud, { to: 40 });
    if (m.kind === 'ore' && m.rarity >= 1) {
      const n = Math.min(3 + m.rarity, 8);
      this.chime(PENTA.slice(m.rarity, m.rarity + n), t + 0.02, 0.045, 0.06 + m.rarity * 0.012);
    } else if (m.kind === 'ore') {
      this.osc('triangle', 880 * p, t + 0.02, 0.18, 0.06);
    }
  },
  pop() {
    if (!this.ok('pop', 0.05)) return;
    const t = this.now();
    this.osc('sine', 420, t, 0.09, 0.12, { to: 980 });
  },
  rare(rarity) {
    if (!this.ok('rare', 0.2)) return;
    const t = this.now();
    this.chime([0, 4, 7, 12, 16, 19].slice(0, 3 + Math.min(3, rarity)), t + 0.08, 0.07, 0.12, 659.25);
    this.osc('sine', 1318, t + 0.4, 0.8, 0.05);
  },
  discover(rarity) {
    if (!this.ctx || this.muted) return;
    const t = this.now();
    [0, 4, 7, 11].forEach((s) => this.osc('sawtooth', noteHz(s, 261.63), t, 1.6, 0.05, { a: 0.15, lp: 1800 }));
    this.chime([0, 4, 7, 12, 16, 19, 24, 28].slice(0, 5 + Math.min(3, rarity)), t + 0.15, 0.08, 0.13, 523.25);
    this.noise(t, 1.2, 0.06, { type: 'highpass', f: 6000, a: 0.3 });
  },

  /* ---------- money ---------- */
  coin(i = 0) {
    if (!this.ok('coin', 0.025)) return;
    const t = this.now(), f = 1800 + i * 90;
    this.osc('square', f, t, 0.08, 0.035, { lp: 5000 });
    this.osc('sine', f * 1.5, t + 0.04, 0.2, 0.05);
  },
  sell(big = false) {
    if (!this.ctx || this.muted) return;
    const t = this.now();
    // cha-ching
    this.noise(t, 0.12, 0.25, { type: 'bandpass', f: 3000, q: 1 });
    this.osc('square', 1975, t + 0.02, 0.12, 0.05, { lp: 6000 });
    this.osc('square', 2637, t + 0.12, 0.35, 0.06, { lp: 6000 });
    this.osc('sine', 5274, t + 0.12, 0.5, 0.04);
    // rising arpeggio
    this.chime(big ? [0, 4, 7, 12, 16, 19, 24] : [0, 4, 7, 12], t + 0.2, 0.06, 0.12, 523.25);
    if (big) this.osc('sawtooth', 130.8, t + 0.2, 1.2, 0.08, { a: 0.05, lp: 900 });
  },
  buy() {
    if (!this.ctx || this.muted) return;
    const t = this.now();
    this.chime([0, 7, 12, 16, 19, 24], t, 0.055, 0.12, 392);
    this.noise(t, 0.4, 0.06, { type: 'highpass', f: 5000 });
  },
  deny() {
    if (!this.ok('deny', 0.2)) return;
    const t = this.now();
    this.osc('square', 180, t, 0.12, 0.08, { lp: 900 });
    this.osc('square', 140, t + 0.12, 0.16, 0.08, { lp: 900 });
  },
  unlock() {
    if (!this.ctx || this.muted) return;
    const t = this.now();
    this.noise(t, 0.4, 0.2, { type: 'bandpass', f: 1500, q: 3 });
    [0, 4, 7, 12].forEach((s, i) => this.osc('sawtooth', noteHz(s, 196), t + i * 0.12, 0.9, 0.06, { lp: 2200 }));
    this.chime([12, 16, 19, 24, 28, 31], t + 0.5, 0.07, 0.11, 523.25);
  },

  /* ---------- movement / world ---------- */
  jump() { if (!this.ok('jump', 0.1)) return; const t = this.now(); this.osc('sine', 260, t, 0.12, 0.08, { to: 520 }); },
  land(v) { if (!this.ok('land', 0.12)) return; const t = this.now(); this.noise(t, 0.1, clamp(v / 1500, 0.05, 0.3), { f: 500, to: 150 }); },
  step() { if (!this.ok('step', 0.12)) return; const t = this.now(); this.noise(t, 0.05, 0.06, { f: 900, to: 300, rate: rand(0.8, 1.2) }); },
  clank() { if (!this.ok('clank', 0.08)) return; const t = this.now(); this.noise(t, 0.15, 0.25, { type: 'bandpass', f: 600, q: 3 }); this.osc('triangle', 220, t, 0.2, 0.1); },
  ding() { if (!this.ok('ding', 0.15)) return; const t = this.now(); this.osc('sine', 1318.5, t, 0.9, 0.12); this.osc('sine', 1046.5, t + 0.16, 1.1, 0.12); },
  /* a meaty cartoon punch */
  punch(big = false) {
    if (!this.ok('punch', 0.05)) return; const t = this.now();
    this.osc('sine', big ? 150 : 180, t, 0.22, big ? 0.55 : 0.42, { to: 38 });
    this.noise(t, 0.09, big ? 0.42 : 0.32, { f: 2600, to: 500 });
    this.noise(t + 0.01, 0.2, 0.18, { f: 500, to: 90 });
  },
  boing() { if (!this.ok('boing', 0.12)) return; const t = this.now(); this.osc('triangle', 140, t, 0.35, 0.18, { to: 420 }); this.osc('sine', 70, t, 0.2, 0.2, { to: 40 }); },
  whistle() { if (!this.ok('whistle', 0.3)) return; const t = this.now(); this.osc('sine', 520, t + 0.05, 0.55, 0.07, { to: 1900 }); },
  /* the gangster talks: Hebrew text-to-speech when the browser has a Hebrew voice */
  say(text, force = false) {
    const ss = window.speechSynthesis;
    if (this.muted || !ss || typeof SpeechSynthesisUtterance === 'undefined') return;
    if ((ss.speaking || ss.pending) && !force) return; // let the last line finish so it can be understood
    if (!this.heVoice) {
      const vs = ss.getVoices().filter((v) => /^(he|iw)/i.test(v.lang));
      this.heVoice = vs.find((v) => /online|natural/i.test(v.name)) || vs.find((v) => /asaf|avri/i.test(v.name)) || vs[0] || null;
    }
    if (!this.heVoice) return;
    try {
      const u = new SpeechSynthesisUtterance(text.replace(/[!?]+/g, '!').replace(/\.{2,}/g, ','));
      u.voice = this.heVoice; u.lang = this.heVoice.lang; u.pitch = 0.9; u.rate = 0.95; u.volume = 1;
      // the game goes quieter while he talks
      const duck = (on) => { if (this.out && !this.muted) this.out.gain.setTargetAtTime(on ? this.vol * 0.35 : this.vol, this.ctx.currentTime, 0.08); };
      u.onstart = () => duck(true); u.onend = u.onerror = () => duck(false);
      if (force) ss.cancel();
      ss.speak(u);
    } catch (e) { /* no voice: the speech bubble still shows */ }
  },
  thump() { if (!this.ok('thump', 0.1)) return; const t = this.now(); this.osc('sine', 70, t, 0.4, 0.5, { to: 30 }); this.noise(t, 0.4, 0.3, { f: 400, to: 80 }); },
  whoosh() { if (!this.ok('whoosh', 0.05)) return; const t = this.now(); this.noise(t, 0.3, 0.08, { type: 'bandpass', f: 600, to: 2400, q: 1.5, a: 0.08 }); },
  machineStart() {
    if (!this.ctx || this.muted) return;
    const t = this.now();
    this.osc('sawtooth', 50, t, 2.2, 0.1, { to: 160, glide: 1.8, a: 0.2, lp: 900 });
    this.osc('square', 25, t, 2.2, 0.05, { to: 80, glide: 1.8, a: 0.2, lp: 300 });
    [0.2, 0.7, 1.2].forEach((d) => this.noise(t + d, 0.3, 0.12, { type: 'highpass', f: 3000, to: 1200 }));
    this.chime([0, 7, 12], t + 2.0, 0.08, 0.1, 440, 'triangle');
  },
  uiHover() { if (!this.ok('hover', 0.04)) return; this.osc('sine', 1400, this.now(), 0.04, 0.025); },
  uiClick() { if (!this.ok('click', 0.04)) return; const t = this.now(); this.osc('triangle', 900, t, 0.06, 0.06, { to: 1300 }); },
  open() { if (!this.ok('open', 0.1)) return; const t = this.now(); this.osc('sine', 500, t, 0.12, 0.06, { to: 900 }); this.noise(t, 0.1, 0.04, { type: 'highpass', f: 3000 }); },
  close() { if (!this.ok('close', 0.1)) return; const t = this.now(); this.osc('sine', 800, t, 0.1, 0.05, { to: 450 }); },
  /* a townsperson screams: the recording for a woman or a man. A plain hit cuts it short (the next hit
     starts a fresh one), a knock-out lets the whole scream play. */
  scream(high = true, full = false) {
    const b = this.screams[high ? 'f' : 'm'];
    if (!b) return this.synthScream(high);
    if (!this.ok('screamF', 0.08)) return;
    const c = this.ctx, t = this.now(), prev = this.screamNow;
    if (prev) { try { prev.g.gain.cancelScheduledValues(t); prev.g.gain.setValueAtTime(prev.g.gain.value, t); prev.g.gain.linearRampToValueAtTime(0.0001, t + 0.06); prev.s.stop(t + 0.08); } catch (e) { /* already done */ } }
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = b; s.playbackRate.value = rand(0.96, 1.05);
    const vol = 0.6, len = full ? b.duration : Math.min(b.duration, 1.6);
    g.gain.setValueAtTime(vol, t);
    if (!full) { g.gain.setValueAtTime(vol, t + len - 0.35); g.gain.linearRampToValueAtTime(0.0001, t + len); }
    s.connect(g); g.connect(this.out);
    s.start(t); s.stop(t + len + 0.05);
    this.screamNow = { s, g };
    s.onended = () => { if (this.screamNow && this.screamNow.s === s) this.screamNow = null; };
  },
  /* each weapon has its own hit sound */
  weaponHit(kind) {
    if (!this.ok('whit', 0.05)) return;
    const t = this.now();
    switch (kind) {
      case 'slash': this.noise(t, 0.16, 0.22, { type: 'highpass', f: 2500, to: 6000, q: 0.7 }); this.osc('triangle', 2400, t + 0.02, 0.35, 0.05, { to: 2100 }); break;
      case 'bong': this.osc('sine', 410, t, 1.1, 0.35); this.osc('sine', 1180, t, 0.7, 0.14); this.osc('triangle', 1730, t, 0.4, 0.06); break;
      case 'crack': this.noise(t, 0.09, 0.45, { f: 2600, to: 500, q: 1.2 }); this.osc('sine', 120, t, 0.25, 0.4, { to: 50 }); break;
      case 'chop': this.noise(t, 0.12, 0.35, { type: 'bandpass', f: 1400, q: 1.5 }); this.osc('sine', 160, t, 0.2, 0.35, { to: 70 }); break;
      case 'zap': this.osc('sawtooth', 180, t, 0.3, 0.12, { to: 90, lp: 1800 }); this.osc('square', 880, t, 0.12, 0.05, { to: 1760 }); this.noise(t, 0.1, 0.1, { type: 'highpass', f: 4000 }); break;
      case 'thunder': this.noise(t, 1.4, 0.55, { f: 3000, to: 120, q: 0.6 }); this.osc('sine', 60, t, 1.0, 0.5, { to: 30 }); this.noise(t, 0.06, 0.4, { type: 'highpass', f: 2000 }); break;
      default: this.thump();
    }
  },
  /* the made-up scream, used only until the recordings have loaded */
  synthScream(high = true) {
    if (!this.ok('scream', 0.2)) return;
    const c = this.ctx, t = this.now(), dur = rand(0.6, 0.85);
    const f0 = (high ? 1020 : 820) * rand(0.92, 1.08);
    const o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), mix = c.createGain(), g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * 0.7, t);
    o.frequency.exponentialRampToValueAtTime(f0 * 1.2, t + 0.07);
    o.frequency.setValueAtTime(f0 * 1.2, t + 0.07);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.85, t + dur);
    lfo.frequency.value = rand(9, 13); lg.gain.value = f0 * 0.045;
    lfo.connect(lg); lg.connect(o.frequency);
    [[high ? 1100 : 950, 5, 1], [high ? 1650 : 1400, 7, 0.7], [3100, 9, 0.35]].forEach(([f, q, v]) => {
      const bp = c.createBiquadFilter(), vg = c.createGain();
      bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; vg.gain.value = v;
      o.connect(bp); bp.connect(vg); vg.connect(mix);
    });
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.4, t + 0.03);
    g.gain.setValueAtTime(0.4, t + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    mix.connect(g); g.connect(this.out);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
    this.noise(t, dur * 0.8, 0.035, { type: 'bandpass', f: 2600, q: 1.2 }); // breath
  },
  hammer() { if (!this.ok('hammer', 0.3)) return; const t = this.now(); this.osc('triangle', 1700, t, 0.25, 0.04); this.noise(t, 0.05, 0.08, { type: 'bandpass', f: 3000, q: 2 }); },

  /* ---------- continuous loops ---------- */
  loop(name, build) { if (!this.loops[name]) this.loops[name] = build(this.ctx); return this.loops[name]; },
  setElevator(speed) {
    if (!this.ctx) return;
    const L = this.loop('elev', (c) => {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 48;
      const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 96;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
      const g = c.createGain(); g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(this.out); o.start(); o2.start();
      return { o, o2, g };
    });
    const t = this.ctx.currentTime, s = Math.abs(speed);
    L.g.gain.setTargetAtTime(this.muted || s < 0.05 ? 0 : Math.min(0.09, 0.025 + s * 0.004), t, 0.08);
    L.o.frequency.setTargetAtTime(42 + Math.min(s, 40) * 3, t, 0.1);
    L.o2.frequency.setTargetAtTime(84 + Math.min(s, 40) * 6, t, 0.1);
  },
  setMachine(level) { // 0..1 proximity-weighted
    if (!this.ctx) return;
    const L = this.loop('mach', (c) => {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 95;
      const n = c.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
      const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1700; nf.Q.value = 1.2;
      const of = c.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 700;
      const lfo = c.createOscillator(); lfo.frequency.value = 11; const lg = c.createGain(); lg.gain.value = 12;
      lfo.connect(lg); lg.connect(o.frequency);
      const g = c.createGain(); g.gain.value = 0;
      o.connect(of); of.connect(g); n.connect(nf); nf.connect(g); g.connect(this.out);
      o.start(); n.start(); lfo.start();
      return { g };
    });
    L.g.gain.setTargetAtTime(this.muted ? 0 : clamp(level, 0, 1) * 0.07, this.ctx.currentTime, 0.15);
  },
  setTool(level, kind) { // player drill/laser whine
    if (!this.ctx) return;
    const L = this.loop('tool', (c) => {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 180;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 2;
      const g = c.createGain(); g.gain.value = 0;
      o.connect(f); f.connect(g); g.connect(this.out); o.start();
      return { o, f, g };
    });
    const t = this.ctx.currentTime;
    const laser = kind === 'laser';
    L.o.type = laser ? 'sine' : 'sawtooth';
    L.o.frequency.setTargetAtTime(laser ? 880 : kind === 'hammer' ? 60 : kind === 'mech' ? 70 : 210, t, 0.05);
    L.f.frequency.setTargetAtTime(laser ? 1760 : 1300, t, 0.05);
    L.g.gain.setTargetAtTime(this.muted ? 0 : clamp(level, 0, 1) * (laser ? 0.05 : 0.07), t, 0.05);
  },
};
