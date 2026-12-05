'use strict';
/* ==========================================================================
   Deep Claim — player, elevators, Auto-Miners, NPCs
   ========================================================================== */

const IMPACT = { hands: 0.58, shovel: 0.66, pick: 0.72, hammer: 0.5, drill: 0.5, laser: 0.5, mech: 0.55 };

/* ============================== PLAYER ============================== */
const Player = {
  x: -3 * TILE, y: 0, vx: 0, vy: 0, w: 30, h: 56,
  facing: 1, grounded: true, drop: false, walk: 0, moving: 0,
  inElev: -1, carrying: null,
  mine: { tgt: null, phase: 0, alt: false, cool: 0, aim: Math.PI / 2, active: false },
  dmg: new Map(),
  strain: 0, blinkT: 2.5, blink: false, sweatT: 0, stepT: 0, pruneT: 0, newToolT: 0,
  hp: PLAYER_HP, ko: 0, koLanded: false, iv: 0, bubble: null, npcLock: null,

  cellX() { return Math.floor(this.x / TILE); },
  cellY() { return Math.floor((this.y - 1) / TILE); },
  onSurface() { return this.inElev < 0 && this.y <= 2 && this.y >= -TILE * 0.6; },
  maxX() {
    // online with own plots: walk past your fence to visit your friends' claims
    if (Net.rowCount() > 0) return World.right() * TILE - this.w / 2 - 2;
    return G.plotsOwned >= PLOT_COUNT ? WORLD_RIGHT * TILE - this.w / 2 - 2 : World.x0(G.plotsOwned) * TILE - this.w / 2 - 6;
  },
  minX() { return HUB_LEFT * TILE + this.w / 2 + 2; },

  update(dt) {
    const busy = UI.isPanelOpen();
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blink = !this.blink; this.blinkT = this.blink ? 0.12 : rand(2, 5); }
    this.newToolT = Math.max(0, this.newToolT - dt);
    this.pruneT -= dt;
    if (this.pruneT <= 0) {
      this.pruneT = 2;
      for (const [k, e] of this.dmg) if (G.clock - e.t > 10) this.dmg.delete(k);
    }
    this.iv = Math.max(0, this.iv - dt);
    if (!this.ko && this.hp < PLAYER_HP && G.clock - (this.hurtAt || 0) > 4) this.hp = Math.min(PLAYER_HP, this.hp + dt * 2); // heal up after a while
    if (this.bubble && this.ko) { this.bubble.t -= dt; if (this.bubble.t <= 0) this.bubble = null; }
    if (this.ko) { this.updateKO(dt); return; }
    if (this.inElev >= 0) { this.updateElevator(dt, busy); return; }

    let ax = 0;
    if (!busy) { if (Input.held('left')) ax -= 1; if (Input.held('right')) ax += 1; }
    if (this.bubble) { this.bubble.t -= dt; if (this.bubble.t <= 0) this.bubble = null; }
    const chase = busy ? 0 : this.updateLock();
    if (chase && ax === 0) ax = chase; // walk over to whoever you clicked
    const sprint = Input.held('sprint');
    const spd = 250 * (1 + 0.07 * G.up.boots) * (sprint ? 1.5 : 1) * (this.carrying ? 0.72 : 1);
    this.vx = approach(this.vx, ax * spd, (this.grounded ? 2600 : 1500) * dt);
    if (ax !== 0) this.facing = ax;

    const pcx = this.cellX(), pcy = this.cellY();
    const wantJump = Input.pressed('jump') || (Input.pressed('up') && !World.isMinable(pcx, pcy - 1, G.plotsOwned));
    if (!busy && wantJump && this.grounded) {
      this.vy = this.carrying ? -600 : -760; this.grounded = false;
      Sfx.jump(); FX.dust(this.x, this.y, '#b8a48a', 3, 0.6);
    }
    const mm = Input.mouse;
    const clickBelow = mm.down && mm.over && Math.floor(mm.wx / TILE) === pcx && Math.floor(mm.wy / TILE) === pcy + 1;
    if (!busy && (Input.held('down') || clickBelow) && this.grounded && !this.carrying) {
      // holding S over an open cell: slide to its centre and drop in (through the walkway too)
      const tx = pcx, ty = pcy + 1, hp = World.holeAt(tx);
      if (hp >= 0 && ty >= 0 && World.isDug(hp, tx - World.hole0(hp), ty)) {
        this.x = approach(this.x, (tx + 0.5) * TILE, 220 * dt);
        if (ty === 0 && Math.abs(this.y) < 1) { this.drop = true; this.grounded = false; this.vy = 80; }
      }
    }
    this.vy = Math.min(this.vy + 2600 * dt, 1500);

    const steps = Math.max(1, Math.ceil((Math.max(Math.abs(this.vx), Math.abs(this.vy)) * dt) / 16));
    const sdt = dt / steps, wasGrounded = this.grounded, preVy = this.vy;
    this.grounded = false;
    for (let i = 0; i < steps; i++) { this.moveX(this.vx * sdt); this.moveY(this.vy * sdt); }
    if (this.grounded && !wasGrounded && preVy > 320) {
      Sfx.land(preVy);
      FX.dust(this.x, this.y, '#a89478', Math.min(8, (preVy / 150) | 0), 0.8);
      if (preVy > 1000) R.addShake(0.12);
    }
    if (this.drop && this.y > 14) this.drop = false;

    this.moving = damp(this.moving, Math.min(1, Math.abs(this.vx) / 200), 12, dt);
    if (this.grounded && Math.abs(this.vx) > 25) {
      this.walk += (dt * Math.abs(this.vx)) / 22;
      this.stepT -= dt;
      if (this.stepT <= 0) { this.stepT = (0.28 * 250) / Math.max(120, Math.abs(this.vx)); Sfx.step(); }
    }
    this.updateMining(dt, busy);
  },

  onCatwalk() {
    if (Math.abs(this.y) > 1) return false;
    const tx = this.cellX(), p = World.holeAt(tx);
    return p >= 0 && World.isDug(p, tx - World.hole0(p), 0);
  },

  moveX(dx) {
    if (!dx) return;
    this.x += dx;
    const top = this.y - this.h + 1, bot = this.y - 1;
    const ty0 = Math.floor(top / TILE), ty1 = Math.floor(bot / TILE);
    if (dx > 0) {
      const tx = Math.floor((this.x + this.w / 2) / TILE);
      for (let ty = ty0; ty <= ty1; ty++) if (World.isSolid(tx, ty)) { this.x = tx * TILE - this.w / 2 - 0.01; this.vx = 0; break; }
    } else {
      const tx = Math.floor((this.x - this.w / 2) / TILE);
      for (let ty = ty0; ty <= ty1; ty++) if (World.isSolid(tx, ty)) { this.x = (tx + 1) * TILE + this.w / 2 + 0.01; this.vx = 0; break; }
    }
    const mx = this.maxX(), mn = this.minX();
    if (this.x > mx) { this.x = mx; this.vx = 0; }
    if (this.x < mn) { this.x = mn; this.vx = 0; }
  },
  moveY(dy) {
    const prevY = this.y;
    this.y += dy;
    const tx0 = Math.floor((this.x - this.w / 2 + 1) / TILE), tx1 = Math.floor((this.x + this.w / 2 - 1) / TILE);
    if (dy > 0) {
      const ty = Math.floor(this.y / TILE);
      for (let tx = tx0; tx <= tx1; tx++) if (World.isSolid(tx, ty)) { this.y = ty * TILE; this.vy = 0; this.grounded = true; this.drop = false; return; }
      if (!this.drop && prevY <= 0.01 && this.y > 0) {
        for (let tx = tx0; tx <= tx1; tx++) if (World.holeAt(tx) >= 0 || Net.remoteHole(tx)) { this.y = 0; this.vy = 0; this.grounded = true; return; }
      }
    } else if (dy < 0) {
      const ty = Math.floor((this.y - this.h) / TILE);
      for (let tx = tx0; tx <= tx1; tx++) if (World.isSolid(tx, ty)) { this.y = (ty + 1) * TILE + this.h; this.vy = 0; return; }
    }
  },

  /* ---------- mining ---------- */
  getTarget(busy) {
    if (busy || this.carrying) return null;
    const owned = G.plotsOwned;
    if (this.inElev >= 0) {
      const p = this.inElev, car = Elevators.cars[p];
      if (car.target !== null || Math.abs(car.v) > 0.01 || car.y < 0) return null;
      const tx = World.shaft(p) - 1, ty = Math.round(car.y);
      if (!World.isMinable(tx, ty, owned)) return null;
      const m = Input.mouse;
      const mouseOn = m.down && m.over && Math.floor(m.wx / TILE) === tx && Math.floor(m.wy / TILE) === ty;
      return Input.held('left') || mouseOn ? { tx, ty } : null;
    }
    const pcx = this.cellX(), pcy = this.cellY();
    const m = Input.mouse;
    // click (or tap) a townsperson: you lock on, walk over and whack them
    const L = this.npcLock;
    if (L && L.p && Net.canHit(L.p)) {
      if (Math.abs(L.p.x - this.x) < npcAttack().reach && Math.abs(L.p.y - this.y) < TILE * 1.2) return { friend: L.p, tx: Math.floor(L.p.x / TILE), ty: -1 };
      return null;
    }
    if (L && L.n && NPCs.up(L.n) && this.onSurface()) {
      if (Math.abs(L.n.x - this.x) < npcAttack().reach) return { npc: L.n, tx: Math.floor(L.n.x / TILE), ty: -1 };
      return null;
    }
    if (m.down && m.over) {
      const mx = Math.floor(m.wx / TILE), my = Math.floor(m.wy / TILE);
      const dx = mx - pcx, dy = my - pcy;
      if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && (dx || dy) && World.isMinable(mx, my, owned)) {
        if (!(dx && dy) || !World.isSolid(pcx + dx, pcy) || !World.isSolid(pcx, pcy + dy)) return { tx: mx, ty: my };
      }
    }
    if (!this.grounded) return null;
    if (Input.held('right')) { const tx = Math.floor((this.x + this.w / 2 + 3) / TILE); if (World.isMinable(tx, pcy, owned)) return { tx, ty: pcy }; }
    if (Input.held('left')) { const tx = Math.floor((this.x - this.w / 2 - 3) / TILE); if (World.isMinable(tx, pcy, owned)) return { tx, ty: pcy }; }
    if (Input.held('down') && World.isMinable(pcx, pcy + 1, owned)) return { tx: pcx, ty: pcy + 1 };
    if (Input.held('up') && World.isMinable(pcx, pcy - 1, owned)) return { tx: pcx, ty: pcy - 1 };
    return null;
  },
  /* who you are punching: set when you click near someone, kept while the button is held,
     and kept after a quick click until that one punch has landed */
  updateLock() {
    const m = Input.mouse, edge = m.down && !this._md;
    this._md = m.down;
    if (edge && m.over && this.inElev < 0 && !this.carrying) {
      const f = Net.playerAt(m.wx, m.wy); // friends first: they are the better target
      const n = f ? null : this.onSurface() ? NPCs.at(m.wx, m.wy) : null;
      if (f) this.npcLock = { p: f, pending: true, fresh: true };
      else if (n) this.npcLock = { n, pending: true, fresh: true };
    }
    const L = this.npcLock;
    if (!L) return 0;
    const tx = L.p ? L.p.x : L.n.x, ok = L.p ? Net.canHit(L.p) && Math.abs(L.p.y - this.y) < TILE * 1.2 : NPCs.up(L.n) && this.onSurface();
    if (!ok || this.inElev >= 0 || this.carrying || (!m.down && !L.pending) || Math.abs(tx - this.x) > 12 * TILE) { this.npcLock = null; return 0; }
    const d = tx - this.x;
    return Math.abs(d) > npcAttack().reach * 0.8 ? Math.sign(d) : 0;
  },
  /* a friend punched you (their hit arrives over the network) */
  takeHit(r, dmg, dir) {
    if (this.ko || this.iv > 0 || this.inElev >= 0 || this.carrying || !G.started) return;
    this.hp -= dmg; this.hurtAt = G.clock;
    const ko = this.hp <= 0;
    Sfx.scream(false, ko); Sfx.punch(ko);
    R.addShake(ko ? 0.35 : 0.22); R.addFlash('#ff3b3b', ko ? 0.35 : 0.2); G.hitStop = ko ? 0.13 : 0.07;
    FX.ring(this.x - dir * 12, this.y - 44, '#ffffff', ko ? 70 : 46, 0.22, 5);
    FX.text(this.x, this.y - 64, pick(['POW!', 'BAM!', 'WHAM!', 'BONK!']), '#ffd23f', 26, 0.9, { outline: '#3a2600', vy: -60 });
    this.npcLock = null; this.mine.active = false; this.mine.tgt = null;
    if (ko) {
      this.ko = 0.001; this.koLanded = false; this.vx = dir * 720; this.vy = -820; this.grounded = false; this.koDir = dir;
      this.bubble = { text: pick(PVP_KO), t: 1.9 };
      FX.text(this.x, this.y - 96, 'K.O.!', '#ff5d5d', 36, 1.4, { outline: '#3a0000', vy: -40 });
      UI.toast(`${r.name} knocked you out! You'll be back in a sec.`, 'warn');
      Sfx.whistle();
    } else {
      this.vx = dir * 520; this.vy = Math.min(this.vy, -280); this.grounded = false;
      this.bubble = { text: pick(PVP_OUCH), t: 1.5 };
    }
  },
  /* knocked out: fly, bounce, lie there seeing stars, then pop back up in town */
  updateKO(dt) {
    this.ko += dt;
    if (this.grounded) this.vx = approach(this.vx, 0, 1100 * dt);
    this.vy = Math.min(this.vy + 2600 * dt, 1500);
    const steps = Math.max(1, Math.ceil((Math.max(Math.abs(this.vx), Math.abs(this.vy)) * dt) / 16)), sdt = dt / steps, preVy = this.vy;
    this.grounded = false;
    for (let i = 0; i < steps; i++) { this.moveX(this.vx * sdt); this.moveY(this.vy * sdt); }
    if (this.grounded && this.ko > 0.1 && !this.koLanded) {
      if (preVy > 420) { this.vy = -preVy * 0.4; this.grounded = false; Sfx.boing(); FX.dust(this.x, this.y, '#c8b89a', 6, 1); }
      else { this.koLanded = true; FX.dust(this.x, this.y, '#c8b89a', 8, 1.1); R.addShake(0.1); }
    }
    this.moving = 0;
    if (this.ko > 2.8) this.respawn();
  },
  respawn() {
    FX.dust(this.x, this.y - 20, '#d8d0c0', 12, 1.1);
    this.ko = 0; this.koLanded = false; this.hp = PLAYER_HP; this.iv = 1.8; this.bubble = null;
    this.x = -3 * TILE; this.y = 0; this.vx = 0; this.vy = 0; this.grounded = true;
    FX.dust(this.x, this.y - 20, '#ffffff', 14, 1.2); FX.ring(this.x, this.y - 30, '#ffe45c', 60, 0.4, 4);
    Sfx.pop();
    this.bubble = { text: pick(['חזרתי אחי!', 'נודר נדר, אני אחזיר לך!', 'מי זה היה?!']), t: 1.9 };
  },
  /* the gangster has something to say about it */
  arsSay(ko) {
    if (!ko && this.bubble && this.bubble.t > 1.15) return; // let the last one be read
    const roll = Math.random();
    if (roll < 0.22) { // every now and then
      this.bubble = { text: 'שתוקק ימלשיןןןן!', t: 2.1 };
      Sfx.say('שתוק, יא מלשין!', true);
      return;
    }
    const text = ko ? pick(ARS_KO) : roll < 0.6 ? 'נודר נדר!' : pick(ARS_HIT);
    this.bubble = { text, t: 1.9 };
    Sfx.say(text);
  },
  updateMining(dt, busy) {
    const M = this.mine, T = TOOLS[G.equipped];
    M.cool = Math.max(0, M.cool - dt);
    const tgt = M.cool > 0 ? null : this.getTarget(busy);
    if (tgt) {
      const dx = tgt.tx - this.cellX(), dy = tgt.ty - this.cellY();
      if (dx) this.facing = dx > 0 ? 1 : -1;
      if (tgt.npc || tgt.friend) this.facing = Math.sign((tgt.npc || tgt.friend).x - this.x) || this.facing;
      M.aim = Math.atan2(dy, Math.abs(dx) || 0.0001);
      if (dx === 0 && dy > 0) this.x = approach(this.x, (tgt.tx + 0.5) * TILE, 160 * dt);
      M.tgt = tgt; M.active = true;
      const atk = tgt.npc || tgt.friend ? npcAttack() : null;
      const ip = atk && atk.W ? 0.55 : IMPACT[T.kind];
      // a fresh click lands fast: skip most of the wind-up
      if (atk && this.npcLock && this.npcLock.fresh) { this.npcLock.fresh = false; if (M.phase < ip - 0.1) M.phase = ip - 0.1; }
      const prev = M.phase;
      M.phase += dt * (atk ? atk.rate : T.rate);
      if (prev < ip && M.phase >= ip) this.hit(tgt);
      if (M.phase >= 1) { M.phase -= 1; M.alt = !M.alt; }
    } else {
      M.active = false; M.tgt = null;
      if (M.phase > 0) { M.phase += dt * T.rate * 1.6; if (M.phase >= 1) M.phase = 0; }
      this.strain = approach(this.strain, 0, dt * 1.6);
    }
    const cont = T.kind === 'hammer' || T.kind === 'drill' || T.kind === 'laser' || T.kind === 'mech';
    Sfx.setTool(cont && M.active ? 1 : 0, T.kind);
    if (this.strain > 0.3) {
      this.sweatT -= dt;
      if (this.sweatT <= 0) { this.sweatT = rand(0.25, 0.6) / this.strain; FX.sweat(this.x + this.facing * 5, this.y - 54, this.facing); }
    }
  },
  /* every block one hit reaches: the target first, then the rest of the tool's shape (always inside the hole) */
  areaCells(tgt, ti = G.equipped) {
    const T = TOOLS[ti], p = World.holeAt(tgt.tx);
    if (p < 0 || (!T.area && T.kind !== 'mech')) return [tgt];
    const h0 = World.hole0(p), out = [tgt];
    const add = (tx, ty) => {
      if (tx < h0 || tx >= h0 + HOLE_W || out.some((q) => q.tx === tx && q.ty === ty)) return;
      if (World.isMinable(tx, ty, G.plotsOwned)) out.push({ tx, ty });
    };
    if (T.kind === 'mech') {
      const c0 = clamp(tgt.tx - (T.mw >> 1), h0, h0 + HOLE_W - T.mw), dir = tgt.ty < this.cellY() ? -1 : 1;
      for (let k = 0; k < T.md; k++) for (let c = c0; c < c0 + T.mw; c++) add(c, tgt.ty + k * dir);
    } else if (T.area === 'row') {
      for (let d = 1; d <= T.aw >> 1; d++) { add(tgt.tx - d, tgt.ty); add(tgt.tx + d, tgt.ty); }
    } else if (T.area === 'cross') {
      add(tgt.tx - 1, tgt.ty); add(tgt.tx + 1, tgt.ty); add(tgt.tx, tgt.ty + 1); add(tgt.tx, tgt.ty - 1);
    }
    return out;
  },
  hit(tgt) {
    if (tgt.friend) {
      const ko = Net.punch(tgt.friend, npcAttack());
      if (this.npcLock) this.npcLock.pending = false;
      this.arsSay(ko);
      this.mine.cool = 0.12; return;
    }
    if (tgt.npc) {
      const atk = npcAttack(), n0 = tgt.npc;
      NPCs.hit(n0, atk);
      if (this.npcLock) this.npcLock.pending = false;
      this.arsSay(!!n0.ko);
      // the Thunder Hammer knocks out everyone around the one you hit
      if (atk.W && atk.W.area) for (const n of NPCs.list) if (n !== tgt.npc && NPCs.up(n) && Math.abs(n.x - tgt.npc.x) < atk.W.area * TILE) NPCs.hit(n, atk, true);
      this.mine.cool = 0.12; return;
    }
    const cells = this.areaCells(tgt), many = cells.length > 1, dmg = toolDamage(G.equipped, G.up.strength);
    let sum = 0, broke = 0, fall = false, sx = 0, sy = 0;
    cells.forEach((cell, i) => {
      const p = World.holeAt(cell.tx);
      if (p < 0) return;
      const c = cell.tx - World.hole0(p), r = cell.ty;
      if (World.isDug(p, c, r)) return;
      const hp = World.blockHP(p, c, r), key = p * 1e8 + r * 8 + c;
      let e = this.dmg.get(key);
      if (!e) { e = { d: 0, t: 0 }; this.dmg.set(key, e); }
      e.d += dmg; e.t = G.clock;
      const m = MATERIALS[World.matAt(p, c, r)];
      if (i === 0) {
        const need = hp / dmg;
        this.strain = approach(this.strain, clamp((need - 2.5) / 10, 0, 1), 0.35);
        Game.onHit(p, c, r, m, need);
      } else if (Math.random() < 0.25) FX.dust((cell.tx + 0.5) * TILE, (r + 0.5) * TILE, MATERIALS[World.fillerAt(p, c, r)].c3, 1, 0.5);
      if (e.d >= hp) {
        this.dmg.delete(key);
        const res = Game.breakBlock(p, c, r, 'player', null, many ? broke : -1);
        broke++; sum += res.value; sx += (cell.tx + 0.5) * TILE; sy += (r + 0.5) * TILE;
        // dug out the block right under your feet at the surface: fall through the walkway
        if (r === 0 && cell.tx === this.cellX() && this.onCatwalk()) fall = true;
      }
    });
    if (broke) this.mine.cool = 0.07;
    if (many && broke > 1) {
      FX.text(sx / broke, sy / broke - 20, `+${money(sum * sellMult())}`, '#3dff7a', 22 + Math.min(14, broke * 1.2), 1.4);
      FX.text(sx / broke, sy / broke + 8, `${broke} blocks!`, '#ffffff', 13, 1.2);
      R.addShake(0.08 + Math.min(0.25, broke * 0.02));
      if (Math.random() < 0.6) Sfx.hammer();
    }
    if (fall) { this.drop = true; this.grounded = false; this.vy = 80; }
  },
  /* where the driven machine is drawn: inside a hole it squeezes to fit between the walls */
  mechX(px = this.x, py = this.y, ti = G.equipped) {
    const T = TOOLS[ti];
    if (T.kind !== 'mech' || py <= 2) return px;
    const p = World.holeAt(Math.floor(px / TILE));
    if (p < 0) return px;
    const L = World.hole0(p) * TILE, half = (T.mw * TILE) / 2;
    return clamp(px, L + half, L + HOLE_W * TILE - half);
  },

  updateElevator(dt, busy) {
    const p = this.inElev, car = Elevators.cars[p];
    this.x = (World.shaft(p) + 0.5) * TILE; this.y = (car.y + 1) * TILE;
    this.vx = 0; this.vy = 0; this.grounded = true;
    this.moving = damp(this.moving, 0, 10, dt);
    if (!busy) {
      if (Input.held('up')) Elevators.manual(p, -1);
      else if (Input.held('down')) Elevators.manual(p, 1);
      if (Input.pressed('surface')) Elevators.goTo(p, -1);
      if (Input.pressed('deepest')) Elevators.goTo(p, World.plots[p].maxDug);
    }
    this.updateMining(dt, busy);
  },

  /* pose used by the renderer */
  /* the weapon in your hand while you are whacking someone (null: you use your tool) */
  heldWeapon() {
    const W = WEAPONS[G.weapon], tg = this.mine.tgt;
    if (!W || this.carrying) return null;
    if (tg && (tg.npc || tg.friend)) return W;
    if (TOOLS[G.equipped].kind === 'mech') return null; // the mech suit stays on unless you are whacking someone
    return this.mine.active && tg ? null : W; // out of the way while you dig, back in your hand after
  },
  pose() {
    const M = this.mine, T = TOOLS[G.equipped], Wp = this.heldWeapon(), k = Wp ? (Wp.swing === 'stab' ? 'shovel' : 'pick') : T.kind, ph = M.phase, aim = M.aim;
    const s = { armAng: 1.15, armExt: 1, toolRot: -1.35, backAng: undefined, backExt: 1, active: M.active };
    if (this.carrying) return s;
    if (!M.active && ph === 0) {
      if (k === 'hands') { s.armAng = 1.25; s.toolRot = 0; }
      else if (k === 'shovel' || k === 'pick') { s.armAng = 1.05; s.toolRot = -1.6; }
      else { s.armAng = 0.55; s.toolRot = -0.45; }
      if (this.moving > 0.2) s.armAng += Math.sin(this.walk) * 0.25;
      return s;
    }
    if (k === 'pick') {
      let a;
      if (ph < 0.55) a = aim - 2.3 * Ease.outCubic(ph / 0.55);
      else if (ph < 0.72) a = aim - 2.3 + 2.45 * Ease.inQuad((ph - 0.55) / 0.17);
      else a = aim + 0.15 - 0.15 * ((ph - 0.72) / 0.28);
      s.armAng = a; s.toolRot = -0.15; s.armExt = 1.05;
      s.backAng = a + 0.25; s.backExt = 0.9;
    } else if (k === 'shovel') {
      let ext;
      if (ph < 0.45) ext = 1 - 0.35 * Ease.outCubic(ph / 0.45);
      else if (ph < 0.66) ext = 0.65 + 0.75 * Ease.inQuad((ph - 0.45) / 0.21);
      else ext = 1.4 - 0.4 * ((ph - 0.66) / 0.34);
      s.armAng = aim - (ph < 0.45 ? 0.35 * (ph / 0.45) : 0.35 * (1 - Math.min(1, (ph - 0.45) / 0.21)));
      s.armExt = ext; s.toolRot = -0.1; s.backAng = aim + 0.2; s.backExt = ext * 0.85;
    } else if (k === 'hands') {
      const punch = ph < 0.45 ? 0.6 - 0.15 * (ph / 0.45) : ph < 0.6 ? 0.45 + 1.0 * Ease.outCubic((ph - 0.45) / 0.15) : 1.45 - 0.85 * ((ph - 0.6) / 0.4);
      if (M.alt) { s.armAng = aim + 0.15; s.armExt = 0.8; s.backAng = aim; s.backExt = punch; }
      else { s.armAng = aim; s.armExt = punch; s.backAng = aim + 0.3; s.backExt = 0.7; }
      s.toolRot = 0;
    } else {
      const j = (Math.random() - 0.5) * 0.06;
      s.armAng = aim + j; s.armExt = 1.12 + (Math.random() - 0.5) * 0.06; s.toolRot = 0;
      s.backAng = aim + 0.12; s.backExt = 1.0;
    }
    return s;
  },
};

