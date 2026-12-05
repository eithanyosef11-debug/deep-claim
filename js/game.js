'use strict';
/* ==========================================================================
   Deep Claim — game state, input, saving, economy actions, main loop
   ========================================================================== */

const DAY_LENGTH = 600;
const SAVE_KEY = 'deepclaim_save_v1';

function freshState() {
  return {
    money: 0, totalEarned: 0, bestSale: 0,
    tools: [0], equipped: 0, weapons: [], weapon: -1,
    up: { strength: 0, luck: 0, market: 0, xp: 0, boots: 0, elevator: 0, lamp: 0, overdrive: 0 },
    plotsOwned: 1, inv: {}, discovered: { dirt: 1 }, machines: [],
    stats: { blocks: 0, playTime: 0, deepest: -1, sold: 0 },
    settings: { mute: false, vol: 0.7, haptics: true },
    time: 0.12, clock: 0, slowmo: 0, nav: null, started: false,
    level: 1, xp: 0, rebirths: 0, runEarned: 0,
    contracts: [], daily: null, cDone: 0, cId: 0, skipT: -999, bonus: 0, bonusFrom: 0,
  };
}
let G = freshState();

/* ============================== INPUT ============================== */
const KEYMAP = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  Space: 'jump', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyE: 'interact', KeyI: 'inventory', KeyQ: 'equipment', KeyB: 'shop',
  KeyU: 'upgrades', KeyN: 'workshop', KeyP: 'plots', KeyM: 'mute', KeyH: 'help', KeyO: 'online', KeyC: 'contracts', KeyG: 'rebirth', KeyL: 'level', KeyK: 'armory', Escape: 'escape', KeyR: 'surface', KeyF: 'deepest', Tab: 'inventory',
};
const Input = {
  keys: {}, pressedSet: new Set(), digits: [],
  mouse: { sx: 0, sy: 0, wx: 0, wy: 0, down: false, over: false },
  held(a) { return !!this.keys[a]; },
  pressed(a) { return this.pressedSet.has(a); },
  endFrame() { this.pressedSet.clear(); this.digits.length = 0; },
  init() {
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      Sfx.init();
      const a = KEYMAP[e.code];
      if (/^Digit[1-9]$/.test(e.code)) this.digits.push(+e.code.slice(5));
      if (!a) return;
      if (!e.repeat) this.pressedSet.add(a);
      this.keys[a] = true;
      if (['jump', 'up', 'down', 'left', 'right', 'inventory'].includes(a) || e.code === 'Space') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => { const a = KEYMAP[e.code]; if (a) this.keys[a] = false; });
    window.addEventListener('blur', () => { this.keys = {}; this.mouse.down = false; });
    const cv = document.getElementById('cv');
    cv.addEventListener('mousemove', (e) => { this.mouse.sx = e.clientX; this.mouse.sy = e.clientY; this.mouse.over = true; });
    cv.addEventListener('mouseenter', () => { this.mouse.over = true; });
    cv.addEventListener('mouseleave', () => { this.mouse.over = false; });
    cv.addEventListener('mousedown', (e) => { if (e.button === 0) { this.mouse.down = true; this.mouse.sx = e.clientX; this.mouse.sy = e.clientY; this.mouse.over = true; Sfx.init(); } });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.down = false; });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    // basic touch support: hold to mine where you touch
    // (only fingers on the game view count: a thumb on the pad or a button never digs)
    cv.addEventListener('touchstart', (e) => { const t = e.targetTouches[0]; if (!t) return; this.mouse.sx = t.clientX; this.mouse.sy = t.clientY; this.mouse.down = true; this.mouse.over = true; Sfx.init(); }, { passive: true });
    cv.addEventListener('touchmove', (e) => { const t = e.targetTouches[0]; if (!t) return; this.mouse.sx = t.clientX; this.mouse.sy = t.clientY; }, { passive: true });
    const lift = (e) => { if (!e.targetTouches.length) this.mouse.down = false; };
    cv.addEventListener('touchend', lift);
    cv.addEventListener('touchcancel', lift);
  },
};

