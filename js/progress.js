'use strict';
/* ==========================================================================
   Deep Claim — player levels & XP, NPC contracts, the one-time 5-minute
   bonus, and Rebirth with its Deep Crystal shop
   ========================================================================== */

const MAX_LEVEL = 100;
/* the level each item unlocks at (same order as TOOLS / PLOTS / MACHINE_MODELS) */
const TOOL_REQ = [1, 1, 3, 6, 10, 14, 18, 23, 28, 33, 39, 45, 52, 60, 68];
const PLOT_REQ = [1, 5, 12, 22, 32, 42, 52, 62, 72, 82];
const MACH_REQ = [10, 18, 26, 34, 44, 54, 64, 74, 84, 94];
const xpNeed = (L) => Math.floor(40 * Math.pow(L, 1.45) + 60);
/* how many levels of an upgrade your player level allows */
const capAt = (k, L) => Math.min(UPGRADES[k].max, 3 + Math.floor((L * UPGRADES[k].max) / 75));
/* in a friend's shared mine the team's unlocks follow whoever is higher: you or the host */
const gateLevel = () => (typeof Net !== 'undefined' && Net.teamGuest() && Net.tm ? Math.max(G.level, Net.tm.lv | 0) : G.level);
const upgradeCap = (k) => capAt(k, gateLevel());
const upgradeCapLevel = (k, lvl) => { for (let L = gateLevel() + 1; L <= MAX_LEVEL; L++) if (capAt(k, L) > lvl) return L; return MAX_LEVEL; };

/* ---------- Rebirth: Deep Crystals and what they buy (kept forever) ---------- */
const REBIRTH_LEVEL = 25;
const crystalsFor = (earned) => Math.floor(Math.cbrt(Math.max(0, earned) / 1e9));
const HEAD_START = [0, 10e3, 250e3, 5e6, 100e6, 2e9, 50e9, 1e12];
const CRYSTAL_UPS = {
  value: { name: 'Rich Veins', desc: '+25% selling price per level', base: 1, growth: 1.5, max: 40, fmt: (l) => `x${(1 + 0.25 * l).toFixed(2)} sell price` },
  power: { name: 'Iron Arms', desc: '+20% mining power per level', base: 2, growth: 1.6, max: 30, fmt: (l) => `x${(1 + 0.2 * l).toFixed(2)} power` },
  xp: { name: 'Quick Learner', desc: '+25% XP per level', base: 1, growth: 1.6, max: 20, fmt: (l) => `x${(1 + 0.25 * l).toFixed(2)} XP` },
  machines: { name: 'Turbo Gears', desc: '+30% Auto-Miner speed per level', base: 2, growth: 1.7, max: 25, fmt: (l) => `x${(1 + 0.3 * l).toFixed(2)} machine speed` },
  luck: { name: 'Lucky Charm', desc: '+6% ore chance per level', base: 3, growth: 1.8, max: 20, fmt: (l) => `x${(1 + 0.06 * l).toFixed(2)} ore chance` },
  broker: { name: 'Contract Broker', desc: '+25% contract rewards per level. Level 1 adds a 4th contract slot', base: 2, growth: 1.8, max: 10, fmt: (l) => `+${l * 25}% rewards${l ? ' · 4 slots' : ''}` },
  start: { name: 'Head Start', desc: 'Start every new run with cash', base: 3, growth: 2.4, max: 7, fmt: (l) => `${money(HEAD_START[l])} at the start` },
  level: { name: 'Veteran', desc: 'Start every new run 3 levels higher', base: 2, growth: 2, max: 10, fmt: (l) => `Start at level ${1 + 3 * l}` },
};
const crystalCost = (k, l) => Math.ceil(CRYSTAL_UPS[k].base * Math.pow(CRYSTAL_UPS[k].growth, l));
const crystalLvl = (k) => (typeof G !== 'undefined' && G.cu ? G.cu[k] | 0 : 0);
const sellMult = () => (1 + 0.1 * G.up.market) * (1 + 0.25 * crystalLvl('value'));

