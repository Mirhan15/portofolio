/* ============================================================
   KOTA MIRHAN — Mirhan Circuit
   A 3-lap race against 3 AI cars on a closed track.
   Units: "px" like the city (S = 0.05 px → 3D units).
   ============================================================ */
window.CityRace = function (api) {
  'use strict';
  const { THREE, $, mat, canvasTex, rrect, clamp, wrapAng } = api;
  const camera = api.camera, renderer = api.renderer;
  const S = 0.05, X = (v) => v * S;
  const TW = 190, LAPS = 3, N = 1200;
  const BEST_KEY = 'mirhan-circuit-best';

  /* ───────── track spline ───────── */
  const CP = [[0, 0], [1200, 0], [1800, 100], [2100, 450], [1950, 850], [1500, 950], [1250, 1250], [1450, 1650], [1250, 2000], [600, 2050], [150, 1800], [350, 1400], [50, 1050], [-450, 1150], [-800, 900], [-750, 400], [-400, 100]];
  const curve = new THREE.CatmullRomCurve3(CP.map(([x, y]) => new THREE.Vector3(x, 0, y)), true, 'centripetal');
  const pts = curve.getSpacedPoints(N).slice(0, N);
  const T = [];                // samples: {x, y, tx, ty (tangent), nx, ny (left normal), s (dist), k (curvature)}
  let L = 0;
  for (let i = 0; i < N; i++) {
    const p = pts[i], q = pts[(i + 1) % N];
    const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
    T.push({ x: p.x, y: p.z, tx: dx / d, ty: dz / d, nx: dz / d, ny: -dx / d, s: L, k: 0 });
    L += d;
  }
  const SEG = L / N;
  for (let i = 0; i < N; i++) {
    const a = T[(i - 8 + N) % N], b = T[(i + 8) % N];
    T[i].k = Math.abs(wrapAng(Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx))) / (16 * SEG);
  }
  // corner speed: look ahead and take the tightest curvature
  const vmax = T.map((_, i) => { let k = 0; for (let j = 0; j < 60; j += 3) k = Math.max(k, T[(i + j) % N].k); return clamp(1.75 / Math.max(k, 1e-5), 300, 690); });
  const nearest = (x, y, hint, win) => {
    let best = hint, bd = 1e18;
    if (hint < 0) { for (let i = 0; i < N; i += 4) { const d = (T[i].x - x) ** 2 + (T[i].y - y) ** 2; if (d < bd) { bd = d; best = i; } } hint = best; win = 8; }
    for (let j = -win; j <= win; j++) { const i = (hint + j + N) % N, d = (T[i].x - x) ** 2 + (T[i].y - y) ** 2; if (d < bd) { bd = d; best = i; } }
    return best;
  };
  const lateral = (x, y, i) => (x - T[i].x) * T[i].nx + (y - T[i].y) * T[i].ny;

  /* ───────── scene ───────── */
  const scene = new THREE.Scene();
  const SKY = '#8fd3ff';
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 110, 260);
  const sky = api.makeSky ? api.makeSky(560) : null;
  if (sky) { scene.add(sky); scene.background = new THREE.Color('#bfdcec'); scene.fog.color.set('#bfdcec'); }
  if (api.envTex) scene.environment = api.envTex;
  scene.add(new THREE.HemisphereLight('#e0f2fe', '#4d7c0f', api.envTex ? 0.3 : 1.1));
  const sun = new THREE.DirectionalLight('#fff1d6', api.envTex ? 2.6 : 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(api.coarse ? 1024 : 2048, api.coarse ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 });
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);

  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  T.forEach(p => { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); });
  const CX = (minX + maxX) / 2, CY = (minY + maxY) / 2, GW = maxX - minX + 1400, GH = maxY - minY + 1400;
  const grassTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#5fb84a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) { g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,60,0,0.08)'; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, 0, w / 2, h);
  });
  grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping; grassTex.repeat.set(GW / 300, GH / 300);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(X(GW), X(GH)), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(X(CX), 0, X(CY)); ground.receiveShadow = true; scene.add(ground);

  // ribbon along the track between lateral offsets a..b
  function ribbon(a, b, y, material, vRepeat) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const p = T[i % N];
      pos.push(X(p.x + p.nx * a), y, X(p.y + p.ny * a), X(p.x + p.nx * b), y, X(p.y + p.ny * b));
      const v = (i * SEG) / (vRepeat || 200);
      uv.push(0, v, 1, v);
      if (i < N) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, material); m.receiveShadow = true; scene.add(m);
    return m;
  }
  const asphalt = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#3f4652'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) { g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    g.fillStyle = '#f8fafc'; g.fillRect(6, 0, 6, h); g.fillRect(w - 12, 0, 6, h);
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(w / 2 - 3, 0, 6, h * 0.45);
  });
  asphalt.wrapT = THREE.RepeatWrapping; asphalt.anisotropy = 8;
  ribbon(-TW / 2, TW / 2, 0.03, new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.9 }), 260);
  const curbTex = canvasTex(32, 64, (g, w, h) => { g.fillStyle = '#ef4444'; g.fillRect(0, 0, w, h / 2); g.fillStyle = '#f8fafc'; g.fillRect(0, h / 2, w, h / 2); });
  curbTex.wrapT = THREE.RepeatWrapping; curbTex.magFilter = THREE.NearestFilter;
  const curbM = new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.7 });
  ribbon(TW / 2, TW / 2 + 22, 0.05, curbM, 60); ribbon(-TW / 2 - 22, -TW / 2, 0.05, curbM, 60);
  ribbon(TW / 2 + 22, TW / 2 + 110, 0.02, mat('#d6c49a', { roughness: 1 }), 400);   // gravel run-off
  ribbon(-TW / 2 - 110, -TW / 2 - 22, 0.02, mat('#d6c49a', { roughness: 1 }), 400);

  // barriers (tyre-wall style blocks)
  const BAR = TW / 2 + 130;
  {
    const geo = new THREE.BoxGeometry(1, 0.9, 0.5), cnt = Math.ceil(N / 3) * 2;
    const inst = new THREE.InstancedMesh(geo, mat('#ffffff', { roughness: 0.6 }), cnt);
    const col = new THREE.Color(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(1, 1, 1);
    let n = 0;
    for (let i = 0; i < N; i += 3) for (const side of [1, -1]) {
      const p = T[i];
      q.setFromAxisAngle(up, -Math.atan2(p.ty, p.tx));
      sc.set(X(SEG * 3) + 0.05, 1, 1);
      m4.compose(new THREE.Vector3(X(p.x + p.nx * BAR * side), 0.45, X(p.y + p.ny * BAR * side)), q, sc);
      inst.setMatrixAt(n, m4); inst.setColorAt(n, col.set(((i / 3) | 0) % 2 ? '#ef4444' : '#f8fafc')); n++;
    }
    inst.count = n; inst.castShadow = true; scene.add(inst);
  }

  // start/finish: checkered strip + gantry with start lights
  const S0 = T[0];
  const chk = canvasTex(128, 32, (g, w, h) => { for (let r = 0; r < 2; r++) for (let c = 0; c < 8; c++) { g.fillStyle = (r + c) % 2 ? '#111' : '#fff'; g.fillRect(c * 16, r * 16, 16, 16); } });
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(X(TW), X(28)), new THREE.MeshStandardMaterial({ map: chk }));
  strip.rotation.set(-Math.PI / 2, -Math.atan2(S0.ny, S0.nx), 0, 'YXZ'); strip.position.set(X(S0.x), 0.04, X(S0.y)); scene.add(strip);
  const lights = [];
  {
    const g = new THREE.Group();
    const pole = mat('#1f2937', { metalness: 0.5 });
    [-1, 1].forEach(s => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 0.5), pole); p.position.set(0, 3.5, s * X(TW / 2 + 30)); p.castShadow = true; g.add(p); });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.6, X(TW + 60)), mat('#111827')); beam.position.y = 7; g.add(beam);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(X(TW + 40), 1.2), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 128, (c, w, h) => { c.fillStyle = '#111827'; c.fillRect(0, 0, w, h); c.fillStyle = '#fde047'; c.font = '700 78px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🏁 MIRHAN CIRCUIT 🏁', w / 2, h / 2 + 4); }), toneMapped: false }));
    sign.position.set(-0.42, 8.4, 0); sign.rotation.y = -Math.PI / 2; g.add(sign);
    const sign2 = sign.clone(); sign2.position.x = 0.42; sign2.rotation.y = Math.PI / 2; g.add(sign2);
    for (let i = 0; i < 5; i++) {
      const l = new THREE.Mesh(new THREE.CircleGeometry(0.32, 16), new THREE.MeshBasicMaterial({ color: '#330000', toneMapped: false }));
      l.position.set(-0.42, 7, (i - 2) * 0.85); l.rotation.y = -Math.PI / 2; g.add(l); lights.push(l);
    }
    g.position.set(X(S0.x), 0, X(S0.y)); g.rotation.y = -Math.atan2(S0.ty, S0.tx);
    scene.add(g);
  }
  // grandstand along the main straight
  {
    const i0 = 40, p = T[i0], side = -1, off = BAR + 90;
    const g = new THREE.Group();
    for (let r = 0; r < 5; r++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(30, 0.8, 2), mat(r % 2 ? '#94a3b8' : '#cbd5e1')); step.position.set(0, 0.4 + r * 0.8, r * 2); step.castShadow = step.receiveShadow = true; g.add(step);
      for (let c = 0; c < 26; c++) {
        if (Math.random() < 0.25) continue;
        const fan = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.4), mat(['#ef4444', '#3b82f6', '#facc15', '#22c55e', '#f97316', '#a855f7'][(c * 7 + r * 3) % 6]));
        fan.position.set(-14 + c * 1.1, 1.25 + r * 0.8, r * 2 - 0.2); g.add(fan);
      }
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(31, 0.3, 11), mat('#2563eb')); roof.position.set(0, 7.5, 4); roof.castShadow = true; g.add(roof);
    [-15, 15].forEach(x => { const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7.5, 0.4), mat('#334155')); post.position.set(x, 3.75, 9); g.add(post); });
    g.position.set(X(p.x + p.nx * off * side), 0, X(p.y + p.ny * off * side));
    g.rotation.y = -Math.atan2(p.ty, p.tx);   // local -z points at the track, so seats face it
    scene.add(g);
  }
  // sponsor billboards + trees outside barriers
  const ads = ['Laravel', 'Node.js', 'PostgreSQL', 'Vue.js', 'React', 'Golang', 'PHP 8', 'Hire Mirhan!'];
  const adCols = ['#ef4444', '#16a34a', '#2563eb', '#059669', '#0ea5e9', '#06b6d4', '#7c3aed', '#f59e0b'];
  for (let k = 0; k < 8; k++) {
    const i = Math.floor((k + 0.5) * N / 8), p = T[i], side = k % 2 ? 1 : -1, off = BAR + 22;
    const tex = canvasTex(512, 128, (c, w, h) => { c.fillStyle = adCols[k]; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '700 64px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ads[k], w / 2, h / 2 + 4); });
    const b = new THREE.Mesh(new THREE.BoxGeometry(8, 2, 0.2), [mat('#111'), mat('#111'), mat('#111'), mat('#111'), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })]);
    b.position.set(X(p.x + p.nx * off * side), 1.6, X(p.y + p.ny * off * side));
    b.rotation.y = -Math.atan2(p.ty, p.tx);
    b.castShadow = true; scene.add(b);
  }
  {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const spots = [];
    for (let t = 0; t < 900 && spots.length < 260; t++) {
      const x = minX - 600 + rnd() * (maxX - minX + 1200), y = minY - 600 + rnd() * (maxY - minY + 1200);
      const i = nearest(x, y, -1, 0);
      const d = Math.abs(lateral(x, y, i)) + 0 * i, dd = Math.hypot(x - T[i].x, y - T[i].y);
      if (dd > BAR + 60 && d > BAR + 60) spots.push([x, y]);
    }
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.35, 2, 6), mat('#7c4a1e'), spots.length);
    const crown = new THREE.InstancedMesh(new THREE.ConeGeometry(1.6, 3.6, 7), mat('#15803d', { flatShading: true }), spots.length);
    const m4 = new THREE.Matrix4();
    spots.forEach(([x, y], i) => {
      const s = 0.8 + rnd() * 0.7;
      m4.makeScale(s, s, s).setPosition(X(x), s, X(y)); trunk.setMatrixAt(i, m4);
      m4.makeScale(s, s, s).setPosition(X(x), 3.6 * s, X(y)); crown.setMatrixAt(i, m4);
    });
    trunk.castShadow = crown.castShadow = true;
    scene.add(trunk, crown);
  }

  /* ───────── cars ───────── */
  const COLORS = ['#e11d48', '#2563eb', '#f59e0b', '#16a34a'];
  const NAMES = ['Kamu', 'Laravel Bot', 'Node Bot', 'Vue Bot'];
  const AI_ST = { max: 560, acc: 430, turn: 2.5 };
  const racers = COLORS.map((c, i) => {
    const mesh = i === 0 ? null : api.V.build('sport', c);
    if (mesh) scene.add(mesh);
    return { i, name: NAMES[i], mesh, st: AI_ST, cr: 17, half: 26, x: 0, y: 0, a: 0, v: 0, steer: 0, idx: 0, lap: 0, prog: 0, done: false, finishT: 0, lane: 0, skill: 1, brake: false };
  });
  const me = racers[0];
  let meKey = '';
  function fitPlayer() {                       // use the vehicle chosen in the garage
    const { entry, color } = api.playerVehicle(), key = entry.id + color;
    if (key === meKey && me.mesh) return;
    if (me.mesh) scene.remove(me.mesh);
    me.mesh = api.V.buildPlayer(entry, color); scene.add(me.mesh);
    me.st = entry.st; meKey = key;
    const sz = api.sizeOf(me.mesh); me.cr = Math.max(sz.r, sz.half * 0.65); me.half = sz.half;
  }
  const tagFor = (r) => {
    const tex = canvasTex(256, 64, (c, w, h) => { c.fillStyle = COLORS[r.i]; rrect(c, 2, 2, w - 4, h - 4, 18); c.fill(); c.fillStyle = '#fff'; c.font = '700 34px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(r.name, w / 2, h / 2 + 2); });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sp.scale.set(2, 0.5, 1); sp.position.y = 2.3; r.mesh.add(sp); r.tag = sp;
  };
  racers.slice(1).forEach(tagFor);

  /* ───────── race state ───────── */
  let phase = 'idle', clock = 0, raceT = 0, lapStart = 0, lastLap = 0, bestLap = 0, wrongT = 0, finished = [], centerTimer = 0;
  let camYaw = 0, camInit = false, offT = 0;
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const best = () => { const v = parseFloat(localStorage.getItem(BEST_KEY) || ''); return v > 0 ? v : 0; };
  const fmt = (t) => { if (!(t > 0)) return '--:--.--'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); };

  function grid() {
    // 2×2 grid behind the line; player starts at the back right
    const slots = [[-60, 45], [-60, -45], [-150, 45], [-150 - Math.max(0, me.half - 26), -45]];
    const order = [1, 2, 3, 0];   // racer index for each slot (the player starts at the back)
    order.forEach((ri, si) => {
      const r = racers[ri], [back, side] = slots[si];
      const i = ((Math.round(back / SEG)) + N) % N, p = T[i];
      r.x = p.x + p.nx * side; r.y = p.y + p.ny * side; r.a = Math.atan2(p.ty, p.tx);
      r.v = 0; r.steer = 0; r.idx = i; r.prevIdx = i; r.lap = i > N / 2 ? -1 : 0; r.done = false; r.finishT = 0; r.lane = side * 0.6;
      r.prog = r.lap * L + T[i].s;
    });
    racers[1].skill = 1.0; racers[2].skill = 0.965; racers[3].skill = 0.93;
  }

  function start() {
    grid();
    phase = 'count'; clock = 0; raceT = 0; lapStart = 0; lastLap = 0; bestLap = 0; finished = []; wrongT = 0; offT = 0;
    lights.forEach(l => l.material.color.set('#330000'));
    $('raceResult').hidden = true;
    camInit = false;
    hud();
  }

  function center(text, ms, cls) {
    const el = $('raceCenter');
    el.textContent = text; el.className = 'race-center show' + (cls ? ' ' + cls : '');
    el.hidden = false; centerTimer = ms;
  }

  function stepCar(r, throttle, steer, hand, dt) {
    const i = r.idx, lat = lateral(r.x, r.y, i);
    const off = Math.abs(lat) > TW / 2 + 22;
    const kv = r.st.max / 560, ka = r.st.acc / 430, offroad = r.st.offroad;
    const MAXF = Math.min(1000, (off && !offroad ? 300 : 690) * kv), ACC = (off && !offroad ? 330 : 470) * ka, BRAKE = 980, FRIC = off ? 520 : 200;
    r.brake = (throttle < 0 && r.v > 20) || hand;
    if (throttle > 0) r.v += (r.v < 0 ? BRAKE : ACC * (1 - Math.max(0, r.v) / (MAXF * 1.15))) * throttle * dt;
    else if (throttle < 0) r.v -= (r.v > 0 ? BRAKE : ACC * 0.6) * -throttle * dt;
    else { const f = FRIC * dt; r.v = Math.abs(r.v) <= f ? 0 : r.v - Math.sign(r.v) * f; }
    if (r.v > MAXF) r.v = Math.max(MAXF, r.v - 700 * dt);
    if (hand) { const f = 650 * dt; r.v = Math.abs(r.v) <= f ? 0 : r.v - Math.sign(r.v) * f; }
    r.v = Math.max(r.v, -220);
    r.steer += (steer - r.steer) * Math.min(1, dt * 10);
    const grip = clamp(Math.abs(r.v) / 160, 0, 1) * (1 - clamp((Math.abs(r.v) - 500) / 900, 0, 0.25));
    const kt = r.st.turn / 2.5;
    r.a = wrapAng(r.a + r.steer * (hand ? 3.4 : 2.45) * kt * grip * Math.sign(r.v) * dt);
    r.x += Math.cos(r.a) * r.v * dt; r.y += Math.sin(r.a) * r.v * dt;
    // barrier
    r.idx = nearest(r.x, r.y, r.idx, 12);
    const p = T[r.idx], l2 = lateral(r.x, r.y, r.idx), lim = BAR - 22;
    if (Math.abs(l2) > lim) {
      const s = Math.sign(l2), pen = Math.abs(l2) - lim;
      r.x -= p.nx * s * pen; r.y -= p.ny * s * pen;
      const into = (Math.cos(r.a) * p.nx + Math.sin(r.a) * p.ny) * s;
      if (into > 0.2 && Math.abs(r.v) > 180) r.v *= 0.6;
      // glance off: steer the car back along the wall
      if (into > 0) r.a = wrapAng(r.a + s * Math.sign(r.v || 1) * Math.min(into, 0.6) * Math.min(1, dt * 12));
    }
    // progress & laps (crossing index 0 forward/backward)
    const prevIdx = r.prevIdx == null ? r.idx : r.prevIdx;
    if (prevIdx > N * 0.8 && r.idx < N * 0.2) r.lap++;
    else if (prevIdx < N * 0.2 && r.idx > N * 0.8) r.lap--;
    r.prevIdx = r.idx;
    r.prog = r.lap * L + T[r.idx].s;
    return off;
  }

  function ai(r, dt) {
    const look = clamp(Math.round((90 + r.v * 0.35) / SEG), 6, 80);
    const t = T[(r.idx + look) % N];
    const tx = t.x + t.nx * r.lane, ty = t.y + t.ny * r.lane;
    const want = Math.atan2(ty - r.y, tx - r.x);
    const err = wrapAng(want - r.a);
    const steer = clamp(err * 2.6, -1, 1);
    const target = vmax[r.idx] * r.skill;
    const throttle = r.v < target ? 1 : (r.v > target + 40 ? -0.6 : 0);
    r.lane += (Math.sin(clock * 0.3 + r.i * 2) * 40 - r.lane) * dt * 0.3;
    stepCar(r, throttle, steer, false, dt);
  }

  function contacts() {
    for (let a = 0; a < racers.length; a++) for (let b = a + 1; b < racers.length; b++) {
      const A = racers[a], B = racers[b];
      const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy), m = A.cr + B.cr;
      if (d < m && d > 0.01) {
        const nx = dx / d, ny = dy / d, pen = (m - d) / 2;
        A.x -= nx * pen; A.y -= ny * pen; B.x += nx * pen; B.y += ny * pen;
        const av = Math.cos(A.a) * nx + Math.sin(A.a) * ny, bv = Math.cos(B.a) * nx + Math.sin(B.a) * ny;
        if (av > 0.5 && A.prog < B.prog) { A.v *= 0.97; B.v = Math.min(B.v + 4, 700); }
        if (bv < -0.5 && B.prog < A.prog) { B.v *= 0.97; A.v = Math.min(A.v + 4, 700); }
      }
    }
  }

  function ranking() {
    return racers.slice().sort((a, b) => {
      if (a.done && b.done) return a.finishT - b.finishT;
      if (a.done) return -1; if (b.done) return 1;
      return b.prog - a.prog;
    });
  }

  function hud() {
    const rank = ranking();
    $('rhPos').textContent = (rank.indexOf(me) + 1) + '/' + racers.length;
    $('rhLap').textContent = Math.min(LAPS, Math.max(1, me.lap + 1)) + '/' + LAPS;
    $('rhTime').textContent = fmt(raceT);
    $('rhLapTime').textContent = fmt(phase === 'race' ? raceT - lapStart : lastLap);
    $('rhBest').textContent = fmt(best());
  }

  function finishRace() {
    phase = 'done';
    // let unfinished AI cars finish by projected time
    racers.forEach(r => { if (!r.done) { r.done = true; const rem = LAPS * L - r.prog; r.finishT = raceT + Math.max(0.5, rem / Math.max(300, r.v || 400)); } });
    const rank = ranking();
    const pos = rank.indexOf(me) + 1;
    const prev = best(), nb = !prev || me.finishT < prev;
    if (nb) localStorage.setItem(BEST_KEY, me.finishT.toFixed(2));
    const medal = ['🥇', '🥈', '🥉', '4️⃣'][pos - 1];
    $('rrBody').innerHTML =
      `<div class="rr-medal">${medal}</div><h3>${pos === 1 ? 'Juara 1! Mantap!' : 'Posisi ' + pos}</h3>` +
      `<p>Waktu total <b>${fmt(me.finishT)}</b> · Lap terbaik <b>${fmt(bestLap)}</b>${nb ? ' · <span class="rr-new">Rekor baru!</span>' : ''}</p>` +
      '<ol class="rr-list">' + rank.map(r => `<li class="${r === me ? 'me' : ''}"><i style="background:${COLORS[r.i]}"></i>${r.name}<span>${fmt(r.finishT)}</span></li>`).join('') + '</ol>';
    $('raceResult').hidden = false;
    $('rrAgain').focus({ preventScroll: true });
    hud();
  }

  /* ───────── minimap ───────── */
  const mapPath = new Path2D();
  function drawMini() {
    const c = api.mctx, cw = api.mini.width, ch = api.mini.height;
    const s = Math.min((cw - 20) / (maxX - minX), (ch - 20) / (maxY - minY));
    const ox = cw / 2 - CX * s, oy = ch / 2 - CY * s;
    c.fillStyle = '#4d9a3c'; c.fillRect(0, 0, cw, ch);
    c.save(); c.translate(ox, oy); c.scale(s, s);
    if (!mapPath._built) { T.forEach((p, i) => i ? mapPath.lineTo(p.x, p.y) : mapPath.moveTo(p.x, p.y)); mapPath.closePath(); mapPath._built = true; }
    c.lineJoin = 'round'; c.strokeStyle = '#f8fafc'; c.lineWidth = TW + 70; c.stroke(mapPath);
    c.strokeStyle = '#374151'; c.lineWidth = TW; c.stroke(mapPath);
    c.restore();
    c.fillStyle = '#fff'; c.fillRect(ox + S0.x * s - 1, oy + S0.y * s - 6, 3, 12);
    for (const r of racers.slice().reverse()) {
      c.fillStyle = COLORS[r.i]; c.strokeStyle = '#fff'; c.lineWidth = r === me ? 2 : 1;
      c.beginPath(); c.arc(ox + r.x * s, oy + r.y * s, r === me ? 5 : 3.8, 0, Math.PI * 2); c.fill(); c.stroke();
    }
  }

  /* ───────── extension interface ───────── */
  const ext = {
    enter() {
      document.body.classList.add('mode-race');
      $('raceHud').hidden = false;
      api.setSceneDoor(api.gate);
      api.setPrompt(null);
      fitPlayer();
      api.setHint('<span><kbd>W</kbd><kbd>S</kbd> gas/rem</span><span><kbd>A</kbd><kbd>D</kbd> setir</span><span><kbd>Space</kbd> drift</span><span><kbd>R</kbd> ulang</span><span><kbd>Esc</kbd> keluar</span>');
      start();
    },
    exit() {
      document.body.classList.remove('mode-race');
      $('raceHud').hidden = true; $('raceCenter').hidden = true; $('raceResult').hidden = true;
      phase = 'idle';
    },
    escape() { api.exitToCity(api.gate); },
    listPanel() { api.exitToCity(api.gate); },
    action() { if (phase === 'done') start(); },
    key(k, code) { if (k === 'r' || code === 'KeyR') start(); },
    moving() { return Math.abs(me.v) > 40; },
    debug() { return { phase, raceT, L, racers: racers.map(r => ({ lap: r.lap, idx: r.idx, v: Math.round(r.v), done: r.done })) }; },
    update(dt) {
      if (phase === 'idle') return;
      clock += dt;
      if (centerTimer > 0) { centerTimer -= dt * 1000; if (centerTimer <= 0) $('raceCenter').hidden = true; }
      if (phase === 'count') {
        const n = Math.floor(clock);   // 0..2: lights on one by one; 3: GO
        lights.forEach((l, i) => l.material.color.set(i < Math.min(5, Math.floor(clock * 5 / 3) + 1) ? '#ef4444' : '#330000'));
        const label = ['3', '2', '1'][n];
        if (label && $('raceCenter').textContent !== label) center(label, 900, 'count');
        if (clock >= 3) {
          phase = 'race'; clock = 0; lights.forEach(l => l.material.color.set('#22c55e'));
          center('GO!', 900, 'go');
        }
        return;
      }
      if (phase === 'race') raceT += dt;
      const inp = (phase === 'race' && api.state === 'scene' && !api.modalOpen) ? api.readInput() : { throttle: phase === 'done' ? -0.3 : 0, steer: 0, hand: false };
      const prevLap = me.lap;
      const off = stepCar(me, inp.throttle, inp.steer, inp.hand, dt);
      if (phase === 'done' && me.v < 0) me.v = 0;
      offT = off ? offT + dt : 0;
      for (let k = 1; k < racers.length; k++) ai(racers[k], dt);
      contacts();
      if (phase === 'race') {
        if (me.lap > prevLap && me.lap >= 1) {
          lastLap = raceT - lapStart; lapStart = raceT;
          if (!bestLap || lastLap < bestLap) bestLap = lastLap;
          if (me.lap < LAPS) center(me.lap === LAPS - 1 ? 'LAP TERAKHIR!' : 'LAP ' + (me.lap + 1), 1300, 'lap');
        }
        for (const r of racers) if (!r.done && r.lap >= LAPS) { r.done = true; r.finishT = raceT; finished.push(r); }
        if (me.done) { center('FINISH! 🏁', 1500, 'go'); finishRace(); }
        // wrong way
        const fwd = Math.cos(me.a) * T[me.idx].tx + Math.sin(me.a) * T[me.idx].ty;
        wrongT = (fwd < -0.3 && Math.abs(me.v) > 60) ? wrongT + dt : 0;
        if (wrongT > 1.2 && centerTimer <= 0) center('⚠️ SALAH ARAH', 900, 'warn');
        if (offT > 4 && centerTimer <= 0) center('Kembali ke aspal!', 900, 'warn');
      }
    },
    render(dt, t) {
      for (const r of racers) {
        api.placeCar(r.mesh, r.x, r.y, r.a, r.v, r.steer, dt);
        r.mesh.position.x = X(r.x); r.mesh.position.z = X(r.y);
      }
      for (const r of racers) if (r.tag) r.tag.visible = Math.hypot(r.x - me.x, r.y - me.y) > 240;
      for (const r of racers) api.styleVehicle(r.mesh, r, t, dt);
      // chase camera (drag to orbit, wheel / pinch to zoom)
      const cx = X(me.x), cz = X(me.y), o = api.orbit;
      if (!camInit) { camYaw = me.a; camInit = true; }
      camYaw += wrapAng(me.a - camYaw) * (1 - Math.exp(-dt * 4));
      const dist = (5.5 + me.mesh.userData.len * 1.3 + clamp(me.v / 690, 0, 1) * 2.5) * o.zoom;
      const yaw = camYaw + o.yaw, el = clamp(0.38 + o.pitch, 0.06, 1.3), lead = Math.max(0, Math.cos(o.yaw)) * 5;
      camPos.set(cx - Math.cos(yaw) * dist * Math.cos(el), 1.3 + dist * Math.sin(el), cz - Math.sin(yaw) * dist * Math.cos(el));
      camLook.set(cx + Math.cos(camYaw) * lead, 1.4, cz + Math.sin(camYaw) * lead);
      camera.position.copy(camPos); camera.lookAt(camLook);
      const fx = Math.round(cx / 6) * 6, fz = Math.round(cz / 6) * 6;
      sun.position.set(fx + 30, 60, fz + 18); sun.target.position.set(fx, 0, fz);
      if (sky) sky.position.copy(camera.position);
      api.present(scene, camera);
      drawMini();
      api.speed(me.v);
      hud();
    }
  };
  $('rrAgain').addEventListener('click', () => { $('raceResult').hidden = true; start(); });
  $('rrExit').addEventListener('click', () => { $('raceResult').hidden = true; api.exitToCity(api.gate); });
  return ext;
};