/* ============================== ELEVATORS ============================== */
const Elevators = {
  cars: [],
  init() { this.cars = PLOTS.map(() => ({ y: -1, v: 0, target: null, tripV: 0, manual: 0, door: 1, wheel: 0 })); },
  maxRow(p) { return Math.max(-1, World.plots[p].maxDug); },
  speed() { return 7 * (1 + 0.25 * G.up.elevator); },
  idle(c) { return c.target === null && Math.abs(c.v) < 0.01; },
  goTo(p, row) {
    const c = this.cars[p];
    row = clamp(Math.round(row), -1, this.maxRow(p));
    if (row === c.y && this.idle(c)) return;
    c.target = row; c.tripV = Math.max(this.speed(), Math.abs(row - c.y) / 2.2);
    Sfx.clank();
  },
  manual(p, dir) { this.cars[p].manual = dir; },
  update(dt) {
    this.cars.forEach((c, p) => {
      const max = this.maxRow(p);
      if (c.manual) {
        c.target = null;
        c.v = approach(c.v, c.manual * this.speed(), 30 * dt);
        c.y += c.v * dt;
        if (c.y <= -1) { c.y = -1; c.v = 0; }
        if (c.y >= max) { c.y = max; c.v = 0; }
      } else if (c.target !== null) {
        const d = c.target - c.y, dir = Math.sign(d);
        const acc = Math.max(28, c.tripV * 2.4);
        const vDes = dir * Math.min(c.tripV, Math.sqrt(2 * acc * Math.abs(d)) + 0.6);
        c.v = approach(c.v, vDes, acc * dt);
        const ny = c.y + c.v * dt;
        if (dir === 0 || (dir > 0 && ny >= c.target) || (dir < 0 && ny <= c.target)) {
          c.y = c.target; c.v = 0; c.target = null;
          Sfx.ding();
        } else c.y = ny;
      } else if (Math.abs(c.v) > 0.01) {
        c.target = clamp(c.v > 0 ? Math.ceil(c.y - 0.001) : Math.floor(c.y + 0.001), -1, max);
        c.tripV = this.speed();
        if (c.target === c.y) { c.v = 0; c.target = null; }
      }
      c.manual = 0;
      c.door = approach(c.door, this.idle(c) ? 1 : 0, dt * 4);
      c.wheel += c.v * dt * 2.2;
    });
  },
};

