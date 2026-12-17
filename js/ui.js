'use strict';
/* ==========================================================================
   Deep Claim — HUD, panels, big money popups, discovery banners, minimap
   ========================================================================== */

const ICON = {
  bag: '<svg viewBox="0 0 24 24"><path d="M8 8V6a4 4 0 0 1 8 0v2"/><path d="M4.5 8h15l-1.2 12.5H5.7z"/><path d="M9 12h6"/></svg>',
  pick: '<svg viewBox="0 0 24 24"><path d="M4 20 13.5 10.5"/><path d="M8.5 5.2c4.2-2.6 9.6-1.6 12.5 2.3-3.4-1-6.8-.6-9.6 1.2"/><path d="M11.5 8.7l3.8 3.8"/></svg>',
  shop: '<svg viewBox="0 0 24 24"><path d="M3 4h2.2l2.3 11h10.3L20 8H6.3"/><circle cx="9" cy="19" r="1.6"/><circle cx="17" cy="19" r="1.6"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M12 20V6"/><path d="M5.5 12.5 12 6l6.5 6.5"/><path d="M5 3.5h14"/></svg>',
  map: '<svg viewBox="0 0 24 24"><path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/></svg>',
  sound: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.8L13 19V5L7.8 9.5z"/><path d="M16.2 9.2a4 4 0 0 1 0 5.6M18.8 6.6a7.6 7.6 0 0 1 0 10.8"/></svg>',
  muted: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.8L13 19V5L7.8 9.5z"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5"/></svg>',
  help: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .9-1 1.6"/><path d="M12 16.8h.01"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
  save: '<svg viewBox="0 0 24 24"><path d="M5 3.5h11l3.5 3.5v13.5H5z"/><path d="M8 3.5v5h7v-5"/><rect x="8" y="13" width="8" height="5.5" rx="1"/></svg>',
  users: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 19.5c.6-3.4 3-5.3 6-5.3s5.4 1.9 6 5.3"/><circle cx="16.8" cy="9" r="2.5"/><path d="M16.5 13.6c2.4.2 4 1.8 4.5 4.6"/></svg>',
  gift: '<svg viewBox="0 0 24 24"><rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8.5h14V12M12 8v12.5"/><path d="M12 8c-1.5-3.5-5.5-4-5.5-1.5S10 8 12 8zM12 8c1.5-3.5 5.5-4 5.5-1.5S14 8 12 8z"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M9 7.5h7M9 11h5"/></svg>',
  scroll: '<svg viewBox="0 0 24 24"><path d="M7 3.5h11a2 2 0 0 1 2 2V7h-4"/><path d="M16 7v11.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V17h10"/><path d="M7 3.5a2 2 0 0 0-2 2V17"/><path d="M8.5 8.5h4M8.5 12h4"/></svg>',
  gem: '<svg viewBox="0 0 24 24"><path d="M6.5 4h11L21 9l-9 11L3 9z"/><path d="M3 9h18M9.5 4 8 9l4 11 4-11-1.5-5"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg>',
};