/* ---------- the 5-minute bonus ---------- */
/* a good player who upgrades smartly earns about 10,000$ in their first 5 minutes
   (measured with the real dig, value and price formulas); the bonus pays 75% of that,
   or 75% of what this player really earned if they did even better */
const BONUS_AFTER = 300;
const BONUS_GOOD_PLAY = 10000;
const BONUS_SHARE = 0.75;
const fmtClock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const CONTRACT_NPC = {
  merchant: { name: 'Mabel', role: 'Merchant', color: '#2f9e5b' },
  smith: { name: 'Bruno', role: 'Blacksmith', color: '#c0703c' },
  engineer: { name: 'Dex', role: 'Engineer', color: '#2d6cdf' },
  prof: { name: 'Prof. Ida', role: 'Scientist', color: '#9aa3ad' },
};
const CONTRACT_KINDS = ['dig', 'ore', 'deep', 'sell', 'mach'];

/* round to a friendly number: 1,234 → 1,200 */
function niceNum(v) {
  if (!(v > 0)) return 0;
  const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(v)) - 1));
  return Math.max(1, Math.round(v / p) * p);
}

const Progress = {
  t: 0, ups: [], gotXp: 0,

  /* ---------------- XP & levels ---------------- */
  gainXp(n) {
    if (!(n > 0) || G.level >= MAX_LEVEL) return;
    G.xp += n * (1 + 0.25 * crystalLvl('xp'));
    while (G.level < MAX_LEVEL && G.xp >= xpNeed(G.level)) { G.xp -= xpNeed(G.level); G.level++; this.ups.push(G.level); }
    if (G.level >= MAX_LEVEL) G.xp = 0;
  },
  blockXp(m, p, src) {
    const x = (1 + (m.kind === 'ore' ? 1 + 2 * m.rarity : m.rarity)) * (1 + 0.25 * p);
    return src === 'player' ? x : x * 0.3;
  },
  /* everything a level unlocks, by name */
  unlocksAt(L) {
    const out = [];
    TOOL_REQ.forEach((q, i) => { if (q === L && i > 0) out.push(TOOLS[i].name); });
    PLOT_REQ.forEach((q, i) => { if (q === L && i > 0) out.push(`Plot ${i + 1}: ${PLOTS[i].name}`); });
    MACH_REQ.forEach((q, i) => { if (q === L) out.push(MACHINE_MODELS[i].name); });
    if (L === REBIRTH_LEVEL) out.push('Rebirth');
    return out;
  },
  upgradesAt(L) { return Object.keys(UPGRADES).filter((k) => capAt(k, L) > capAt(k, L - 1)).length; },
  showLevelUp() {
    const L = G.level, names = [];
    this.ups.forEach((l) => names.push(...this.unlocksAt(l)));
    const ups = this.ups.length;
    this.ups = [];
    UI.discMat = MAT.gold; UI.discT = 3.6;
    UI.el['disc-kicker'].textContent = ups > 1 ? `LEVEL UP x${ups}!` : 'LEVEL UP!';
    UI.showBanner({ name: `Level ${L}`, c1: '#ffd23f', rarity: 0 }, names.length ? `Unlocked: ${names.slice(0, 2).join(', ')}${names.length > 2 ? ` +${names.length - 2} more` : ''}` : 'Upgrade limits raised', 'You got stronger', '#ffd23f');
    Sfx.unlock();
    FX.uiBurst(R.W / 2, R.H * 0.24, 70, ['#ffd23f', '#ffffff', '#ffb43a', '#3dff7a'], 1.1);
    FX.text(Player.x, Player.y - 96, `LEVEL ${L}!`, '#ffd23f', 30, 1.8, { outline: '#3a2600', vy: -60 });
    Touch.buzz([30, 40, 60]);
    if (names.length) UI.toast(`Level ${L}! Unlocked: ${names.join(', ')}`, 'good');
    if (UI.panel) UI.renderPanel(true);
    Save.save();
  },

  /* ---------------- hooks from the game ---------------- */
  onBlock(m, p, r, src) {
    this.gainXp(this.blockXp(m, p, src));
    for (const c of this.all()) {
      if (c.done) continue;
      if (c.kind === 'dig' && src === 'player') c.have++;
      else if (c.kind === 'ore' && c.mat === m.id) c.have++;
      else if (c.kind === 'mach' && src === 'machine') c.have++;
    }
  },
  onSell(payout) {
    for (const c of this.all()) if (!c.done && c.kind === 'sell') c.have += payout;
  },
  onDiscover(m) { this.gainXp(25 * (m.rarity + 1) * (m.rarity + 1)); },

  /* ---------------- per-frame bookkeeping ---------------- */
  update(dt, hidden) {
    this.t -= dt;
    if (this.t > 0 || !G.started) return;
    this.t = 0.5;
    if (this.ups.length && !hidden) this.showLevelUp();
    this.refreshContracts();
    if (!hidden) this.checkBonus();
  },

  /* ---------------- contracts ---------------- */
  slots() { return 3 + (crystalLvl('broker') > 0 ? 1 : 0); },
  all() { return G.daily && G.daily.c ? G.contracts.concat([G.daily.c]) : G.contracts; },
  ready() { return this.all().filter((c) => c.done).length; },
  today() { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; },
  /* a price that matches where the player is right now: the next thing worth saving up for */
  ref() {
    const c = [];
    const nt = TOOLS.findIndex((T, i) => !G.tools.includes(i));
    if (nt >= 0) c.push(TOOLS[nt].price);
    if (G.plotsOwned < PLOT_COUNT) c.push(PLOTS[G.plotsOwned].price);
    MACHINE_MODELS.forEach((M, mk) => { if (machineUnlocked(mk)) c.push(machinePrice(mk)); });
    return Math.max(400, Math.min(...c));
  },
  make(daily) {
    const working = Net.teamGuest() ? 0 : G.machines.filter((m) => m.state === 'working').length;
    const taken = new Set(G.contracts.map((c) => c.kind));
    const found = MATERIALS.filter((m) => G.discovered[m.id] && m.kind === 'ore').sort((a, b) => b.value - a.value).slice(0, 4);
    let kinds = ['dig', 'deep', 'sell'];
    if (found.length) kinds.push('ore');
    if (working) kinds.push('mach');
    const fresh = kinds.filter((k) => !taken.has(k));
    if (fresh.length) kinds = fresh;
    const kind = pick(kinds), L = G.level, k = daily ? 3 : 1, ref = this.ref();
    const c = { id: ++G.cId, kind, have: 0, n: 1, daily: !!daily, done: false };
    if (kind === 'dig') { c.npc = 'smith'; c.n = Math.round(((30 + L * 2) * rand(0.8, 1.2) * k) / 5) * 5; }
    else if (kind === 'ore') {
      c.npc = 'merchant';
      const m = pick(found);
      c.mat = m.id;
      c.n = Math.max(1, Math.round([24, 12, 6, 3, 2, 1, 1, 1][m.rarity] * rand(0.8, 1.3) * k));
    } else if (kind === 'deep') {
      c.npc = 'prof'; c.plot = G.plotsOwned - 1;
      const cur = World.plots[c.plot].maxDug + 1;
      c.have = cur; c.n = cur + Math.round(rand(12, 28) * k);
    } else if (kind === 'sell') { c.npc = 'merchant'; c.n = niceNum(ref * 0.6 * k); }
    else { c.npc = 'engineer'; c.n = Math.round(((120 + 40 * working) * k) / 10) * 10; }
    c.cash = niceNum(ref * rand(0.14, 0.2) * (daily ? 4 : 1) * (1 + 0.25 * crystalLvl('broker')));
    c.xp = Math.round(xpNeed(L) * (daily ? 1.2 : rand(0.3, 0.42)) * (kind === 'deep' ? 1.15 : 1));
    c.cr = daily ? 1 : 0;
    return c;
  },
  title(c) {
    const f = fmtNum;
    switch (c.kind) {
      case 'dig': return `Dig ${f(c.n)} blocks by hand`;
      case 'ore': return `Dig up ${f(c.n)} ${MAT[c.mat] ? MAT[c.mat].name : 'ore'}`;
      case 'deep': return `Reach ${f(c.n)} m in Plot ${c.plot + 1}`;
      case 'sell': return `Earn ${money(c.n)} at the Selling Stand`;
      default: return `Let your Auto-Miners dig ${f(c.n)} blocks`;
    }
  },
  line(c) {
    switch (c.kind) {
      case 'dig': return 'Bruno wants to see some real muscle work. Machines don\'t count!';
      case 'ore': return 'Mabel has a buyer waiting. You or your Auto-Miners can dig it.';
      case 'deep': return `Prof. Ida needs rock samples from deep in ${PLOTS[c.plot] ? PLOTS[c.plot].name : 'your plot'}.`;
      case 'sell': return 'Mabel wants a steady supplier. Every sale counts.';
      default: return 'Dex is testing his drills. Keep at least one Auto-Miner digging.';
    }
  },
  refreshContracts() {
    const day = this.today();
    if (!G.daily || G.daily.day !== day) G.daily = { day, c: this.make(true) };
    while (G.contracts.length < this.slots()) G.contracts.push(this.make(false));
    for (const c of this.all()) {
      if (c.kind === 'deep' && World.plots[c.plot]) c.have = Math.max(c.have, World.plots[c.plot].maxDug + 1);
      if (!c.done && c.have >= c.n) {
        c.done = true;
        UI.toast(`Contract done: ${this.title(c)}! Claim it in Contracts (C).`, 'good');
        NPCs.say(c.npc, pick(['You did it! Come get your pay.', 'A deal is a deal. Your reward is waiting!', 'Splendid work!']));
        Sfx.discover(1);
        if (UI.panel === 'contracts') UI.renderPanel(true);
      }
    }
  },
  claim(id, btn) {
    const c = this.all().find((q) => q.id === id);
    if (!c || !c.done) return;
    if (G.daily && G.daily.c === c) G.daily.c = null;
    else G.contracts = G.contracts.filter((q) => q !== c);
    G.cDone++;
    if (c.cash > 0) {
      if (Net.teamGuest()) Net.teamTx('earn', '', c.cash); // shared mine: the pay goes into the team's money
      else { G.money += c.cash; G.totalEarned += c.cash; G.runEarned += c.cash; }
    }
    if (c.cr) G.crystals += c.cr;
    this.gainXp(c.xp);
    Game.celebrate(btn, ['#ffd23f', '#3dff7a', '#ffffff', '#b26bff']);
    FX.uiDollars(R.W / 2, R.H * 0.42, 24, 1);
    NPCs.say(c.npc, pick(['Pleasure doing business!', 'Here\'s your pay. Well earned!', 'Come back for more work!']));
    UI.toast(`Reward: ${money(c.cash)} and ${fmtNum(c.xp)} XP${c.cr ? ` and ${c.cr} Deep Crystal` : ''}!`, 'good');
    this.refreshContracts();
    UI.renderPanel(true);
    Save.save(true);
  },
  skip(id) {
    const i = G.contracts.findIndex((q) => q.id === id);
    if (i < 0) return;
    const wait = 120 - (G.stats.playTime - G.skipT);
    if (wait > 0) { Sfx.deny(); UI.toast(`You can swap a contract again in ${Math.ceil(wait)} s.`, 'warn'); return; }
    G.skipT = G.stats.playTime;
    G.contracts.splice(i, 1);
    G.contracts.splice(i, 0, this.make(false));
    UI.renderPanel(true);
  },

  /* ---------------- the one-time 5-minute bonus ---------------- */
  giftHint() {
    const left = Math.max(0, BONUS_AFTER - G.stats.playTime);
    if (left > 0) return `Keep playing! In ${fmtClock(left)} the town gives you a one-time cash gift.`;
    return Net.stash ? 'Your gift waits until you are back in your own mine.' : 'Your gift is ready! Close the menu to get it.';
  },
  checkBonus() {
    if (G.bonus || Net.stash || G.stats.playTime < BONUS_AFTER || UI.panel) return;
    let bag = 0; for (const k in G.inv) bag += G.inv[k].v;
    const made = Math.max(0, G.totalEarned - G.bonusFrom) + bag * sellMult();
    const amount = niceNum(BONUS_SHARE * Math.max(made, BONUS_GOOD_PLAY));
    G.bonus = 1;
    G.money += amount; G.totalEarned += amount; G.runEarned += amount;
    this.bonusInfo = { amount, made };
    UI.open('bonus');
    FX.uiDollars(R.W / 2, R.H * 0.42, 50, 1.3);
    FX.uiBurst(R.W / 2, R.H * 0.42, 60, ['#3dff7a', '#ffd23f', '#ffffff', '#12b84a'], 1.2);
    Sfx.sell(true); Touch.buzz([20, 40, 20, 40, 60]);
    Save.save(true);
  },

  /* ---------------- Rebirth ---------------- */
  rebirthState() {
    const cr = crystalsFor(G.runEarned);
    if (Net.state === 'in') return { ok: false, cr, why: 'Leave the online room first.' };
    if (G.level < REBIRTH_LEVEL) return { ok: false, cr, why: `Reach level ${REBIRTH_LEVEL} first (you are level ${G.level}).` };
    if (cr < 1) return { ok: false, cr, why: `Earn ${money(1e9)} in this run first (so far: ${money(G.runEarned)}).` };
    return { ok: true, cr };
  },
  rebirth() {
    const st = this.rebirthState();
    if (!st.ok) { Sfx.deny(); UI.toast(st.why, 'warn'); return; }
    const keep = {
      crystals: G.crystals + st.cr, cu: { ...G.cu }, rebirths: G.rebirths + 1, discovered: G.discovered, stats: G.stats, settings: G.settings,
      time: G.time, totalEarned: G.totalEarned, bestSale: G.bestSale, daily: G.daily, bonus: 1, cDone: G.cDone, cId: G.cId, skipT: -999,
    };
    Save.apply(null);
    Object.assign(G, keep);
    G.money = HEAD_START[crystalLvl('start')] || 0;
    G.level = Math.min(MAX_LEVEL, 1 + 3 * crystalLvl('level')); G.xp = 0;
    G.runEarned = 0; G.contracts = [];
    if (G.daily && G.daily.c && G.daily.c.kind === 'deep') G.daily = null; // its plot is gone: a fresh daily comes
    World.setLuck(0);
    G.started = true;
    Player.x = -3 * TILE; Player.y = 0; Player.inElev = -1; Player.carrying = null; Player.dmg.clear();
    FX.list.length = 0; FX.items.length = 0;
    UI.moneyDisp = G.money;
    UI.close();
    this.refreshContracts();
    G.nav = { x: (World.hole0(0) + 2.5) * TILE, y: -40, label: 'Plot 1' };
    UI.discMat = MAT.voidshard; UI.discT = 4;
    UI.el['disc-kicker'].textContent = `REBIRTH #${G.rebirths}`;
    UI.showBanner({ name: `+${fmtNum(st.cr)} Deep Crystals`, c1: '#c06bff', rarity: 0 }, 'Spend them in the Rebirth menu (G)', 'A fresh claim', '#c06bff');
    R.addFlash('#c06bff', 0.5); R.addShake(0.6);
    FX.uiBurst(R.W / 2, R.H * 0.3, 120, ['#c06bff', '#6ffcff', '#ffffff', '#ffd23f'], 1.4);
    Sfx.discover(7); Touch.buzz([40, 60, 40, 60, 120]);
    Save.save(true);
  },
  buyCrystal(k, btn) {
    const u = CRYSTAL_UPS[k], l = crystalLvl(k);
    if (!u || l >= u.max) return;
    const cost = crystalCost(k, l);
    if (G.crystals < cost) { Sfx.deny(); UI.toast(`You need ${fmtNum(cost - G.crystals)} more Deep Crystals.`, 'warn'); return; }
    G.crystals -= cost; G.cu[k] = l + 1;
    if (k === 'luck') World.setLuck(G.up.luck);
    if (k === 'broker') this.refreshContracts();
    Game.celebrate(btn, ['#c06bff', '#6ffcff', '#ffffff']);
    UI.toast(`${u.name} → level ${G.cu[k]}`, 'good');
    UI.renderPanel(true);
    Save.save(true);
  },

  /* ---------------- saving ---------------- */
  /* older saves had no levels: start at the level that matches what they already own */
  migrate(d, G) {
    let L = 1;
    G.tools.forEach((i) => { L = Math.max(L, TOOL_REQ[i] || 1); });
    for (let i = 1; i < G.plotsOwned; i++) L = Math.max(L, PLOT_REQ[i]);
    if (Array.isArray(d.machines)) d.machines.forEach((m) => { L = Math.max(L, MACH_REQ[m.mk | 0] || 1); });
    G.level = L; G.xp = 0;
    G.runEarned = G.totalEarned;
    G.bonus = d.stats && d.stats.playTime > BONUS_AFTER ? 1 : 0;
  },
  load(d, G) {
    const num = (v, def = 0) => (typeof v === 'number' && isFinite(v) ? v : def);
    if (typeof d.level !== 'number') { this.migrate(d, G); return; }
    G.level = clamp(num(d.level, 1) | 0, 1, MAX_LEVEL); G.xp = Math.max(0, num(d.xp));
    G.crystals = Math.max(0, num(d.crystals) | 0); G.rebirths = Math.max(0, num(d.rebirths) | 0);
    if (d.cu) for (const k in CRYSTAL_UPS) G.cu[k] = clamp(num(d.cu[k]) | 0, 0, CRYSTAL_UPS[k].max);
    G.runEarned = Math.max(0, num(d.runEarned)); G.cDone = Math.max(0, num(d.cDone) | 0); G.cId = Math.max(0, num(d.cId) | 0);
    G.bonus = d.bonus ? 1 : 0; G.bonusFrom = num(d.bonusFrom); G.skipT = num(d.skipT, -999);
    const okC = (c) => c && typeof c === 'object' && CONTRACT_KINDS.includes(c.kind) && CONTRACT_NPC[c.npc] && num(c.n) > 0
      && (c.kind !== 'ore' || MAT[c.mat]) && (c.kind !== 'deep' || (Number.isInteger(c.plot) && c.plot >= 0 && c.plot < PLOT_COUNT));
    const fix = (c) => ({ id: num(c.id) | 0, kind: c.kind, npc: c.npc, mat: c.mat, plot: c.plot, n: num(c.n), have: num(c.have), done: !!c.done, daily: !!c.daily, cash: Math.max(0, num(c.cash)), xp: Math.max(0, num(c.xp)), cr: clamp(num(c.cr) | 0, 0, 5) });
    if (Array.isArray(d.contracts)) G.contracts = d.contracts.filter(okC).slice(0, 4).map(fix);
    if (d.daily && typeof d.daily.day === 'string') G.daily = { day: d.daily.day, c: okC(d.daily.c) ? fix(d.daily.c) : null };
  },
  save() {
    return { level: G.level, xp: G.xp, crystals: G.crystals, cu: G.cu, rebirths: G.rebirths, runEarned: G.runEarned, contracts: G.contracts, daily: G.daily, cDone: G.cDone, cId: G.cId, bonus: G.bonus, bonusFrom: G.bonusFrom, skipT: G.skipT };
  },
};
/* the parts of a save that belong to the player, not the mine (kept while visiting a friend's shared mine) */
const PERSONAL_KEYS = ['level', 'xp', 'crystals', 'cu', 'rebirths', 'contracts', 'daily', 'cDone', 'cId', 'skipT'];
