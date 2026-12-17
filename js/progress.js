'use strict';
/* ==========================================================================
   Deep Claim — player levels & XP, NPC contracts, the one-time 5-minute
   bonus, and Rebirth
   ========================================================================== */

const MAX_LEVEL = 100;
/* the level each item unlocks at (same order as TOOLS / PLOTS / MACHINE_MODELS) */
const TOOL_REQ = [1, 1, 3, 6, 10, 14, 18, 23, 28, 33, 39, 45, 52, 60, 68, 71, 74, 77, 80, 83, 86, 89, 92, 96, 100];
const PLOT_REQ = [1, 5, 12, 22, 32, 42, 52, 62, 72, 82];
const MACH_REQ = [10, 18, 26, 34, 44, 54, 64, 74, 84, 94];
const xpNeed = (L) => Math.floor(40 * Math.pow(L, 1.45) + 60);
/* how many levels of an upgrade your player level allows */
const capAt = (k, L) => Math.min(UPGRADES[k].max, 3 + Math.floor((L * UPGRADES[k].max) / 75));
/* in a friend's shared mine the team's unlocks follow whoever is higher: you or the host */
const gateLevel = () => (typeof Net !== 'undefined' && Net.teamGuest() && Net.tm ? Math.max(G.level, Net.tm.lv | 0) : G.level);
const upgradeCap = (k) => capAt(k, gateLevel());
const upgradeCapLevel = (k, lvl) => { for (let L = gateLevel() + 1; L <= MAX_LEVEL; L++) if (capAt(k, L) > lvl) return L; return MAX_LEVEL; };

/* ---------- Rebirth: start over for a small permanent boost ---------- */
const REBIRTH_LEVEL = 25;
const REBIRTH_BOOST = 2; // every rebirth doubles the selling price, kept forever (x2, x4, x8...)
const rebirthNeed = (n) => 1e9 * Math.pow(3, n); // money to earn in one run before the next rebirth
const rebirthMult = (n = typeof G !== 'undefined' ? G.rebirths | 0 : 0) => Math.pow(REBIRTH_BOOST, n);
const rebirthText = (v) => (v >= 1e4 ? fmtNum(v) : String(Math.round(v)));
const sellMult = () => (1 + 0.1 * G.up.market) * rebirthMult();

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

/* a contract from a save or from the host of a shared mine: checked and cleaned, or null */
function cleanContract(c) {
  const num = (v, def = 0) => (typeof v === 'number' && isFinite(v) ? v : def);
  if (!(c && typeof c === 'object' && CONTRACT_KINDS.includes(c.kind) && CONTRACT_NPC[c.npc] && num(c.n) > 0
    && (c.kind !== 'ore' || MAT[c.mat]) && (c.kind !== 'deep' || (Number.isInteger(c.plot) && c.plot >= 0 && c.plot < PLOT_COUNT)))) return null;
  return { id: num(c.id) | 0, kind: c.kind, npc: c.npc, mat: c.mat, plot: c.plot, n: num(c.n), have: num(c.have), done: !!c.done, daily: !!c.daily, cash: Math.max(0, num(c.cash)), xp: Math.max(0, num(c.xp)) };
}