const UI = {
  el: {}, panel: null, panelSig: '', panelT: 0, moneyDisp: 0, moneyFlashT: 0,
  last: {}, discT: 0, discMat: null, toastN: 0, mapRect: null,

  init() {
    const $ = (id) => document.getElementById(id);
    ['money-val', 'bag-val', 'depth-val', 'plot-name', 'layer-name', 'tool-icon', 'tool-name', 'tool-stats', 'mach-list', 'prompt', 'prompt-text',
      'toasts', 'bigsell', 'bs-amount', 'bs-sub', 'bs-record', 'discovery', 'disc-gem', 'disc-kicker', 'disc-name', 'disc-rarity', 'disc-value',
      'panel-wrap', 'panel', 'panel-kicker', 'panel-title', 'panel-body', 'elevator-ui', 'lvl-val', 'xp-fill', 'cr-val', 'ct-badge', 'gift-time', 'ev-depth', 'ev-plot', 'ev-fill', 'ev-car', 'minimap', 'btn-sound', 'hud', 'title']
      .forEach((id) => { this.el[id] = $(id); });
    document.querySelectorAll('[data-icon]').forEach((n) => { n.insertAdjacentHTML('afterbegin', ICON[n.dataset.icon] || ''); });
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      e.preventDefault();
      Sfx.init(); Sfx.uiClick();
      this.action(b.dataset.act, b.dataset.arg, b);
    });
    document.addEventListener('mouseover', (e) => {
      const b = e.target.closest('button, .clickable');
      if (b && b !== this._hov) { this._hov = b; if (!b.disabled) Sfx.uiHover(); }
    });
    this.el['panel-wrap'].addEventListener('mousedown', (e) => { if (e.target === this.el['panel-wrap']) this.close(); });
    this.el.minimap.addEventListener('click', (e) => this.mapClick(e));
    document.addEventListener('input', (e) => {
      if (e.target.id === 'net-name') Net.setName(e.target.value);
      if (e.target.id === 'net-code') { const v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); if (v !== e.target.value) e.target.value = v; Net.draftCode = v; }
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'net-code') { e.preventDefault(); Net.join(Net.draftCode); } });
    this.moneyDisp = G.money;
  },

  isPanelOpen() { return !!this.panel; },

  action(act, arg, btn) {
    switch (act) {
      case 'close': this.close(); break;
      case 'open': this.toggle(arg); break;
      case 'equip': Game.equip(+arg); break;
      case 'buyTool': Game.buyTool(+arg, btn); break;
      case 'buyUp': Game.buyUpgrade(arg, btn); break;
      case 'buyMachine': Game.buyMachine(btn, +arg); break;
      case 'buyWeapon': Game.buyWeapon(+arg, btn); break;
      case 'equipWeapon': Game.equipWeapon(+arg); break;
      case 'weaponOff': Game.equipWeapon(-1); break;
      case 'carry': Game.carryFromStorage(+arg); break;
      case 'sellMachine': // two taps, so nobody sells one by accident
        if (btn.dataset.sure) Game.sellMachine(+arg);
        else { btn.dataset.sure = '1'; btn.textContent = 'Sure?'; btn.classList.add('sure'); }
        break;
      case 'buyPlot': Game.buyPlot(btn); break;
      case 'gift': this.toast(Progress.giftHint(), 'info'); break;
      case 'claimC': Progress.claim(+arg, btn); break;
      case 'skipC': Progress.skip(+arg); break;
      case 'rebirth': this.renderPanel(true, { confirmRebirth: true }); break;
      case 'rebirthYes': Progress.rebirth(); break;
      case 'rebirthVote': Net.startVote(); break;
      case 'voteYes': Net.castVote(true); break;
      case 'voteNo': Net.castVote(false); break;
      case 'nav': Game.setNavTo(arg); this.close(); break;
      case 'mute': Game.toggleMute(); break;
      case 'haptics': G.settings.haptics = G.settings.haptics === false; Touch.buzz(30); this.renderPanel(true); Save.save(); break;
      case 'vol': break;
      case 'reset': this.renderPanel(true, { confirmReset: true }); break;
      case 'resetYes': Game.resetAll(); break;
      case 'ev': Game.elevatorButton(arg); break;
      case 'play': Game.play(); break;
      case 'newgame': Game.newGameFromTitle(); break;
      case 'friends': Game.play(); setTimeout(() => this.open('online'), 350); break;
      case 'netMode': Net.choice.mode = arg === 'own' ? 'own' : 'shared'; this.renderPanel(true); break;
      case 'netVis': Net.choice.pub = arg === 'public'; this.renderPanel(true); break;
      case 'netHost': Net.host(); this.renderPanel(true); break;
      case 'netJoin': Net.join(arg || Net.draftCode); break;
      case 'netLeave': Net.leave(); break;
      case 'netKick': // two taps, so nobody gets kicked by accident
        if (btn.dataset.sure) Net.kick(arg);
        else { btn.dataset.sure = '1'; btn.textContent = 'Sure?'; btn.classList.add('sure'); }
        break;
      case 'netCopy': {
        const done = () => { btn.textContent = 'Copied!'; setTimeout(() => this.renderPanel(true), 1200); };
        try { navigator.clipboard.writeText(Net.code).then(done, () => {}); } catch (e) { /* not allowed here */ }
        break;
      }
    }
  },

  /* ---------------- panels ---------------- */
  toggle(name) { if (this.panel === name) this.close(); else this.open(name); },
  markDock() { document.querySelectorAll('.db').forEach((b) => b.classList.toggle('on', b.dataset.arg === this.panel)); },
  open(name) {
    this.panel = name; this.panelSig = '';
    this.markDock();
    this.el['panel-wrap'].hidden = false;
    this.el.panel.classList.remove('pop'); void this.el.panel.offsetWidth; this.el.panel.classList.add('pop');
    this.renderPanel(true);
    Sfx.open();
    if (name === 'online' && Net.room && Net.room.isPeer && Net.state === 'ready') Net.room.poll();
  },
  close() {
    if (!this.panel) return;
    this.panel = null; this.el['panel-wrap'].hidden = true; Sfx.close();
    this.markDock();
  },
  sig() {
    const atS = (k) => (Game.atBuilding(k) ? 1 : 0);
    switch (this.panel) {
      case 'inventory': return JSON.stringify(G.inv) + G.up.market + '|' + G.rebirths;
      case 'contracts': return JSON.stringify(Progress.all().map((c) => [c.id, Math.floor(c.have), c.done])) + Math.ceil(G.stats.playTime - G.skipT >= 120 ? 0 : 1);
      case 'rebirth': { const v = Net.currentVote(); return [G.rebirths, money(G.runEarned), G.level, Net.state, v ? [v.id, v.left, v.y.length, v.n, v.res, Net.myVotes[v.id]].join(',') : ''].join('|'); }
      case 'level': return G.level + '|' + Math.floor((G.xp / xpNeed(G.level)) * 50);
      case 'equipment': return G.tools.join() + '|' + G.equipped + '|' + G.weapons.join() + '|' + G.weapon;
      case 'armory': return G.weapons.join() + '|' + G.weapon + '|' + atS('armory') + (Net.teamGuest() ? 'g' : '') + WEAPONS.map((W) => (G.money >= W.price ? 1 : 0)).join('');
      case 'shop': return gateLevel() + G.tools.join() + G.equipped + atS('shop') + TOOLS.map((t) => (G.money >= t.price ? 1 : 0)).join('');
      case 'upgrades': return gateLevel() + JSON.stringify(G.up) + atS('upgrades') + Object.keys(UPGRADES).map((k) => (G.money >= upgradeCost(k, G.up[k]) ? 1 : 0)).join('');
      case 'workshop': return gateLevel() + (Net.teamGuest() ? Net.teamMl : G.machines).map((m) => m.state + m.plot + (m.mined >> 6)).join() + atS('workshop') + G.up.overdrive + MACHINE_MODELS.map((M, mk) => (G.money >= machinePrice(mk) ? 1 : 0)).join('') + (G.money >= upgradeCost('overdrive', G.up.overdrive) ? 1 : 0) + (Player.carrying ? 1 : 0);
      case 'plots': return gateLevel() + '|' + G.plotsOwned + '|' + World.plots.map((p) => p.maxDug).join() + G.machines.map((m) => m.plot).join();
      case 'gate': return gateLevel() + '|' + G.plotsOwned + '|' + (G.money >= (PLOTS[G.plotsOwned] || {}).price ? 1 : 0);
      case 'online': return Net.sig();
      default: return this.panel;
    }
  },
  renderPanel(force = false, opts = {}) {
    if (!this.panel) return;
    const s = this.sig();
    if (!force && s === this.panelSig) return;
    this.panelSig = s;
    const b = this['panel_' + this.panel] ? this['panel_' + this.panel](opts) : { kicker: '', title: '', html: '' };
    this.el['panel-kicker'].textContent = b.kicker;
    this.el['panel-title'].textContent = b.title;
    const body = this.el['panel-body'], st = body.scrollTop;
    // keep whatever the player is typing (and where) when the panel refreshes
    const ae = document.activeElement, focusId = ae && body.contains(ae) && ae.id ? ae.id : null;
    const sel = focusId && typeof ae.selectionStart === 'number' ? [ae.selectionStart, ae.selectionEnd] : null;
    body.innerHTML = b.html;
    body.scrollTop = st;
    if (focusId) { const n = document.getElementById(focusId); if (n) { n.focus(); if (sel) try { n.setSelectionRange(sel[0], sel[1]); } catch (e) { /* ignore */ } } }
  },
  lockTag(L) { return `<span class="tag lock">${ICON.lock} Level ${L}</span>`; },
  notHere(key) { return `<span class="tag warn">${ICON.pin} Visit the ${BUILDINGS[key].name} to buy</span>`; },

  panel_inventory() {
    // discovered first (most valuable on top), then locked silhouettes in the order you'll find them
    const disc = MATERIALS.filter((m) => G.discovered[m.id]).sort((a, b) => b.value - a.value);
    const locked = MATERIALS.filter((m) => !G.discovered[m.id]).sort((a, b) => a.value - b.value);
    const list = disc.concat(locked);
    let total = 0, count = 0;
    const bonus = sellMult();
    const rows = list.map((m) => {
      const e = G.inv[m.id], disc = !!G.discovered[m.id];
      if (e) { total += e.v; count += e.n; }
      if (!disc) {
        const hint = m.kind === 'ore' ? `Found below ~${m.min} m` : `Layer starts at ${m.from} m`;
        return `<div class="inv-row locked"><img src="${Icons.mat(m.index, true)}" alt=""><div class="inv-main"><div class="inv-name">???</div><div class="inv-sub">${hint}</div></div><div class="inv-val muted">Undiscovered</div></div>`;
      }
      const R0 = RARITIES[m.rarity];
      return `<div class="inv-row${e ? '' : ' empty'}"><img src="${Icons.mat(m.index)}" alt=""><div class="inv-main"><div class="inv-name">${m.name.toUpperCase()}</div><div class="inv-sub"><span style="color:${R0.color}">${R0.name}</span> · ${e ? fmtNum(e.n) : 0} ${e && e.n === 1 ? 'piece' : 'pieces'}</div></div><div class="inv-val"><small>${money((e && e.n ? e.v / e.n : m.value) * bonus)} each</small>${money(e ? e.v * bonus : 0)}</div></div>`;
    }).join('');
    return {
      kicker: 'BACKPACK & DISCOVERIES', title: 'Index',
      html: `<div class="inv-total"><div><small>Your backpack sells for</small><b class="money">${money(total * bonus)}</b></div><div><small>${fmtNum(count)} pieces in the backpack</small><b class="money soft">Sell bonus +${Math.round((bonus - 1) * 100)}%</b></div></div>
        <div class="inv-list">${rows}</div>
        <p class="note">Sell everything at the Selling Stand next to Plot 1. Prices already include your sell bonus (Market Contracts and Rebirth), depth and plot bonuses.</p>`,
    };
  },
  panel_equipment() {
    const cards = G.tools.slice().sort((a, b) => a - b).map((i) => {
      const T = TOOLS[i], eq = i === G.equipped;
      return `<button class="tool-card${eq ? ' on' : ''}" data-act="equip" data-arg="${i}"><img src="${Icons.tool(i)}" alt=""><b>${T.name}</b><span>${fmtStat(toolDps(i, G.up.strength))} dmg/s</span>${eq ? '<em>EQUIPPED</em>' : `<em class="ghost">Key ${G.tools.slice().sort((a, b) => a - b).indexOf(i) + 1}</em>`}</button>`;
    }).join('');
    const missing = TOOLS.length - G.tools.length;
    return {
      kicker: 'YOUR TOOLS', title: 'Equipment',
      html: `<div class="tool-grid">${cards}</div><p class="note">Pick one tool for manual mining. Auto-Miners work on their own and never replace your tool.${missing ? ` ${missing} more tools wait at the Equipment Shop.` : ''}</p>
        <h3>Weapons</h3>${this.weaponCards()}`,
    };
  },
  /* weapons you own, to pick which one you whack people with */
  weaponCards() {
    if (!G.weapons.length) return '<p class="note">No weapons yet. The Weapon Shop at the far west end of town sells knives, swords and more (key K).</p>';
    const none = G.weapon < 0;
    const cards = [`<button class="tool-card${none ? ' on' : ''}" data-act="weaponOff"><img src="${Icons.tool(G.equipped)}" alt=""><b>Your tool</b><span>No weapon out</span>${none ? '<em>EQUIPPED</em>' : '<em class="ghost">Put away</em>'}</button>`]
      .concat(G.weapons.slice().sort((a, b) => a - b).map((i) => {
        const W = WEAPONS[i], eq = i === G.weapon;
        return `<button class="tool-card${eq ? ' on' : ''}" data-act="equipWeapon" data-arg="${i}"><img src="${Icons.weapon(i)}" alt=""><b>${W.name}</b><span>${W.rate.toFixed(1)} swings/s</span>${eq ? '<em>EQUIPPED</em>' : '<em class="ghost">Equip</em>'}</button>`;
      }));
    return `<div class="tool-grid">${cards.join('')}</div><p class="note">Click a townsperson near you to whack them with it. Weapons never dig.</p>`;
  },
  panel_armory() {
    const here = Game.atBuilding('armory'), guest = Net.teamGuest();
    const ko = (wi) => {
      const f = npcHitsNeeded({ d: { g: 'f' } }, G.equipped, wi), m = npcHitsNeeded({ d: { g: 'm' } }, G.equipped, wi);
      return `Woman: ${f} hit${f > 1 ? 's' : ''} · Man: ${m} hit${m > 1 ? 's' : ''}`;
    };
    const rows = WEAPONS.map((W, i) => {
      const own = G.weapons.includes(i), eq = G.weapon === i, can = G.money >= W.price;
      let btn;
      if (eq) btn = '<span class="tag good">Equipped</span><button class="btn ghost" data-act="weaponOff">Put away</button>';
      else if (own) btn = `<button class="btn" data-act="equipWeapon" data-arg="${i}">Equip</button>`;
      else if (guest) btn = `<div class="price no">${money(W.price)}</div><span class="tag warn">Buy in your own game</span>`;
      else if (!here) btn = `<div class="price ${can ? '' : 'no'}">${money(W.price)}</div>${this.notHere('armory')}`;
      else btn = `<div class="price ${can ? '' : 'no'}">${money(W.price)}</div><button class="btn buy" data-act="buyWeapon" data-arg="${i}" ${can ? '' : 'disabled'}>Buy</button>`;
      const extra = [`${W.rate.toFixed(1)} swings/s`, W.reach >= 1 ? 'long reach' : '', W.area ? 'hits everyone nearby' : '', W.glow ? 'glows' : ''].filter(Boolean).join(' · ');
      return `<div class="row${own ? ' owned' : ''}"><img src="${Icons.weapon(i)}" alt=""><div class="row-main"><b>${W.name}</b><span>${W.desc}</span><span class="stats"><b>${ko(i)}</b> · ${extra}</span></div><div class="row-buy">${btn}</div></div>`;
    }).join('');
    return {
      kicker: here ? 'REX\'S ARMORY' : 'CATALOG', title: 'Weapon Shop',
      html: `<p class="note" style="margin:0 0 10px">Weapons are for whacking townspeople, not for digging. Click someone near you to swing. Without a weapon out you hit people with your tool. Anyone knocked out is back on their feet when you go down into the mine.</p>
        <div class="rows">${rows}</div>`,
    };
  },
  panel_shop() {
    const here = Game.atBuilding('shop');
    const rows = TOOLS.map((T, i) => {
      const own = G.tools.includes(i), eq = G.equipped === i, can = G.money >= T.price;
      const dps = toolDps(i, G.up.strength), cur = toolDps(G.equipped, G.up.strength) * toolBlocks(G.equipped), eff = dps * toolBlocks(i);
      let btn;
      if (eq) btn = '<span class="tag good">Equipped</span>';
      else if (own) btn = `<button class="btn" data-act="equip" data-arg="${i}">Equip</button>`;
      else if (gateLevel() < TOOL_REQ[i]) btn = `<div class="price no">${money(T.price)}</div>${this.lockTag(TOOL_REQ[i])}`;
      else if (!here) btn = `<div class="price ${can ? '' : 'no'}">${money(T.price)}</div>${this.notHere('shop')}`;
      else btn = `<div class="price ${can ? '' : 'no'}">${money(T.price)}</div><button class="btn buy" data-act="buyTool" data-arg="${i}" ${can ? '' : 'disabled'}>Buy</button>`;
      const gain = !own && cur > 0 && eff / cur >= 1.05 ? `<span class="gain">x${eff / cur >= 100 ? fmtNum(Math.round(eff / cur)) : (eff / cur).toFixed(1)} faster</span>` : '';
      const area = toolBlocks(i) > 1 ? ` · <b class="digs">${T.kind === 'mech' ? 'Drive it! ' : ''}Digs ${toolBlocksText(i)}</b>` : '';
      return `<div class="row${own ? ' owned' : gateLevel() < TOOL_REQ[i] ? ' dim' : ''}"><img src="${Icons.tool(i)}" alt=""><div class="row-main"><b>${T.name}</b><span>${T.desc}</span><span class="stats">Power ${fmtStat(toolDamage(i, G.up.strength))} · ${T.rate} hits/s · <b>${fmtStat(dps)} dmg/s</b>${area} ${gain}</span></div><div class="row-buy">${btn}</div></div>`;
    }).join('');
    return { kicker: here ? 'BRUNO\'S FORGE' : 'CATALOG', title: 'Equipment Shop', html: `<div class="rows">${rows}</div>` };
  },
  panel_upgrades() {
    const here = Game.atBuilding('upgrades');
    const rows = Object.entries(UPGRADES).filter(([, u]) => u.where === 'upgrades').map(([k, u]) => this.upgradeRow(k, u, here, 'upgrades')).join('');
    return { kicker: here ? 'PROF. IDA\'S LAB' : 'CATALOG', title: 'Upgrade Station', html: `<div class="rows">${rows}</div>` };
  },
  upgradeRow(k, u, here, where) {
    const lvl = G.up[k], max = lvl >= u.max, cost = upgradeCost(k, lvl), can = G.money >= cost, capped = !max && lvl >= upgradeCap(k);
    let btn;
    if (max) btn = '<span class="tag good">Maxed</span>';
    else if (capped) btn = `<div class="price no">${money(cost)}</div>${this.lockTag(upgradeCapLevel(k, lvl))}`;
    else if (!here) btn = `<div class="price ${can ? '' : 'no'}">${money(cost)}</div>${this.notHere(where)}`;
    else btn = `<div class="price ${can ? '' : 'no'}">${money(cost)}</div><button class="btn buy" data-act="buyUp" data-arg="${k}" ${can ? '' : 'disabled'}>Upgrade</button>`;
    const pips = `<div class="pips"><i style="width:${(lvl / u.max) * 100}%"></i></div>`;
    return `<div class="row"><div class="up-badge">${ICON.up}<b>${lvl}</b></div><div class="row-main"><b>${u.name}</b><span>${u.desc}</span><span class="stats">Now: ${u.fmt(lvl)}${max ? '' : ` → <b>${u.fmt(lvl + 1)}</b>`}${max ? '' : ` · Limit at your level: ${upgradeCap(k)}`}</span>${pips}</div><div class="row-buy">${btn}</div></div>`;
  },
  panel_workshop() {
    const here = Game.atBuilding('workshop');
    const cur = Math.max(1, toolDps(G.equipped, G.up.strength));
    let shown = 0;
    const models = MACHINE_MODELS.map((M, mk) => {
      const unlocked = machineUnlocked(mk) && machineLevelOk(mk);
      if (!unlocked && shown++ > 0) return '';
      const owned = machinesOwned(mk), price = machinePrice(mk), can = G.money >= price;
      let buy;
      if (!machineLevelOk(mk)) buy = `<div class="price no">${money(price)}</div>${this.lockTag(MACH_REQ[mk])}`;
      else if (!unlocked) buy = `<div class="price no">${money(price)}</div><span class="tag">${ICON.lock} Own a ${MACHINE_MODELS[mk - 1].name.replace('Auto-Miner ', '')} first</span>`;
      else if (!here) buy = `<div class="price ${can ? '' : 'no'}">${money(price)}</div>${this.notHere('workshop')}`;
      else buy = `<div class="price ${can ? '' : 'no'}">${money(price)}</div><button class="btn buy" data-act="buyMachine" data-arg="${mk}" ${can ? '' : 'disabled'}>Buy &amp; carry</button>`;
      return `<div class="row${unlocked ? '' : ' dim'}"><img src="${Icons.machine(mk)}" alt=""><div class="row-main"><b>${M.name}${owned ? ` <span class="tag good">x${owned} owned</span>` : ''}</b><span class="stats"><b>${fmtNum(machineDps(mk, G.up.overdrive))} dmg/s</b> · about ${fmtNum(Math.round(machineDps(mk, G.up.overdrive) / cur))}x your current tool</span><span>Buy as many as you like. Each extra copy costs 25% more. Sell one back any time for half price.</span></div><div class="row-buy">${buy}</div></div>`;
    }).join('');
    const nextPlot = PLOTS[G.plotsOwned];
    const tip = nextPlot && nextPlot.price < machinePrice(0) ? `<p class="note">Tip: Plot ${G.plotsOwned + 1} costs ${money(nextPlot.price)}, less than another Auto-Miner. Expanding first pays off.</p>` : '';
    const team = Net.teamGuest();
    const fleet = (team ? Net.teamMl : G.machines).map((m) => {
      const MM = MACHINE_MODELS[m.mk];
      let st, act = '';
      if (m.state === 'away') st = team ? 'Carried by a friend' : `Carried by ${(Net.remotes.get(m.by) || {}).name || 'a friend'}`;
      else if (m.state === 'storage') { st = 'In storage'; act = here && !Player.carrying ? `<button class="btn" data-act="carry" data-arg="${m.id}">Carry</button>` : ''; }
      else if (m.state === 'carried' || m.state === 'raising') st = 'Being carried';
      else st = `Digging Plot ${m.plot + 1} · ${Math.max(0, World.plots[m.plot].clearedTo)} m · ${moneyShort(m.rate * sellMult())}/s`;
      if (here && machineSellable(m)) act += `<button class="btn ghost msell" data-act="sellMachine" data-arg="${m.id}" title="Sell it back to Dex for half of what the last one cost">Sell ${moneyShort(machineRefund(m.mk))}</button>`;
      return `<div class="row slim"><img src="${Icons.machine(m.mk)}" alt=""><div class="row-main"><b>${MM.name}</b><span>${st}</span><span class="stats">${fmtNum(machineDps(m.mk, G.up.overdrive))} dmg/s · ${fmtNum(m.mined)} blocks mined</span></div><div class="row-buy">${act}</div></div>`;
    }).join('');
    return {
      kicker: here ? 'DEX\'S GARAGE' : 'CATALOG', title: 'Machine Workshop',
      html: `<p class="note" style="margin:0 0 10px">Self-driving drill rigs. Carry one to any plot you own and lower it into the hole. Several can share a plot; each takes its own column.</p>
        <div class="rows">${models}</div>
        ${tip}
        <h3>Upgrades</h3><div class="rows">${this.upgradeRow('overdrive', UPGRADES.overdrive, here, 'workshop')}</div>
        <h3>${team ? 'Team fleet' : 'Your fleet'}</h3><div class="rows">${fleet || '<p class="note">No Auto-Miners yet.</p>'}</div>`,
    };
  },
  panel_plots() {
    const rows = PLOTS.map((P, i) => {
      const own = i < G.plotsOwned, next = i === G.plotsOwned;
      const pl = World.plots[i], mach = Machines.inPlot(i);
      let right;
      if (own) right = `<button class="btn" data-act="nav" data-arg="plot${i}">${ICON.pin} Go</button>`;
      else if (next && gateLevel() < PLOT_REQ[i]) right = `<div class="price no">${money(P.price)}</div>${this.lockTag(PLOT_REQ[i])}`;
      else if (next) right = `<div class="price ${G.money >= P.price ? '' : 'no'}">${money(P.price)}</div><button class="btn" data-act="nav" data-arg="gate">${ICON.pin} To the gate</button>`;
      else right = `<div class="price no">${money(P.price)}</div>${this.lockTag(PLOT_REQ[i])}`;
      const info = own ? `${Math.max(0, pl.maxDug + 1)} m deep${mach ? ` · ${MACHINE_MODELS[mach.mk].name} working` : ''}` : `Ore value x${P.valueMult} · Rock hardness x${P.hard}`;
      return `<div class="row${own ? '' : ' dim'}"><div class="plot-num" style="--pc:${P.flag}">${i + 1}</div><div class="row-main"><b>${P.name}</b><span>${P.perk}</span><span class="stats">${info}</span></div><div class="row-buy">${right}</div></div>`;
    }).join('');
    return {
      kicker: 'YOUR CLAIMS', title: 'Mining Plots',
      html: `<div class="rows">${rows}</div><div class="nav-row"><button class="btn" data-act="nav" data-arg="sell">${ICON.pin} Selling Stand</button><button class="btn" data-act="nav" data-arg="shop">${ICON.pin} Equipment Shop</button><button class="btn" data-act="nav" data-arg="workshop">${ICON.pin} Workshop</button><button class="btn" data-act="nav" data-arg="upgrades">${ICON.pin} Upgrades</button></div><p class="note">Pick a destination and follow the arrow. Plots sit side by side in one long row.</p>`,
    };
  },
  panel_gate() {
    const i = G.plotsOwned, P = PLOTS[i];
    if (!P) return { kicker: '', title: 'All plots owned', html: '<p class="note">You own every claim.</p>' };
    const lvlOk = gateLevel() >= PLOT_REQ[i], can = G.money >= P.price && lvlOk;
    return {
      kicker: `PLOT ${i + 1} FOR SALE`, title: P.name,
      html: `<div class="gate"><div class="gate-stats"><div><small>Ore value</small><b>x${P.valueMult}</b></div><div><small>Rock hardness</small><b>x${P.hard}</b></div><div><small>Ores appear</small><b>${Math.round((1 - P.depthScale) * 100)}% shallower</b></div></div>
        <p>${P.perk}. A fresh hole with its own elevator, its own rock and room for one Auto-Miner.</p>
        <div class="gate-buy"><div class="price big ${can ? '' : 'no'}">${money(P.price)}</div><button class="btn buy big" data-act="buyPlot" ${can ? '' : 'disabled'}>Buy Plot ${i + 1}</button></div>
        ${!lvlOk ? `<p class="note">${ICON.lock} This plot unlocks at <b>level ${PLOT_REQ[i]}</b>. You are level ${G.level}. Dig and finish contracts to level up.</p>` : can ? '' : `<p class="note">You need ${money(P.price - G.money)} more.</p>`}</div>`,
    };
  },
  panel_help() {
    if (Touch.on) return {
      kicker: 'HOW TO PLAY', title: 'Field Guide',
      html: `<div class="help-grid">
        <div><h3>Move</h3><p>Push the <b>pad</b> (bottom left) left or right to walk. Push it all the way to the edge to run. <b>Jump</b> is the big button on the right.</p></div>
        <div><h3>Dig</h3><p>Push the pad into a block to dig it: down digs down, up digs up. Or <b>tap and hold</b> any block next to you.</p></div>
        <div><h3>Use</h3><p>When the <b>Use</b> button glows, tap it (or the message above it) to sell, open shops, ride elevators, buy plots and install machines.</p></div>
        <div><h3>Elevator</h3><p>Push the pad up or down to ride. Use <b>Surface</b> and <b>Deepest</b> for a quick trip. Dig the block beside the shaft to step out.</p></div>
        <div><h3>Menus</h3><p>The buttons on the left and right open your index, tools, shop, upgrades, plots, machines, contracts, rebirth and friends. Sound, this guide and your save sit at the bottom.</p></div>
        <div><h3>The loop</h3><p>Dig, carry your haul to the Selling Stand, buy better tools, dig deeper, buy Plot 2, then save up for an Auto-Miner.</p></div>
        <div><h3>Levels</h3><p>Every block gives XP. New tools, plots, Auto-Miners and higher upgrade limits unlock at set levels. Tap the level bar to see what's next.</p></div>
        <div><h3>Contracts &amp; Rebirth</h3><p>The town has jobs for you (Contracts) with cash and XP rewards, plus a daily one. From level ${REBIRTH_LEVEL}, Rebirth starts you over and doubles your sell price, forever.</p></div>
      </div>`,
    };
    return {
      kicker: 'HOW TO PLAY', title: 'Field Guide',
      html: `<div class="help-grid">
        <div><h3>Move</h3><p><kbd>A</kbd><kbd>D</kbd> walk · <kbd>Shift</kbd> run · <kbd>Space</kbd> jump · <kbd>S</kbd> drop through the walkway</p></div>
        <div><h3>Dig</h3><p>Hold the left mouse button on a block next to you, or walk into it. <kbd>S</kbd> digs down, <kbd>W</kbd> digs up.</p></div>
        <div><h3>Interact</h3><p><kbd>E</kbd> sells, opens shops, calls elevators, buys plots and installs machines.</p></div>
        <div><h3>Elevator</h3><p>Hold <kbd>W</kbd>/<kbd>S</kbd> to ride. <kbd>R</kbd> surface, <kbd>F</kbd> deepest. Dig the block on its left to step out.</p></div>
        <div><h3>Menus</h3><p><kbd>I</kbd> index · <kbd>Q</kbd> equipment · <kbd>B</kbd> shop · <kbd>U</kbd> upgrades · <kbd>N</kbd> machines · <kbd>P</kbd> plots · <kbd>C</kbd> contracts · <kbd>G</kbd> rebirth · <kbd>L</kbd> level · <kbd>1</kbd>-<kbd>9</kbd> quick equip · <kbd>M</kbd> mute</p></div>
        <div><h3>The loop</h3><p>Dig, carry your haul to the Selling Stand, buy better tools, dig deeper, buy Plot 2, then save up for an Auto-Miner.</p></div>
        <div><h3>Levels</h3><p>Every block gives XP. New tools, plots, Auto-Miners and higher upgrade limits unlock at set levels. Tap the level bar to see what's next.</p></div>
        <div><h3>Contracts &amp; Rebirth</h3><p>The town has jobs for you (Contracts) with cash and XP rewards, plus a daily one. From level ${REBIRTH_LEVEL}, Rebirth starts you over and doubles your sell price, forever.</p></div>
      </div>`,
    };
  },
  panel_settings(opts) {
    const st = G.stats;
    return {
      kicker: 'SAVE & SETTINGS', title: 'Your Save & Stats',
      html: `<div class="stats-grid">
          <div><small>Total earned</small><b class="money">${money(G.totalEarned)}</b></div>
          <div><small>Best single sale</small><b class="money">${money(G.bestSale)}</b></div>
          <div><small>Blocks mined</small><b>${fmtNum(st.blocks)}</b></div>
          <div><small>Deepest dig</small><b>${fmtNum(st.deepest + 1)} m</b></div>
          <div><small>Time played</small><b>${fmtTime(st.playTime)}</b></div>
          <div><small>Materials found</small><b>${Object.keys(G.discovered).length} / ${MATERIALS.length}</b></div>
        </div>
        <div class="set-row"><span>Sound</span><button class="btn" data-act="mute">${G.settings.mute ? 'Turn sound on' : 'Mute sound'}</button></div>
        ${Touch.on ? `<div class="set-row"><span>Vibration</span><button class="btn" data-act="haptics">${G.settings.haptics === false ? 'Turn vibration on' : 'Turn vibration off'}</button></div>` : ''}
        <div class="set-row"><span>${Save.db ? 'Your progress saves automatically to your Claude account, so you can keep playing tomorrow. Every player has their own save.' : 'Your progress saves automatically in this browser, so you can keep playing tomorrow.'}</span></div>
        <div class="set-row"><span>${opts.confirmReset ? 'Erase your whole save and start again from 0$? This cannot be undone.' : 'Want a fresh start? Erase your save and begin again from 0$.'}</span>${opts.confirmReset ? '<button class="btn danger" data-act="resetYes">Yes, start over</button>' : '<button class="btn ghost" data-act="reset">Start over</button>'}</div>`,
    };
  },
  panel_online() {
    const E = escapeHtml, N = Net;
    if (N.state === 'off') return { kicker: 'PLAY WITH FRIENDS', title: 'Online rooms', html: `<div class="net-off">${ICON.users}<p><b>Connecting to online play…</b></p><p>This takes a few seconds.</p></div>` };
    if (N.state === 'unavailable' && N.env === 'web') return {
      kicker: 'PLAY WITH FRIENDS', title: 'Online rooms',
      html: `<div class="net-off">${ICON.users}<p><b>Online play couldn't start.</b></p><p>Check that you're connected to the internet, then reload the page. Solo play and your save still work.</p></div>`,
    };
    if (N.state === 'unavailable') return {
      kicker: 'PLAY WITH FRIENDS', title: 'Online rooms',
      html: `<div class="net-off">${ICON.users}<p><b>Online play isn't available in this window.</b></p>
        <p>To host or join a room you need to be signed in to Claude and invited to this game by its owner (from the <b>Share</b> menu, invite people by email). Players who open a public link can still play solo, and their own save works as usual.</p></div>`,
    };
    if (N.state === 'in') {
      const players = [{ name: N.myName(), role: N.isHost ? 'host' : 'guest', color: NET_COLORS[N.isHost ? 0 : 1], you: true }]
        .concat([...N.remotes.values()].map((r) => ({ name: r.name, role: r.role, color: r.color, peer: r.peer })));
      const kick = (p) => (N.isHost && !p.you && p.role !== 'host' ? `<button class="btn ghost kick" data-act="netKick" data-arg="${E(p.peer)}" title="Kick ${E(p.name)} out of the room">Kick</button>` : '');
      const rows = players.map((p) => `<div class="net-player"><i style="background:${p.color}"></i><b>${E(p.name)}</b>${p.you ? '<em>you</em>' : ''}${p.role === 'host' ? '<span class="tag">Host</span>' : ''}${kick(p)}</div>`).join('');
      const empty = Array.from({ length: NET_MAX - players.length }, () => '<div class="net-player open"><i></i><span>Open seat</span></div>').join('');
      return {
        kicker: N.isHost ? 'YOU ARE HOSTING' : 'IN A ROOM', title: N.mode === 'shared' ? 'Shared mine' : 'Own plots',
        html: `<div class="net-code"><small>Room code</small><b>${E(N.code)}</b><button class="btn" data-act="netCopy">Copy code</button></div>
          <p class="note">${N.mode === 'shared'
            ? (N.isHost ? 'Your friends play your game with you: one shared money pot and backpack, the same tools, upgrades, plots and Auto-Miners. Whatever anyone sells or buys counts for the whole team.' : 'You play on the host\'s game as a team: shared money, backpack, tools, upgrades, plots and Auto-Miners. What you sell or buy counts for everyone. Your own save is kept safe and comes back when you leave.')
            : 'Everyone digs in their own claim. Walk right past your fence to visit your friends\' claims and watch them dig.'}
            ${N.pub && N.isHost ? ' This room is public: anyone online can see it in the list.' : N.isHost ? ' This room is private: friends join with the code.' : ''}</p>
          <div class="net-players">${rows}${empty}</div>
          <div class="gate-buy"><button class="btn ghost" data-act="netLeave">${N.isHost ? 'Close the room' : 'Leave the room'}</button></div>`,
      };
    }
    const joining = N.state === 'joining';
    const hosts = N.hosts.length ? N.hosts.map((h) => `<div class="net-room"><div><b>${E(h.name)}'s room</b><small>${h.mode === 'shared' ? 'Shared mine' : 'Own plots'} · ${h.n}/${NET_MAX} players</small></div>
        <button class="btn buy" data-act="netJoin" data-arg="${E(h.code)}" ${h.n >= NET_MAX || joining ? 'disabled' : ''}>${h.n >= NET_MAX ? 'Full' : 'Join'}</button></div>`).join('')
      : '<p class="note">No public rooms right now. Host one!</p>';
    const seg = (act, val, cur, label, sub) => `<button class="seg${cur ? ' on' : ''}" data-act="${act}" data-arg="${val}"><b>${label}</b><small>${sub}</small></button>`;
    return {
      kicker: 'PLAY WITH FRIENDS', title: 'Online rooms',
      html: `${N.msg ? `<p class="net-msg">${E(N.msg)}</p>` : ''}
        <label class="net-name">Your name <input id="net-name" maxlength="16" autocomplete="off" value="${E(N.name)}" placeholder="Miner"></label>
        <div class="net-cols">
          <section><h3>Host a room</h3>
            <div class="segs">${seg('netMode', 'shared', N.choice.mode === 'shared', 'Shared mine', 'One team: your mine, money & upgrades')}${seg('netMode', 'own', N.choice.mode === 'own', 'Own plots', 'Everyone plays their own save')}</div>
            <div class="segs">${seg('netVis', 'public', N.choice.pub, 'Public', 'Shows in the list')}${seg('netVis', 'private', !N.choice.pub, 'Private', 'Join with the code')}</div>
            <button class="btn buy big" data-act="netHost" ${joining ? 'disabled' : ''}>${joining ? 'Connecting…' : 'Host room'}</button>
          </section>
          <section><h3>Join with a code</h3>
            <div class="net-join"><input id="net-code" maxlength="5" autocomplete="off" spellcheck="false" placeholder="ABC12" value="${E(N.draftCode)}"><button class="btn buy" data-act="netJoin" ${joining ? 'disabled' : ''}>Join</button></div>
            <h3>Public rooms</h3><div class="net-rooms">${hosts}</div>
          </section>
        </div>
        <p class="note">Up to ${NET_MAX} players per room. In a shared mine the whole team uses the host's money and upgrades; your own save waits for you.${N.env === 'web' ? ' Public rooms can take a few seconds to show up.' : ''}</p>`,
    };
  },
  /* ---------------- contracts ---------------- */
  contractCard(c) {
    const N = CONTRACT_NPC[c.npc], pct = clamp(c.have / c.n, 0, 1);
    const prog = c.kind === 'sell' ? `${money(Math.min(c.have, c.n))} / ${money(c.n)}` : `${fmtNum(Math.min(c.have, c.n))} / ${fmtNum(c.n)}${c.kind === 'deep' ? ' m' : ''}`;
    const swapWait = Math.ceil(120 - (G.stats.playTime - G.skipT));
    const btn = c.done ? `<button class="btn buy" data-act="claimC" data-arg="${c.id}">Claim</button>`
      : c.daily ? '<span class="tag">New one every day</span>'
        : `<button class="btn ghost" data-act="skipC" data-arg="${c.id}" ${swapWait > 0 ? 'disabled' : ''}>${swapWait > 0 ? `Swap in ${swapWait}s` : 'Swap'}</button>`;
    const img = c.kind === 'ore' && MAT[c.mat] ? `<img src="${Icons.mat(MAT[c.mat].index)}" alt="">` : `<div class="npc-face" style="--nc:${N.color}">${N.name[0]}</div>`;
    return `<div class="row contract${c.done ? ' done' : ''}${c.daily ? ' daily' : ''}">${img}<div class="row-main">
        <small class="c-from">${c.daily ? 'DAILY CONTRACT · ' : ''}${N.name} the ${N.role}</small>
        <b>${this.contractTitle(c)}</b><span>${Progress.line(c)}</span>
        <div class="c-bar"><i style="width:${pct * 100}%"></i><em>${c.done ? 'Done!' : prog}</em></div>
        <span class="stats">Reward: <b class="c-cash">${money(c.cash)}</b> · <b class="c-xp">${fmtNum(c.xp)} XP</b></span>
      </div><div class="row-buy">${btn}</div></div>`;
  },
  contractTitle(c) { return escapeHtml(Progress.title(c)); },
  panel_contracts() {
    const daily = G.daily && G.daily.c ? this.contractCard(G.daily.c) : '<p class="note">You finished today\'s daily contract. A new one arrives tomorrow.</p>';
    return {
      kicker: 'TOWN JOBS', title: 'Contracts',
      html: `<h3 style="margin-top:0">Daily</h3><div class="rows">${daily}</div>
        <h3>Open contracts</h3><div class="rows">${G.contracts.map((c) => this.contractCard(c)).join('')}</div>
        <p class="note">Finish a contract, then claim it here for cash and XP. Don't like one? Swap it (once every 2 minutes). Contracts finished: ${fmtNum(G.cDone)}.</p>`,
    };
  },

  /* ---------------- levels ---------------- */
  panel_level() {
    const L = G.level, need = xpNeed(L), pct = L >= MAX_LEVEL ? 1 : clamp(G.xp / need, 0, 1);
    const rows = [];
    for (let l = L + 1; l <= MAX_LEVEL && rows.length < 10; l++) {
      const u = Progress.unlocksAt(l);
      if (!u.length) continue;
      rows.push(`<div class="lv-row"><div class="lv-num">${l}</div><div>${u.map((n) => `<b>${escapeHtml(n)}</b>`).join(' · ')}</div></div>`);
    }
    return {
      kicker: 'YOUR MINER', title: `Level ${L}${L >= MAX_LEVEL ? ' (max)' : ''}`,
      html: `<div class="lv-head"><div class="lv-big">${L}</div><div class="lv-info"><div class="c-bar big"><i style="width:${pct * 100}%"></i><em>${L >= MAX_LEVEL ? 'Max level!' : `${fmtNum(Math.floor(G.xp))} / ${fmtNum(need)} XP`}</em></div>
          <p class="note" style="margin:6px 0 0">Every block you dig gives XP. Ores, deeper plots and new discoveries give more. Auto-Miners give a little too, and contracts give a lot.</p></div></div>
        <h3>Coming up</h3><div class="lv-list">${rows.join('') || '<p class="note">Everything is unlocked!</p>'}</div>
        <p class="note">Every level also raises how far you can upgrade at the Upgrade Station and the Workshop.</p>`,
    };
  },

  /* ---------------- rebirth ---------------- */
  panel_rebirth(opts) {
    if (Net.state === 'in') return this.panel_teamRebirth();
    const st = Progress.rebirthState(), now = rebirthMult(), after = rebirthMult((G.rebirths | 0) + 1);
    const go = st.ok
      ? (opts.confirmRebirth
        ? `<p class="rb-warn">Your money, tools, upgrades, plots, Auto-Miners and level start over. You keep your sell-price boost and your stats. Sure?</p><div class="gate-buy"><button class="btn danger big" data-act="rebirthYes">Yes, rebirth</button><button class="btn ghost" data-act="open" data-arg="rebirth">Not yet</button></div>`
        : `<div class="gate-buy"><button class="btn buy big cr" data-act="rebirth">Rebirth: sell price x${rebirthText(after)}</button></div>`)
      : `<p class="note" style="text-align:center">${ICON.lock} ${escapeHtml(st.why)}</p>`;
    return {
      kicker: G.rebirths ? `REBIRTHS: ${G.rebirths}` : 'START OVER, STRONGER', title: 'Rebirth',
      html: `<div class="rb-top"><div><small>Your sell price boost</small><b class="cr-big">${ICON.gem} x${rebirthText(now)}</b></div><div><small>After this rebirth</small><b class="cr-big soft">x${rebirthText(after)}</b><small>Needs level ${REBIRTH_LEVEL} and ${money(st.need)} earned this run (now ${money(G.runEarned)})</small></div></div>
        <p class="note">Sell your whole claim and start again from 0$. Every rebirth doubles what everything you sell is worth, forever (x2, x4, x8...). Each rebirth needs 3 times more money earned in the run than the one before.</p>
        ${go}`,
    };
  },


  /* in an online room: the team rebirths together, if everyone votes yes */
  panel_teamRebirth() {
    const st = Progress.rebirthState(true), now = rebirthMult(), after = rebirthMult((G.rebirths | 0) + 1);
    const v = Net.currentVote(), mine = v ? Net.myVotes[v.id] : undefined;
    let go;
    if (v && !v.res) {
      go = `<div class="vote-box"><b>${escapeHtml(v.by)} started a vote · ${v.left}s left · ${v.y.length}/${v.n} said yes</b>
        ${mine === undefined ? `<div class="gate-buy"><button class="btn buy big cr" data-act="voteYes">Yes, rebirth</button><button class="btn ghost" data-act="voteNo">No</button></div>`
          : `<p class="note" style="text-align:center">You voted ${mine ? 'yes' : 'no'}. ${mine ? 'Waiting for everyone else…' : ''}</p>${mine ? '<div class="gate-buy"><button class="btn ghost" data-act="voteNo">Change to no</button></div>' : ''}`}</div>`;
    } else if (st.ok) go = `<div class="gate-buy"><button class="btn buy big cr" data-act="rebirthVote">Start a team vote</button></div>`;
    else go = `<p class="note" style="text-align:center">${ICON.lock} ${escapeHtml(st.why)}</p>`;
    return {
      kicker: 'EVERYONE TOGETHER', title: 'Team Rebirth',
      html: `<div class="rb-top"><div><small>Your sell price boost</small><b class="cr-big">${ICON.gem} x${rebirthText(now)}</b></div><div><small>After a team rebirth</small><b class="cr-big soft">x${rebirthText(after)}</b><small>Needs level ${REBIRTH_LEVEL} and ${money(st.need)} earned in ${Net.team() ? "the team's" : 'your'} run (now ${money(st.re)})</small></div></div>
        <p class="note">In a room, anyone can start a vote. Everyone has ${VOTE_SECS} seconds and it only happens if <b>everyone</b> says yes. Then the whole team starts over from 0$ (${Net.team() ? 'the shared mine and your own claim too' : 'everyone\'s own claim'}) and everyone's sell price doubles, forever. You can start a new vote any time.</p>
        ${go}`,
    };
  },
  /* the vote card everyone sees while a team rebirth vote is open */
  renderVote() {
    const v = Net.voteActive(), show = !!v && G.started && Net.voteHide !== v.id;
    let el = this.voteEl;
    if (!el) {
      el = this.voteEl = document.createElement('div');
      el.id = 'vote-card';
      document.body.appendChild(el);
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-vote]'), cur = Net.voteActive();
        if (!b || !cur) return;
        const a = b.dataset.vote;
        if (a === 'yes') Net.castVote(true);
        else if (a === 'no') { Net.castVote(false); Net.voteHide = cur.id; }
        else { Net.voteHide = cur.id; Sfx.uiClick(); }
      });
    }
    const mine = v ? Net.myVotes[v.id] : undefined;
    const sig = show ? [v.id, v.left, v.y.length, v.n, mine].join('|') : '';
    if (sig === this.voteSig) return;
    this.voteSig = sig;
    el.classList.toggle('on', show);
    if (!show) return;
    const now = rebirthMult(), after = rebirthMult((G.rebirths | 0) + 1);
    el.innerHTML = `<button class="vx" data-vote="close" title="Close: you can still vote in Rebirth (G)">✕</button>
      <small>TEAM REBIRTH VOTE · <b>${v.left}s</b></small>
      <h4>${escapeHtml(v.by)} wants the whole team to rebirth</h4>
      <p>Everyone starts over from 0$ (${Net.team() ? 'this mine and your own claim' : 'your own claim'}). Your sell price goes from x${rebirthText(now)} to <b>x${rebirthText(after)}</b>, forever. It only happens if everyone says yes.</p>
      <div class="vbar"><i style="width:${(100 * v.y.length) / Math.max(1, v.n)}%"></i><span>${v.y.length} / ${v.n} said yes</span></div>
      ${mine === undefined ? '<div class="vbtns"><button class="btn buy cr" data-vote="yes">Yes, rebirth</button><button class="btn ghost" data-vote="no">No</button></div>'
        : `<p class="vdone">You voted ${mine ? 'yes. Waiting for everyone else…' : 'no.'}</p>`}`;
  },

  /* ---------------- the 5-minute bonus ---------------- */
  panel_bonus() {
    const b = Progress.bonusInfo || { amount: 0, made: 0 };
    return {
      kicker: 'SURPRISE!', title: '5 minutes of digging!',
      html: `<div class="bonus"><small>Here's a welcome gift from the town</small><b>+${money(b.amount)}</b>
        <p>That's almost as much as a good miner earns in their first 5 minutes. Spend it on a better tool or an upgrade!</p></div>
        <div class="gate-buy"><button class="btn buy big" data-act="close">Thanks!</button></div>`,
    };
  },

  panel_welcome(opts) {
    const r = this.welcome || { blocks: 0, value: 0, secs: 0 };
    return {
      kicker: 'WELCOME BACK', title: 'Your Auto-Miners kept digging',
      html: `<div class="welcome"><div><small>Away for</small><b>${fmtTime(r.secs)}</b></div><div><small>Blocks dug</small><b>${fmtNum(r.blocks)}</b></div><div><small>Haul value</small><b class="money">${money(r.value * sellMult())}</b></div></div>
        <p class="note">It's all in your backpack. Take it to the Selling Stand to cash in.</p>
        <div class="gate-buy"><button class="btn buy big" data-act="close">Back to work</button></div>`,
    };
  },

  /* ---------------- popups ---------------- */
  toast(msg, kind = 'info') {
    const t = document.createElement('div');
    t.className = 'toast ' + kind; t.textContent = msg;
    this.el.toasts.appendChild(t);
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, 3200);
  },
  bigSell(amount, record, pieces) {
    const el = this.el.bigsell;
    this.el['bs-amount'].textContent = '+' + fmtNum(amount, 1e15) + '$';
    this.el['bs-sub'].textContent = `SOLD ${fmtNum(pieces)} PIECES`;
    this.el['bs-record'].hidden = !record;
    el.hidden = false;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this._bsT);
    this._bsT = setTimeout(() => { el.hidden = true; }, 3300);
    const big = amount > 1e6;
    FX.uiDollars(R.W / 2, R.H * 0.42, big ? 46 : 28, big ? 1.3 : 1);
    FX.uiBurst(R.W / 2, R.H * 0.42, big ? 50 : 24, ['#3dff7a', '#ffd23f', '#ffffff', '#12b84a'], 1.1);
  },
  discovery(m, byMachine) {
    this.discMat = m; this.discT = 3.6;
    this.el['disc-kicker'].textContent = byMachine ? 'AUTO-MINER DISCOVERY' : 'NEW DISCOVERY!';
    this.showBanner(m, `${money(m.value * sellMult())} each`);
  },
  rareFind(m, value) {
    if (this.discT > 1.2 && this.discMat && this.el['disc-kicker'].textContent.includes('DISCOVERY')) return;
    this.discMat = m; this.discT = 2.2;
    this.el['disc-kicker'].textContent = m.rarity >= 5 ? 'LEGENDARY FIND!' : m.rarity >= 3 ? 'HUGE FIND!' : 'RARE FIND!';
    this.showBanner(m, `+${money(value * sellMult())}`);
  },
  plotBanner(P, i) {
    this.discMat = MAT[P.bias] || MAT.gold; this.discT = 3.4;
    this.el['disc-kicker'].textContent = `PLOT ${i + 1} UNLOCKED`;
    this.showBanner({ name: P.name, c1: P.flag, rarity: 0 }, P.perk, 'New mining claim', P.flag);
  },
  showBanner(m, valueText, rarityText, rarityColor) {
    const R0 = RARITIES[m.rarity], el = this.el.discovery;
    this.el['disc-name'].textContent = m.name.toUpperCase();
    this.el['disc-name'].style.color = m.c1;
    this.el['disc-rarity'].textContent = rarityText || R0.name;
    this.el['disc-rarity'].style.color = rarityColor || R0.color;
    this.el['disc-value'].textContent = valueText;
    el.style.setProperty('--rc', rarityColor || R0.color);
    el.hidden = false; el.classList.remove('show', 'hide'); void el.offsetWidth; el.classList.add('show');
  },

  /* ---------------- per-frame HUD ---------------- */
  set(id, val, prop = 'textContent') {
    if (this.last[id] === val) return;
    this.last[id] = val;
    this.el[id][prop] = val;
  },
  update(dt, t) {
    this.renderVote();
    // money roll
    if (G.money < this.moneyDisp) { this.moneyDisp = G.money; this.moneyFlashT = 0.5; }
    else if (G.money > this.moneyDisp) this.moneyDisp = Math.min(G.money, this.moneyDisp + Math.max((G.money - this.moneyDisp) * dt * 3.2, 1 + (G.money - this.moneyDisp) * 0.004));
    this.moneyFlashT = Math.max(0, this.moneyFlashT - dt);
    this.set('money-val', money(this.moneyDisp));
    const rolling = G.money > this.moneyDisp + 0.5;
    if (this.last.rolling !== rolling) { this.last.rolling = rolling; this.el['money-val'].classList.toggle('rolling', rolling); }
    const fl = this.moneyFlashT > 0;
    if (this.last.mflash !== fl) { this.last.mflash = fl; this.el['money-val'].classList.toggle('spent', fl); }
    let bag = 0; for (const k in G.inv) bag += G.inv[k].v;
    this.set('bag-val', money(bag * sellMult()));
    // level, XP and rebirth boost
    this.set('lvl-val', `LV ${G.level}`);
    const xpw = `${G.level >= MAX_LEVEL ? 100 : clamp((G.xp / xpNeed(G.level)) * 100, 0, 100).toFixed(1)}%`;
    if (this.last.xpw !== xpw) { this.last.xpw = xpw; this.el['xp-fill'].style.width = xpw; }
    this.set('cr-val', G.rebirths > 0 ? `x${rebirthText(rebirthMult())}` : '');
    const rd = Progress.ready();
    if (this.last.rd !== rd) { this.last.rd = rd; this.el['ct-badge'].hidden = !rd; this.el['ct-badge'].textContent = rd; this.el['ct-badge'].parentNode.classList.toggle('alert', rd > 0); }
    // depth
    const P = Player, depthRow = P.inElev >= 0 ? Math.max(0, Math.round(Elevators.cars[P.inElev].y) + 1) : Math.max(0, Math.floor(P.y / TILE));
    this.set('depth-val', fmtNum(depthRow));
    const px = World.plotOfX(Math.floor(P.x / TILE));
    const where = P.x < 0 ? 'MINING TOWN' : Net.whereName() || (px >= 0 ? `PLOT ${px + 1} · ${PLOTS[px].name.toUpperCase()}` : 'FRONTIER');
    // online room badge
    const chip = Net.state === 'in' ? `${Net.code} · ${Net.mode === 'shared' ? 'Shared mine' : 'Own plots'} · ${Net.playerCount()}/${NET_MAX}` : '';
    if (this.last.chip !== chip) {
      this.last.chip = chip;
      const c = document.getElementById('net-chip');
      if (c) { c.hidden = !chip; c.querySelector('span').textContent = chip; }
    }
    this.set('plot-name', where);
    this.renderGift(chip);
    this.set('layer-name', depthRow <= 0 ? 'Surface' : World.layerName(depthRow));
    // tool card
    const ti = G.equipped;
    if (this.last.tool !== ti) { this.last.tool = ti; this.el['tool-icon'].src = Icons.tool(ti, 56); }
    this.set('tool-name', TOOLS[ti].name);
    this.set('tool-stats', `${fmtStat(toolDps(ti, G.up.strength))} dmg/s${WEAPONS[G.weapon] ? ` · ${WEAPONS[G.weapon].name} out` : ''}`);
    // machines
    this.machT = (this.machT || 0) - dt;
    if (this.machT <= 0) { this.machT = 0.5; this.renderMachines(); }
    // prompt
    const it = Game.interaction;
    const ptxt = it ? it.text : '';
    if (this.last.prompt !== ptxt) {
      this.last.prompt = ptxt;
      this.el.prompt.hidden = !it;
      this.el['prompt-text'].textContent = ptxt;
      this.el.prompt.classList.toggle('nokey', !!(it && it.hint));
    }
    // elevator UI
    const inE = P.inElev >= 0;
    if (this.last.inE !== inE) { this.last.inE = inE; this.el['elevator-ui'].hidden = !inE;  }
    if (inE) {
      const c = Elevators.cars[P.inElev], max = Math.max(1, World.plots[P.inElev].maxDug + 1);
      this.set('ev-depth', fmtNum(Math.max(0, Math.round(c.y) + 1)));
      this.set('ev-plot', `ELEVATOR · PLOT ${P.inElev + 1}`);
      this.el['ev-car'].style.top = `${clamp((c.y + 1) / max, 0, 1) * 100}%`;
    }
    // discovery banner gem
    if (this.discT > 0) {
      this.discT -= dt;
      const cv = this.el['disc-gem'], x = cv.getContext('2d');
      x.clearRect(0, 0, cv.width, cv.height);
      const m = this.discMat;
      const g = x.createRadialGradient(70, 70, 4, 70, 70, 70); g.addColorStop(0, rgba(m.c1, 0.6)); g.addColorStop(1, rgba(m.c1, 0));
      x.fillStyle = g; x.fillRect(0, 0, 140, 140);
      x.save(); x.translate(70, 70); x.rotate(t * 0.4);
      x.fillStyle = rgba(m.c3, 0.25); for (let i = 0; i < 8; i++) { x.rotate(TAU / 8); x.beginPath(); x.moveTo(0, 0); x.lineTo(-6, -70); x.lineTo(6, -70); x.fill(); }
      x.restore();
      Gem3D.draw(x, 70, 72, 40, m, t * 2.2);
      if (this.discT <= 0) { this.el.discovery.classList.add('hide'); setTimeout(() => { if (this.discT <= 0) this.el.discovery.hidden = true; }, 400); }
    }
    // panel live refresh
    this.panelT -= dt;
    if (this.panel && this.panelT <= 0) { this.panelT = 0.3; this.renderPanel(); }
    // sound button
    const ic = G.settings.mute ? 'muted' : 'sound';
    if (this.last.snd !== ic) { this.last.snd = ic; this.el['btn-sound'].querySelector('svg').outerHTML = ICON[ic]; }
    // minimap
    this.mapT = (this.mapT || 0) - dt;
    if (this.mapT <= 0) { this.mapT = 0.1; this.drawMinimap(t); }
  },
  /* countdown to the one-time welcome gift (counts real play time only) */
  renderGift(roomChip) {
    const show = G.started && !G.bonus;
    if (this.last.gift !== show) {
      this.last.gift = show;
      document.getElementById('gift-chip').hidden = !show;
      document.getElementById('game').classList.toggle('has-gift', show);
      if (show) document.querySelector('#gift-chip .g-ico').innerHTML = ICON.gift;
    }
    if (this.last.room !== !!roomChip) { this.last.room = !!roomChip; document.getElementById('game').classList.toggle('has-room', !!roomChip); }
    if (!show) return;
    const left = Math.max(0, BONUS_AFTER - G.stats.playTime);
    const txt = left > 0 ? fmtClock(left) : Net.stash ? 'Back home' : 'Ready!';
    this.set('gift-time', txt);
    const w = `${((1 - left / BONUS_AFTER) * 100).toFixed(1)}%`;
    if (this.last.giftW !== w) { this.last.giftW = w; document.getElementById('gift-fill').style.width = w; }
    const ready = left <= 0;
    if (this.last.giftReady !== ready) { this.last.giftReady = ready; document.getElementById('gift-chip').classList.toggle('ready', ready); }
  },
  renderMachines() {
    const ms = Net.teamGuest() ? Net.teamMl : G.machines;
    let html;
    if (!ms.length) html = `<div class="m-empty">No Auto-Miners yet.<br><span>The Workshop sells them for ${money(MACHINE_MODELS[0].price)}.</span></div>`;
    else html = ms.map((m) => {
      const M = MACHINE_MODELS[m.mk];
      let st, cls = '';
      if (m.state === 'working') { st = `Plot ${m.plot + 1} · ${fmtNum(World.plots[m.plot].clearedTo)} m`; cls = 'on'; }
      else if (m.state === 'lowering' || m.state === 'starting') { st = 'Starting up…'; cls = 'warm'; }
      else if (m.state === 'carried' || m.state === 'raising') { st = 'Carried · press E at a plot'; cls = 'warm'; }
      else if (m.state === 'away') st = 'Carried by a friend';
      else st = 'In storage at the Workshop';
      const rate = m.state === 'working' && m.rate > 0 ? `<b>+${moneyShort(m.rate * sellMult())}/s</b>` : '';
      return `<div class="m-row ${cls}"><i></i><div><div class="m-name">${M.name.replace('Auto-Miner ', '')}</div><div class="m-st">${st}</div></div>${rate}</div>`;
    }).join('');
    if (this.last.mach !== html) { this.last.mach = html; this.el['mach-list'].innerHTML = html; }
  },

  /* ---------------- minimap ---------------- */
  mapX(wxTiles) { const cv = this.el.minimap; return 8 + ((wxTiles - HUB_LEFT) / (WORLD_RIGHT - HUB_LEFT)) * (cv.width - 16); },
  drawMinimap(t) {
    const cv = this.el.minimap, x = cv.getContext('2d'), W = cv.width, H = cv.height;
    x.clearRect(0, 0, W, H);
    const gy = 34;
    x.fillStyle = 'rgba(80,140,70,0.55)'; x.fillRect(8, gy, W - 16, 3);
    // hub buildings
    Object.values(BUILDINGS).forEach((B) => {
      const a = this.mapX(B.x), b = this.mapX(B.x + B.w);
      x.fillStyle = B.key === 'sell' ? '#3dff7a' : B.key === 'shop' ? '#ffb43a' : B.key === 'workshop' ? '#7fb2ff' : B.key === 'armory' ? '#ff5d5d' : '#62f0ff';
      x.fillRect(a, gy - 10, b - a, 10);
    });
    // plots
    for (let p = 0; p < PLOT_COUNT; p++) {
      const a = this.mapX(World.x0(p) + 0.5), b = this.mapX(World.x0(p) + PLOT_W - 0.5);
      const own = p < G.plotsOwned;
      x.fillStyle = own ? PLOTS[p].flag : 'rgba(120,130,145,0.35)';
      x.fillRect(a, gy - 6, b - a, 6);
      if (own) {
        const d = clamp((World.plots[p].maxDug + 1) / 400, 0, 1);
        x.fillStyle = 'rgba(255,255,255,0.18)'; x.fillRect(a + (b - a) / 2 - 2, gy + 4, 4, 22);
        x.fillStyle = PLOTS[p].flag; x.fillRect(a + (b - a) / 2 - 2, gy + 4, 4, Math.max(1, 22 * d));
      } else if (p === G.plotsOwned) {
        x.fillStyle = '#ffb43a'; x.fillRect(a - 1, gy - 14, 2, 16);
      }
      x.fillStyle = own ? '#e8eef5' : '#6b7685'; x.font = '900 10px Nunito, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
      x.fillText(String(p + 1), (a + b) / 2, gy - 9);
    }
    for (const m of G.machines) {
      if (m.plot < 0 || m.state === 'storage') continue;
      const mx = this.mapX(m.x / TILE);
      x.fillStyle = Math.sin(t * 6) > 0 ? '#ffd76a' : '#b8860b'; x.beginPath(); x.arc(mx, gy + 8, 3, 0, TAU); x.fill();
    }
    if (G.nav) { const nx = this.mapX(G.nav.x / TILE); x.fillStyle = '#ffb43a'; x.beginPath(); x.moveTo(nx - 5, 4); x.lineTo(nx + 5, 4); x.lineTo(nx, 12); x.fill(); }
    const pxm = this.mapX(Player.x / TILE), pym = gy - 2 + clamp(Player.y / TILE / 400, 0, 1) * 26;
    x.fillStyle = '#ffffff'; x.strokeStyle = '#1b1f26'; x.lineWidth = 2;
    x.beginPath(); x.arc(pxm, pym, 4.5 + Math.sin(t * 6), 0, TAU); x.fill(); x.stroke();
  },
  mapClick(e) {
    const r = this.el.minimap.getBoundingClientRect();
    const mx = ((e.clientX - r.left) / r.width) * this.el.minimap.width;
    const wx = HUB_LEFT + ((mx - 8) / (this.el.minimap.width - 16)) * (WORLD_RIGHT - HUB_LEFT);
    let best = null, bd = 1e9;
    const consider = (key, x) => { const d = Math.abs(x - wx); if (d < bd) { bd = d; best = key; } };
    Object.values(BUILDINGS).forEach((B) => consider(B.key, B.x + B.w / 2));
    for (let p = 0; p < G.plotsOwned; p++) consider('plot' + p, World.x0(p) + PLOT_W / 2);
    if (G.plotsOwned < PLOT_COUNT) consider('gate', World.x0(G.plotsOwned));
    if (best) { Sfx.init(); Sfx.uiClick(); Game.setNavTo(best); }
  },
};
