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
  // STUN finds each player's public address. Players behind strict networks (some mobile data,
  // office / school Wi-Fi) also need a TURN relay: add one here, e.g. from a free Metered.ca account:
  //   { urls: 'turn:YOUR-APP.metered.live:80', username: '…', credential: '…' }
  const TURN = [];
  const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }].concat(TURN, window.MIRHAN_TURN || []);
  const OPTS = { debug: 0, config: { iceServers: ICE } };
  let peer = null, isHost = false, code = '', myId = '', hostConn = null, racing = false, gen = 0, track = '';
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
    if (e && e.message === 'nohost') return 'Host tidak menjawab.';
    if (e && e.message === 'ice') return 'Jaringan memblokir koneksi langsung.';
    return 'Koneksi bermasalah (' + (t || (e && e.message) || 'tidak diketahui') + ').';
  };

  function openPeer(id) {
    return new Promise((res, rej) => {
      let opened = false;
      const p = id ? new window.Peer(id, OPTS) : new window.Peer(OPTS);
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
  const lobbyMsg = () => ({ t: 'lobby', code, racing, players, track });
  function sendAll(msg, except) { for (const [id, c] of conns) if (id !== except && c.open) c.send(msg); }
  function shareLobby() { sendAll(lobbyMsg()); emit('lobby', players, code, track); }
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
    let fatal = null, iceSeen = false;
    p.on('error', (e) => { if (e && e.type === 'peer-unavailable') fatal = e; });
    const TRIES = 4;
    for (let k = 1; ; k++) {
      if (my !== gen) return;
      try { await attempt(p, name, veh, k); return; }
      catch (e) {
        if (my !== gen) return;
        if (fatal) throw fatal;
        if (e.message === 'ice') iceSeen = true;
        if (k >= TRIES) throw new Error(iceSeen ? 'ice' : 'nohost');
        emit('status', 'Belum tersambung, mencoba lagi (' + (k + 1) + '/' + TRIES + ')…');
      }
    }
  }
  function attempt(p, name, veh, k) {
    return new Promise((res, rej) => {
      const c = p.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      let ok = false, done = false;
      const fail = (why) => { if (ok || done) return; done = true; clearTimeout(to); try { c.close(); } catch (e) { /* ignore */ } rej(new Error(why)); };
      // no answer at all → the host page is closed or asleep; an answer but no route → the network blocks it
      const to = setTimeout(() => {
        const pc = c.peerConnection, st = pc && pc.iceConnectionState;
        fail(st === 'failed' || st === 'checking' || st === 'disconnected' ? 'ice' : 'nohost');
      }, 6000 + k * 2500);
      const watch = setInterval(() => {
        const pc = c.peerConnection; if (!pc) return;
        clearInterval(watch);
        pc.addEventListener('iceconnectionstatechange', () => { if (pc.iceConnectionState === 'failed') fail('ice'); });
      }, 100);
      setTimeout(() => clearInterval(watch), 20000);
      c.on('error', () => fail('nohost'));
      p.on('error', (e) => { if (e && e.type === 'peer-unavailable') fail('nohost'); });
      c.on('open', () => { if (done) { c.close(); return; } ok = true; clearTimeout(to); clearInterval(watch); hostConn = c; c.send({ t: 'hello', name, veh }); res(); });
      c.on('data', (d) => {
        if (!d || typeof d !== 'object') return;
        if (d.t === 'lobby') { players = d.players || []; racing = !!d.racing; track = clean(d.track, 12); emit('lobby', players, code, track); }
        else if (d.t === 'start') { players = d.players || players; racing = true; if (d.track) track = clean(d.track, 12); emit('start', players, track); }
        else if (d.t === 's') emit('state', d);
        else if (d.t === 'fin') emit('fin', d);
        else if (d.t === 'left') emit('left', d.id);
        else if (d.t === 'end') { racing = false; emit('end'); }
        else if (d.t === 'deny') { emit('error', d.why); leave(); }
      });
      c.on('close', () => { if (hostConn === c) { hostConn = null; emit('hostLeft'); leave(); } });
    });
  }
  // a phone puts the page to sleep when you switch apps (e.g. to share the link): reconnect on return
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !peer || peer.destroyed) return;
    if (peer.disconnected) try { peer.reconnect(); } catch (e) { /* ignore */ }
  });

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
    sendAll({ t: 'start', players, track });
    emit('start', players, track);
  }
  function setTrack(id) { if (!isHost) return; track = clean(id, 12); shareLobby(); }
  function endRace() { if (!isHost) return; racing = false; sendAll({ t: 'end' }); shareLobby(); }
  async function leave() {
    gen++;
    if (hostConn) { const c = hostConn; hostConn = null; try { c.close(); } catch (e) { /* ignore */ } }
    for (const c of conns.values()) try { c.close(); } catch (e) { /* ignore */ }
    conns.clear();
    if (peer) { const p = peer; peer = null; try { p.destroy(); } catch (e) { /* ignore */ } }
    players = []; isHost = false; code = ''; myId = ''; racing = false; track = '';
  }
  window.addEventListener('pagehide', () => { leave(); });

  return {
    on, host, join, leave, sendState, sendFin, setVehicle, setTrack, startRace, endRace, cleanCode,
    get active() { return !!peer; }, get isHost() { return isHost; }, get code() { return code; },
    get myId() { return myId; }, get track() { return track; }, get players() { return players; }, MAX
  };
};
