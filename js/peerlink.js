'use strict';
/* ==========================================================================
   Deep Claim — online rooms on the public website (outside Claude).
   Players' browsers talk to each other directly (WebRTC through PeerJS's
   free broker, no accounts). The host's browser relays everyone's state.
   This gives Net the same small "room" interface Claude's live room has:
   presence(patch), peers(), onPeers(fn), join(name) and leave().
   ========================================================================== */

const PEER_LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const PEER_NS = 'deepclaim1-';
const PUB_SLOTS = 20;

const PeerLink = {
  load() {
    if (window.Peer) return Promise.resolve(true);
    return new Promise((res) => {
      const s = document.createElement('script');
      s.src = PEER_LIB; s.async = true;
      s.onload = () => res(!!window.Peer);
      s.onerror = () => res(false);
      document.head.appendChild(s);
      setTimeout(() => res(!!window.Peer), 12000);
    });
  },
  newPeer(id) { return id ? new window.Peer(id, { debug: 0 }) : new window.Peer({ debug: 0 }); },
  /* wait for a peer to reach the broker; rejects with the broker's error type */
  opened(peer, ms = 9000) {
    return new Promise((res, rej) => {
      const t = setTimeout(() => rej({ code: 'timeout' }), ms);
      peer.once('open', () => { clearTimeout(t); res(); });
      peer.once('error', (e) => { clearTimeout(t); rej({ code: e && e.type || 'error' }); });
    });
  },

  /* ---------------- the lobby: public room list ---------------- */
  lobby() {
    const L = {
      isPeer: true, subs: new Set(), slotPeer: null, slotH: null, claiming: false,
      listPeer: null, found: new Map(), active: () => false, pollT: null,
      presence(patch) {
        const h = patch && patch.h ? patch.h : null;
        L.slotH = h;
        if (h && !L.slotPeer && !L.claiming) L.claimSlot();
        if (!h && L.slotPeer) { try { L.slotPeer.destroy(); } catch (e) { /* ignore */ } L.slotPeer = null; }
        return Promise.resolve();
      },
      // a public host holds one of a few well-known ids; anyone asking it gets the room card
      async claimSlot() {
        L.claiming = true;
        for (let k = 0; k < PUB_SLOTS && L.slotH && !L.slotPeer; k++) {
          const p = PeerLink.newPeer(PEER_NS + 'pub-' + k);
          try {
            await PeerLink.opened(p, 6000);
            if (!L.slotH) { p.destroy(); break; }
            L.slotPeer = p;
            p.on('connection', (c) => {
              c.on('open', () => { try { c.send({ t: 'h', h: L.slotH }); } catch (e) { /* ignore */ } setTimeout(() => c.close(), 1500); });
            });
            p.on('error', () => {});
          } catch (e) { try { p.destroy(); } catch (e2) { /* ignore */ } }
        }
        L.claiming = false;
      },
      onPeers(fn) {
        L.subs.add(fn);
        if (!L.pollT) L.pollT = setInterval(() => { if (L.active()) L.poll(); }, 6000);
        return () => L.subs.delete(fn);
      },
      async poll() {
        if (L.polling) return;
        L.polling = true;
        try {
          if (!L.listPeer || L.listPeer.destroyed || L.listPeer.disconnected) {
            if (L.listPeer) try { L.listPeer.destroy(); } catch (e) { /* ignore */ }
            L.listPeer = PeerLink.newPeer();
            L.listPeer.on('error', () => {});
            await PeerLink.opened(L.listPeer, 8000);
          }
          const seen = new Map();
          await Promise.all(Array.from({ length: PUB_SLOTS }, (_, k) => new Promise((res) => {
            const id = PEER_NS + 'pub-' + k;
            if (L.slotPeer && L.slotPeer.id === id) { res(); return; }
            let done = false;
            const fin = () => { if (!done) { done = true; try { c.close(); } catch (e) { /* ignore */ } res(); } };
            const c = L.listPeer.connect(id, { serialization: 'json' });
            c.on('data', (d) => { if (d && d.t === 'h' && d.h) seen.set(id, d.h); fin(); });
            c.on('error', fin); c.on('close', fin);
            setTimeout(fin, 4000);
          })));
          L.found = seen;
          const peers = [...seen].map(([id, h]) => ({ peer: id, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: { h }, updatedAt: Date.now() }));
          L.subs.forEach((fn) => { try { fn({ peers, joined: [], left: [], updated: [] }); } catch (e) { console.error(e); } });
        } catch (e) { /* broker busy: try again next round */ }
        L.polling = false;
      },
      join(name, opts) { return PeerLink.room(name, !!(opts && opts.host)); },
    };
    return L;
  },

  /* ---------------- a game room: host relays, guests connect to the host ---------------- */
  async room(name, asHost) {
    const hostId = PEER_NS + 'room-' + name;
    const states = new Map(), conns = new Map(), subs = new Set(), errs = new Set();
    let me = null, peer = null, hostConn = null, left = false, snap = Object.freeze([]), pend = false, kaT = null;
    // "still here" every 2 s, on a timer (it keeps running with the window in the background,
    // unlike the game loop): someone silent for 20 s has really gone
    const KA_EVERY = 2000, KA_DEAD = 20000, seen = new Map();
    const merge = (obj, patch) => { for (const k in patch) { if (patch[k] === null) delete obj[k]; else obj[k] = patch[k]; } };
    const rebuild = () => {
      snap = Object.freeze([...states].map(([id, pr]) => Object.freeze({ peer: id, by: null, isMe: id === me, sameTab: id === me, kind: 'viewer', guest: false, presence: Object.freeze({ ...pr }), updatedAt: Date.now() })));
    };
    const notify = () => {
      if (pend) return;
      pend = true;
      setTimeout(() => { pend = false; if (left) return; rebuild(); subs.forEach((fn) => { try { fn({ peers: snap, joined: [], left: [], updated: [] }); } catch (e) { console.error(e); } }); }, 16);
    };
    const fail = (code) => { if (left) return; errs.forEach((fn) => { try { fn({ code, message: code }); } catch (e) { /* ignore */ } }); };

    if (asHost) {
      peer = PeerLink.newPeer(hostId);
      await PeerLink.opened(peer).catch((e) => { try { peer.destroy(); } catch (e2) { /* ignore */ } throw e; });
      me = hostId; states.set(me, {});
      peer.on('connection', (c) => {
        c.on('open', () => {
          conns.set(c.peer, c); states.set(c.peer, states.get(c.peer) || {});
          c.send({ t: 'all', list: [...states] });
          notify();
        });
        c.on('data', (d) => {
          seen.set(c.peer, Date.now());
          if (!d || d.t !== 'p' || typeof d.patch !== 'object' || JSON.stringify(d.patch).length > 6000) return;
          const st = states.get(c.peer) || {}; merge(st, d.patch); states.set(c.peer, st);
          for (const [id, o] of conns) if (id !== c.peer && o.open) o.send({ t: 'p', peer: c.peer, patch: d.patch });
          notify();
        });
        const gone = () => { if (!conns.has(c.peer)) return; conns.delete(c.peer); states.delete(c.peer); for (const o of conns.values()) if (o.open) o.send({ t: 'bye', peer: c.peer }); notify(); };
        c.on('close', gone); c.on('error', gone);
        c.gone = gone;
      });
      kaT = setInterval(() => {
        const now = Date.now();
        for (const [id, o] of conns) {
          if (o.open) try { o.send({ t: 'ka' }); } catch (e) { /* ignore */ }
          if (now - (seen.get(id) || now) > KA_DEAD) { try { o.close(); } catch (e) { /* ignore */ } if (o.gone) o.gone(); }
          else if (!seen.has(id)) seen.set(id, now);
        }
      }, KA_EVERY);
      // losing the link to PeerJS's broker only stops NEW friends from finding the room:
      // everyone already in talks to us directly, so keep the room open and keep retrying
      const retry = () => { if (left || peer.destroyed || !peer.disconnected) return; try { peer.reconnect(); } catch (e) { /* ignore */ } setTimeout(retry, 5000); };
      peer.on('disconnected', () => setTimeout(retry, 500));
      peer.on('error', () => setTimeout(retry, 2000));
    } else {
      peer = PeerLink.newPeer();
      await PeerLink.opened(peer).catch((e) => { try { peer.destroy(); } catch (e2) { /* ignore */ } throw e; });
      me = peer.id; states.set(me, {});
      await new Promise((res, rej) => {
        const t = setTimeout(() => rej({ code: 'no_room' }), 10000);
        peer.on('error', (e) => { if (e && e.type === 'peer-unavailable') { clearTimeout(t); rej({ code: 'no_room' }); } });
        hostConn = peer.connect(hostId, { serialization: 'json', reliable: true });
        hostConn.on('open', () => { clearTimeout(t); res(); });
      }).catch((e) => { try { peer.destroy(); } catch (e2) { /* ignore */ } throw e; });
      seen.set(hostId, Date.now());
      hostConn.on('data', (d) => {
        seen.set(hostId, Date.now());
        if (!d) return;
        if (d.t === 'all' && Array.isArray(d.list)) { for (const [id, pr] of d.list) if (id !== me && pr && typeof pr === 'object') states.set(id, pr); }
        else if (d.t === 'p' && d.peer && d.peer !== me && typeof d.patch === 'object') { const st = states.get(d.peer) || {}; merge(st, d.patch); states.set(d.peer, st); }
        else if (d.t === 'bye' && d.peer !== me) states.delete(d.peer);
        else return;
        notify();
      });
      // guests hear the host as the peer whose id is the room's
      const lost = () => { if (left) return; states.delete(hostId); notify(); fail('host_left'); };
      hostConn.on('close', lost); hostConn.on('error', lost);
      kaT = setInterval(() => {
        if (hostConn.open) try { hostConn.send({ t: 'ka' }); } catch (e) { /* ignore */ }
        if (Date.now() - seen.get(hostId) > KA_DEAD) { clearInterval(kaT); lost(); }
      }, KA_EVERY);
    }
    notify();

    return {
      name,
      presence(patch) {
        if (left) return Promise.reject({ code: 'invalid_argument' });
        merge(states.get(me), patch);
        if (asHost) { for (const o of conns.values()) if (o.open) o.send({ t: 'p', peer: me, patch }); }
        else if (hostConn && hostConn.open) hostConn.send({ t: 'p', patch });
        notify();
        return Promise.resolve();
      },
      peers() { return snap; },
      onPeers(fn, onErr) { subs.add(fn); if (onErr) errs.add(onErr); setTimeout(() => { rebuild(); fn({ peers: snap, joined: [], left: [], updated: [] }); }, 0); return () => { subs.delete(fn); if (onErr) errs.delete(onErr); }; },
      connected() { return !left && !!peer && !peer.disconnected; },
      leave() { left = true; clearInterval(kaT); subs.clear(); errs.clear(); try { peer.destroy(); } catch (e) { /* ignore */ } return Promise.resolve(); },
    };
  },
};
