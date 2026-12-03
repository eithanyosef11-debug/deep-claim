'use strict';
/* ==========================================================================
   Deep Claim — phone & tablet controls.
   Switches on only for touch screens (or the first time someone touches the
   screen). PC play with keyboard and mouse is untouched.
   - thumb pad (bottom left): walk / dig sideways, dig down, climb or dig up;
     push it to the edge to run
   - jump button and a "use" button (sell, buy, elevator, install...) bottom right
   - tap and hold a block to dig it, like holding the mouse on PC
   ========================================================================== */

const Touch = {
  on: false, padId: null, el: {}, dir: '', lastReady: null,

  init() {
    const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    if (coarse) this.enable();
    window.addEventListener('touchstart', () => this.enable(), { once: true, passive: true });
  },

  enable() {
    if (this.on) return;
    this.on = true;
    document.documentElement.classList.add('touch');
    this.build();
    const keys = document.querySelector('.t-keys');
    if (keys) keys.innerHTML = '<span><b>Pad</b> walk &amp; dig</span><span>Push to the edge to <b>run</b></span><span><b>Tap &amp; hold</b> a block to dig</span><span><b>Jump</b> &amp; <b>Use</b> buttons on the right</span>';
    const hint = document.querySelector('.ev-hint');
    if (hint) hint.textContent = 'Push the pad up / down to ride';
    window.dispatchEvent(new Event('resize'));
    if (UI.panel) UI.renderPanel(true);
  },

  build() {
    const wrap = document.createElement('div');
    wrap.id = 'touch';
    wrap.innerHTML = `
      <div id="t-pad" aria-label="Move and dig"><div class="t-ring"></div><i class="t-arrow l"></i><i class="t-arrow r"></i><i class="t-arrow u"></i><i class="t-arrow d"></i><div id="t-knob"></div></div>
      <button id="t-act" aria-label="Use"><svg viewBox="0 0 24 24"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12"/><path d="M11 11V4a1.5 1.5 0 0 1 3 0v7"/><path d="M14 11V5.5a1.5 1.5 0 0 1 3 0V13"/><path d="M17 9.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1a7 7 0 0 1-5.6-2.8L3.3 15a1.6 1.6 0 0 1 2.4-2.1L8 15"/></svg><span>Use</span></button>
      <button id="t-jump" aria-label="Jump"><svg viewBox="0 0 24 24"><path d="M12 19V6"/><path d="M5.5 11.5 12 5l6.5 6.5"/></svg><span>Jump</span></button>`;
    document.getElementById('hud').appendChild(wrap);
    ['t-pad', 't-knob', 't-act', 't-jump'].forEach((id) => { this.el[id] = document.getElementById(id); });

    const pad = this.el['t-pad'];
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault(); Sfx.init();
      this.padId = e.pointerId;
      try { pad.setPointerCapture(e.pointerId); } catch (err) { /* old browser */ }
      this.padMove(e);
    });
    pad.addEventListener('pointermove', (e) => { if (e.pointerId === this.padId) this.padMove(e); });
    const padEnd = (e) => { if (e.pointerId === this.padId) { this.padId = null; this.setDir(0, 0, 0); } };
    pad.addEventListener('pointerup', padEnd);
    pad.addEventListener('pointercancel', padEnd);
    pad.addEventListener('lostpointercapture', padEnd);

    this.hold(this.el['t-jump'], () => this.key('jump', true), () => this.key('jump', false));
    this.hold(this.el['t-act'], () => { Input.pressedSet.add('interact'); }, () => {});

    // the floating prompt pill is tappable too
    const prompt = document.getElementById('prompt');
    prompt.addEventListener('pointerdown', (e) => { e.preventDefault(); Input.pressedSet.add('interact'); this.buzz(8); });

    // turning the phone (the "turn sideways" screen covers it while upright): let go of every control
    const release = () => { this.padId = null; this.setDir(0, 0, 0); this.key('jump', false); Input.mouse.down = false; };
    window.addEventListener('orientationchange', release);
    if (window.matchMedia) { const mq = matchMedia('(orientation: portrait)'); if (mq.addEventListener) mq.addEventListener('change', release); }
    const tick = () => { this.update(); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  },

  hold(btn, down, up) {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault(); Sfx.init();
      btn.classList.add('down'); down(); this.buzz(6);
      try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    const end = () => { btn.classList.remove('down'); up(); };
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
    btn.addEventListener('lostpointercapture', end);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  },

  key(a, v) {
    if (v && !Input.keys[a]) Input.pressedSet.add(a);
    Input.keys[a] = v;
  },

  padMove(e) {
    const r = this.el['t-pad'].getBoundingClientRect();
    const R = r.width / 2;
    let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R);
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(d, R * 0.62) / d;
    this.el['t-knob'].style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    this.setDir(dx / R, dy / R, d / R);
  },

  /* four clear directions (no accidental diagonals); far push = run */
  setDir(nx, ny, mag) {
    let dir = '';
    if (mag > 0.3) dir = Math.abs(nx) >= Math.abs(ny) ? (nx < 0 ? 'left' : 'right') : (ny < 0 ? 'up' : 'down');
    if (!mag) this.el['t-knob'].style.transform = '';
    for (const a of ['left', 'right', 'up', 'down']) this.key(a, a === dir);
    this.key('sprint', (dir === 'left' || dir === 'right') && mag > 0.85);
    if (dir !== this.dir) {
      this.dir = dir;
      this.el['t-pad'].dataset.dir = dir;
      if (dir) this.buzz(4);
    }
  },

  update() {
    // the Use button lights up whenever there is something to use
    const ready = !!(G.started && Game.interaction);
    if (ready !== this.lastReady) { this.lastReady = ready; this.el['t-act'].classList.toggle('ready', ready); }
    document.documentElement.classList.toggle('in-elev', G.started && Player.inElev >= 0);
  },

  /* short vibrations on phones that support it (Android); off in settings or when muted */
  buzz(p) {
    if (!this.on || G.settings.haptics === false || !navigator.vibrate) return;
    try { navigator.vibrate(p); } catch (e) { /* ignore */ }
  },
};
