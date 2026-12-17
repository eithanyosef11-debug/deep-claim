'use strict';
/* ==========================================================================
   Deep Claim — online rooms for up to 5 players.
   Anyone can host. A public room shows in everyone's list; a private room
   is joined with its 5-letter code. The host picks the mode:
   - SHARED MINE: everyone digs in the host's claim together.
   - OWN PLOTS:   everyone keeps their own claim; friends' claims sit to the
                  right of yours and you can walk over to watch them dig.
   Everyone always keeps their own money, tools, upgrades and save.
   Runs on the page's live room: each player shares their state (position,
   tool, dug cells, machines) as presence; nothing is stored on a server.
   ========================================================================== */

const NET_MAX = 5;
// bump when rooms change how they work: players on different versions can't share a room
const GAME_VER = 15;
const VOTE_SECS = 30; // a team rebirth vote stays open this long
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const NET_COLORS = ['#ffb43a', '#3dc7ff', '#ff6fae', '#8dff5a', '#c38bff'];

const Net = {
  room: null, nr: null, state: 'off', msg: '',
  code: null, mode: null, isHost: false, pub: true, t0: 0,
  me: null, remotes: new Map(), rows: [], hostGoneT: 0,
  hosts: [], choice: { mode: 'shared', pub: true }, draftCode: '',
  name: '', stash: null, stashAt: 0,
  sent: {}, sendT: 0, slowT: 0, breaks: [], seq: 0, swapping: false,
  unsubs: [], joinPerf: 0, tm: null, txs: [], txId: 0, txSeen: {}, teamMo: [], teamMl: [], bag: {}, bagT: 0, prog: { xp: 0, dig: 0, ore: {} }, hostOwn: null, kicked: [], kickedPeers: new Set(), phits: [], hitSeq: 0, vote: null, vt: null, vrStart: 0, myVotes: {}, lastCast: [0, 0], voteHide: 0, voteSeenRes: 0,

  /* ---------------- setup ---------------- */
  async init() {
    try { this.name = (localStorage.getItem('deepclaim_name') || '').slice(0, 16); } catch (e) { /* ignore */ }
    if (!this.name) this.name = 'Miner ' + (100 + Math.floor(Math.random() * 900));
    try {
      if (!window.claude || typeof window.claude.use !== 'function') {
        // the public website: browsers connect to each other directly
        this.env = 'web';
        const ok = await PeerLink.load();
        if (!ok) { this.state = 'unavailable'; if (UI.panel === 'online') UI.renderPanel(true); return; }
        this.room = PeerLink.lobby();
        this.room.active = () => UI.panel === 'online' && this.state === 'ready';
        this.state = 'ready';
        this.room.onPeers((ch) => this.onLobby(ch.peers));
        if (UI.panel === 'online') { UI.renderPanel(true); this.room.poll(); }
        return;
      }
      this.env = 'claude';
      const room = await window.claude.use('room');
      if (!room) { this.state = 'unavailable'; if (UI.panel === 'online') UI.renderPanel(true); return; }
      this.room = room;
      this.state = 'ready';
      if (UI.panel === 'online') UI.renderPanel(true);
      room.onPeers((ch) => this.onLobby(ch.peers), () => { if (!this.nr) this.state = 'unavailable'; });
    } catch (e) { this.state = 'unavailable'; }
  },
  setName(v) {
    this.name = String(v || '').replace(/[\u0000-\u001f<>]/g, '').slice(0, 16);
    try { localStorage.setItem('deepclaim_name', this.name); } catch (e) { /* ignore */ }
    if (this.nr) this.push(true);
    this.lobbyPresence();
  },
  myName() { return this.name.trim() || 'Miner'; },
  /* a random id for this browser, so a host can keep a kicked player out of the room */
  myDid() {
    if (this.did) return this.did;
    try { this.did = localStorage.getItem('deepclaim_did'); } catch (e) { /* storage unavailable */ }
    if (!this.did || !/^[a-z0-9]{8,24}$/.test(this.did)) {
      this.did = Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8);
      try { localStorage.setItem('deepclaim_did', this.did); } catch (e) { /* ignore */ }
    }
    return this.did;
  },
  /* host only: send a player out of the room (they can't come back while the room is open) */
  kick(peer) {
    if (!this.isHost || this.state !== 'in' || !this.nr) return;
    const r = this.remotes.get(peer);
    if (!r) return;
    const p = this.nr.peers().find((q) => q.peer === peer);
    const did = p && p.presence && typeof p.presence.did === 'string' ? p.presence.did : null;
    if (did && !this.kicked.includes(did)) this.kicked = this.kicked.concat([did]).slice(-12);
    this.kickedPeers.add(peer);
    this.remotes.delete(peer);
    for (const m of G.machines) if (m.state === 'away' && m.by === peer) { m.state = 'storage'; m.plot = -1; m.by = null; }
    UI.toast(`You kicked ${r.name} out of the room.`, 'info');
    this.push(true);
    this.onPeers(this.nr.peers());
    UI.renderPanel(true);
  },
  isKicked(p, kk) {
    return p.presence.role === 'guest' && ((this.isHost && this.kickedPeers.has(p.peer)) || (typeof p.presence.did === 'string' && kk.includes(p.presence.did)));
  },
  hostKicks(peers) {
    if (this.isHost) return this.kicked;
    const h = peers.find((p) => !p.sameTab && p.presence && p.presence.role === 'host');
    return h && Array.isArray(h.presence.kk) ? h.presence.kk : [];
  },

  /* public rooms come from the hosts' presence in the lobby */
  onLobby(peers) {
    const list = [];
    for (const p of peers) {
      const h = p.presence && p.presence.h;
      if (!h || p.sameTab || p.kind !== 'viewer') continue;
      const code = String(h.c || '').toUpperCase();
      if (!/^[A-Z0-9]{5}$/.test(code) || !h.p) continue;
      list.push({ code, mode: h.m === 'own' ? 'own' : 'shared', n: clamp(h.n | 0, 1, NET_MAX), name: String(h.nm || 'Miner').slice(0, 16) });
    }
    this.hosts = list;
  },
  lobbyPresence() {
    if (!this.room) return;
    const h = this.state === 'in' && this.isHost && this.pub
      ? { c: this.code, m: this.mode, p: 1, n: this.playerCount(), nm: this.myName() } : null;
    const key = JSON.stringify(h);
    if (key === this.lastLobby) return;
    this.lastLobby = key;
    this.room.presence({ h }).catch(() => {});
  },

  /* ---------------- host / join / leave ---------------- */
  async host() {
    if (!this.room || this.nr || this.state === 'joining') return;
    this.state = 'joining'; this.msg = '';
    let code = '';
    for (let tries = 0; tries < 3 && !this.nr; tries++) {
      code = '';
      for (let i = 0; i < 5; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      try {
        this.nr = this.room.isPeer ? await this.room.join('dc-' + code.toLowerCase(), { host: true }) : await this.room.join('dc-' + code.toLowerCase());
      } catch (e) {
        if (e && e.code === 'unavailable-id') continue; // that code is taken: pick another
        this.fail(this.env === 'web' ? 'Could not open a room. Check your internet and try again.' : 'Could not open a room right now. Try again in a moment.'); return;
      }
    }
    if (!this.nr) { this.fail('Could not open a room right now. Try again in a moment.'); return; }
    this.code = code; this.isHost = true; this.mode = this.choice.mode; this.pub = this.choice.pub;
    this.t0 = Date.now(); this.joinPerf = performance.now(); this.state = 'in';
    this.listen();
    this.push(true);
    this.lobbyPresence();
    UI.toast(`Room ${code} is open! ${this.pub ? 'It shows in the public list.' : 'Share the code with your friends.'}`, 'good');
    Save.save(true);
  },
  async join(raw) {
    if (!this.room || this.nr || this.state === 'joining') return;
    const code = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^[A-Z0-9]{5}$/.test(code)) { this.msg = 'A room code has 5 letters or numbers.'; UI.renderPanel(true); return; }
    this.state = 'joining'; this.msg = ''; UI.renderPanel(true);
    try { this.nr = this.room.isPeer ? await this.room.join('dc-' + code.toLowerCase(), { host: false }) : await this.room.join('dc-' + code.toLowerCase()); }
    catch (e) {
      this.fail(e && e.code === 'no_room' ? `No room with code ${code}. Check the code with your friend.` : 'Could not reach that room. Check your internet and try again.');
      return;
    }
    this.t0 = Date.now(); this.joinPerf = performance.now(); this.code = code; this.isHost = false;
    await this.nr.presence({ v: 1, gv: GAME_VER, role: 'guest', nm: this.myName(), t: this.t0, did: this.myDid() }).catch(() => {});
    // wait for the host to show up
    let host = null;
    for (let i = 0; i < 40 && !host; i++) {
      await new Promise((r) => setTimeout(r, 100));
      host = this.nr && this.nr.peers().find((p) => !p.sameTab && p.presence && p.presence.role === 'host');
    }
    if (!this.nr) return;
    if (!host) { await this.dropRoom(); this.fail(`No room with code ${code}. Check the code with your friend.`); return; }
    const hv = host.presence.gv | 0;
    if (hv !== GAME_VER) {
      await this.dropRoom();
      this.fail(hv < GAME_VER
        ? `${String(host.presence.nm || 'The host').slice(0, 16)} has an older version of the game. Ask them to refresh the page, then host again.`
        : 'This room uses a newer version of the game. Refresh this page, then join again.');
      return;
    }
    if (Array.isArray(host.presence.kk) && host.presence.kk.includes(this.myDid())) {
      await this.dropRoom();
      this.fail(`${String(host.presence.nm || 'The host').slice(0, 16)} kicked you out of room ${code}, so you can't join it again.`);
      return;
    }
    this.mode = host.presence.mode === 'own' ? 'own' : 'shared';
    const order = this.ordered(this.nr.peers());
    if (order.findIndex((p) => p.sameTab) >= NET_MAX) { await this.dropRoom(); this.fail(`Room ${code} is full (${NET_MAX} players).`); return; }
    this.state = 'in'; this.hostGoneT = 0;
    if (this.mode === 'shared') this.enterShared(host.presence);
    this.listen();
    this.push(true);
    UI.toast(this.mode === 'shared' ? `Joined ${String(host.presence.nm || 'the host').slice(0, 16)}'s team! Their money, backpack, tools, upgrades and Auto-Miners are yours too. Your own save is kept safe.` : `Joined room ${code}! Your friends' claims are to the right of yours.`, 'good');
    UI.renderPanel(true);
  },
  fail(msg) { this.state = this.room ? 'ready' : 'unavailable'; this.msg = msg; this.nr = null; UI.renderPanel(true); },
  async dropRoom() {
    const nr = this.nr; this.nr = null;
    this.unsubs.forEach((u) => { try { u(); } catch (e) { /* ignore */ } }); this.unsubs = [];
    if (nr) { try { await nr.leave(); } catch (e) { /* ignore */ } }
  },
  async leave(reason) {
    if (!this.nr && this.state !== 'in') return;
    const wasShared = !!this.stash;
    if (Player.x >= ROW_SPAN * TILE) { Player.x = -3 * TILE; Player.y = 0; Player.vx = 0; Player.vy = 0; }
    await this.dropRoom();
    this.state = this.room ? 'ready' : 'unavailable';
    this.remotes.clear(); this.rows = []; this.sent = {}; this.breaks = []; this.me = null; this.txSeen = {};
    this.code = null; this.isHost = false; this.mode = null; this.kicked = []; this.kickedPeers = new Set();
    if (wasShared) this.leaveShared();
    // a host lifted to a friend's higher level: back to their own level
    if (this.hostOwn) { G.level = this.hostOwn.level; G.xp = this.hostOwn.xp; this.hostOwn = null; }
    this.lobbyPresence();
    this.msg = reason || '';
    UI.toast(reason || 'You left the room. Back to solo play.', reason ? 'warn' : 'info');
    UI.renderPanel(true);
    Save.save(true);
  },

  /* ---------------- shared mine: borrow the host's claim, keep your own safe ---------------- */
  enterShared(hp) {
    if (Player.carrying) { Player.carrying.state = 'storage'; Player.carrying.plot = -1; Player.carrying = null; }
    Player.inElev = -1;
    Save.save(true);
    this.stash = JSON.parse(JSON.stringify(Save.serialize()));
    this.stashAt = Date.now();
    World.load(World.parseDug(hp.dg));
    Elevators.init();
    G.machines = [];
    G.inv = {};
    G.plotsOwned = clamp(hp.ow | 0, 1, PLOT_COUNT);
    // the team plays on the host's money, tools and upgrades
    this.tm = hp.tm && typeof hp.tm === 'object' ? hp.tm : null; this.txs = []; this.txId = 0;
    this.prog = { xp: 0, dig: 0, ore: {} }; this.seenDone = null;
    this.teamApply(true);
    // the team plays at the highest level of anyone in it: tell the host ours
    this.teamTx('mylv', String(Math.floor(this.stash.xp || 0)), this.stash.level | 0);
    UI.moneyDisp = G.money;
    Player.x = -3 * TILE; Player.y = 0; Player.vx = 0; Player.vy = 0; Player.dmg.clear();
    G.nav = null;
  },
  /* the save to write while you are a guest in someone else's mine */
  stashedSave() {
    // money, tools, upgrades, level and contracts belong to the team while you visit: your own stay exactly as you left them
    const s = JSON.parse(JSON.stringify(this.stash));
    for (const k of ['discovered', 'stats', 'settings', 'time', 'weapons', 'weapon']) s[k] = JSON.parse(JSON.stringify(G[k]));
    // the backpack was the team's too: yours comes back as you left it
    s.offlineFrom = this.stash.offlineFrom || this.stashAt;
    s.savedAt = Date.now();
    return s;
  },
  leaveShared() {
    const d = this.stashedSave();
    this.stash = null;
    this.tm = null; this.txs = []; this.teamMo = []; this.teamMl = []; this.bag = {}; this.prog = { xp: 0, dig: 0, ore: {} }; this.seenDone = null;
    Save.apply(d);
    G.started = true;
    Sfx.setMuted(G.settings.mute);
    UI.moneyDisp = G.money;
    Game.offlineProgress(d);
  },
  guestShared() { return this.state === 'in' && this.mode === 'shared' && !this.isHost; },

  /* ---------------- team progress (shared mine): one wallet, one set of tools and upgrades: the host's ---------------- */
  team() { return this.state === 'in' && this.mode === 'shared'; },
  teamGuest() { return !!this.stash && this.team() && !this.isHost; },
  teamMachines(mk) { return this.teamMo[mk] | 0; },
  /* a guest's buy or sale: shown right away, done for real by the host */
  teamTx(kind, arg, amt, lvl) {
    if (kind !== 'bag') this.flushBag();
    this.txs.push([++this.txId, kind, arg, Math.floor(amt), lvl === undefined ? -1 : lvl]);
    this.teamApply();
    this.sendT = 0;
  },
  /* ore a team guest digs goes into the team backpack (sent in small batches) */
  teamBag(id, value) {
    const e = this.bag[id] || (this.bag[id] = { n: 0, v: 0 });
    e.n++; e.v += value;
  },
  /* a guest's digging for the team's level and contracts (sent in small batches, with the backpack) */
  teamProg(xp, dig, m) {
    const g = this.prog;
    g.xp += xp; g.dig += dig;
    if (m && m.kind === 'ore') g.ore[m.index] = (g.ore[m.index] | 0) + 1;
  },
  progText(g) { return `${g.dig | 0}|${Object.entries(g.ore).slice(0, 40).map(([i, n]) => `${i}.${n}`).join(',')}`; },
  flushProg() {
    const g = this.prog, xp = Math.floor(g.xp);
    if (!(xp > 0) && !g.dig && !Object.keys(g.ore).length) return;
    this.txs.push([++this.txId, 'prog', this.progText(g), xp, -1]);
    this.prog = { xp: g.xp - xp, dig: 0, ore: {} };
    this.sendT = 0;
  },
  flushBag() {
    this.flushProg();
    if (!Object.keys(this.bag).length) return;
    const txt = this.invText(this.bag);
    this.bag = {};
    this.txs.push([++this.txId, 'bag', txt, 0, -1]);
    this.sendT = 0;
  },
  invText(inv) {
    return Object.entries(inv).filter(([id, e]) => MAT[id] && e.n > 0).slice(0, 40)
      .map(([id, e]) => `${MAT[id].index}.${e.n | 0}.${(+e.v).toPrecision(6)}`).join(',');
  },
  parseInv(txt, into = {}) {
    if (typeof txt !== 'string' || !txt) return into;
    txt.split(',').slice(0, 40).forEach((q) => {
      const a = q.split('.'), m = MATERIALS[a[0] | 0], n = +a[1], v = +(a[2] + (a.length > 3 ? '.' + a.slice(3).join('.') : ''));
      if (!m || !(n > 0) || !isFinite(v)) return;
      const e = into[m.id] || (into[m.id] = { n: 0, v: 0 });
      e.n += n; e.v += v;
    });
    return into;
  },
  machList() {
    const code = (m) => (m.state === 'storage' ? 0 : m.state === 'working' ? 1 : m.state === 'away' ? 4 : m.state === 'carried' || m.state === 'raising' ? 3 : 2);
    return G.machines.slice(0, 24).map((m) => `${m.id}.${m.mk}.${code(m)}.${m.plot}.${(m.rate || 0).toPrecision(4)}.${m.mined | 0}`).join(',');
  },
  parseMl(txt) {
    const st = ['storage', 'working', 'starting', 'carried', 'away'];
    if (typeof txt !== 'string' || !txt) return [];
    return txt.split(',').slice(0, 24).map((q) => {
      const a = q.split('.');
      // rate may carry a decimal point: id.mk.state.plot.<rate>.mined
      const id = a[0] | 0, mk = a[1] | 0, s = a[2] | 0, plot = a[3] | 0, mined = +a[a.length - 1], rate = +a.slice(4, a.length - 1).join('.');
      if (!MACHINE_MODELS[mk]) return null;
      return { id, mk, state: st[s] || 'storage', plot: clamp(plot, -1, PLOT_COUNT - 1), rate: isFinite(rate) ? rate : 0, mined: isFinite(mined) ? mined : 0 };
    }).filter(Boolean);
  },
  /* what a guest sees = the host's team state + their own buys still on the way */
  teamApply(first) {
    const tm = this.tm;
    if (!tm) return;
    const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
    const ack = tm.ak && this.me ? num(tm.ak['p_' + this.me], 0) : 0;
    this.txs = this.txs.filter((t) => t[0] > ack);
    let cash = num(tm.m), ow = clamp(num(tm.ow, 1) | 0, 1, PLOT_COUNT);
    const up = {}, tools = new Set(Array.isArray(tm.tl) ? tm.tl.filter((i) => Number.isInteger(i) && i >= 0 && i < TOOLS.length) : [0]);
    for (const k in G.up) up[k] = clamp(num(tm.up && tm.up[k]) | 0, 0, UPGRADES[k].max);
    const mo = Array.isArray(tm.mo) ? tm.mo.map((v) => num(v) | 0) : [];
    let inv = this.parseInv(tm.iv);
    // the team's level and contracts (the host's), plus this guest's digging still on the way
    const pr = tm.pr && typeof tm.pr === 'object' ? tm.pr : null;
    let ct = null, daily = null, xpPend = 0;
    if (pr) {
      ct = (Array.isArray(pr.ct) ? pr.ct : []).map(cleanContract).filter(Boolean).slice(0, 4);
      daily = pr.dl && typeof pr.dl.day === 'string' ? { day: pr.dl.day, c: cleanContract(pr.dl.c) } : null;
    }
    const allC = () => (daily && daily.c ? ct.concat([daily.c]) : ct);
    const addProg = (txt, xp) => {
      xpPend += xp;
      if (!ct) return;
      const [d, ores] = String(txt).split('|'), got = {};
      (ores || '').split(',').forEach((q) => { const a = q.split('.'), m = MATERIALS[a[0] | 0]; if (m && +a[1] > 0) got[m.id] = (got[m.id] || 0) + (+a[1] | 0); });
      for (const c of allC()) if (!c.done) { if (c.kind === 'dig') c.have += +d | 0; else if (c.kind === 'ore' && got[c.mat]) c.have += got[c.mat]; }
    };
    for (const [, kind, arg, amt] of this.txs) {
      if (kind === 'prog') { addProg(arg, amt); continue; }
      if (kind === 'skip' || kind === 'mylv') continue;
      if (kind === 'msell') { cash += amt; continue; }
      if (kind === 'claim') {
        if (!ct) continue;
        const c = allC().find((q) => q.id === arg);
        if (c) { cash += c.cash; if (daily && daily.c === c) daily.c = null; else ct = ct.filter((q) => q !== c); }
        continue;
      }
      if (kind === 'earn') { cash += amt; continue; }
      if (kind === 'bag') { this.parseInv(arg, inv); continue; }
      if (kind === 'sell') { inv = {}; cash += amt; continue; }
      cash -= amt;
      if (kind === 'up' && up[arg] !== undefined) up[arg]++;
      else if (kind === 'tool') tools.add(arg);
      else if (kind === 'plot') ow = Math.min(PLOT_COUNT, ow + 1);
      else if (kind === 'mach') mo[arg] = (mo[arg] | 0) + 1;
    }
    tools.add(0);
    if (!first && ow > G.plotsOwned) { R.gate = { plot: ow - 1, t: 0 }; Sfx.unlock(); UI.plotBanner(PLOTS[ow - 1], ow - 1); }
    G.money = Math.max(0, cash);
    Object.assign(G.up, up);
    G.tools = [...tools].sort((a, b) => a - b);
    if (!G.tools.includes(G.equipped)) G.equipped = G.tools[G.tools.length - 1];
    G.plotsOwned = ow;
    for (const id in this.bag) { const e = inv[id] || (inv[id] = { n: 0, v: 0 }); e.n += this.bag[id].n; e.v += this.bag[id].v; }
    G.inv = inv;
    // Auto-Miners this guest just sold: gone from the list right away
    const sold = new Set(this.txs.filter((t) => t[1] === 'msell').map((t) => t[2]));
    this.teamMl = this.parseMl(tm.ml).filter((m) => { if (!sold.has(m.id)) return true; mo[m.mk] = Math.max(0, (mo[m.mk] | 0) - 1); return false; });
    this.teamMo = mo;
    // carrying a team Auto-Miner: the host has to agree it's ours
    const c = Player.carrying;
    if (c && c.team && !this.txs.some((t) => (t[1] === 'grab' || t[1] === 'lift') && t[2] === c.id) && !(tm.ab && tm.ab[c.id] === 'p_' + this.me)) {
      Player.carrying = null;
      UI.toast('A friend got to that Auto-Miner first.', 'warn');
    }
    World.setLuck(G.up.luck);
    if (pr) {
      addProg(this.progText(this.prog), this.prog.xp);
      const lv = clamp(num(pr.lv, 1) | 0, 1, MAX_LEVEL);
      // the team levelled up: everyone gets the banner (not for climbing back to a level you already had)
      if (!first) for (let L = Math.max(G.level, this.stash ? this.stash.level | 0 : 0) + 1; L <= lv; L++) Progress.ups.push(L);
      G.level = lv;
      G.xp = lv >= MAX_LEVEL ? 0 : Math.min(Math.max(0, num(pr.xp)) + xpPend * (1 + 0.1 * (G.up.xp | 0)), xpNeed(lv) - 1);
      G.cDone = Math.max(0, num(pr.cd) | 0);
      G.skipT = G.stats.playTime - (120 - clamp(num(pr.sw), 0, 120));
      // a contract the team just finished: tell this player too
      const done = new Set(allC().filter((c) => c.done).map((c) => c.id));
      if (this.seenDone && !first) {
        for (const c of allC()) if (c.done && !this.seenDone.has(c.id)) {
          UI.toast(`Contract done: ${Progress.title(c)}! Claim it in Contracts (C).`, 'good');
          Sfx.discover(1);
        }
      }
      this.seenDone = done;
      const changed = JSON.stringify([G.contracts, G.daily]) !== JSON.stringify([ct, daily]);
      G.contracts = ct; G.daily = daily;
      if (changed && UI.panel === 'contracts') UI.renderPanel(true);
    }
  },
  /* a team Auto-Miner in a guest's arms (the real one stays with the host) */
  teamProxy(e) {
    const m = Machines.create(e.mk);
    m.id = e.id; m.team = true; m.state = 'carried';
    return m;
  },
  teamFind(fn) { return this.teamMl.find(fn); },
  teamExecPeer(r, t) {
    const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
    Game.teamExec(r.name, String(t[1]), typeof t[2] === 'number' ? t[2] : String(t[2]), num(t[3]), num(t[4], -1), r.peer);
  },
  teamState() {
    const mo = MACHINE_MODELS.map((M, mk) => G.machines.filter((m) => m.mk === mk).length);
    while (mo.length && !mo[mo.length - 1]) mo.pop();
    const ak = {};
    for (const peer in this.txSeen) if (this.remotes.has(peer)) ak['p_' + peer] = this.txSeen[peer];
    const ab = {};
    for (const m of G.machines) if (m.state === 'away' && m.by) ab[m.id] = 'p_' + m.by;
    // level, XP and contracts are the team's too: sw = seconds until the next contract swap
    const pr = { rb: G.rebirths | 0, re: Math.floor(G.runEarned), lv: G.level, xp: Math.floor(G.xp), ct: G.contracts, dl: G.daily, cd: G.cDone, sw: Math.max(0, Math.ceil(120 - (G.stats.playTime - G.skipT))) };
    return { m: Math.floor(G.money), lv: G.level, up: G.up, tl: G.tools, ow: G.plotsOwned, mo, ak, ab, iv: this.invText(G.inv), ml: this.machList(), pr };
  },

  /* ---------------- room peers ---------------- */
  listen() {
    const nr = this.nr;
    this.unsubs.push(nr.onPeers((ch) => this.onPeers(ch.peers), (e) => { if (this.nr === nr) this.leave(e && e.code === 'host_left' ? 'The host closed the room.' : 'Lost the connection to the room.'); }));
  },
  ordered(peers) {
    const kk = this.hostKicks(peers);
    return peers.filter((p) => p.kind === 'viewer' && p.presence && (p.presence.role === 'host' || p.presence.role === 'guest') && !this.isKicked(p, kk))
      .slice().sort((a, b) => (a.presence.role === 'host' ? 0 : 1) - (b.presence.role === 'host' ? 0 : 1) || (+a.presence.t || 0) - (+b.presence.t || 0) || (a.peer < b.peer ? -1 : 1));
  },
  playerCount() { return this.state === 'in' ? 1 + this.remotes.size : 0; },
  onPeers(peers) {
    if (!this.nr) return;
    const mine = peers.find((p) => p.sameTab);
    if (mine) this.me = mine.peer;
    if (!this.isHost && this.hostKicks(peers).includes(this.myDid())) { this.leave('The host kicked you out of the room.'); return; }
    const order = this.ordered(peers);
    if (!this.isHost && order.findIndex((p) => p.sameTab) >= NET_MAX) { this.leave(`Room ${this.code} filled up (${NET_MAX} players).`); return; }
    const list = order.slice(0, NET_MAX).filter((p) => !p.sameTab);
    // the host is gone only when the room stops listing them: a quiet host (standing still,
    // or their window in the background) sends nothing, and that is fine
    if (!this.isHost) {
      if (list.some((p) => p.presence.role === 'host')) this.hostGoneT = 0;
      else if (!this.hostGoneT) this.hostGoneT = performance.now();
    }
    const stand = this.mode === 'own' && this.me ? this.myRowRef() : null;
    const keep = new Set(list.map((p) => p.peer));
    for (const [peer, r] of this.remotes) {
      if (keep.has(peer)) continue;
      this.remotes.delete(peer); UI.toast(`${r.name} left the room`, 'info');
      if (this.isHost) for (const m of G.machines) if (m.state === 'away' && m.by === peer) { m.state = 'storage'; m.plot = -1; m.by = null; }
    }
    // friends' claims line up to the right of yours in join order
    this.rows = this.mode === 'own' ? list.map((p) => p.peer) : [];
    // standing on a friend's claim while the line-up changes: stay on that claim, or go home if they left
    if (stand && stand.rw !== 'h' && stand.rw !== this.me) {
      const k = this.rows.indexOf(stand.rw);
      if (k >= 0 && k < NET_MAX - 1) Player.x = stand.x + (k + 1) * ROW_SPAN * TILE;
      else { Player.x = -3 * TILE; Player.y = 0; Player.vx = 0; }
    }
    list.forEach((p) => {
      let r = this.remotes.get(p.peer);
      if (!r) {
        r = this.newRemote(p.peer);
        this.remotes.set(p.peer, r);
        if (performance.now() - this.joinPerf > 2500) UI.toast(`${String(p.presence.nm || 'A friend').slice(0, 16)} joined the room`, 'info');
      }
      if (this.isHost && !r.oldWarned && p.presence.nm && (p.presence.gv | 0) !== GAME_VER) {
        r.oldWarned = true;
        UI.toast(`${String(p.presence.nm).slice(0, 16)} has a different version of the game, so your team money won't work for them. They should refresh the page and join again.`, 'warn');
      }
      r.color = NET_COLORS[order.indexOf(p) % NET_COLORS.length];
      this.applyPresence(r, p.presence);
    });
    this.lobbyPresence();
  },
  newRemote(peer) {
    return {
      peer, name: 'Miner', role: 'guest', color: NET_COLORS[1], x: 0, y: 0, tx: 0, ty: 0, vis: false, fresh: true,
      facing: 1, tool: 0, walk: 0, moving: 0, inElev: -1, carry: false, rw: 'h', depth: 0,
      mine: { tgt: null, phase: 0, alt: false, cool: 0, aim: Math.PI / 2, active: false },
      owned: 1, dg: '', plots: World.buildPlots(null), cars: PLOTS.map(() => ({ y: -1, v: 0, target: null, door: 1, wheel: 0 })),
      mc: '', machines: [], lastSeq: -1, hitSeen: null, ko: 0, hp: PLAYER_HP, iv: 0, wp: -1, hurtT: 0,
    };
  },
  applyPresence(r, p) {
    r.name = String(p.nm || 'Miner').replace(/[\u0000-\u001f]/g, '').slice(0, 16) || 'Miner';
    r.role = p.role === 'host' ? 'host' : 'guest';
    const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
    r.facing = p.f === -1 ? -1 : 1;
    r.tool = clamp(num(p.tl) | 0, 0, TOOLS.length - 1);
    r.mine.active = !!p.mn; r.mine.aim = num(p.am, Math.PI / 2);
    r.inElev = Number.isInteger(p.el) && p.el >= 0 && p.el < PLOT_COUNT ? p.el : -1;
    r.carry = !!p.cr;
    r.rw = typeof p.rw === 'string' ? p.rw : 'h';
    r.rx = num(p.x); r.ry = num(p.y);
    // punches between friends: whoever got hit works out the damage, everyone sees the result
    const ko = clamp(num(p.ko) | 0, 0, 2);
    if (ko && !r.ko && r.vis) { FX.text(r.x, r.y - 96, 'K.O.!', '#ff5d5d', 36, 1.4, { outline: '#3a0000', vy: -40 }); Sfx.whistle(); }
    r.ko = ko; r.hp = clamp(num(p.hp, PLAYER_HP), 0, PLAYER_HP); r.iv = p.iv ? 1 : 0; r.koDir = p.kd === 1 ? 1 : -1;
    r.wp = Number.isInteger(p.wp) && WEAPONS[p.wp] ? p.wp : -1;
    // team rebirth vote: the host runs it, guests ask for one and answer it
    if (this.isHost && r.role === 'guest') {
      const vr = Array.isArray(p.vr) ? p.vr : [0, 0, 0];
      if (!r.vrInit) { r.vrInit = true; r.vrSeen = num(vr[0]); } // asks from before we met don't count
      else if (num(vr[0]) > r.vrSeen) { r.vrSeen = num(vr[0]); this.hostStartVote(r.peer, r.name); }
      const v = this.vote;
      if (v && !v.res && num(vr[1]) === v.id) {
        if (vr[2]) { v.yes.add(r.peer); v.no.delete(r.peer); } else { v.no.add(r.peer); v.yes.delete(r.peer); }
      }
    }
    if (!this.isHost && r.role === 'host') {
      const v = p.vt && typeof p.vt === 'object' ? p.vt : null;
      this.vt = v && num(v.id) > 0 ? {
        id: num(v.id), by: String(v.by || 'A friend').slice(0, 16), bp: String(v.bp || ''), left: clamp(num(v.left), 0, VOTE_SECS),
        y: Array.isArray(v.y) ? v.y.map(String).slice(0, NET_MAX) : [], n: clamp(num(v.n, 1) | 0, 1, NET_MAX),
        res: v.res === 'ok' || v.res === 'no' || v.res === 'time' ? v.res : null, nn: String(v.nn || '').slice(0, 16),
      } : null;
      if (this.vt) {
        if (this.vt.bp === this.me && this.myVotes[this.vt.id] === undefined) this.myVotes[this.vt.id] = 1; // you asked: you said yes
        if (this.vt.res) this.voteResult(this.vt);
      }
    }
    if (Array.isArray(p.ph)) {
      const list = p.ph.slice(-8).filter((h) => Array.isArray(h) && h.length >= 4);
      if (r.hitSeen === null) r.hitSeen = list.reduce((m, h) => Math.max(m, num(h[0])), 0); // old punches from before we joined
      else for (const h of list) {
        const sq = num(h[0]);
        if (sq <= r.hitSeen) continue;
        r.hitSeen = sq;
        if (h[1] === this.me && this.me) Player.takeHit(r, clamp(num(h[2]) / 100, 0, 25), h[3] === -1 ? -1 : 1);
      }
    } else if (r.hitSeen === null) r.hitSeen = 0;
    if (this.mode === 'shared') {
      if (typeof p.dg === 'string' && p.dg !== r.dg) { r.dg = p.dg; World.mergeDug(World.parseDug(p.dg)); }
      if (r.role === 'host' && !this.isHost && this.stash) {
        if (p.tm && typeof p.tm === 'object') { this.tm = p.tm; this.teamApply(); }
        else G.plotsOwned = clamp(num(p.ow, 1) | 0, 1, PLOT_COUNT);
      }
      if (this.isHost && r.role === 'guest' && Array.isArray(p.tx)) {
        for (const t of p.tx.slice(-40)) {
          if (!Array.isArray(t) || !(num(t[0]) > (this.txSeen[r.peer] || 0))) continue;
          this.txSeen[r.peer] = num(t[0]);
          this.teamExecPeer(r, t);
        }
      }
    } else {
      r.owned = clamp(num(p.ow, 1) | 0, 1, PLOT_COUNT);
      if (typeof p.dg === 'string' && p.dg !== r.dg) { r.dg = p.dg; r.plots = World.buildPlots(World.parseDug(p.dg)); }
    }
    if (typeof p.mc === 'string' && p.mc !== r.mc) { r.mc = p.mc; this.parseMachines(r); }
    // recent breaks: show them right away (dust and chunks), newer than what we saw
    if (Array.isArray(p.bk)) {
      const plots = this.mode === 'shared' ? World.plots : r.plots;
      for (let i = 0; i + 3 < p.bk.length && i < 64; i += 4) {
        const sq = num(p.bk[i], -1), bp = num(p.bk[i + 1], -1) | 0, bc = num(p.bk[i + 2], -1) | 0, br = num(p.bk[i + 3], -1) | 0;
        if (sq <= r.lastSeq || bp < 0 || bp >= PLOT_COUNT || bc < 0 || bc >= HOLE_W || br < 0 || br > 100000) continue;
        r.lastSeq = Math.max(r.lastSeq, sq);
        if (r.fresh) continue;
        this.remoteBreak(r, plots, bp, bc, br);
      }
      r.fresh = false;
    }
    this.place(r);
  },
  /* where a friend is in YOUR view of the world */
  place(r) {
    let off = null;
    if (r.rw === 'h' || r.rw === 's') off = 0;
    else if (this.mode === 'own') {
      if (r.rw === this.me) off = 0;
      else { const k = this.rows.indexOf(r.rw); if (k >= 0) off = (k + 1) * ROW_SPAN * TILE; else if (r.rw === r.peer) off = (this.rows.indexOf(r.peer) + 1) * ROW_SPAN * TILE; }
    }
    if (off === null || !isFinite(off)) { r.vis = false; return; }
    r.tx = r.rx + off; r.ty = r.ry;
    if (!r.vis || Math.abs(r.tx - r.x) > 8 * TILE || Math.abs(r.ty - r.y) > 8 * TILE) { r.x = r.tx; r.y = r.ty; }
    r.vis = true;
  },
  rowIndexOf(r) { return this.mode === 'own' ? this.rows.indexOf(r.peer) + 1 : 0; },
  remoteBreak(r, plots, p, c, row) {
    const saved = World.plots; World.plots = plots;
    try {
      if (World.isDug(p, c, row)) return;
      const off = this.mode === 'own' ? this.rowIndexOf(r) * ROW_SPAN * TILE : 0;
      const cx = (World.hole0(p) + c + 0.5) * TILE + off, cy = (row + 0.5) * TILE;
      if (R.isVisible(cx, cy, 120)) {
        const m = MATERIALS[World.matAt(p, c, row)];
        FX.chunks(cx, cy, m, 8, 1, 0, -1);
        FX.dust(cx, cy, MATERIALS[World.fillerAt(p, c, row)].c3, 3, 1);
        if (Math.hypot(cx - Player.x, cy - Player.y) < 9 * TILE) Sfx.brk(m, 0.35);
      }
      World.setDug(p, c, row);
    } finally { World.plots = saved; }
    // a friend dug the block another player (you) was working on
    if (this.mode === 'shared') for (const [key] of Player.dmg) if (key === p * 1e8 + row * 8 + c) Player.dmg.delete(key);
  },
  parseMachines(r) {
    const list = [];
    r.mc.split(',').slice(0, 24).forEach((q, i) => {
      const a = q.split('.').map(Number);
      if (a.length < 5 || a.some((v) => !isFinite(v))) return;
      const old = r.machines[i];
      const m = old && old.mk === a[0] ? old : { mk: 0, plot: 0, state: 'working', x: 0, y: 0, spin: 0, ext: 0, t: Math.random() * 9, lights: 1, track: 0, tc: -1, drillT: 0 };
      m.mk = clamp(a[0] | 0, 0, MACHINE_MODELS.length - 1); m.plot = clamp(a[1] | 0, 0, PLOT_COUNT - 1);
      m.gx = a[2]; m.gy = a[3]; m.on = a[4] ? 1 : 0;
      if (!old) { m.x = m.gx; m.y = m.gy; }
      list.push(m);
    });
    r.machines = list;
  },

  /* ---------------- the world beside yours (own plots) ---------------- */
  rowCount() { return this.state === 'in' && this.mode === 'own' ? Math.min(NET_MAX - 1, this.rows.length) : 0; },
  rowRemote(k) { return k >= 1 && k <= this.rowCount() ? this.remotes.get(this.rows[k - 1]) : null; },
  solidAt(tx, ty) {
    const k = Math.floor(tx / ROW_SPAN), r = this.rowRemote(k);
    if (!r) return true;
    const lt = tx - k * ROW_SPAN, p = World.holeAt(lt);
    if (p < 0) return true;
    const pl = r.plots[p], c = lt - World.hole0(p);
    return !(ty < pl.dug.length && (pl.dug[ty] >> c) & 1);
  },
  remoteHole(tx) {
    if (tx < ROW_SPAN || !this.rowCount()) return false;
    const k = Math.floor(tx / ROW_SPAN);
    return !!this.rowRemote(k) && World.holeAt(tx - k * ROW_SPAN) >= 0;
  },
  /* run drawing code as if a friend's claim were yours, shifted into place */
  withRow(r, fn) {
    const sv = { plots: World.plots, owned: G.plotsOwned, machines: G.machines, cars: Elevators.cars, dmg: Player.dmg, gate: R.gate, lh: R.lastHit, inElev: Player.inElev };
    World.plots = r.plots; G.plotsOwned = r.owned; G.machines = r.machines; Elevators.cars = r.cars;
    Player.dmg = this.noDmg || (this.noDmg = new Map()); R.gate = null; R.lastHit = { tx: -999, ty: -999, t: -9 }; Player.inElev = -1;
    this.swapping = true;
    try { fn(); } finally {
      this.swapping = false;
      World.plots = sv.plots; G.plotsOwned = sv.owned; G.machines = sv.machines; Elevators.cars = sv.cars;
      Player.dmg = sv.dmg; R.gate = sv.gate; R.lastHit = sv.lh; Player.inElev = sv.inElev;
    }
  },

  /* ---------------- sending your state ---------------- */
  onBreak(p, c, r) {
    if (this.state !== 'in') return;
    this.breaks.push(++this.seq, p, c, r);
    if (this.breaks.length > 48) this.breaks.splice(0, this.breaks.length - 48);
  },
  machText() {
    return G.machines.filter((m) => m.plot >= 0 && (m.state === 'working' || m.state === 'lowering' || m.state === 'starting' || m.state === 'raising'))
      .slice(0, 24).map((m) => `${m.mk}.${m.plot}.${Math.round(m.x)}.${Math.round(m.y)}.${m.ext > 0.5 ? 1 : 0}`).join(',');
  },
  myRowRef() {
    // own plots: tell friends whose claim you are standing on, in that claim's own coordinates
    if (this.mode === 'shared') return { rw: 's', x: Player.x };
    if (Player.x < 0) return { rw: 'h', x: Player.x };
    const k = Math.floor(Player.x / (ROW_SPAN * TILE));
    if (k <= 0) return { rw: this.me || 'h', x: Player.x };
    const r = this.rowRemote(k);
    return r ? { rw: r.peer, x: Player.x - k * ROW_SPAN * TILE } : { rw: 'h', x: -3 * TILE };
  },
  push(all) {
    if (!this.nr) return;
    const ref = this.myRowRef();
    const st = {
      v: 1, gv: GAME_VER, role: this.isHost ? 'host' : 'guest', nm: this.myName(), t: this.t0,
      x: Math.round(ref.x), y: Math.round(Player.inElev >= 0 ? (Elevators.cars[Player.inElev].y + 1) * TILE : Player.y), rw: ref.rw,
      f: Player.facing, tl: G.equipped, mn: Player.mine.active ? 1 : 0, am: Math.round(Player.mine.aim * 100) / 100,
      el: Player.inElev, cr: Player.carrying ? 1 : 0, bk: this.breaks.slice(-32),
      ph: this.phits, hp: Math.max(0, Math.round(Player.hp * 100) / 100), ko: Player.ko ? (Player.koLanded ? 2 : 1) : 0, iv: Player.iv > 0 ? 1 : 0,
      kd: (Player.koDir || 1) > 0 ? 1 : -1, wp: Player.heldWeapon() ? G.weapon : -1,
    };
    if (this.isHost) { st.mode = this.mode; st.kk = this.kicked; st.vt = this.voteView(); } else { st.did = this.myDid(); st.vr = [this.vrStart, this.lastCast[0], this.lastCast[1]]; }
    if (this.mode === 'shared') {
      // team state: often enough to feel instant, not every frame
      if (this.isHost && (all || !(this.tmT > 0))) { st.tm = this.teamState(); this.tmT = 0.35; }
      else st.tx = this.txs.slice(-40);
    }
    if (all || this.slowDue) {
      // claims and machines: only yours count (a guest in a shared mine sends the dug cells they see)
      if (this.mode === 'own' || this.isHost) { st.ow = G.plotsOwned; st.mc = this.machText(); }
      st.dg = World.dugText(World.plots, this.mode === 'shared' ? 1600 : 2200);
      this.slowDue = false;
    }
    const patch = {};
    let any = false;
    for (const k in st) {
      const v = typeof st[k] === 'object' ? JSON.stringify(st[k]) : st[k];
      if (this.sent[k] !== v) { this.sent[k] = v; patch[k] = st[k]; any = true; }
    }
    if (any) this.nr.presence(patch).catch(() => {});
  },

  /* ---------------- team rebirth: everyone votes yes, or nobody rebirths ---------------- */
  currentVote() { return this.state !== 'in' ? null : this.isHost ? this.voteView() : this.vt; },
  voteActive() { const v = this.currentVote(); return v && !v.res ? v : null; },
  voteView() {
    const v = this.vote;
    if (!v) return null;
    const left = v.res ? 0 : Math.max(0, Math.ceil(VOTE_SECS - (performance.now() - v.t0) / 1000));
    return { id: v.id, by: v.by, bp: v.bp, left, y: [...v.yes], n: this.playerCount(), res: v.res, nn: v.nn || '' };
  },
  startVote() {
    if (this.state !== 'in') return;
    const st = Progress.rebirthState(true);
    if (!st.ok) { Sfx.deny(); UI.toast(st.why, 'warn'); return; }
    if (this.voteActive()) { UI.toast('A rebirth vote is already going.', 'info'); return; }
    if (this.isHost) this.hostStartVote(this.me, this.myName());
    else { this.vrStart++; this.sendT = 0; UI.toast('Vote started: everyone has 30 seconds to say yes.', 'info'); }
    Sfx.uiClick();
  },
  hostStartVote(peer, name) {
    if (this.vote && !this.vote.res) return;
    const id = Date.now() % 1e9;
    this.vote = { id, by: name, bp: peer, t0: performance.now(), yes: new Set([peer]), no: new Set(), res: null, resT: 0 };
    if (peer === this.me) this.myVotes[id] = 1;
    this.sendT = 0;
    // a timer, not the game loop: the vote still counts and ends with the host's window in the background
    if (!this.voteTimer) this.voteTimer = setInterval(() => { if (this.isHost && this.vote && this.state === 'in' && this.nr) { this.voteTick(); this.push(false); } }, 500);
  },
  castVote(yes) {
    const v = this.voteActive();
    if (!v) return;
    this.myVotes[v.id] = yes ? 1 : 0;
    if (this.isHost) {
      if (yes) { this.vote.yes.add(this.me); this.vote.no.delete(this.me); } else { this.vote.no.add(this.me); this.vote.yes.delete(this.me); }
    } else { this.lastCast = [v.id, yes ? 1 : 0]; }
    this.sendT = 0;
    Sfx.uiClick();
  },
  voteTick() {
    const v = this.vote, now = performance.now();
    if (v.res) { if (now - v.resT > 5000) { this.vote = null; this.sendT = 0; } return; }
    const players = [this.me, ...this.remotes.keys()];
    for (const id of [...v.yes]) if (!players.includes(id)) v.yes.delete(id); // left the room
    let res = null;
    if (v.no.size) { res = 'no'; const id = [...v.no][0]; v.nn = id === this.me ? this.myName() : (this.remotes.get(id) || {}).name || 'Someone'; }
    else if (players.every((id) => v.yes.has(id))) res = 'ok';
    else if (now - v.t0 > VOTE_SECS * 1000) res = 'time';
    if (!res) return;
    v.res = res; v.resT = now;
    this.voteResult(this.voteView());
    this.sendT = 0;
  },
  voteResult(v) {
    if (this.voteSeenRes === v.id) return;
    this.voteSeenRes = v.id;
    if (v.res === 'ok') { if (this.myVotes[v.id] === 1) this.teamRebirth(); return; }
    if (this.myVotes[v.id] === undefined && this.voteHide !== v.id && v.res === 'time') return UI.toast('The rebirth vote ran out of time: everyone has to say yes.', 'warn');
    UI.toast(v.res === 'no' ? `No team rebirth: ${v.nn || 'someone'} voted no.` : 'The rebirth vote ran out of time: everyone has to say yes.', 'warn');
  },
  /* the vote passed: everybody starts over together, with a doubled sell price */
  teamRebirth() {
    Player.ko = 0; Player.hp = PLAYER_HP; Player.npcLock = null;
    if (this.teamGuest()) {
      // a guest in a shared mine: the mine starts over at the host; your own claim starts over too
      const s = this.stash;
      this.stash = {
        level: 1, xp: 0, rebirths: (s.rebirths | 0) + 1, runEarned: 0, money: 0, contracts: [], daily: null, bonus: 1, skipT: -999,
        discovered: s.discovered, stats: s.stats, settings: s.settings, time: s.time, totalEarned: s.totalEarned, bestSale: s.bestSale, cDone: s.cDone, cId: s.cId,
      };
      this.stashAt = Date.now();
      G.rebirths = this.stash.rebirths;
      World.load(null); Elevators.init();
      G.machines = []; this.teamMl = []; this.teamMo = []; this.bag = {}; this.txs = [];
      this.prog = { xp: 0, dig: 0, ore: {} }; this.seenDone = null;
      Progress.rebirthFx();
      Save.save(true);
    } else {
      this.hostOwn = null;
      Progress.rebirth(true);
    }
    this.push(true);
  },

  /* a friend you can punch right now, under a point in the world */
  canHit(r) { return this.state === 'in' && r && this.remotes.get(r.peer) === r && r.vis && !r.ko && !r.iv && r.inElev < 0 && !r.carry; },
  playerAt(wx, wy) {
    if (this.state !== 'in') return null;
    let best = null, bd = 1e9;
    for (const r of this.remotes.values()) {
      if (!this.canHit(r)) continue;
      const d = Math.abs(wx - r.x);
      if (d < 42 && wy > r.y - 116 && wy < r.y + 24 && d < bd) { bd = d; best = r; }
    }
    return best;
  },
  /* you punched a friend: tell them (they work out the damage) and make it feel good right away */
  punch(r, atk) {
    const dir = Math.sign(r.x - Player.x) || 1, W = atk.W;
    this.phits.push([++this.hitSeq, r.peer, Math.round(atk.dmg * 100), dir]);
    if (this.phits.length > 6) this.phits.shift();
    this.sendT = 0;
    const left = r.hp - atk.dmg, ko = left <= 0;
    r.hp = Math.max(0, left); r.hurtT = 0.35;
    const hy = r.y - 44, ix = r.x - dir * 12;
    Sfx.scream(false, ko); Sfx.punch(ko); if (W) Sfx.weaponHit(W.snd);
    R.addShake(Math.max(W && W.shake ? W.shake : 0, ko ? 0.32 : 0.2)); G.hitStop = ko ? 0.13 : 0.075;
    FX.ring(ix, hy, '#ffffff', ko ? 70 : 46, 0.22, ko ? 6 : 4); FX.sparks(ix, hy, '#fff3b0', ko ? 14 : 8, ko ? 1.3 : 0.9);
    FX.text(r.x + rand(-10, 10), hy - 20, pick(['POW!', 'BAM!', 'WHAM!', 'SMACK!', 'BONK!']), '#ffd23f', ko ? 30 : 24, 0.9, { outline: '#3a2600', vy: -60 });
    Touch.buzz(ko ? [30, 30, 60] : 20);
    return ko;
  },

  /* ---------------- every frame ---------------- */
  update(dt) {
    if (this.state !== 'in' || !this.nr) return;
    this.sendT -= dt; this.slowT -= dt;
    if (this.slowT <= 0) { this.slowT = this.mode === 'shared' ? 0.8 : 1.5; this.slowDue = true; }
    this.tmT -= dt; this.bagT -= dt;
    if (this.bagT <= 0) { this.bagT = 1; if (this.teamGuest()) this.flushBag(); }
    if (this.isHost && this.vote) this.voteTick();
    if (this.sendT <= 0) { this.sendT = 0.12; this.push(false); }
    if (!this.isHost && this.hostGoneT && performance.now() - this.hostGoneT > 10000) { this.leave('The host closed the room.'); return; }
    for (const r of this.remotes.values()) {
      if (!r.vis) continue;
      const ox = r.x;
      r.x = damp(r.x, r.tx, 14, dt); r.y = damp(r.y, r.ty, 14, dt);
      const sp = Math.abs(r.x - ox) / Math.max(dt, 1e-3);
      r.moving = damp(r.moving, Math.min(1, sp / 200), 10, dt);
      r.walk += (dt * sp) / 22;
      r.hurtT = Math.max(0, (r.hurtT || 0) - dt);
      const M = r.mine, T = TOOLS[r.tool];
      if (M.active) { M.phase += dt * T.rate; if (M.phase >= 1) { M.phase -= 1; M.alt = !M.alt; } }
      else if (M.phase > 0) { M.phase += dt * T.rate * 1.6; if (M.phase >= 1) M.phase = 0; }
      for (const m of r.machines) {
        m.t += dt; m.x = damp(m.x, m.gx, 6, dt); m.y = damp(m.y, m.gy, 6, dt);
        m.ext = approach(m.ext, m.on ? 1 : 0.2, dt * 4); m.spin += dt * (m.on ? 46 : 10);
      }
      if (this.mode === 'own') r.cars.forEach((c, p) => { c.y = r.inElev === p ? r.ry / TILE - 1 : Math.min(c.y, -1); c.door = r.inElev === p ? 0.5 : 1; });
    }
  },

  /* ---------------- drawing friends ---------------- */
  drawPlayers(x, t) {
    for (const r of this.remotes.values()) {
      if (!r.vis || !R.isVisible(r.x, r.y - 30, 120)) continue;
      // borrow the player's pose code for the friend's swing
      const sv = { mine: Player.mine, carrying: Player.carrying, eq: G.equipped, moving: Player.moving, walk: Player.walk, wp: G.weapon };
      Player.mine = r.mine; Player.carrying = r.carry ? { state: 'carried' } : null; G.equipped = r.tool; Player.moving = r.moving; Player.walk = r.walk; G.weapon = r.wp;
      let pose;
      try { pose = Player.pose(); } finally { Player.mine = sv.mine; Player.carrying = sv.carrying; G.equipped = sv.eq; Player.moving = sv.moving; Player.walk = sv.walk; G.weapon = sv.wp; }
      const tier = gearTier(r.tool);
      const pal = arsPal(tier, r.color); // everyone dresses the part; the cap shows who is who
      if (r.inElev >= 0 && this.mode === 'shared') {
        // a little cage so it reads as riding an elevator
        x.fillStyle = 'rgba(43,50,64,0.85)'; x.fillRect(r.x - 26, r.y - TILE + 4, 52, TILE - 4);
      }
      if (TOOLS[r.tool].kind === 'mech' && !r.carry && r.inElev < 0) {
        R.drawMechAt(x, t, r.tool, r.x, r.y, r.facing, r.mine, r.moving, r.walk, Math.sin(t * 1.3 + r.x) > 0.985, pal);
        continue;
      }
      x.save(); x.translate(r.x, r.y);
      if (r.hurtT > 0) x.translate((Math.random() - 0.5) * 6 * r.hurtT / 0.35, 0);
      if (r.iv && Math.floor(t * 10) % 2) x.globalAlpha *= 0.35;
      if (r.ko) R.koTurn(x, r.ko, 1, r.koDir, t);
      drawMiner(x, {
        facing: r.facing, walk: r.walk, moving: r.ko ? 0 : r.moving, grounded: true, tier, pal, toolIdx: r.tool, weaponIdx: r.ko ? -1 : r.wp,
        armAng: pose.armAng, armExt: pose.armExt, toolRot: pose.toolRot, backAng: pose.backAng, backExt: pose.backExt,
        blink: Math.sin(t * 1.3 + r.x) > 0.985, carrying: r.carry, t, active: pose.active, swag: true,
      });
      x.restore();
      if (r.ko === 2) R.koStars(x, r.x, r.y, r.koDir, t);
      else if (!r.ko && r.hp < PLAYER_HP) { // health bar after a punch
        const w = 44, X = r.x - w / 2, Y = r.y - 112;
        x.fillStyle = 'rgba(0,0,0,0.6)'; rrect(x, X - 2, Y - 2, w + 4, 9, 4); x.fill();
        x.fillStyle = r.hp / PLAYER_HP > 0.5 ? '#3dff7a' : r.hp / PLAYER_HP > 0.25 ? '#ffd23f' : '#ff5d5d'; rrect(x, X, Y, w * r.hp / PLAYER_HP, 5, 2.5); x.fill();
      }
      if (r.carry) { x.save(); x.translate(r.x, r.y - 58); drawMachine(x, 0, { scale: 0.62, t, lights: 0.2, ext: 0 }); x.restore(); }
      if (r.inElev >= 0 && this.mode === 'shared') { x.strokeStyle = '#c9a227'; x.lineWidth = 4; x.strokeRect(r.x - 26, r.y - TILE + 4, 52, TILE - 4); }
      R.lights.push({ x: r.x + r.facing * 8, y: r.y - 50, r: 3.6 * TILE, i: 0.85 });
    }
  },
  drawMachinesShared(x, vb, t) {
    if (this.mode !== 'shared') return;
    for (const r of this.remotes.values()) {
      if (r.role !== 'host' || !r.machines.length) continue;
      const sv = G.machines; G.machines = r.machines;
      try { R.drawMachines(x, vb, t); } finally { G.machines = sv; }
    }
  },
  drawTags(x) {
    for (const r of this.remotes.values()) {
      if (!r.vis || !R.isVisible(r.x, r.y - 80, 160)) continue;
      const label = r.name + (r.role === 'host' ? ' (host)' : '');
      x.font = `800 15px Nunito, sans-serif`;
      const w = x.measureText(label).width + 16, X = r.x - w / 2, Y = r.y - 96;
      rrect(x, X, Y, w, 22, 11); x.fillStyle = 'rgba(12,15,20,0.78)'; x.fill();
      x.strokeStyle = r.color; x.lineWidth = 2; x.stroke();
      R.text(x, label, r.x, Y + 11.5, 15, '#ffffff', { font: 'Nunito, sans-serif', weight: 800 });
    }
    // name boards between the claims
    if (this.mode === 'own') {
      this.rows.slice(0, this.rowCount()).forEach((peer, i) => {
        const r = this.remotes.get(peer); if (!r) return;
        const cx = ((i + 1) * ROW_SPAN - 4) * TILE;
        if (!R.isVisible(cx, -150, 300)) return;
        rrect(x, cx - 130, -300, 260, 74, 10); x.fillStyle = '#1b1f26'; x.fill(); x.strokeStyle = r.color; x.lineWidth = 4; x.stroke();
        R.text(x, `${r.name.toUpperCase()}'S CLAIM`, cx, -275, 20, r.color);
        R.text(x, 'Visit and watch them dig →', cx, -246, 12, '#e8eef5', { font: 'Nunito, sans-serif', weight: 800 });
        x.fillStyle = '#5c3a20'; x.fillRect(cx - 4, -226, 8, 226);
      });
      if (this.rowCount()) {
        const cx = (ROW_SPAN - 4) * TILE;
        if (R.isVisible(cx, -150, 300)) {
          rrect(x, cx - 120, -300, 240, 60, 10); x.fillStyle = '#1b1f26'; x.fill(); x.strokeStyle = '#ffb43a'; x.lineWidth = 3; x.stroke();
          R.text(x, '← YOUR CLAIM', cx, -270, 20, '#ffb43a');
        }
      }
    }
  },
  whereName() {
    if (this.mode !== 'own' || Player.x < ROW_SPAN * TILE) return null;
    const r = this.rowRemote(Math.floor(Player.x / (ROW_SPAN * TILE)));
    return r ? `${r.name.toUpperCase()}'S CLAIM` : null;
  },

  /* ---------------- panel ---------------- */
  sig() {
    return [this.state, this.msg, this.code, this.mode, this.choice.mode, this.choice.pub, this.isHost,
      [...this.remotes.values()].map((r) => r.name + r.role).join(), this.hosts.map((h) => h.code + h.n + h.name + h.mode).join()].join('|');
  },
};