/* ============================== AUTO-MINERS ============================== */
const Machines = {
  nextId: 1,
  create(mk) {
    return { id: this.nextId++, mk, state: 'storage', plot: -1, x: 0, y: 0, vy: 0, tc: -1, tr: -1, drillT: 0, need: 1, dir: 1,
      spin: 0, ext: 0, track: 0, lights: 0, t: 0, phaseT: 0, mined: 0, earned: 0, rate: 0, rateAcc: 0, rateT: 0, fxT: 0, smokeT: 0 };
  },
  inPlot(p) { return G.machines.find((m) => m.plot === p && (m.state === 'working' || m.state === 'lowering' || m.state === 'starting')); },
  countIn(p) { return G.machines.filter((m) => m.plot === p && (m.state === 'working' || m.state === 'lowering' || m.state === 'starting')).length; },
  stored() { return G.machines.filter((m) => m.state === 'storage'); },
  holeCenter(p) { return (World.hole0(p) + HOLE_W / 2) * TILE; },

  install(m, p) {
    m.plot = p; m.state = 'lowering'; m.phaseT = 0; m.vy = 0;
    m.x0 = Player.x; m.y0 = Player.y - 66; m.x = m.x0; m.y = m.y0;
    m.lights = 0; m.tc = -1;
    Player.carrying = null;
    Sfx.whoosh(); Sfx.clank();
  },
  retrieve(m) {
    m.state = 'raising'; m.vy = 0; m.ext = 0; m.tc = -1;
    Player.carrying = m;
    Sfx.clank();
    UI.toast(`Winching up ${MACHINE_MODELS[m.mk].name}…`, 'info');
  },
  pickCol(m, row) {
    // columns another Auto-Miner in this plot is already drilling are off-limits
    const taken = new Set(G.machines.filter((o) => o !== m && o.plot === m.plot && o.state === 'working' && o.tr === row && o.tc >= 0).map((o) => o.tc));
    const free = (c) => !World.isDug(m.plot, c, row) && !taken.has(c);
    const cur = clamp(Math.round(m.x / TILE - World.hole0(m.plot) - 0.5), 0, HOLE_W - 1);
    for (let pass = 0; pass < 2; pass++) {
      for (let c = cur; c >= 0 && c < HOLE_W; c += m.dir) if (free(c)) return c;
      m.dir = -m.dir;
    }
    return -1;
  },
  update(dt) {
    let sound = 0;
    for (const m of G.machines) {
      m.t += dt;
      if (m.state === 'carried' || m.state === 'storage' || m.state === 'away') continue;
      const vis = R.isVisible(m.x, m.y - 40, 160);
      if (m.state === 'lowering') {
        m.phaseT += dt;
        const hx = this.holeCenter(m.plot), dest = World.plots[m.plot].clearedTo * TILE;
        if (m.phaseT < 0.6) {
          const k = Ease.inOutCubic(m.phaseT / 0.6);
          m.x = lerp(m.x0, hx, k); m.y = lerp(m.y0, -40, k);
        } else {
          m.x = hx;
          m.vy = Math.min(m.vy + 1500 * dt, Math.max(500, (dest - m.y) * 3));
          m.y += m.vy * dt;
          if (vis && Math.random() < 0.3) FX.dust(m.x + rand(-40, 40), m.y - rand(0, 60), '#9c8a74', 1, 0.6);
          if (m.y >= dest) {
            m.y = dest; m.vy = 0; m.state = 'starting'; m.phaseT = 0;
            Sfx.thump(); Sfx.machineStart();
            R.addShake(0.35);
            FX.dust(m.x, m.y, '#a89478', 14, 1.4); FX.ring(m.x, m.y - 10, '#ffd76a', 110, 0.5, 5);
          }
        }
      } else if (m.state === 'starting') {
        m.phaseT += dt;
        m.lights = clamp(m.phaseT / 1.8, 0, 1) * (Math.sin(m.t * 30) > -0.3 || m.phaseT > 1.6 ? 1 : 0.2);
        m.spin += dt * 30 * m.phaseT; m.ext = approach(m.ext, 0.3, dt);
        m.smokeT -= dt;
        if (m.smokeT <= 0) { m.smokeT = 0.15; FX.smoke(m.x + 37, m.y - 82, 1, '#d6d9de', 1.2); }
        if (m.phaseT > 2.3) {
          m.state = 'working'; m.lights = 1;
          FX.ring(m.x, m.y - 40, MACHINE_MODELS[m.mk].glow, 140, 0.6, 6);
          FX.glints(m.x, m.y - 40, MACHINE_MODELS[m.mk].glow, 14, 50);
          FX.text(m.x, m.y - 110, 'ONLINE!', '#ffd76a', 30, 1.6, { outline: '#3a2600' });
          UI.toast(`${MACHINE_MODELS[m.mk].name} is digging in Plot ${m.plot + 1}!`, 'good');
          Save.save();
        }
      } else if (m.state === 'raising') {
        m.vy = Math.min(m.vy + 1500 * dt, Math.max(500, Math.abs(m.y + 40) * 3));
        m.y -= m.vy * dt; m.lights = approach(m.lights, 0, dt * 2);
        if (m.y <= -40) {
          m.y = -40; m.state = 'carried'; m.plot = -1;
          Sfx.clank(); FX.dust(m.x, m.y, '#a89478', 6, 1);
          UI.toast('Auto-Miner picked up. Carry it to any plot and press E to install.', 'info');
          Save.save();
        }
      } else if (m.state === 'working') {
        this.work(m, dt, vis);
        if (vis || Math.abs(m.x - Player.x) < 12 * TILE) {
          const d = Math.hypot(m.x - Player.x, m.y - Player.y);
          sound = Math.max(sound, clamp(1 - d / (11 * TILE), 0, 1) * (m.ext > 0.6 ? 1 : 0.45));
        }
      }
      // rate tracking
      m.rateT += dt;
      if (m.rateT >= 5) { m.rate = lerp(m.rate, m.rateAcc / m.rateT, m.rate ? 0.5 : 1); m.rateAcc = 0; m.rateT = 0; }
    }
    Sfx.setMachine(sound);
  },
  work(m, dt, vis) {
    const pl = World.plots[m.plot], row = pl.clearedTo, destY = row * TILE;
    m.lights = 1;
    if (m.y < destY - 0.5) {
      m.vy = Math.min(m.vy + 1400 * dt, Math.max(260, (destY - m.y) * 4));
      m.y = Math.min(destY, m.y + m.vy * dt);
      m.ext = approach(m.ext, 0, dt * 3); m.spin += dt * 8;
      if (m.y >= destY) { m.vy = 0; if (vis) { Sfx.clank(); FX.dust(m.x, m.y, '#a89478', 4, 0.8); } }
      return;
    }
    m.vy = 0;
    if (m.tc < 0 || m.tr !== row || World.isDug(m.plot, m.tc, row)) {
      m.tc = this.pickCol(m, row); m.tr = row; m.drillT = 0;
      if (m.tc < 0) { m.ext = approach(m.ext, 0, dt * 4); return; } // every free column is busy: wait for the next row
      m.need = Math.max(0.12, World.blockHP(m.plot, m.tc, row) / machineDps(m.mk, G.up.overdrive));
    }
    const tx = (World.hole0(m.plot) + m.tc + 0.5) * TILE;
    if (Math.abs(m.x - tx) > 1) {
      const dir = Math.sign(tx - m.x);
      m.x = approach(m.x, tx, 320 * dt); m.track += dt * 10 * dir;
      m.ext = approach(m.ext, 0.1, dt * 5); m.spin += dt * 10;
      return;
    }
    m.ext = approach(m.ext, 1, dt * 7); m.spin += dt * 46; m.drillT += dt;
    m.smokeT -= dt;
    if (vis && m.smokeT <= 0) { m.smokeT = 0.35; FX.smoke(m.x + 37, m.y - 82, 1, '#9aa0a8', 0.9); }
    if (vis) {
      m.fxT -= dt;
      if (m.fxT <= 0) {
        m.fxT = 0.07;
        const mat = MATERIALS[World.matAt(m.plot, m.tc, row)];
        FX.chunks(m.x + rand(-8, 8), destY + 8, mat, 1, 0.5, rand(-1, 1), -1);
        if (mat.style !== 'dirt') FX.sparks(m.x, destY + 4, '#ffd27a', 1, 0.6);
      }
    }
    if (m.drillT >= m.need) {
      const res = Game.breakBlock(m.plot, m.tc, row, 'machine', m);
      m.mined++; m.earned += res.value; m.rateAcc += res.value;
      m.tc = -1;
    }
  },
  /* offline progress: dig for `seconds` without animation */
  simulate(m, seconds) {
    let t = 0, blocks = 0, value = 0, guard = 0;
    const dps = machineDps(m.mk, G.up.overdrive), pl = World.plots[m.plot];
    while (t < seconds && guard++ < 250000) {
      const r = pl.clearedTo;
      let c = -1;
      for (let i = 0; i < HOLE_W; i++) if (!World.isDug(m.plot, i, r)) { c = i; break; }
      if (c < 0) break;
      t += Math.max(0.12, World.blockHP(m.plot, c, r) / dps) + 0.22;
      if (t > seconds) break;
      const res = Game.collect(m.plot, c, r, 'machine');
      blocks++; value += res.value;
    }
    m.y = pl.clearedTo * TILE; m.mined += blocks; m.earned += value;
    return { blocks, value };
  },
};

