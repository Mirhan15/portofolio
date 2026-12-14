/* ============================================================
   KOTA MIRHAN — online race rooms (peer-to-peer, PeerJS)
   One player hosts a room with a 4-letter code; friends join it.
   The host relays every car's state to everyone (star network),
   so no game server of our own is needed.
   ============================================================ */
window.RaceNet = function () {
  'use strict';
  const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
  const PREFIX = 'kota-mirhan-circuit-v1-';
  const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const MAX = 6;
  let peer = null, isHost = false, code = '', myId = '', hostConn = null, racing = false, gen = 0;
  const conns = new Map();          // host only: peer id → connection
  let players = [];                 // [{ id, name, veh: { id, color }, slot, host }]
  const handlers = {};
  const on = (ev, fn) => { handlers[ev] = fn; };
  const emit = (ev, ...a) => { if (handlers[ev]) handlers[ev](...a); };

  let libP = null;
  function load() {
    if (window.Peer) return Promise.resolve();
    if (!libP) libP = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = LIB; s.async = true;
      s.onload = () => (window.Peer ? res() : rej(new Error('lib')));
      s.onerror = () => { libP = null; rej(new Error('lib')); };
      document.head.appendChild(s);
    });
    return libP;
  }
  const newCode = () => Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
  const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  const clean = (s, n) => String(s || '').replace(/[<>&"'`]/g, '').trim().slice(0, n);
  const reason = (e) => {
    const t = e && e.type;
    if (t === 'peer-unavailable') return 'Room tidak ditemukan. Cek lagi kodenya.';
    if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') return 'Tidak bisa terhubung ke server room. Cek koneksi internet.';
    if (t === 'browser-incompatible') return 'Browser ini belum mendukung main online.';
    if (e && e.message === 'lib') return 'Gagal memuat modul online. Cek koneksi internet.';
    if (e && e.message === 'timeout') return 'Waktu habis saat menghubungkan. Coba lagi.';
    return 'Koneksi bermasalah (' + (t || (e && e.message) || 'tidak diketahui') + ').';
  };

  function openPeer(id) {
    return new Promise((res, rej) => {
      let opened = false;
      const p = id ? new window.Peer(id, { debug: 0 }) : new window.Peer({ debug: 0 });
      const to = setTimeout(() => { if (!opened) { p.destroy(); rej(new Error('timeout')); } }, 15000);
      p.on('open', () => { opened = true; clearTimeout(to); res(p); });
      p.on('error', (e) => {
        if (!opened) { clearTimeout(to); p.destroy(); rej(e); return; }
        if (p === peer) emit('error', reason(e));
      });
      p.on('disconnected', () => { if (p === peer && !p.destroyed) try { p.reconnect(); } catch (e) { /* ignore */ } });
    });
  }

  /* ───── host ───── */
  const lobbyMsg = () => ({ t: 'lobby', code, racing, players });
  function sendAll(msg, except) { for (const [id, c] of conns) if (id !== except && c.open) c.send(msg); }
  function shareLobby() { sendAll(lobbyMsg()); emit('lobby', players, code); }
  function drop(id) {
    if (!conns.has(id)) return;
    conns.delete(id);
    players = players.filter(p => p.id !== id);
    sendAll({ t: 'left', id });
    emit('left', id);
    shareLobby();
  }
  function hostData(conn, d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'hello') {
      if (players.some(p => p.id === conn.peer)) return;
      if (racing) { conn.send({ t: 'deny', why: 'Balapan sedang berlangsung. Tunggu sampai selesai lalu gabung lagi.' }); setTimeout(() => conn.close(), 300); return; }
      if (players.length >= MAX) { conn.send({ t: 'deny', why: 'Room sudah penuh (maks. ' + MAX + ' pemain).' }); setTimeout(() => conn.close(), 300); return; }
      const used = new Set(players.map(p => p.slot));
      let slot = 0; while (used.has(slot)) slot++;
      conns.set(conn.peer, conn);
      players.push({ id: conn.peer, name: clean(d.name, 16) || 'Pemain', veh: { id: clean(d.veh && d.veh.id, 12), color: clean(d.veh && d.veh.color, 9) }, slot, host: false });
      conn.send({ t: 'welcome', id: conn.peer });
      shareLobby();
      emit('joined', conn.peer);
    } else if (d.t === 's') {
      if (!conns.has(conn.peer)) return;
      d.id = conn.peer;
      sendAll(d, conn.peer);
      emit('state', d);
    } else if (d.t === 'fin') {
      d.id = conn.peer;
      sendAll(d, conn.peer);
      emit('fin', d);
    } else if (d.t === 'veh') {
      const p = players.find(x => x.id === conn.peer);
      if (p) { p.veh = { id: clean(d.veh && d.veh.id, 12), color: clean(d.veh && d.veh.color, 9) }; shareLobby(); }
    }
  }
  async function host(name, veh) {
    await leave();
    const my = ++gen;
    await load();
    let p = null;
    for (let i = 0; i < 5 && !p; i++) {
      code = newCode();
      try { p = await openPeer(PREFIX + code); } catch (e) { if (!e || e.type !== 'unavailable-id') throw e; }
    }
    if (!p) throw new Error('timeout');
    if (my !== gen) { p.destroy(); return; }
    peer = p; isHost = true; myId = p.id; racing = false;
    players = [{ id: myId, name: clean(name, 16) || 'Host', veh, slot: 0, host: true }];
    p.on('connection', (conn) => {
      conn.on('data', (d) => hostData(conn, d));
      conn.on('close', () => drop(conn.peer));
      conn.on('error', () => drop(conn.peer));
    });
    emit('lobby', players, code);
    return code;
  }

  /* ───── guest ───── */
  async function join(roomCode, name, veh) {
    await leave();
    const my = ++gen;
    code = cleanCode(roomCode);
    if (code.length !== 4) throw new Error('code');
    await load();
    const p = await openPeer(null);
    if (my !== gen) { p.destroy(); return; }
    peer = p; isHost = false; myId = p.id;
    await new Promise((res, rej) => {
      const c = p.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      let ok = false;
      const to = setTimeout(() => { if (!ok) rej(new Error('timeout')); }, 12000);
      p.on('error', (e) => { if (!ok) { clearTimeout(to); rej(e); } });
      c.on('open', () => { ok = true; clearTimeout(to); hostConn = c; c.send({ t: 'hello', name, veh }); res(); });
      c.on('data', (d) => {
        if (!d || typeof d !== 'object') return;
        if (d.t === 'lobby') { players = d.players || []; racing = !!d.racing; emit('lobby', players, code); }
        else if (d.t === 'start') { players = d.players || players; racing = true; emit('start', players); }
        else if (d.t === 's') emit('state', d);
        else if (d.t === 'fin') emit('fin', d);
        else if (d.t === 'left') emit('left', d.id);
        else if (d.t === 'end') { racing = false; emit('end'); }
        else if (d.t === 'deny') { emit('error', d.why); leave(); }
      });
      c.on('close', () => { if (hostConn === c) { hostConn = null; emit('hostLeft'); leave(); } });
    });
  }

  /* ───── both ───── */
  function sendState(s) {
    s.t = 's'; s.id = myId;
    if (isHost) sendAll(s); else if (hostConn && hostConn.open) hostConn.send(s);
  }
  function sendFin(ft) {
    const m = { t: 'fin', id: myId, ft };
    if (isHost) sendAll(m); else if (hostConn && hostConn.open) hostConn.send(m);
  }
  function setVehicle(veh) {
    const me = players.find(p => p.id === myId); if (me) me.veh = veh;
    if (isHost) shareLobby(); else if (hostConn && hostConn.open) hostConn.send({ t: 'veh', veh });
  }
  function startRace() {
    if (!isHost) return;
    racing = true;
    sendAll({ t: 'start', players });
    emit('start', players);
  }
  function endRace() { if (!isHost) return; racing = false; sendAll({ t: 'end' }); shareLobby(); }
  async function leave() {
    gen++;
    if (hostConn) { const c = hostConn; hostConn = null; try { c.close(); } catch (e) { /* ignore */ } }
    for (const c of conns.values()) try { c.close(); } catch (e) { /* ignore */ }
    conns.clear();
    if (peer) { const p = peer; peer = null; try { p.destroy(); } catch (e) { /* ignore */ } }
    players = []; isHost = false; code = ''; myId = ''; racing = false;
  }
  window.addEventListener('pagehide', () => { leave(); });

  return {
    on, host, join, leave, sendState, sendFin, setVehicle, startRace, endRace, cleanCode,
    get active() { return !!peer; }, get isHost() { return isHost; }, get code() { return code; },
    get myId() { return myId; }, get players() { return players; }, MAX
  };
};