/* ============================== SAVING ============================== */
const Save = {
  db: null, uid: null, busy: false, lastCloud: 0, cloudReady: null,
  serialize() {
    // visiting a friend's shared mine: your own claim stays exactly as you left it
    if (Net.stash) return Net.stashedSave();
    return {
      v: 1, savedAt: Date.now(),
      money: G.money, totalEarned: G.totalEarned, bestSale: G.bestSale,
      tools: G.tools, equipped: G.equipped, weapons: G.weapons, weapon: G.weapon, up: G.up, plotsOwned: G.plotsOwned,
      inv: G.inv, discovered: G.discovered, stats: G.stats, settings: G.settings, time: G.time,
      plots: World.serialize(),
      machines: G.machines.map((m) => ({
        mk: m.mk, plot: m.state === 'storage' || m.state === 'away' || m.state === 'carried' || m.state === 'raising' ? -1 : m.plot,
        state: m.state === 'carried' || m.state === 'raising' ? 'carried' : m.state === 'storage' || m.state === 'away' ? 'storage' : 'working',
        x: m.x, mined: m.mined, earned: m.earned, rate: m.rate,
      })),
      player: { x: Player.x, y: Player.y, inElev: Player.inElev, facing: Player.facing },
      cars: Elevators.cars.map((c) => Math.round(c.target !== null ? c.target : c.y)),
      ...Progress.save(),
    };
  },
  apply(d) {
    G = freshState();
    World.init(); World.setLuck(0); Elevators.init();
    Player.carrying = null; Player.inElev = -1; Machines.nextId = 1;
    if (!d || typeof d !== 'object') return;
    const num = (v, def = 0) => (typeof v === 'number' && isFinite(v) ? v : def);
    G.money = num(d.money); G.totalEarned = num(d.totalEarned); G.bestSale = num(d.bestSale);
    if (Array.isArray(d.tools)) G.tools = d.tools.filter((i) => Number.isInteger(i) && i >= 0 && i < TOOLS.length);
    if (!G.tools.includes(0)) G.tools.unshift(0);
    G.equipped = G.tools.includes(d.equipped) ? d.equipped : 0;
    if (Array.isArray(d.weapons)) G.weapons = [...new Set(d.weapons.filter((i) => Number.isInteger(i) && i >= 0 && i < WEAPONS.length))];
    G.weapon = G.weapons.includes(d.weapon) ? d.weapon : -1;
    if (d.up) for (const k in G.up) G.up[k] = clamp(num(d.up[k]) | 0, 0, UPGRADES[k].max);
    G.plotsOwned = clamp(num(d.plotsOwned, 1) | 0, 1, PLOT_COUNT);
    if (d.inv) for (const k in d.inv) if (MAT[k] && d.inv[k]) G.inv[k] = { n: num(d.inv[k].n), v: num(d.inv[k].v) };
    if (d.discovered) for (const k in d.discovered) if (MAT[k]) G.discovered[k] = 1;
    if (d.stats) Object.assign(G.stats, d.stats);
    if (d.settings) Object.assign(G.settings, d.settings);
    Progress.load(d, G);
    G.time = num(d.time, 0.12) % 1;
    World.load(d.plots);
    World.setLuck(G.up.luck);
    Elevators.init();
    if (Array.isArray(d.cars)) d.cars.forEach((r, p) => { if (Elevators.cars[p]) Elevators.cars[p].y = clamp(num(r, -1), -1, Elevators.maxRow(p)); });
    Player.carrying = null; Player.inElev = -1;
    Machines.nextId = 1;
    if (Array.isArray(d.machines)) {
      d.machines.forEach((s) => {
        const m = Machines.create(clamp(num(s.mk) | 0, 0, MACHINE_MODELS.length - 1));
        m.mined = num(s.mined); m.earned = num(s.earned); m.rate = num(s.rate);
        if (s.state === 'working' && s.plot >= 0 && s.plot < G.plotsOwned) {
          m.state = 'working'; m.plot = s.plot; m.lights = 1;
          m.x = clamp(num(s.x, Machines.holeCenter(s.plot)), World.hole0(s.plot) * TILE + 32, (World.shaft(s.plot) * TILE) - 32);
          m.y = World.plots[s.plot].clearedTo * TILE;
        } else if (s.state === 'carried' && !Player.carrying) { m.state = 'carried'; Player.carrying = m; }
        else m.state = 'storage';
        G.machines.push(m);
      });
    }
    const pl = d.player || {};
    Player.x = num(pl.x, -3 * TILE); Player.y = num(pl.y, 0); Player.facing = pl.facing === -1 ? -1 : 1;
    Player.vx = 0; Player.vy = 0;
    if (Number.isInteger(pl.inElev) && pl.inElev >= 0 && pl.inElev < G.plotsOwned && !Player.carrying) Player.inElev = pl.inElev;
    // safety: never spawn inside rock or beyond the gate
    if (Player.inElev < 0) {
      const tx = Math.floor(Player.x / TILE), ty = Math.floor((Player.y - 1) / TILE);
      if (World.isSolid(tx, ty) || Player.x > Player.maxX() || Player.x < Player.minX()) { Player.x = -3 * TILE; Player.y = 0; }
    }
  },
  /* every player gets their own save: signed-in players by their account id, everyone else as "guest" */
  loaded: false, scope: 'guest', queued: null,
  localKey() { return `${SAVE_KEY}:${this.scope}`; },
  local() {
    try {
      const s = localStorage.getItem(this.localKey());
      if (s) return JSON.parse(s);
      // older versions kept one shared save per browser: hand it to whoever loads first, then retire it
      const legacy = localStorage.getItem(SAVE_KEY);
      if (legacy) { localStorage.setItem(this.localKey(), legacy); localStorage.removeItem(SAVE_KEY); return JSON.parse(legacy); }
    } catch (e) { /* storage unavailable */ }
    return null;
  },
  writeLocal(d) { try { localStorage.setItem(this.localKey(), JSON.stringify(d)); } catch (e) { /* storage unavailable */ } },
  clearLocal() { try { localStorage.removeItem(this.localKey()); } catch (e) { /* ignore */ } },
  async initCloud() {
    try {
      if (!window.claude || typeof window.claude.use !== 'function') return;
      const user = await window.claude.use('user');
      const uid = user ? await user.id() : null;
      if (!uid) return;
      const db = await window.claude.use('db');
      // the save was already picked without the account: keep this session on that save
      if (!db || this.loaded) return;
      this.db = db; this.uid = uid; this.scope = 'u_' + uid;
    } catch (e) { this.db = null; }
  },
  async loadCloud() {
    if (!this.db) return null;
    try {
      const snap = await this.db.doc(`data/users/${this.uid}/save`).get();
      if (snap.exists) { const d = snap.data(); return d && typeof d.json === 'string' ? JSON.parse(d.json) : null; }
    } catch (e) { /* offline */ }
    return null;
  },
  async writeCloud(d) {
    if (!this.db) return;
    // one write at a time; while busy, keep only the newest save and send it next
    if (this.busy) { this.queued = d; return; }
    this.busy = true;
    try { await this.db.doc(`data/users/${this.uid}/save`).set({ json: JSON.stringify(d), savedAt: d.savedAt }); }
    catch (e) { if (e && (e.code === 'invalid_argument' || e.code === 'revoked' || e.code === 'not_granted')) this.db = null; }
    this.busy = false;
    if (this.queued) { const q = this.queued; this.queued = null; this.writeCloud(q); }
  },
  save(cloud = false) {
    if (!G.started || !this.loaded) return;
    const d = this.serialize();
    this.writeLocal(d);
    if (this.db && (cloud || Date.now() - this.lastCloud > 30000)) { this.lastCloud = Date.now(); this.writeCloud(d); }
  },
};