const Progress = {
  t: 0, ups: [], gotXp: 0,

  /* ---------------- XP & levels ---------------- */
  gainXp(n) {
    if (Net.teamGuest()) { if (n > 0) Net.teamProg(n, 0, null); return; } // shared mine: XP goes to the team's level
    if (!(n > 0) || G.level >= MAX_LEVEL) return;
    G.xp += n * (1 + 0.1 * (G.up.xp | 0));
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
    // shared mine: every block a friend digs counts for the team's contracts and level
    if (Net.teamGuest()) { Net.teamProg(this.blockXp(m, p, src), src === 'player' ? 1 : 0, m); return; }
    this.gainXp(this.blockXp(m, p, src));
    for (const c of this.all()) {
      if (c.done) continue;
      if (c.kind === 'dig' && src === 'player') c.have++;
      else if (c.kind === 'ore' && c.mat === m.id) c.have++;
      else if (c.kind === 'mach' && src === 'machine') c.have++;
    }
  },
  /* host of a shared mine: a friend's digging, sent in batches as "dig|matIndex.count,..." */
  teamProg(txt, xp) {
    if (xp > 0) this.gainXp(Math.min(xp, 1e9));
    const [d, ores] = String(txt).split('|');
    const dig = clamp(+d | 0, 0, 5000), got = {};
    (ores || '').split(',').slice(0, 40).forEach((q) => { const a = q.split('.'), m = MATERIALS[a[0] | 0]; if (m && +a[1] > 0) got[m.id] = (got[m.id] || 0) + clamp(+a[1] | 0, 0, 5000); });
    for (const c of this.all()) {
      if (c.done) continue;
      if (c.kind === 'dig') c.have += dig;
      else if (c.kind === 'ore' && got[c.mat]) c.have += got[c.mat];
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
    if (!Net.teamGuest()) this.refreshContracts(); // a guest sees the host's contracts
    if (!hidden) this.checkBonus();
  },

  /* ---------------- contracts ---------------- */
  slots() { return 3; },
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
    c.cash = niceNum(ref * rand(0.14, 0.2) * (daily ? 4 : 1));
    c.xp = Math.round(xpNeed(L) * (daily ? 1.2 : rand(0.3, 0.42)) * (kind === 'deep' ? 1.15 : 1));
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
  /* who: a friend's name when the host claims for a guest of the shared mine */
  claim(id, btn, who) {
    const c = this.all().find((q) => q.id === id);
    if (!c || !c.done) return;
    const guest = Net.teamGuest();
    if (guest) Net.teamTx('claim', id, 0); // shared mine: the host pays the team and gives the team the XP
    else {
      if (G.daily && G.daily.c === c) G.daily.c = null;
      else G.contracts = G.contracts.filter((q) => q !== c);
      G.cDone++;
      if (c.cash > 0) { G.money += c.cash; G.totalEarned += c.cash; G.runEarned += c.cash; }
      this.gainXp(c.xp);
    }
    if (who) {
      UI.toast(`${who} claimed a contract: ${money(c.cash)} and ${fmtNum(c.xp)} XP for the team!`, 'good');
      Sfx.coin(3);
      this.refreshContracts();
      if (UI.panel) UI.renderPanel(true);
      Save.save(true);
      return;
    }
    Game.celebrate(btn, ['#ffd23f', '#3dff7a', '#ffffff', '#b26bff']);
    FX.uiDollars(R.W / 2, R.H * 0.42, 24, 1);
    NPCs.say(c.npc, pick(['Pleasure doing business!', 'Here\'s your pay. Well earned!', 'Come back for more work!']));
    UI.toast(`Reward: ${money(c.cash)} and ${fmtNum(c.xp)} XP${guest ? ' for the team' : ''}!`, 'good');
    if (!guest) this.refreshContracts();
    UI.renderPanel(true);
    Save.save(true);
  },
  skip(id, who) {
    const i = G.contracts.findIndex((q) => q.id === id);
    if (i < 0) return;
    const wait = 120 - (G.stats.playTime - G.skipT);
    if (wait > 0) { if (!who) { Sfx.deny(); UI.toast(`You can swap a contract again in ${Math.ceil(wait)} s.`, 'warn'); } return; }
    G.skipT = G.stats.playTime;
    if (Net.teamGuest()) { Net.teamTx('skip', id, 0); UI.renderPanel(true); return; } // the host swaps it for the whole team
    if (who) UI.toast(`${who} swapped a contract.`, 'info');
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
  /* team: in an online room the whole team rebirths together, after a vote. In a shared mine
     the run that counts is the mine's (the host's), so a guest reads it from the team state */
  rebirthState(team = false) {
    let rb = G.rebirths | 0, re = G.runEarned;
    const pr = team && Net.teamGuest() && Net.tm && Net.tm.pr;
    if (pr) { rb = Math.max(0, +pr.rb | 0); re = Math.max(0, +pr.re || 0); }
    const need = rebirthNeed(rb), who = Net.team() ? 'the team is' : 'you are', whose = Net.team() ? 'the team has made' : 'so far';
    if (Net.state === 'in' && !team) return { ok: false, need, re, why: 'In a room, the whole team rebirths together: start a vote.' };
    if (G.level < REBIRTH_LEVEL) return { ok: false, need, re, why: `Reach level ${REBIRTH_LEVEL} first (${who} level ${G.level}).` };
    if (re < need) return { ok: false, need, re, why: `Earn ${money(need)} in this run first (${whose}: ${money(re)}).` };
    return { ok: true, need, re };
  },
  rebirth(force = false) {
    const st = this.rebirthState();
    if (!force && !st.ok) { Sfx.deny(); UI.toast(st.why, 'warn'); return; }
    const keep = {
      rebirths: G.rebirths + 1, discovered: G.discovered, stats: G.stats, settings: G.settings,
      time: G.time, totalEarned: G.totalEarned, bestSale: G.bestSale, daily: G.daily, bonus: 1, cDone: G.cDone, cId: G.cId, skipT: -999,
    };
    Save.apply(null);
    Object.assign(G, keep);
    G.money = 0; G.level = 1; G.xp = 0;
    G.runEarned = 0; G.contracts = [];
    if (G.daily && G.daily.c && G.daily.c.kind === 'deep') G.daily = null; // its plot is gone: a fresh daily comes
    World.setLuck(0);
    G.started = true;
    this.refreshContracts();
    this.rebirthFx();
    Save.save(true);
  },
  /* the fresh start: back in town with the big purple banner */
  rebirthFx() {
    Player.x = -3 * TILE; Player.y = 0; Player.vx = 0; Player.vy = 0; Player.inElev = -1; Player.carrying = null; Player.dmg.clear();
    FX.list.length = 0; FX.items.length = 0;
    UI.moneyDisp = G.money;
    UI.close();
    G.nav = { x: (World.hole0(0) + 2.5) * TILE, y: -40, label: 'Plot 1' };
    UI.discMat = MAT.voidshard; UI.discT = 4;
    UI.el['disc-kicker'].textContent = `REBIRTH #${G.rebirths}`;
    UI.showBanner({ name: `Sell price x${rebirthText(rebirthMult())}`, c1: '#c06bff', rarity: 0 }, 'A permanent boost for every run', 'A fresh claim', '#c06bff');
    R.addFlash('#c06bff', 0.5); R.addShake(0.6);
    FX.uiBurst(R.W / 2, R.H * 0.3, 120, ['#c06bff', '#6ffcff', '#ffffff', '#ffd23f'], 1.4);
    Sfx.discover(7); Touch.buzz([40, 60, 40, 60, 120]);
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
    G.rebirths = Math.max(0, num(d.rebirths) | 0);
    G.runEarned = Math.max(0, num(d.runEarned)); G.cDone = Math.max(0, num(d.cDone) | 0); G.cId = Math.max(0, num(d.cId) | 0);
    G.bonus = d.bonus ? 1 : 0; G.bonusFrom = num(d.bonusFrom); G.skipT = num(d.skipT, -999);
    if (Array.isArray(d.contracts)) G.contracts = d.contracts.map(cleanContract).filter(Boolean).slice(0, 4);
    if (d.daily && typeof d.daily.day === 'string') G.daily = { day: d.daily.day, c: cleanContract(d.daily.c) };
  },
  save() {
    const own = typeof Net !== 'undefined' && Net.hostOwn; // hosting at a friend's higher level: save your own
    return { level: own ? own.level : G.level, xp: own ? own.xp : G.xp, rebirths: G.rebirths, runEarned: G.runEarned, contracts: G.contracts, daily: G.daily, cDone: G.cDone, cId: G.cId, bonus: G.bonus, bonusFrom: G.bonusFrom, skipT: G.skipT };
  },
};
/* the parts of a save that belong to the player, not the mine (kept while visiting a friend's shared mine) */
const PERSONAL_KEYS = ['level', 'xp', 'rebirths', 'contracts', 'daily', 'cDone', 'cId', 'skipT'];