/* ============================== NPCs ============================== */
/* ---------- whacking townspeople (cartoon style: they get knocked out and come back later) ---------- */
/* how a townsperson gets hit: with your equipped weapon, or with your tool when no weapon is out.
   A woman can take 6, a man 9. Tools: a shovel does 3 (2 and 3 hits), bare hands 2.25 (3 and 4),
   pickaxes and up 6 (1 and 2), a drivable machine 9 (1 and 1). */
const NPC_HP = { f: 6, m: 9 };
const NPC_REACH_TILES = 3.6; // how far away you can whack someone (weapons add their own reach)
function npcAttack(ti = G.equipped, wi = G.weapon) {
  const W = WEAPONS[wi];
  if (W) return { W, dmg: W.dmg, rate: W.rate, reach: (NPC_REACH_TILES + W.reach) * TILE };
  const k = TOOLS[ti].kind, dmg = k === 'hands' ? 2.25 : k === 'shovel' ? 3 : k === 'mech' ? 9 : 6;
  return { W: null, dmg, rate: TOOLS[ti].rate, reach: NPC_REACH_TILES * TILE };
}
function npcHitsNeeded(n, ti = G.equipped, wi = G.weapon) {
  return Math.max(1, Math.ceil(NPC_HP[n.d.g === 'f' ? 'f' : 'm'] / npcAttack(ti, wi).dmg - 1e-9));
}
const NPC_OUCH = ['OW!', 'AAAH!', 'Hey! Stop!', 'Not the face!', 'I have a family!', 'MY HAT!', 'I\'m telling my mom!', 'Why me?!', 'Mamaaa!', 'I just bought this shirt!', 'Call the police!', 'Ow ow ow ow!', 'Rude!', 'I didn\'t even do anything!'];
const ARS_HIT = ['וואלה אחי!', 'יא אח שלי!', 'כפרה עליך!', 'מה אתה עושה אחי?!', 'תביא כבוד!', 'אחי, נשבע לך!', 'יאללה יאללה!', 'אין עליי אחי!', 'מה הלחץ?!', 'שמע אחי...', 'אתה יודע מי אני?!', 'סבבה אחי'];
const PVP_OUCH = ['אחי מה אתה עושה?!', 'אאוץ׳ אחי!', 'מה הקטע?!', 'תפסיק אחי!', 'אתה מת אחי!'];
const PVP_KO = ['אמא!!!', 'אחי למה?!', 'נודר נדר, אני חוזר!', 'רואה כוכבים אחי...'];
const ARS_KO = ['יאללה ביי!', 'לך הביתה אחי!', 'נודר נדר, עוד אחד!', 'אמרתי לך אחי!', 'מי המלך?!', 'לילה טוב כפרה!'];