/* ============================== GAME ============================== */
const Game = {
  interaction: null, timers: [], lastTs: 0, autosaveT: 10, t: 0,

  boot(hotData) {
    World.init(); Elevators.init(); NPCs.init();
    Input.init(); R.init(); UI.init(); Touch.init(); Net.init();
    Save.cloudReady = Save.initCloud();
    try { if (window.claude && window.claude.hot) window.claude.hot.snapshot(() => ({ save: Save.serialize(), started: G.started })); } catch (e) { /* not in viewer */ }
    window.addEventListener('beforeunload', () => Save.save(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) Save.save(true); });
    requestAnimationFrame((ts) => this.loop(ts));
    // browsers stop drawing hidden tabs: keep the Auto-Miners digging anyway
    setInterval(() => this.bgTick(), 250);
    this.loadSave(hotData);
  },
  /* find this player's save (their account first, then this browser), newest wins */
  async loadSave(hotData) {
    const btn = document.getElementById('btn-play');
    btn.disabled = true; btn.textContent = 'Loading your save…';
    const wait = (ms) => new Promise((r) => setTimeout(() => r(null), ms));
    let d = null;
    if (hotData && hotData.save) d = hotData.save;
    else {
      await Promise.race([Save.cloudReady, wait(4000)]);
      Save.loaded = true; // from here on the save slot (account or guest) is fixed for this session
      const local = Save.local();
      const cloud = Save.db ? await Promise.race([Save.loadCloud(), wait(4000)]) : null;
      d = cloud && (!local || (cloud.savedAt || 0) > (local.savedAt || 0)) ? cloud : local;
    }
    Save.loaded = true;
    this.pendingLocal = d;
    Save.apply(d);
    Sfx.muted = G.settings.mute; Sfx.vol = G.settings.vol;
    UI.moneyDisp = G.money;
    this.renderTitle(d);
    btn.disabled = false;
    if (hotData && hotData.save && hotData.started) this.play();
  },
  renderTitle(d) {
    const has = !!d && !!d.stats && d.stats.blocks > 0;
    document.getElementById('btn-play').textContent = has ? 'Continue' : 'Start digging';
    const nb = document.getElementById('btn-new');
    nb.hidden = !has; nb.textContent = 'Start over from 0$'; nb.classList.remove('danger'); delete nb.dataset.confirm;
    const info = document.getElementById('t-save');
    const ago = (t) => {
      const s = (Date.now() - t) / 1000;
      if (!t || s < 90) return 'just now';
      if (s < 3600) return `${Math.round(s / 60)} minutes ago`;
      if (s < 86400) return `${Math.round(s / 3600)} hours ago`;
      return s < 172800 ? 'yesterday' : `${Math.floor(s / 86400)} days ago`;
    };
    info.querySelector('.ts-line').textContent = has
      ? `Your claim: ${money(d.money || 0)} · deepest ${fmtNum(Math.max(0, (d.stats.deepest || 0) + 1))} m · last played ${ago(d.savedAt)}`
      : 'A fresh claim: you start from 0$.';
    info.querySelector('.ts-where').textContent = Save.db
      ? 'Progress saves to your Claude account. Every player has their own save.'
      : 'Progress saves in this browser.';
  },
  async play() {
    if (G.started || !Save.loaded) return;
    Sfx.init();
    const btn = document.getElementById('btn-play');
    btn.disabled = true;
    G.started = true;
    UI.el.title.classList.add('gone');
    setTimeout(() => { UI.el.title.hidden = true; }, 600);
    Sfx.setMuted(G.settings.mute);
    UI.moneyDisp = G.money;
    this.offlineProgress(this.pendingLocal);
    if (!this.pendingLocal || !(this.pendingLocal.stats && this.pendingLocal.stats.blocks > 0)) {
      setTimeout(() => { if (!UI.panel) UI.open('help'); }, 700);
      G.nav = { x: (World.hole0(0) + 2.5) * TILE, y: -40, label: 'Plot 1' };
    }
    Save.save(true);
  },
  newGameFromTitle() {
    const b = document.getElementById('btn-new');
    if (!b.dataset.confirm) { b.dataset.confirm = '1'; b.textContent = 'Click again to erase your save'; b.classList.add('danger'); return; }
    this.wipe();
    this.play();
  },
  /* erase this player's save; the fresh 0$ state is written over it by the next save */
  wipe() {
    Save.clearLocal();
    this.pendingLocal = null;
    Save.apply(null);
    Player.x = -3 * TILE; Player.y = 0; Player.inElev = -1; Player.carrying = null; Player.dmg.clear();
    FX.list.length = 0; FX.items.length = 0;
    UI.moneyDisp = 0;
  },
  resetAll() {
    if (Net.state === 'in') Net.leave();
    Net.stash = null;
    this.wipe();
    G.started = true;
    UI.close();
    UI.toast('Progress erased. A fresh claim awaits!', 'info');
    G.nav = { x: (World.hole0(0) + 2.5) * TILE, y: -40, label: 'Plot 1' };
    Save.save(true);
  },
  offlineProgress(d) {
    if (!d || !d.savedAt) return;
    const secs = Math.min(4 * 3600, (Date.now() - (d.offlineFrom || d.savedAt)) / 1000);
    const working = G.machines.filter((m) => m.state === 'working');
    if (secs < 60 || !working.length) return;
    let blocks = 0, value = 0;
    working.forEach((m) => { const r = Machines.simulate(m, secs); blocks += r.blocks; value += r.value; });
    if (blocks > 0) { UI.welcome = { blocks, value, secs }; setTimeout(() => UI.open('welcome'), 800); }
  },
  after(delay, fn) { this.timers.push({ t: delay, fn }); },

  /* the tab is hidden (or minimized): no frames come, so run the parts that keep earning */
  bgTick() {
    const now = performance.now();
    if (now - (this.frameAt || 0) < 400) { this.bgLast = now; return; }
    const total = clamp((now - (this.bgLast || now)) / 1000, 0, 120);
    this.bgLast = now;
    if (!G.started || total <= 0) return;
    try {
      const step = total > 10 ? 0.1 : 0.05;
      for (let el = total; el > 1e-6; el -= step) {
        const dt = Math.min(step, el);
        G.clock += dt;
        Elevators.update(dt);
        Machines.update(dt);
      }
      G.time = (G.time + total / DAY_LENGTH) % 1;
      G.stats.playTime += total;
      Net.update(Math.min(total, 1));
      Progress.update(total, true);
      // effects nobody can see would just pile up
      FX.list.length = 0; FX.items.length = 0;
      this.autosaveT -= total;
      if (this.autosaveT <= 0) { this.autosaveT = 10; Save.save(); }
    } catch (e) { console.error(e); }
  },
  loop(ts) {
    this.frameAt = performance.now();
    const raw = Math.min(0.05, (ts - (this.lastTs || ts)) / 1000);
    this.lastTs = ts;
    this.t += raw;
    try { this.update(raw); R.draw(this.t); }
    catch (e) { console.error(e); }
    Input.endFrame();
    requestAnimationFrame((t2) => this.loop(t2));
  },
  update(raw) {
    const m = Input.mouse;
    m.wx = R.sx2wx(m.sx); m.wy = R.sy2wy(m.sy);
    if (!G.started) {
      G.time = (G.time + raw / DAY_LENGTH) % 1;
      NPCs.update(raw); FX.update(raw); Machines.update(raw); Elevators.update(raw);
      R.updateCamera(raw);
      R.cam.x += Math.sin(this.t * 0.15) * 0.6;
      return;
    }
    G.slowmo = Math.max(0, G.slowmo - raw);
    G.hitStop = Math.max(0, (G.hitStop || 0) - raw);
    const dt = raw * (G.slowmo > 0 ? 0.3 : 1) * (G.hitStop > 0 ? 0.06 : 1);
    G.clock += dt; G.stats.playTime += raw;
    G.time = (G.time + raw / DAY_LENGTH) % 1;
    for (let i = this.timers.length - 1; i >= 0; i--) { const tm = this.timers[i]; tm.t -= raw; if (tm.t <= 0) { this.timers.splice(i, 1); tm.fn(); } }
    this.handleKeys();
    Player.update(dt);
    Elevators.update(dt);
    Machines.update(dt);
    NPCs.update(dt);
    Net.update(raw);
    Progress.update(raw);
    this.interaction = this.findInteraction();
    if (Input.pressed('interact') && this.interaction && !UI.isPanelOpen()) this.interaction.act();
    FX.update(dt);
    R.updateCamera(raw);
    // navigation arrival
    if (G.nav && Math.abs(Player.x - G.nav.x) < 1.4 * TILE && Player.onSurface()) { G.nav = null; Sfx.uiClick(); }
    // elevator hum
    let ev = 0;
    if (Player.inElev >= 0) ev = Elevators.cars[Player.inElev].v;
    else Elevators.cars.forEach((c, p) => { if (Math.abs((World.shaft(p) + 0.5) * TILE - Player.x) < 6 * TILE) ev = Math.max(Math.abs(ev), Math.abs(c.v) * 0.5); });
    Sfx.setElevator(ev);
    UI.update(raw, this.t);
    this.autosaveT -= raw;
    if (this.autosaveT <= 0) { this.autosaveT = 10; Save.save(); }
  },
  handleKeys() {
    if (Input.pressed('escape')) { if (UI.panel) UI.close(); else UI.open('settings'); }
    ['inventory', 'equipment', 'shop', 'upgrades', 'workshop', 'plots', 'help', 'online', 'contracts', 'rebirth', 'level', 'armory'].forEach((k) => { if (Input.pressed(k)) UI.toggle(k); });
    if (Input.pressed('mute')) this.toggleMute();
    for (const d of Input.digits) { const owned = G.tools.slice().sort((a, b) => a - b); if (owned[d - 1] !== undefined) this.equip(owned[d - 1]); }
  },
  toggleMute() {
    G.settings.mute = !G.settings.mute; Sfx.setMuted(G.settings.mute);
    UI.toast(G.settings.mute ? 'Sound off' : 'Sound on', 'info');
    if (UI.panel === 'settings') UI.renderPanel(true);
  },

  /* ---------------- mining results ---------------- */
  onHit(p, c, r, m, need) {
    const cx = (World.hole0(p) + c + 0.5) * TILE, cy = (r + 0.5) * TILE;
    const dx = Player.x - cx, dy = Player.y - 30 - cy, d = Math.hypot(dx, dy) || 1;
    const hx = cx + (dx / d) * 26, hy = cy + (dy / d) * 26;
    const T = TOOLS[G.equipped], cont = T.kind === 'hammer' || T.kind === 'drill' || T.kind === 'laser' || T.kind === 'mech';
    const hard = clamp(need / 12, 0, 1);
    FX.chunks(hx, hy, m, cont ? 1 : 3, 0.55, dx / d, dy / d - 0.6);
    if (!cont || Math.random() < 0.3) FX.dust(hx, hy, MATERIALS[World.fillerAt(p, c, r)].c3, 1, 0.55);
    if (m.style !== 'dirt') FX.sparks(hx, hy, m.kind === 'ore' && m.glow ? m.c3 : '#ffd27a', cont ? 1 : 2 + Math.round(hard * 4), 0.7);
    if (cont) Sfx.grind(m); else Sfx.hit(m, hard);
    R.addShake(cont ? 0.01 : 0.03 + hard * 0.05);
    R.lastHit = { tx: World.hole0(p) + c, ty: r, t: G.clock };
  },
  collect(p, c, r, src = 'machine') {
    const mi = World.matAt(p, c, r), m = MATERIALS[mi], value = World.blockValue(p, c, r);
    World.setDug(p, c, r);
    Net.onBreak(p, c, r);
    const e = G.inv[m.id] || (G.inv[m.id] = { n: 0, v: 0 });
    e.n++; e.v += value;
    if (Net.teamGuest()) Net.teamBag(m.id, value); // the backpack is the team's
    G.stats.blocks++;
    if (r > G.stats.deepest) G.stats.deepest = r;
    const first = !G.discovered[m.id];
    if (first) G.discovered[m.id] = 1;
    Progress.onBlock(m, p, r, src);
    return { m, value, first };
  },
  /* area: -1 for a normal break, else the index of this block inside one multi-block hit (quieter effects) */
  breakBlock(p, c, r, source, machine, area = -1) {
    const fillerCol = MATERIALS[World.fillerAt(p, c, r)].c3;
    const res = this.collect(p, c, r, source), m = res.m;
    const cx = (World.hole0(p) + c + 0.5) * TILE, cy = (r + 0.5) * TILE;
    const byPlayer = source === 'player';
    if (R.isVisible(cx, cy, 160)) {
      const big = m.kind === 'ore' ? 1 + m.rarity * 0.22 : 1;
      const quiet = area >= 0 && m.kind !== 'ore';
      FX.chunks(cx, cy, m, quiet ? 5 : byPlayer ? 14 + m.rarity * 3 : 7, big, byPlayer ? (Player.x - cx) * 0.01 : 0, -1);
      FX.dust(cx, cy, fillerCol, quiet ? 2 : byPlayer ? 5 : 3, 1);
      if (m.kind === 'ore') {
        FX.ring(cx, cy, m.c1, 46 + m.rarity * 14, 0.45, 3 + m.rarity * 0.5);
        if (m.glow > 0) FX.glints(cx, cy, m.c3, 5 + m.rarity * 3, 28);
        if (m.rarity >= 2) FX.sparks(cx, cy, m.c3, 10 + m.rarity * 4, 1);
      }
      if (area <= 0 || m.kind === 'ore') Sfx.brk(m, byPlayer ? 1 : 0.45);
      const size = byPlayer ? 18 + Math.min(m.rarity * 4, 18) + (m.kind === 'ore' ? 4 : 0) : 13 + m.rarity * 2;
      if (!quiet) FX.text(cx, cy - 12, '+' + money(res.value * sellMult()), m.kind === 'ore' && m.rarity >= 2 ? '#7dffb0' : '#3dff7a', size, byPlayer ? 1.2 : 0.9);
      if (byPlayer && quiet) {
        if (area % 3 === 0) FX.item(cx, cy, m.index, () => ({ x: Player.x, y: Player.y - 34 }), null, 0.05, -90);
      } else if (byPlayer) {
        Touch.buzz(m.kind === 'ore' ? 18 : 8);
        FX.item(cx, cy, m.index, () => ({ x: Player.x, y: Player.y - 34 }), () => Sfx.pop(), 0.05, -90);
        R.addShake(0.05 + (m.kind === 'ore' ? m.rarity * 0.06 : 0));
      } else if (machine) {
        FX.item(cx, cy, m.index, () => ({ x: machine.x, y: machine.y - 60 }), null, 0, -50);
      }
    }
    if (res.first) this.discover(m, source, cx, cy);
    else if (byPlayer && m.kind === 'ore' && m.rarity >= 2) this.rareFind(m, cx, cy, res.value);
    return res;
  },
  discover(m, source, cx, cy) {
    Progress.onDiscover(m);
    UI.discovery(m, source === 'machine');
    if (source === 'player') Touch.buzz([30, 40, 70]);
    Sfx.discover(m.rarity);
    if (source === 'player' && (m.kind === 'ore' || m.rarity > 0)) G.slowmo = 0.55;
    R.addFlash(m.c1, source === 'player' ? 0.35 : 0.15);
    R.addShake(source === 'player' ? 0.45 : 0.15);
    FX.ring(cx, cy, m.c1, 170, 0.7, 6);
    FX.glints(cx, cy, m.c3, 22, 56);
    FX.uiBurst(R.W / 2, R.H * 0.24, 60, [m.c1, m.c3, '#ffffff', '#ffd23f']);
    Save.save();
  },
  rareFind(m, cx, cy, value) {
    UI.rareFind(m, value);
    Sfx.rare(m.rarity);
    R.addShake(0.16 + m.rarity * 0.06);
    R.addFlash(m.c1, 0.1 + m.rarity * 0.03);
    FX.ring(cx, cy, m.c3, 120 + m.rarity * 20, 0.6, 5);
    FX.text(cx, cy - 46, m.rarity >= 5 ? 'LEGENDARY!' : m.rarity >= 3 ? 'HUGE FIND!' : 'RARE!', RARITIES[m.rarity].color, 26 + m.rarity * 2, 1.4, { outline: '#14102a', vy: -50 });
    if (m.rarity >= 3) FX.uiBurst(R.W / 2, R.H * 0.24, 30, [m.c1, m.c3, '#ffffff']);
  },

  /* ---------------- selling ---------------- */
  sell() {
    const entries = Object.entries(G.inv).filter(([, e]) => e.n > 0);
    const total = entries.reduce((s, [, e]) => s + e.v, 0);
    if (total <= 0) { NPCs.say('merchant', 'Your backpack is empty! Go dig something up.'); Sfx.deny(); return; }
    const pieces = entries.reduce((s, [, e]) => s + e.n, 0);
    const payout = Math.floor(total * sellMult());
    G.inv = {};
    G.money += payout; G.totalEarned += payout; G.runEarned += payout; G.stats.sold++;
    if (Net.teamGuest()) Net.teamTx('sell', '', payout); // the host counts it for the team's contracts
    else Progress.onSell(payout); // sells the team's backpack into the team's money
    const record = payout > G.bestSale && G.stats.sold > 1;
    if (payout > G.bestSale) G.bestSale = payout;
    const B = BUILDINGS.sell, stand = { x: (B.x + B.w / 2) * TILE, y: -100 };
    entries.sort((a, b) => MAT[a[0]].value - MAT[b[0]].value);
    let k = 0;
    entries.forEach(([id, e]) => {
      const n = clamp(Math.ceil(Math.log2(1 + e.n)), 1, 6);
      for (let i = 0; i < n && k < 36; i++, k++) {
        const kk = k;
        FX.item(Player.x + rand(-10, 10), Player.y - 36, MAT[id].index, () => stand, () => { Sfx.coin(kk % 12); FX.coins(stand.x, stand.y, 2, 0.8); R.standBounce = 1; }, kk * 0.045, -150);
      }
    });
    Sfx.whoosh();
    const delay = Math.min(1.1, 0.5 + k * 0.045);
    this.after(delay, () => {
      UI.bigSell(payout, record, pieces);
      Touch.buzz(record ? [20, 40, 20, 40, 60] : [15, 40, 30]);
      Sfx.sell(payout > 1e5);
      FX.coins(stand.x, stand.y, 26, 1.3);
      FX.text(stand.x, stand.y - 70, '+' + money(payout), '#3dff7a', 30, 1.8, { vy: -60 });
      R.addFlash('#3dff7a', 0.18); R.addShake(0.25);
      NPCs.say('merchant', pick(['Pleasure doing business!', 'Now THAT is a haul!', 'Come back with more!', 'Ka-ching!']));
    });
    Save.save(true);
  },

  /* ---------------- purchases ---------------- */
  atBuilding(key) {
    const B = BUILDINGS[key];
    return Player.onSurface() && Math.abs(Player.x - (B.x + B.w / 2) * TILE) < (B.w / 2 + 0.5) * TILE;
  },
  celebrate(btn, cols = ['#3dff7a', '#ffd23f', '#ffffff', '#ffb43a']) {
    let cx = R.W / 2, cy = R.H / 2;
    if (btn && btn.getBoundingClientRect) { const r = btn.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
    FX.uiBurst(cx, cy, 40, cols, 0.8);
    Sfx.buy();
  },
  spend(price) {
    if (G.money < price) { Sfx.deny(); UI.toast(`You need ${money(price - G.money)} more.`, 'warn'); return false; }
    G.money -= price; return true;
  },
  equip(i) {
    if (!G.tools.includes(i) || G.equipped === i) return;
    G.equipped = i; Player.mine.phase = 0;
    FX.glints(Player.x, Player.y - 30, '#ffe680', 8, 24);
    UI.toast(`Equipped ${TOOLS[i].name}`, 'info');
    if (UI.panel) UI.renderPanel(true);
  },
  /* ---------------- melee weapons ---------------- */
  buyWeapon(i, btn) {
    const W = WEAPONS[i];
    if (!W || G.weapons.includes(i)) return;
    if (Net.teamGuest()) { Sfx.deny(); UI.toast('Weapons are personal: buy them in your own game.', 'warn'); return; }
    if (!this.atBuilding('armory')) { UI.toast('Visit the Weapon Shop to buy weapons.', 'warn'); return; }
    if (!this.spend(W.price)) return;
    G.weapons.push(i); G.weapon = i;
    this.celebrate(btn, ['#ff5d5d', '#ffd23f', '#ffffff', '#c0c8d2']);
    Sfx.buy();
    UI.toast(`${W.name} bought and equipped! Click a townsperson to try it.`, 'good');
    UI.renderPanel(true);
    Save.save(true);
  },
  equipWeapon(i) {
    if (i !== -1 && !G.weapons.includes(i)) return;
    G.weapon = i;
    UI.toast(i < 0 ? 'Weapon put away: you hit people with your tool.' : `Equipped ${WEAPONS[i].name}`, 'info');
    if (UI.panel) UI.renderPanel(true);
  },
  buyTool(i, btn) {
    const T = TOOLS[i];
    if (G.tools.includes(i)) { this.equip(i); return; }
    if (gateLevel() < TOOL_REQ[i]) { Sfx.deny(); UI.toast(`${T.name} unlocks at level ${TOOL_REQ[i]}.`, 'warn'); return; }
    if (!this.atBuilding('shop')) { UI.toast('Visit the Equipment Shop to buy tools.', 'warn'); return; }
    if (!this.spend(T.price)) return;
    G.tools.push(i); G.equipped = i;
    if (Net.teamGuest()) Net.teamTx('tool', i, T.price);
    Player.newToolT = 2.5; Player.mine.phase = 0;
    this.celebrate(btn);
    FX.text(Player.x, Player.y - 90, 'NEW TOOL!', '#ffd23f', 28, 1.6, { outline: '#3a2600' });
    FX.ring(Player.x, Player.y - 30, '#ffd23f', 110, 0.6, 5);
    NPCs.say('smith', pick(['Treat her well!', 'Fresh off the anvil!', 'That one bites hard.']));
    UI.toast(`Bought ${T.name}!`, 'good');
    UI.renderPanel(true);
    Save.save(true);
  },
  buyUpgrade(k, btn) {
    const u = UPGRADES[k], lvl = G.up[k];
    if (lvl >= u.max) return;
    if (lvl >= upgradeCap(k)) { Sfx.deny(); UI.toast(`Reach level ${upgradeCapLevel(k, lvl)} to upgrade ${u.name} further.`, 'warn'); return; }
    const where = u.where;
    if (!this.atBuilding(where)) { UI.toast(`Visit the ${BUILDINGS[where].name} to buy this.`, 'warn'); return; }
    if (!this.spend(upgradeCost(k, lvl))) return;
    G.up[k]++;
    if (Net.teamGuest()) Net.teamTx('up', k, upgradeCost(k, lvl), lvl);
    if (k === 'luck') World.setLuck(G.up.luck);
    this.celebrate(btn, ['#62f0ff', '#b26bff', '#ffffff', '#3dff7a']);
    UI.toast(`${u.name} → level ${G.up[k]}`, 'good');
    UI.renderPanel(true);
    Save.save(true);
  },
  buyMachine(btn, mk = 0) {
    const n = clamp(mk | 0, 0, MACHINE_MODELS.length - 1);
    if (!machineLevelOk(n)) { Sfx.deny(); UI.toast(`${MACHINE_MODELS[n].name} unlocks at level ${MACH_REQ[n]}.`, 'warn'); return; }
    if (!machineUnlocked(n)) { Sfx.deny(); UI.toast(`Own a ${MACHINE_MODELS[n - 1].name} first.`, 'warn'); return; }
    if (!this.atBuilding('workshop')) { UI.toast('Visit the Machine Workshop to buy Auto-Miners.', 'warn'); return; }
    if (!this.spend(machinePrice(n))) return;
    if (Net.teamGuest()) {
      // bought for the team: it appears in the host's Workshop
      Net.teamTx('mach', n, machinePrice(n));
      this.celebrate(btn, ['#ffd76a', '#ffb43a', '#ffffff']);
      UI.toast(`${MACHINE_MODELS[n].name} bought for the team! The host installs it from the Workshop.`, 'good');
      UI.renderPanel(true);
      return;
    }
    const m = Machines.create(n);
    G.machines.push(m);
    this.celebrate(btn, ['#ffd76a', '#ffb43a', '#ffffff']);
    if (!Player.carrying) {
      m.state = 'carried'; Player.carrying = m;
      UI.close();
      UI.toast(`${MACHINE_MODELS[n].name} bought! Carry it to a plot and press E over the hole.`, 'good');
      const free = [...Array(G.plotsOwned).keys()].sort((a, b) => Machines.countIn(a) - Machines.countIn(b))[0];
      this.setNavTo('plot' + free);
    } else {
      UI.toast(`${MACHINE_MODELS[n].name} bought and stored at the Workshop.`, 'good');
      UI.renderPanel(true);
    }
    NPCs.say('engineer', 'She\'s all yours. Mind the drill!');
    Save.save(true);
  },
  /* sell an Auto-Miner back to Dex (from storage, or straight out of a plot) */
  sellMachine(id) {
    if (!this.atBuilding('workshop')) { UI.toast('Visit the Machine Workshop to sell Auto-Miners.', 'warn'); return; }
    if (Net.teamGuest()) {
      const e = Net.teamFind((q) => q.id === id);
      if (!machineSellable(e)) return;
      const pay = machineRefund(e.mk);
      Net.teamTx('msell', id, pay); // the host does it for real
      Sfx.coin(2);
      UI.toast(`Sold ${MACHINE_MODELS[e.mk].name} for ${money(pay)}. The money goes to the team.`, 'good');
      UI.renderPanel(true);
      return;
    }
    const m = G.machines.find((q) => q.id === id);
    if (!machineSellable(m) || m === Player.carrying) return;
    const pay = machineRefund(m.mk);
    G.machines = G.machines.filter((q) => q !== m);
    G.money += pay;
    Sfx.coin(2);
    FX.uiDollars(R.W / 2, R.H * 0.42, 14, 0.8);
    NPCs.say('engineer', pick(['I will give her a good home.', 'Fair trade. She still has some life in her!', 'Back to the garage she goes.']));
    UI.toast(`Sold ${MACHINE_MODELS[m.mk].name} for ${money(pay)}.`, 'good');
    UI.renderPanel(true);
    Save.save(true);
  },
  carryFromStorage(id) {
    if (Net.teamGuest()) {
      const e = Net.teamFind((q) => q.id === id);
      if (!e || e.state !== 'storage' || Player.carrying || !this.atBuilding('workshop')) return;
      Net.teamTx('grab', id, 0);
      Player.carrying = Net.teamProxy(e);
      UI.close(); Sfx.clank();
      UI.toast('Carrying a team Auto-Miner. Walk to a plot and press E over the hole.', 'info');
      return;
    }
    const m = G.machines.find((q) => q.id === id);
    if (!m || m.state !== 'storage' || Player.carrying) return;
    if (!this.atBuilding('workshop')) return;
    m.state = 'carried'; Player.carrying = m;
    UI.close(); Sfx.clank();
    UI.toast('Carrying an Auto-Miner. Walk to a plot and press E over the hole.', 'info');
  },
  storeMachine() {
    const m = Player.carrying;
    if (!m) return;
    if (m.team) { Net.teamTx('store', m.id, 0); Player.carrying = null; Sfx.clank(); UI.toast('Auto-Miner stored at the Workshop.', 'info'); return; }
    m.state = 'storage'; m.plot = -1; Player.carrying = null;
    Sfx.clank(); UI.toast('Auto-Miner stored at the Workshop.', 'info');
    Save.save();
  },
  installMachine(p) {
    const m = Player.carrying;
    if (!m) return;
    if (m.team) {
      Net.teamTx('place', m.id, Math.round(Player.x), p);
      Player.carrying = null;
      Sfx.whoosh(); Sfx.clank();
      UI.toast(`Lowering ${MACHINE_MODELS[m.mk].name} into Plot ${p + 1}…`, 'info');
      return;
    }
    Machines.install(m, p);
    UI.toast(`Lowering ${MACHINE_MODELS[m.mk].name} into Plot ${p + 1}…`, 'info');
  },
  buyPlot(btn) {
    const i = G.plotsOwned, P = PLOTS[i];
    if (!P) return;
    if (gateLevel() < PLOT_REQ[i]) { Sfx.deny(); UI.toast(`${P.name} unlocks at level ${PLOT_REQ[i]}.`, 'warn'); return; }
    if (!this.spend(P.price)) return;
    G.plotsOwned++;
    if (Net.teamGuest()) Net.teamTx('plot', '', P.price, i);
    R.gate = { plot: i, t: 0 };
    UI.close();
    Sfx.unlock();
    R.addShake(0.4); R.addFlash('#ffd23f', 0.25);
    const gx = World.x0(i) * TILE;
    FX.coins(gx + 60, -80, 30, 1.2);
    FX.glints(gx + 160, -80, '#ffd23f', 30, 120);
    FX.uiBurst(R.W / 2, R.H * 0.3, 90, ['#ffd23f', P.flag, '#ffffff', '#3dff7a'], 1.2);
    UI.plotBanner(P, i);
    Touch.buzz([40, 50, 80]);
    UI.toast(`Welcome to ${P.name}! Its elevator is on the right side of the hole.`, 'good');
    Save.save(true);
  },

  /* ---------------- elevators ---------------- */
  enterElevator(p) {
    if (Player.carrying) { Sfx.deny(); UI.toast("You can't ride the elevator while carrying a machine.", 'warn'); return; }
    Player.inElev = p; Player.vx = 0; Player.mine.phase = 0;
    Sfx.clank();
  },
  exitElevator() {
    const p = Player.inElev;
    if (p < 0) return;
    const car = Elevators.cars[p];
    if (!Elevators.idle(car)) return;
    const row = Math.round(car.y);
    if (row < 0) {
      Player.inElev = -1; Player.y = 0;
      Player.x = (World.shaft(p) + (Player.facing >= 0 ? 1.5 : -0.5)) * TILE;
    } else {
      if (!World.isDug(p, HOLE_W - 1, row)) { Sfx.deny(); UI.toast('Dig the block on the left first (hold A or click it).', 'warn'); return; }
      Player.inElev = -1; Player.x = (World.shaft(p) - 0.5) * TILE; Player.y = (row + 1) * TILE; Player.facing = -1;
    }
    Player.vy = 0;
    Sfx.clank();
  },
  elevatorButton(arg) {
    const p = Player.inElev;
    if (p < 0) return;
    const car = Elevators.cars[p], cur = car.target !== null ? car.target : Math.round(car.y);
    const map = { surface: -1, deepest: World.plots[p].maxDug, up1: cur - 1, up10: cur - 10, down1: cur + 1, down10: cur + 10 };
    if (arg === 'exit') { this.exitElevator(); return; }
    if (map[arg] !== undefined) Elevators.goTo(p, map[arg]);
  },

  /* ---------------- team rooms (host): a friend bought or sold for the team ---------------- */
  teamExec(who, kind, arg, amt, lvl, peer) {
    const ok = (price) => isFinite(price) && price >= 0 && G.money >= price;
    if (kind === 'grab' || kind === 'lift' || kind === 'place' || kind === 'store') {
      const m = G.machines.find((q) => q.id === arg);
      if (!m) return;
      const name = MACHINE_MODELS[m.mk].name;
      if ((kind === 'grab' && m.state === 'storage') || (kind === 'lift' && m.state === 'working')) {
        if (m === Player.carrying) return;
        m.state = 'away'; m.by = peer; m.plot = -1; m.tc = -1; m.ext = 0; m.drillT = 0;
        UI.toast(`${who} ${kind === 'lift' ? 'winched up' : 'picked up'} ${name}.`, 'info');
      } else if (m.state === 'away' && m.by === peer && kind === 'store') {
        m.state = 'storage'; m.by = null;
      } else if (m.state === 'away' && m.by === peer && kind === 'place' && lvl >= 0 && lvl < G.plotsOwned) {
        m.by = null; m.plot = lvl; m.state = 'lowering'; m.phaseT = 0; m.vy = 0;
        m.x0 = clamp(amt, World.hole0(lvl) * TILE, World.shaft(lvl) * TILE); m.y0 = -106; m.x = m.x0; m.y = m.y0;
        m.lights = 0; m.tc = -1;
        UI.toast(`${who} is lowering ${name} into Plot ${lvl + 1}.`, 'info');
      } else return;
      if (UI.panel) UI.renderPanel(true);
      Save.save(true);
      return;
    }
    if (kind === 'bag') {
      Net.parseInv(String(arg), G.inv);
      return; // quiet, it happens all the time
    } else if (kind === 'prog') {
      Progress.teamProg(arg, amt); // a friend's digging: team XP and contract progress
      return;
    } else if (kind === 'mylv') {
      // a friend joined: the team plays at the highest level of anyone in it
      const L = clamp(amt | 0, 1, MAX_LEVEL), xp = Math.max(0, +arg || 0);
      if (L > G.level) {
        if (!Net.hostOwn) Net.hostOwn = { level: G.level, xp: G.xp }; // the host's own level comes back when the room ends
        for (let q = G.level + 1; q <= L; q++) Progress.ups.push(q);
        G.level = L; G.xp = L >= MAX_LEVEL ? 0 : Math.min(xp, xpNeed(L) - 1);
        UI.toast(`${who} is level ${L}: the whole team is now level ${L}!`, 'good');
        Save.save(true);
      } else if (L === G.level && xp > G.xp && L < MAX_LEVEL) G.xp = Math.min(xp, xpNeed(L) - 1);
      return;
    } else if (kind === 'msell') {
      const m = G.machines.find((q) => q.id === arg);
      if (!machineSellable(m) || m === Player.carrying) return;
      const pay = machineRefund(m.mk);
      G.machines = G.machines.filter((q) => q !== m);
      G.money += pay;
      UI.toast(`${who} sold ${MACHINE_MODELS[m.mk].name} for ${money(pay)}.`, 'info');
      if (UI.panel) UI.renderPanel(true);
      Save.save(true);
      return;
    } else if (kind === 'claim') {
      Progress.claim(arg | 0, null, who);
      return;
    } else if (kind === 'skip') {
      Progress.skip(arg | 0, who);
      if (UI.panel) UI.renderPanel(true);
      return;
    } else if (kind === 'sell') {
      let total = 0; for (const k in G.inv) total += G.inv[k].v;
      if (!(total > 0)) return;
      const payout = Math.floor(total * sellMult());
      G.inv = {}; G.money += payout; G.totalEarned += payout; G.runEarned += payout; G.stats.sold++;
      if (payout > G.bestSale) G.bestSale = payout;
      Progress.onSell(payout);
      Sfx.coin(3);
      UI.toast(`${who} sold the team's backpack for ${money(payout)}!`, 'good');
    } else if (kind === 'earn') {
      if (!(amt > 0 && isFinite(amt))) return;
      G.money += amt; G.totalEarned += amt; G.runEarned += amt;
      UI.toast(`${who} sold for ${money(amt)}!`, 'good');
    } else if (kind === 'up') {
      const u = UPGRADES[arg];
      if (!u || G.up[arg] !== lvl || lvl >= u.max) return;
      const price = upgradeCost(arg, lvl);
      if (!ok(price)) return;
      G.money -= price; G.up[arg]++;
      if (arg === 'luck') World.setLuck(G.up.luck);
      UI.toast(`${who} bought ${u.name} level ${G.up[arg]} for the team!`, 'good');
    } else if (kind === 'tool') {
      const T = TOOLS[arg];
      if (!T || G.tools.includes(arg) || !ok(T.price)) return;
      G.money -= T.price; G.tools.push(arg);
      UI.toast(`${who} bought ${T.name} for the team!`, 'good');
    } else if (kind === 'plot') {
      const P = PLOTS[lvl];
      if (!P || G.plotsOwned !== lvl || !ok(P.price)) return;
      G.money -= P.price; G.plotsOwned++;
      R.gate = { plot: lvl, t: 0 }; Sfx.unlock(); UI.plotBanner(P, lvl);
      UI.toast(`${who} bought ${P.name} for the team!`, 'good');
    } else if (kind === 'mach') {
      const mk = arg | 0;
      if (!MACHINE_MODELS[mk] || !machineUnlocked(mk)) return;
      const price = machinePrice(mk);
      if (!ok(price)) return;
      G.money -= price; G.machines.push(Machines.create(mk));
      UI.toast(`${who} bought a ${MACHINE_MODELS[mk].name} for the team! It's in your Workshop.`, 'good');
    } else return;
    if (UI.panel) UI.renderPanel(true);
    Save.save(true);
  },

  /* ---------------- navigation ---------------- */
  setNavTo(key) {
    let x, label;
    if (BUILDINGS[key]) { const B = BUILDINGS[key]; x = (B.x + B.w / 2) * TILE; label = B.name; }
    else if (key === 'gate') { x = World.x0(G.plotsOwned) * TILE - 40; label = `Plot ${G.plotsOwned + 1} gate`; }
    else if (key.startsWith('plot')) { const p = +key.slice(4); x = (World.shaft(p) + 0.5) * TILE; label = `Plot ${p + 1} elevator`; }
    if (x === undefined) return;
    G.nav = { x, y: -40, label };
    UI.toast(`Waypoint set: ${label}`, 'info');
  },

  /* ---------------- interactions ---------------- */
  findInteraction() {
    const P = Player;
    if (UI.isPanelOpen() || !G.started) return null;
    if (P.inElev >= 0) {
      const p = P.inElev, car = Elevators.cars[p];
      if (!Elevators.idle(car)) return null;
      const row = Math.round(car.y);
      if (row >= 0 && !World.isDug(p, HOLE_W - 1, row)) return { text: 'Wall in the way. Hold A or click it to dig', act: () => this.exitElevator(), hint: true };
      return { text: row < 0 ? 'Step out at the surface' : `Step out at ${row + 1} m`, act: () => this.exitElevator() };
    }
    const surf = P.onSurface() && P.grounded;
    if (P.carrying) {
      if (P.carrying.state !== 'carried') return null;
      const name = MACHINE_MODELS[P.carrying.mk].name;
      if (surf) {
        const pxT = P.x / TILE, p = World.plotOfX(Math.floor(pxT));
        if (p >= 0 && p < G.plotsOwned && pxT >= World.hole0(p) - 0.3 && pxT <= World.shaft(p) + 0.3) {
          const k = Machines.countIn(p);
          return { text: `Install ${name} in Plot ${p + 1}${k ? ` (${k} already digging)` : ''}`, act: () => this.installMachine(p), wx: Machines.holeCenter(p), wy: -150 };
        }
        if (this.atBuilding('workshop')) return { text: `Store ${name} at the Workshop`, act: () => this.storeMachine() };
      }
      return { text: 'Carrying an Auto-Miner. Walk over a plot\'s hole to install it', act: () => {}, hint: true };
    }
    if (surf) {
      if (this.atBuilding('sell')) {
        let bag = 0; for (const k in G.inv) bag += G.inv[k].v;
        return { text: bag > 0 ? `Sell everything for ${money(bag * sellMult())}` : 'Sell materials (backpack empty)', act: () => this.sell(), wx: (BUILDINGS.sell.x + 2) * TILE, wy: -300 };
      }
      if (this.atBuilding('shop')) return { text: 'Browse the Equipment Shop', act: () => { UI.open('shop'); NPCs.say('smith', pick(NPCS_GREET.smith)); }, wx: (BUILDINGS.shop.x + 2.5) * TILE, wy: -340 };
      if (this.atBuilding('workshop')) return { text: 'Enter the Machine Workshop', act: () => { UI.open('workshop'); NPCs.say('engineer', pick(NPCS_GREET.engineer)); }, wx: (BUILDINGS.workshop.x + 3) * TILE, wy: -330 };
      if (this.atBuilding('armory')) return { text: 'Enter the Weapon Shop', act: () => { UI.open('armory'); NPCs.say('armorer', pick(NPCS_GREET.armorer)); }, wx: (BUILDINGS.armory.x + 2.5) * TILE, wy: -330 };
      if (this.atBuilding('upgrades')) return { text: 'Open the Upgrade Station', act: () => { UI.open('upgrades'); NPCs.say('prof', pick(NPCS_GREET.prof)); }, wx: (BUILDINGS.upgrades.x + 2.5) * TILE, wy: -330 };
      if (G.plotsOwned < PLOT_COUNT) {
        const gx = World.x0(G.plotsOwned) * TILE;
        if (Math.abs(P.x - gx) < 1.7 * TILE) {
          return { text: gateLevel() < PLOT_REQ[G.plotsOwned] ? `Plot ${G.plotsOwned + 1} unlocks at level ${PLOT_REQ[G.plotsOwned]}` : `Buy Plot ${G.plotsOwned + 1} for ${money(PLOTS[G.plotsOwned].price)}`, act: () => UI.open('gate'), wx: gx + 52, wy: -170 };
        }
      }
      for (let p = 0; p < G.plotsOwned; p++) {
        const sx = (World.shaft(p) + 0.5) * TILE;
        if (Math.abs(P.x - sx) < 44) {
          const car = Elevators.cars[p];
          if (Elevators.idle(car) && Math.round(car.y) === -1) return { text: 'Enter the elevator', act: () => this.enterElevator(p), wx: sx, wy: -110 };
          return { text: 'Call the elevator', act: () => Elevators.goTo(p, -1), wx: sx, wy: -110 };
        }
        const wx = (World.shaft(p) + 1) * TILE + 64;
        if (Net.teamGuest()) {
          const e = Net.teamFind((q) => q.plot === p && q.state === 'working');
          if (e && Math.abs(P.x - wx) < 60) return { text: `Winch up ${MACHINE_MODELS[e.mk].name}`, act: () => { Net.teamTx('lift', e.id, 0); Player.carrying = Net.teamProxy(e); Sfx.clank(); UI.toast(`Winched up ${MACHINE_MODELS[e.mk].name}! Carry it to any plot and press E.`, 'info'); }, wx, wy: -110 };
          continue;
        }
        const mach = Machines.inPlot(p);
        if (mach && mach.state === 'working' && Math.abs(P.x - wx) < 60) return { text: `Winch up ${MACHINE_MODELS[mach.mk].name}`, act: () => Machines.retrieve(mach), wx, wy: -110 };
      }
      const n = NPCs.nearestTalkable(1.3 * TILE);
      if (n) return { text: `Talk to ${n.d.name} the ${n.d.role}`, act: () => NPCs.talk(n), wx: n.x, wy: n.y - 82 };
    } else if (P.grounded) {
      const tx = P.cellX(), p = World.holeAt(tx);
      if (p >= 0 && tx === World.shaft(p) - 1) {
        const row = P.cellY(), car = Elevators.cars[p];
        if (Elevators.idle(car) && Math.round(car.y) === row) return { text: 'Enter the elevator', act: () => this.enterElevator(p), wx: (World.shaft(p) + 0.5) * TILE, wy: row * TILE - 30 };
        return { text: 'Call the elevator', act: () => Elevators.goTo(p, row), wx: (World.shaft(p) + 0.5) * TILE, wy: row * TILE - 30 };
      }
    }
    return null;
  },
};

const NPCS_GREET = {
  smith: ['Looking for something sharper?', 'Every tool here doubles your swing.', 'Hands? Pfft. Buy a shovel.'],
  engineer: ['Want a machine that never gets tired?', 'Overdrive makes them purr.', 'Every Auto-Miner is a new model!'],
  prof: ['Upgrades! For science!', 'Luck is just statistics you can buy.', 'Shall we make you stronger?'],
  armorer: ['Looking for something with a bit more bite?', 'Every blade here is battle tested.', 'Try the katana. Fast as lightning.'],
};

/* ---------------- boot ---------------- */
(function start() {
  const go = (data) => Game.boot(data || null);
  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(go); else go(hot && hot.data ? hot.data : null);
})();