const NPCs = {
  list: [], dog: null,
  npcStart(d) { return (d.x !== undefined ? d.x : (d.range[0] + d.range[1]) / 2) * TILE; },
  init() {
    this.list = NPC_DEFS.map((d) => ({
      d, x: this.npcStart(d), y: 0, facing: d.fixed ? 1 : pick([-1, 1]),
      walk: 0, moving: 0, target: null, timer: rand(1, 4), bubble: null, act: rand(0, 1), t: rand(0, 10),
      hits: 0, hitT: 0, hurtT: 0, ko: 0, gone: false, flee: 0,
      pal: { skin: d.skin, shirt: d.shirt, pants: d.pants, boots: '#2b211a', glove: d.skin, hat: d.hat || 'none', hatColor: d.hatColor, belt: '#3a2a1a', apron: d.apron, beard: d.beard, hair: d.hair, glasses: d.glasses, hairLong: d.hairLong, pony: d.pony, dress: d.dress, lashes: d.g === 'f' },
      kb: 0, air: false, vx: 0, vy: 0, spin: 0, spinV: 0,
    }));
    this.dog = { x: -5 * TILE, y: 0, facing: 1, walk: 0, moving: 0, target: null, timer: 2, t: 0 };
  },
  byId(id) { return this.list.find((n) => n.d.id === id); },
  up(n) { return n && !n.ko && !n.gone; },
  say(id, text, t = 3.5) { const n = this.byId(id); if (this.up(n)) { n.bubble = { text, t }; n.facing = Math.sign(Player.x - n.x) || 1; } },
  /* the townsperson under a point in the world (Mabel stands behind her counter) */
  at(wx, wy) {
    let best = null, bd = 1e9;
    for (const n of this.list) {
      if (!this.up(n)) continue;
      const top = n.d.id === 'merchant' ? -128 : -116, bot = n.d.id === 'merchant' ? -24 : 24;
      const d = Math.abs(wx - n.x);
      if (d < 42 && wy > n.y + top && wy < n.y + bot && d < bd) { bd = d; best = n; }
    }
    return best;
  },
  hit(n, atk = npcAttack(), quiet = false) {
    if (!this.up(n)) return;
    const need = npcHitsNeeded(n), W = atk.W;
    n.hits++;
    if (W && W.area && quiet) n.hits = need; // struck by lightning
    n.hitT = 0; n.hurtT = 0.35;
    n.facing = Math.sign(Player.x - n.x) || 1;
    const hx = n.x, hy = n.y - (n.d.id === 'merchant' ? 84 : 44);
    const ko = n.hits >= need;
    const away = Math.sign(n.x - Player.x) || 1;
    if (quiet) { // caught in the blast: the main hit already made the noise and the words
      FX.sparks(hx, hy, '#bcd8ff', 8, 0.6);
      if (ko) { n.ko = 0.001; n.bubble = null; n.target = null; n.moving = 0; this.launch(n, away, 1.1); }
      return;
    }
    Sfx.scream(n.d.g === 'f', ko);
    Sfx.punch(ko);
    if (W) Sfx.weaponHit(W.snd);
    R.addShake(Math.max(W && W.shake ? W.shake : 0, ko ? 0.32 : 0.2));
    G.hitStop = ko ? 0.13 : 0.075; // a tiny freeze sells the hit
    const ix = n.x - away * 12;
    FX.ring(ix, hy, '#ffffff', ko ? 70 : 46, 0.22, ko ? 6 : 4);
    FX.sparks(ix, hy, '#fff3b0', ko ? 14 : 8, ko ? 1.3 : 0.9);
    const words = W ? { slash: ['SLASH!', 'SWISH!', 'SHING!'], bong: ['BONG!', 'CLANG!'], crack: ['CRACK!', 'SMASH!', 'WHAM!'], chop: ['CHOP!', 'THWACK!'], zap: ['VZZT!', 'ZAP!'], thunder: ['KA-BOOM!', 'CRACKLE!'] }[W.snd] : ['BONK!', 'WHACK!', 'POW!', 'THUD!'];
    FX.text(hx + rand(-10, 10), hy - 20, pick(words), W && W.glow ? W.blade : '#ffd23f', ko ? 30 : 24, 0.9, { outline: '#3a2600', vy: -60 });
    if (W && W.snd === 'thunder') { R.addFlash('#bcd8ff', 0.35); FX.sparks(hx, hy, '#bcd8ff', 16, 1); }
    else if (W && W.glow) FX.sparks(hx, hy, W.blade, 8, 0.6);
    if (ko) {
      n.ko = 0.001; n.bubble = null; n.target = null; n.moving = 0;
      FX.text(hx, hy - 50, 'K.O.!', '#ff5d5d', 36, 1.4, { outline: '#3a0000', vy: -40 });
      Touch.buzz([30, 30, 60]);
      this.launch(n, away, W ? 1.2 : 1);
      Sfx.whistle();
      return;
    }
    if (n.d.id !== 'merchant') n.kb = away * (n.d.fixed ? 120 : W ? 330 : 280); // knocked back a step
    n.bubble = { text: pick(NPC_OUCH), t: 1.6 };
    // walkers run away from you for a bit
    if (!n.d.fixed) { n.flee = 1.4; n.target = clamp(n.x - Math.sign(Player.x - n.x) * rand(2.5, 4) * TILE, n.d.range[0] * TILE, n.d.range[1] * TILE); }
    else if (n.d.id !== 'merchant') n.x += (Math.sign(n.x - Player.x) || 1) * 6;
    Touch.buzz(20);
  },
  /* knocked out: sent flying, spinning, and bouncing (Mabel stays behind her counter) */
  launch(n, away, power) {
    if (n.d.id === 'merchant') return;
    n.air = true; n.vx = away * rand(360, 480) * power; n.vy = -rand(560, 720) * power; n.spin = 0; n.spinV = away * rand(11, 16);
  },
  /* everyone knocked out gets back on their feet (when you head down into the mine) */
  respawnAll() {
    for (const n of this.list) {
      if (!n.ko && !n.gone && !n.hits) continue;
      n.ko = 0; n.gone = false; n.hits = 0; n.hurtT = 0; n.flee = 0; n.bubble = null; n.target = null;
      n.y = 0; n.air = false; n.kb = 0; n.spin = 0;
      n.x = this.npcStart(n.d); n.facing = n.d.fixed ? 1 : pick([-1, 1]);
    }
  },
  talk(n) {
    const own = n.d.lines && Math.random() < 0.4;
    n.bubble = { text: own ? pick(n.d.lines) : pick(NPC_TIPS), t: 4.5 };
    n.facing = Math.sign(Player.x - n.x) || 1;
    Sfx.uiClick();
  },
  nearestTalkable(maxD) {
    let best = null, bd = maxD;
    for (const n of this.list) {
      if (n.d.fixed || !this.up(n)) continue;
      const d = Math.abs(n.x - Player.x);
      if (d < bd && Math.abs(n.y - Player.y) < 20) { bd = d; best = n; }
    }
    return best;
  },
  update(dt) {
    // heading down into the mine: the town is back to normal when you come up
    const down = Player.y > TILE * 1.5 || (Player.inElev >= 0 && Elevators.cars[Player.inElev].y > 0.5);
    if (down && this.list.some((n) => n.ko || n.gone || n.hits)) this.respawnAll();
    for (const n of this.list) {
      n.t += dt;
      if (n.bubble) { n.bubble.t -= dt; if (n.bubble.t <= 0) n.bubble = null; }
      n.hurtT = Math.max(0, n.hurtT - dt);
      if (n.gone) continue;
      if (n.ko && n.air) {
        n.x += n.vx * dt; n.y += n.vy * dt; n.vy += 1700 * dt; n.spin += n.spinV * dt;
        const lo = (HUB_LEFT + 1) * TILE, hi = -1 * TILE;
        if (n.x < lo || n.x > hi) { n.x = clamp(n.x, lo, hi); n.vx = -n.vx * 0.5; n.spinV = -n.spinV; Sfx.thump(); }
        if (n.y >= 0 && n.vy > 0) {
          n.y = 0; FX.dust(n.x, -4, '#c8b89a', 6, 1);
          if (n.vy > 320) { n.vy = -n.vy * 0.4; n.vx *= 0.55; n.spinV *= 0.5; Sfx.boing(); R.addShake(0.08); }
          else { n.air = false; n.vy = 0; n.spin = 0; n.ko = 0.45; } // splat: flat on their back
        }
        continue;
      }
      if (n.ko) {
        n.ko += dt;
        // lies there seeing stars, then vanishes in a puff of dust
        if (n.ko > 2.2) { n.gone = true; FX.dust(n.x, n.y - 10, '#d8d0c0', 14, 1.2); Sfx.whoosh(); }
        continue;
      }
      if (n.kb) { n.x = clamp(n.x + n.kb * dt, (HUB_LEFT + 1) * TILE, -1 * TILE); n.kb = approach(n.kb, 0, 1500 * dt); }
      n.hitT += dt;
      if (n.hits && n.hitT > 10) n.hits = 0; // they shake it off after a while
      if (n.flee > 0) {
        n.flee -= dt;
        if (n.target !== null) {
          const d = n.target - n.x;
          if (Math.abs(d) < 4) n.target = null;
          else { n.facing = Math.sign(d); n.x += n.facing * 170 * dt; n.walk += (dt * 170) / 16; n.moving = 1; }
        }
        continue;
      }
      const dx = Player.x - n.x;
      const near = Math.abs(dx) < 3 * TILE && Math.abs(Player.y - n.y) < TILE;
      if (n.d.fixed) {
        if (near) n.facing = Math.sign(dx) || 1;
        if (n.d.id === 'smith') {
          n.act += dt;
          if (n.act > 0.95) {
            n.act = 0;
            const ax = (BUILDINGS.shop.x + BUILDINGS.shop.w + 1.5) * TILE;
            if (R.isVisible(ax, -30, 100)) { FX.sparks(ax, -34, '#ffb347', 6, 0.5); if (Math.abs(dx) < 9 * TILE) Sfx.hammer(); }
          }
        }
        continue;
      }
      if (n.target === null) {
        n.moving = damp(n.moving, 0, 8, dt);
        n.timer -= dt;
        if (near) n.facing = Math.sign(dx) || 1;
        if (n.timer <= 0 && !n.bubble) n.target = rand(n.d.range[0], n.d.range[1]) * TILE;
      } else {
        const d = n.target - n.x;
        if (Math.abs(d) < 4 || n.bubble) { n.target = null; n.timer = rand(2, 7); }
        else { n.facing = Math.sign(d); n.x += n.facing * 70 * dt; n.walk += (dt * 70) / 20; n.moving = damp(n.moving, 1, 8, dt); }
      }
    }
    const g = this.dog;
    g.t += dt;
    const pd = Player.x - g.x;
    const playerInHub = Player.x < -1 * TILE && Player.onSurface();
    if (playerInHub && Math.abs(pd) > 2.5 * TILE && Math.abs(pd) < 16 * TILE) g.target = Player.x - Math.sign(pd) * 1.5 * TILE;
    if (g.target === null) {
      g.moving = 0; g.timer -= dt;
      if (g.timer <= 0) { g.target = rand(-36, -3) * TILE; }
    } else {
      const d = g.target - g.x;
      if (Math.abs(d) < 6) { g.target = null; g.timer = rand(1.5, 5); g.moving = 0; }
      else { g.facing = Math.sign(d); const sp = Math.abs(d) > 4 * TILE ? 190 : 110; g.x += g.facing * sp * dt; g.walk += (dt * sp) / 14; g.moving = 1; }
    }
    g.x = clamp(g.x, (HUB_LEFT + 2) * TILE, -1.2 * TILE);
  },
};
