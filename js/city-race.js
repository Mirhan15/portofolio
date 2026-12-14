/* ============================================================
   KOTA MIRHAN — race circuits
   3-lap races against 3 AI cars, or online against friends (city-net.js).
   Several tracks, each with its own scenery; the track is rebuilt on demand.
   Units: "px" like the city (S = 0.05 px → 3D units).
   ============================================================ */
window.CityRace = function (api) {
  'use strict';
  const { THREE, $, mat, canvasTex, rrect, clamp, wrapAng } = api;
  const camera = api.camera, renderer = api.renderer;
  const S = 0.05, X = (v) => v * S;
  const TW = 190, N = 1200;
  const TRACK_KEY = 'mirhan-track';

  /* ───────── tracks ───────── */
  const TRACKS = [
    { id: 'mirhan', name: 'Mirhan Circuit', tag: 'Klasik', icon: '🏁', laps: 3,
      cp: [[0, 0], [1200, 0], [1800, 100], [2100, 450], [1950, 850], [1500, 950], [1250, 1250], [1450, 1650], [1250, 2000], [600, 2050], [150, 1800], [350, 1400], [50, 1050], [-450, 1150], [-800, 900], [-750, 400], [-400, 100]],
      th: { ground: '#5fb84a', runoff: '#d6c49a', fog: '#bfdcec', hemiG: '#4d7c0f', trees: 'pine', mini: '#4d9a3c', bar: ['#ef4444', '#f8fafc'] } },
    { id: 'oval', name: 'Speedway Oval', tag: 'Super cepat', icon: '⚡', laps: 4,
      cp: [[0, 0], [1400, 0], [1900, 150], [2100, 600], [1900, 1050], [1400, 1200], [0, 1200], [-500, 1050], [-700, 600], [-500, 150]],
      th: { ground: '#4fa83d', runoff: '#9ca3af', fog: '#c7e2f0', hemiG: '#3f6212', trees: 'round', mini: '#3f8a31', bar: ['#2563eb', '#f8fafc'], stands: 3 } },
    { id: 'pantai', name: 'Pantai Biru', tag: 'Pinggir laut', icon: '🏝️', laps: 3,
      cp: [[0, 0], [1300, 0], [2000, 250], [2300, 800], [2000, 1300], [1300, 1250], [900, 1500], [300, 1650], [-400, 1400], [-700, 800], [-500, 250]],
      th: { ground: '#e7d3a1', runoff: '#f4e8c8', fog: '#cdeaf6', hemiG: '#c2a46a', trees: 'palm', mini: '#d9c08a', bar: ['#0ea5e9', '#f8fafc'], sea: true } },
    { id: 'gurun', name: 'Gurun Canyon', tag: 'Teknis', icon: '🌵', laps: 3,
      cp: [[0, 0], [1100, 0], [1600, -250], [2100, -100], [2300, 400], [1900, 800], [2200, 1250], [1800, 1700], [1100, 1600], [700, 1100], [200, 1300], [-400, 1100], [-600, 450], [-450, 20]],
      th: { ground: '#d39a5e', runoff: '#c0844a', fog: '#f0d3ac', hemiG: '#9a5b2a', trees: 'cactus', mini: '#b9834e', bar: ['#f97316', '#fef3c7'], sun: '#ffe2b0' } },
    { id: 'salju', name: 'Salju Alpine', tag: 'Licin', icon: '❄️', laps: 3, grip: 0.85,
      cp: [[0, 0], [1000, 0], [1500, 300], [1500, 900], [1100, 1300], [1500, 1800], [1000, 2200], [300, 2000], [0, 1500], [-600, 1300], [-800, 700], [-500, 200]],
      th: { ground: '#eef3f8', runoff: '#dbe5ef', fog: '#dfe8f1', hemiG: '#b8c7d6', trees: 'snow', mini: '#c9d6e3', bar: ['#dc2626', '#f8fafc'] } },
    { id: 'senja', name: 'Bukit Senja', tag: 'Matahari terbenam', icon: '🌅', laps: 3,
      cp: [[0, 0], [1500, 0], [2000, 400], [1700, 900], [2100, 1400], [1600, 1900], [800, 1700], [400, 1200], [-200, 1400], [-700, 1000], [-600, 400]],
      th: { ground: '#557f3c', runoff: '#b9a27a', fog: '#f2b48c', hemiG: '#5b3a1e', trees: 'round', mini: '#4b7034', bar: ['#a855f7', '#fdf4ff'], sun: '#ffa35c', sunEl: 0.05, sky: [10, 3.2] } }
  ];
  const trackById = (id) => TRACKS.find(t => t.id === id) || TRACKS[0];
  // a quick outline of every track, for the cards in the lobby
  const outline = (cp, n) => new THREE.CatmullRomCurve3(cp.map(([x, y]) => new THREE.Vector3(x, 0, y)), true, 'centripetal').getSpacedPoints(n).map(p => [p.x, p.z]);

  /* ───────── scene (shared by every track) ───────── */
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#bfdcec');
  scene.fog = new THREE.Fog('#bfdcec', 110, 260);
  const sky = api.makeSky ? api.makeSky(560) : null;
  if (sky) scene.add(sky);
  const SKY_SUN = sky ? sky.material.uniforms.sunPosition.value.clone() : null;
  if (api.envTex) scene.environment = api.envTex;
  const hemi = new THREE.HemisphereLight('#e0f2fe', '#4d7c0f', api.envTex ? 0.3 : 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1d6', api.envTex ? 2.6 : 2.2);
  const SUN_I = sun.intensity;
  sun.castShadow = true;
  sun.shadow.mapSize.set(api.coarse ? 1024 : 2048, api.coarse ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 });
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshStandardMaterial({ color: '#1d8fd1', roughness: 0.12, metalness: 0.1 }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -0.08; sea.visible = false; scene.add(sea);

  /* ───────── current track (rebuilt by buildTrack) ───────── */
  let TR = null, T = [], L = 0, SEG = 1, vmax = [], LAPS = 3, BAR = TW / 2 + 130, grip = 1;
  let minX = 0, maxX = 0, minY = 0, maxY = 0, CX = 0, CY = 0, S0 = null, lights = [], group = null, mapPath = null;
  const nearest = (x, y, hint, win) => {
    let best = hint, bd = 1e18;
    if (hint < 0) { for (let i = 0; i < N; i += 4) { const d = (T[i].x - x) ** 2 + (T[i].y - y) ** 2; if (d < bd) { bd = d; best = i; } } hint = best; win = 8; }
    for (let j = -win; j <= win; j++) { const i = (hint + j + N) % N, d = (T[i].x - x) ** 2 + (T[i].y - y) ** 2; if (d < bd) { bd = d; best = i; } }
    return best;
  };
  const lateral = (x, y, i) => (x - T[i].x) * T[i].nx + (y - T[i].y) * T[i].ny;
  const bestKey = () => 'mirhan-circuit-best' + (TR && TR.id !== 'mirhan' ? '-' + TR.id : '');

  function dispose(o) {
    o.traverse(m => {
      if (m.geometry) m.geometry.dispose();
      if (m.material) [].concat(m.material).forEach(x => { if (x.map) x.map.dispose(); x.dispose(); });
    });
  }

  function buildTrack(def) {
    if (TR === def) return;
    TR = def; LAPS = def.laps; grip = def.grip || 1;
    try { localStorage.setItem(TRACK_KEY, def.id); } catch (e) { /* ignore */ }
    if (group) { scene.remove(group); dispose(group); }
    group = new THREE.Group(); scene.add(group);
    const th = def.th, add = (m) => { group.add(m); return m; };

    // spline samples: {x, y, tx, ty (tangent), nx, ny (left normal), s (dist), k (curvature)}
    const curve = new THREE.CatmullRomCurve3(def.cp.map(([x, y]) => new THREE.Vector3(x, 0, y)), true, 'centripetal');
    const pts = curve.getSpacedPoints(N).slice(0, N);
    T = []; L = 0;
    for (let i = 0; i < N; i++) {
      const p = pts[i], q = pts[(i + 1) % N];
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      T.push({ x: p.x, y: p.z, tx: dx / d, ty: dz / d, nx: dz / d, ny: -dx / d, s: L, k: 0 });
      L += d;
    }
    SEG = L / N;
    for (let i = 0; i < N; i++) {
      const a = T[(i - 8 + N) % N], b = T[(i + 8) % N];
      T[i].k = Math.abs(wrapAng(Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx))) / (16 * SEG);
    }
    // corner speed: look ahead and take the tightest curvature (slower on ice)
    vmax = T.map((_, i) => { let k = 0; for (let j = 0; j < 60; j += 3) k = Math.max(k, T[(i + j) % N].k); return clamp(1.75 * grip / Math.max(k, 1e-5), 280, 690); });
    minX = 1e9; maxX = -1e9; minY = 1e9; maxY = -1e9;
    T.forEach(p => { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); });
    CX = (minX + maxX) / 2; CY = (minY + maxY) / 2;
    const GW = maxX - minX + 1400, GH = maxY - minY + 1400;
    S0 = T[0];

    // light, sky and fog
    const fog = new THREE.Color(th.fog);
    scene.background = fog.clone(); scene.fog.color.copy(fog);
    hemi.groundColor.set(th.hemiG);
    sun.color.set(th.sun || '#fff1d6');
    sun.intensity = SUN_I * (th.sunEl ? 0.8 : 1);
    if (sky) {
      const u = sky.material.uniforms.sunPosition.value;
      if (th.sunEl) { const az = Math.atan2(SKY_SUN.z, SKY_SUN.x); u.set(Math.cos(az) * Math.cos(th.sunEl), Math.sin(th.sunEl), Math.sin(az) * Math.cos(th.sunEl)); }
      else u.copy(SKY_SUN);
      const su = sky.material.uniforms, [tb, ry] = th.sky || [5, 1.4];
      su.turbidity.value = tb; su.rayleigh.value = ry;
    }
    sea.visible = !!th.sea; sea.position.set(X(CX), -0.08, X(CY));

    const groundTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = th.ground; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1500; i++) { g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
      if (th.trees === 'pine' || th.trees === 'round') { g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, 0, w / 2, h); }
    });
    groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(GW / 300, GH / 300);
    const ground = add(new THREE.Mesh(new THREE.PlaneGeometry(X(GW), X(GH)), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 })));
    ground.rotation.x = -Math.PI / 2; ground.position.set(X(CX), 0, X(CY)); ground.receiveShadow = true;
    if (th.sea) {           // a strip of wet sand where the island meets the sea
      const shore = add(new THREE.Mesh(new THREE.PlaneGeometry(X(GW) + 14, X(GH) + 14), mat('#c9b27a', { roughness: 0.6 })));
      shore.rotation.x = -Math.PI / 2; shore.position.set(X(CX), -0.03, X(CY));
    }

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
      const m = add(new THREE.Mesh(g, material)); m.receiveShadow = true;
      return m;
    }
    const asphalt = canvasTex(256, 512, (g, w, h) => {
      g.fillStyle = th.trees === 'snow' ? '#4b5563' : '#3f4652'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2500; i++) { g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      g.fillStyle = '#f8fafc'; g.fillRect(6, 0, 6, h); g.fillRect(w - 12, 0, 6, h);
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(w / 2 - 3, 0, 6, h * 0.45);
    });
    asphalt.wrapT = THREE.RepeatWrapping; asphalt.anisotropy = 8;
    ribbon(-TW / 2, TW / 2, 0.03, new THREE.MeshStandardMaterial({ map: asphalt, roughness: th.trees === 'snow' ? 0.5 : 0.9 }), 260);
    const curbTex = canvasTex(32, 64, (g, w, h) => { g.fillStyle = th.bar[0]; g.fillRect(0, 0, w, h / 2); g.fillStyle = th.bar[1]; g.fillRect(0, h / 2, w, h / 2); });
    curbTex.wrapT = THREE.RepeatWrapping; curbTex.magFilter = THREE.NearestFilter;
    const curbM = new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.7 });
    ribbon(TW / 2, TW / 2 + 22, 0.05, curbM, 60); ribbon(-TW / 2 - 22, -TW / 2, 0.05, curbM, 60);
    ribbon(TW / 2 + 22, TW / 2 + 110, 0.02, mat(th.runoff, { roughness: 1 }), 400);   // run-off
    ribbon(-TW / 2 - 110, -TW / 2 - 22, 0.02, mat(th.runoff, { roughness: 1 }), 400);

    // barriers (tyre-wall style blocks)
    {
      const geo = new THREE.BoxGeometry(1, 0.9, 0.5), cnt = Math.ceil(N / 3) * 2;
      const inst = add(new THREE.InstancedMesh(geo, mat('#ffffff', { roughness: 0.6 }), cnt));
      const col = new THREE.Color(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(1, 1, 1);
      let n = 0;
      for (let i = 0; i < N; i += 3) for (const side of [1, -1]) {
        const p = T[i];
        q.setFromAxisAngle(up, -Math.atan2(p.ty, p.tx));
        sc.set(X(SEG * 3) + 0.05, 1, 1);
        m4.compose(new THREE.Vector3(X(p.x + p.nx * BAR * side), 0.45, X(p.y + p.ny * BAR * side)), q, sc);
        inst.setMatrixAt(n, m4); inst.setColorAt(n, col.set(th.bar[((i / 3) | 0) % 2])); n++;
      }
      inst.count = n; inst.castShadow = true;
    }

    // start/finish: checkered strip + gantry with start lights
    const chk = canvasTex(128, 32, (g) => { for (let r = 0; r < 2; r++) for (let c = 0; c < 8; c++) { g.fillStyle = (r + c) % 2 ? '#111' : '#fff'; g.fillRect(c * 16, r * 16, 16, 16); } });
    const strip = add(new THREE.Mesh(new THREE.PlaneGeometry(X(TW), X(28)), new THREE.MeshStandardMaterial({ map: chk })));
    strip.rotation.set(-Math.PI / 2, -Math.atan2(S0.ny, S0.nx), 0, 'YXZ'); strip.position.set(X(S0.x), 0.04, X(S0.y));
    lights = [];
    {
      const g = add(new THREE.Group());
      const pole = mat('#1f2937', { metalness: 0.5 });
      [-1, 1].forEach(s => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 0.5), pole); p.position.set(0, 3.5, s * X(TW / 2 + 30)); p.castShadow = true; g.add(p); });
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.6, X(TW + 60)), mat('#111827')); beam.position.y = 7; g.add(beam);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(X(TW + 40), 1.2), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 128, (c, w, h) => { c.fillStyle = '#111827'; c.fillRect(0, 0, w, h); c.fillStyle = '#fde047'; c.font = '700 70px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(def.icon + ' ' + def.name.toUpperCase() + ' ' + def.icon, w / 2, h / 2 + 4); }), toneMapped: false }));
      sign.position.set(-0.42, 8.4, 0); sign.rotation.y = -Math.PI / 2; g.add(sign);
      const sign2 = sign.clone(); sign2.position.x = 0.42; sign2.rotation.y = Math.PI / 2; g.add(sign2);
      for (let i = 0; i < 5; i++) {
        const l = new THREE.Mesh(new THREE.CircleGeometry(0.32, 16), new THREE.MeshBasicMaterial({ color: '#330000', toneMapped: false }));
        l.position.set(-0.42, 7, (i - 2) * 0.85); l.rotation.y = -Math.PI / 2; g.add(l); lights.push(l);
      }
      g.position.set(X(S0.x), 0, X(S0.y)); g.rotation.y = -Math.atan2(S0.ty, S0.tx);
    }
    // grandstands along the main straight
    for (let k = 0; k < (th.stands || 1); k++) {
      const i0 = 40 + k * 26, p = T[i0], side = -1, off = BAR + 90;
      const g = add(new THREE.Group());
      for (let r = 0; r < 5; r++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(30, 0.8, 2), mat(r % 2 ? '#94a3b8' : '#cbd5e1')); step.position.set(0, 0.4 + r * 0.8, r * 2); step.castShadow = step.receiveShadow = true; g.add(step);
        for (let c = 0; c < 26; c++) {
          if (Math.random() < 0.25) continue;
          const fan = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.4), mat(['#ef4444', '#3b82f6', '#facc15', '#22c55e', '#f97316', '#a855f7'][(c * 7 + r * 3) % 6]));
          fan.position.set(-14 + c * 1.1, 1.25 + r * 0.8, r * 2 - 0.2); g.add(fan);
        }
      }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(31, 0.3, 11), mat(th.bar[0])); roof.position.set(0, 7.5, 4); roof.castShadow = true; g.add(roof);
      [-15, 15].forEach(x => { const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7.5, 0.4), mat('#334155')); post.position.set(x, 3.75, 9); g.add(post); });
      g.position.set(X(p.x + p.nx * off * side), 0, X(p.y + p.ny * off * side));
      g.rotation.y = -Math.atan2(p.ty, p.tx);   // local -z points at the track, so seats face it
    }
    // sponsor billboards
    const ads = ['Laravel', 'Node.js', 'PostgreSQL', 'Vue.js', 'React', 'Golang', 'PHP 8', 'Hire Mirhan!'];
    const adCols = ['#ef4444', '#16a34a', '#2563eb', '#059669', '#0ea5e9', '#06b6d4', '#7c3aed', '#f59e0b'];
    for (let k = 0; k < 8; k++) {
      const i = Math.floor((k + 0.5) * N / 8), p = T[i], side = k % 2 ? 1 : -1, off = BAR + 22;
      const tex = canvasTex(512, 128, (c, w, h) => { c.fillStyle = adCols[k]; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '700 64px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ads[k], w / 2, h / 2 + 4); });
      const face = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), dark = mat('#111');
      const b = add(new THREE.Mesh(new THREE.BoxGeometry(8, 2, 0.2), [dark, dark, dark, dark, face, face]));
      b.position.set(X(p.x + p.nx * off * side), 1.6, X(p.y + p.ny * off * side));
      b.rotation.y = -Math.atan2(p.ty, p.tx);
      b.castShadow = true;
    }
    plantScenery(th);

    mapPath = new Path2D();
    T.forEach((p, i) => (i ? mapPath.lineTo(p.x, p.y) : mapPath.moveTo(p.x, p.y))); mapPath.closePath();
  }

  // trees and props outside the barriers, styled per track
  function plantScenery(th) {
    let seed = 7 + TRACKS.indexOf(TR) * 31;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const spots = [], want = th.trees === 'cactus' || th.trees === 'palm' ? 170 : 260;
    for (let t = 0; t < 1000 && spots.length < want; t++) {
      const x = minX - 600 + rnd() * (maxX - minX + 1200), y = minY - 600 + rnd() * (maxY - minY + 1200);
      const i = nearest(x, y, -1, 0);
      if (Math.hypot(x - T[i].x, y - T[i].y) > BAR + 60 && Math.abs(lateral(x, y, i)) > BAR + 60) spots.push([x, y, 0.8 + rnd() * 0.7, rnd()]);
    }
    const inst = (geo, material, place) => {
      const m = new THREE.InstancedMesh(geo, material, spots.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
      spots.forEach(([x, y, s, r], i) => { const o = place(s, r); q.setFromEuler(e.set(0, r * 6.28, o.tilt || 0)); m.setMatrixAt(i, m4.compose(v.set(X(x) + (o.dx || 0), o.y, X(y)), q, sc.set(o.sx, o.sy, o.sz || o.sx))); });
      m.castShadow = true; group.add(m);
    };
    const trunk = new THREE.CylinderGeometry(0.25, 0.35, 2, 6);
    if (th.trees === 'pine') {
      inst(trunk, mat('#7c4a1e'), s => ({ y: s, sx: s, sy: s }));
      inst(new THREE.ConeGeometry(1.6, 3.6, 7), mat('#15803d', { flatShading: true }), s => ({ y: 3.6 * s, sx: s, sy: s }));
    } else if (th.trees === 'snow') {
      inst(trunk, mat('#5b3a1e'), s => ({ y: s, sx: s, sy: s }));
      inst(new THREE.ConeGeometry(1.6, 3.6, 7), mat('#14532d', { flatShading: true }), s => ({ y: 3.6 * s, sx: s, sy: s }));
      inst(new THREE.ConeGeometry(1.0, 1.6, 7), mat('#f8fafc', { flatShading: true, roughness: 0.4 }), s => ({ y: 5.2 * s, sx: s, sy: s }));
    } else if (th.trees === 'round') {
      inst(trunk, mat('#6b4423'), s => ({ y: s, sx: s, sy: s }));
      inst(new THREE.IcosahedronGeometry(1.9, 1), mat(th.sun ? '#4d7c0f' : '#2f8f3a', { flatShading: true }), s => ({ y: 3.3 * s, sx: s, sy: s * 0.9 }));
    } else if (th.trees === 'palm') {
      inst(new THREE.CylinderGeometry(0.16, 0.26, 6, 6), mat('#8b5a2b'), (s, r) => ({ y: 3 * s, sx: s, sy: s, tilt: (r - 0.5) * 0.3 }));
      inst(new THREE.ConeGeometry(2.6, 1.1, 8), mat('#16a34a', { flatShading: true }), (s, r) => ({ y: 6.1 * s, sx: s, sy: s, tilt: (r - 0.5) * 0.2 }));
    } else if (th.trees === 'cactus') {
      inst(new THREE.CylinderGeometry(0.35, 0.4, 3, 8), mat('#4d7c0f'), s => ({ y: 1.5 * s, sx: s, sy: s }));
      inst(new THREE.CylinderGeometry(0.22, 0.25, 1.4, 8), mat('#4d7c0f'), s => ({ y: 2 * s, sx: s, sy: s, dx: 0.6 * s }));
      inst(new THREE.DodecahedronGeometry(1.4, 0), mat('#9a5b2a', { flatShading: true }), (s, r) => ({ y: 0.3, sx: s * (0.6 + r), sy: s * 0.6, sz: s * (0.8 + r * 0.5), dx: 4 }));
    }
  }

  buildTrack(trackById(localStorage.getItem(TRACK_KEY)));

  /* ───────── cars ───────── */
  const COLORS = ['#e11d48', '#2563eb', '#f59e0b', '#16a34a', '#a855f7', '#0ea5e9'];
  const NAMES = ['Kamu', 'Laravel Bot', 'Node Bot', 'Vue Bot'];
  const AI_ST = { max: 560, acc: 430, turn: 2.5 };
  const mk = (i, name, col) => ({ i, name, col, mesh: null, st: AI_ST, cr: 17, half: 26, x: 0, y: 0, a: 0, v: 0, steer: 0, idx: 0, lap: 0, prog: 0, done: false, finishT: 0, lane: 0, skill: 1, brake: false });
  const me = mk(0, NAMES[0], COLORS[0]);
  const bots = [1, 2, 3].map(i => { const r = mk(i, NAMES[i], COLORS[i]); r.mesh = api.V.build('sport', COLORS[i]); scene.add(r.mesh); return r; });
  let racers = [me, ...bots];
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
    if (r.tag) { r.tag.parent && r.tag.parent.remove(r.tag); r.tag.material.map.dispose(); }
    const tex = canvasTex(256, 64, (c, w, h) => { c.fillStyle = r.col; rrect(c, 2, 2, w - 4, h - 4, 18); c.fill(); c.fillStyle = '#fff'; c.font = '700 30px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(r.name, w / 2, h / 2 + 2); });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sp.scale.set(2, 0.5, 1); sp.position.y = 2.3; r.mesh.add(sp); r.tag = sp;
  };
  bots.forEach(tagFor);

  /* ───────── online room ───────── */
  const net = window.RaceNet ? window.RaceNet() : null;
  const NAME_KEY = 'mirhan-name';
  let mode = 'ai';                              // 'ai' | 'online'
  const remotes = new Map();                    // peer id → racer
  let sendT = 0, hostEndT = 0;
  const myName = () => {
    let n = ($('rlName') && $('rlName').value.trim()) || localStorage.getItem(NAME_KEY) || '';
    if (!n) n = 'Pembalap ' + (10 + Math.floor(Math.random() * 90));
    try { localStorage.setItem(NAME_KEY, n.slice(0, 16)); } catch (e) { /* ignore */ }
    return n.slice(0, 16);
  };
  const myVeh = () => { const { entry, color } = api.playerVehicle(); return { id: entry.id, color }; };
  function setMode(m) {
    mode = m;
    bots.forEach(b => { b.mesh.visible = m === 'ai'; });
    if (m === 'ai') { for (const r of remotes.values()) scene.remove(r.mesh); remotes.clear(); me.name = NAMES[0]; me.col = COLORS[0]; }
    racers = m === 'ai' ? [me, ...bots] : [me, ...remotes.values()];
  }
  // keep one racer per remote player, rebuilt when their vehicle changes
  function syncRemotes(players) {
    const ids = new Set();
    for (const p of players) {
      if (p.id === net.myId) { me.name = p.name + ' (kamu)'; me.col = COLORS[p.slot % COLORS.length]; me.slot = p.slot; continue; }
      ids.add(p.id);
      const entry = api.CAT[p.veh && p.veh.id] || api.CAT.sedan;
      const color = /^#[0-9a-f]{6}$/i.test(p.veh && p.veh.color) ? p.veh.color : entry.colors[0];
      let r = remotes.get(p.id);
      const vkey = entry.id + color + p.name + p.slot;
      if (!r) { r = mk(p.slot + 1, p.name, COLORS[p.slot % COLORS.length]); r.remote = true; r.id = p.id; remotes.set(p.id, r); }
      if (r.vkey !== vkey) {
        if (r.mesh) scene.remove(r.mesh);
        r.name = p.name; r.col = COLORS[p.slot % COLORS.length]; r.slot = p.slot; r.st = entry.st;
        r.mesh = api.V.buildEntry(entry, color); scene.add(r.mesh);
        const sz = api.sizeOf(r.mesh); r.cr = Math.max(sz.r, sz.half * 0.65); r.half = sz.half;
        tagFor(r); r.vkey = vkey;
        if (!r.seen) placeSlot(r, p.slot);
      }
    }
    for (const [id, r] of remotes) if (!ids.has(id)) { scene.remove(r.mesh); remotes.delete(id); }
    if (mode === 'online') racers = [me, ...remotes.values()];
  }
  function slotPos(slot) {
    const row = Math.floor(slot / 2), side = slot % 2 ? -45 : 45, back = -60 - row * 100;
    const i = ((Math.round(back / SEG)) + N) % N, p = T[i];
    return { x: p.x + p.nx * side, y: p.y + p.ny * side, a: Math.atan2(p.ty, p.tx), i, side };
  }
  function placeSlot(r, slot) {
    const s = slotPos(slot);
    r.x = s.x; r.y = s.y; r.a = s.a; r.v = 0; r.steer = 0; r.idx = s.i; r.prevIdx = s.i;
    r.lap = s.i > N / 2 ? -1 : 0; r.prog = r.lap * L + T[s.i].s; r.done = false; r.finishT = 0;
    r.tx = r.x; r.ty = r.y; r.ta = r.a; r.tv = 0; r.trecv = performance.now();
  }

  /* ───────── race state ───────── */
  let phase = 'idle', clock = 0, raceT = 0, lapStart = 0, lastLap = 0, bestLap = 0, wrongT = 0, finished = [], centerTimer = 0;
  let camYaw = 0, camInit = false, offT = 0;
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const best = () => { const v = parseFloat(localStorage.getItem(bestKey()) || ''); return v > 0 ? v : 0; };
  const fmt = (t) => { if (!(t > 0)) return '--:--.--'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); };

  function grid() {
    if (mode === 'online') {
      placeSlot(me, me.slot || 0);
      for (const r of remotes.values()) { placeSlot(r, r.slot); r.seen = false; }
      return;
    }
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
    phase = 'count'; clock = 0; raceT = 0; lapStart = 0; lastLap = 0; bestLap = 0; finished = []; wrongT = 0; offT = 0; hostEndT = 0;
    lights.forEach(l => l.material.color.set('#330000'));
    $('raceResult').hidden = true; $('raceLobby').hidden = true;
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
    const kt = r.st.turn / 2.5 * (0.8 + 0.2 * grip);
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
        const nx = dx / d, ny = dy / d;
        if (A.remote || B.remote) {               // online: only our own car is pushed; each player owns their car
          const pen = m - d;
          if (A === me) { me.x -= nx * pen; me.y -= ny * pen; } else if (B === me) { me.x += nx * pen; me.y += ny * pen; }
          if (A === me || B === me) me.v *= 0.985;
          continue;
        }
        const pen = (m - d) / 2;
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

  const MEDALS = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣'];
  function showResult() {
    const rank = ranking(), pos = rank.indexOf(me) + 1;
    const prev = best(), nb = me.done && (!prev || me.finishT < prev);
    if (nb) localStorage.setItem(bestKey(), me.finishT.toFixed(2));
    const waiting = mode === 'online' && racers.some(r => !r.done);
    const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    $('rrBody').innerHTML =
      `<div class="rr-medal">${MEDALS[pos - 1] || '🏁'}</div><h3>${pos === 1 ? 'Juara 1! Mantap!' : 'Posisi ' + pos}</h3>` +
      `<p class="rr-track">${TR.icon} ${TR.name} · ${LAPS} lap</p><p>Waktu total <b>${fmt(me.finishT)}</b> · Lap terbaik <b>${fmt(bestLap)}</b>${nb ? ' · <span class="rr-new">Rekor baru!</span>' : ''}</p>` +
      (waiting ? '<p class="rr-wait"><i class="fa-solid fa-circle-notch fa-spin"></i> Menunggu pemain lain finis…</p>' : '') +
      '<ol class="rr-list">' + rank.map(r => `<li class="${r === me ? 'me' : ''}"><i style="background:${r.col}"></i>${esc(r.name)}<span>${r.done ? fmt(r.finishT) : 'balapan…'}</span></li>`).join('') + '</ol>';
    const again = $('rrAgain');
    if (mode === 'online' && !net.isHost) { again.disabled = true; again.innerHTML = '<i class="fa-solid fa-hourglass-half"></i> Menunggu host…'; }
    else { again.disabled = mode === 'online' && waiting; again.innerHTML = '<i class="fa-solid fa-rotate-right"></i> Balap lagi'; }
    if ($('raceResult').hidden) { $('raceResult').hidden = false; (again.disabled ? $('rrExit') : again).focus({ preventScroll: true }); }
  }
  function finishRace() {
    phase = 'done';
    if (mode === 'ai') {
      // let unfinished AI cars finish by projected time
      racers.forEach(r => { if (!r.done) { r.done = true; const rem = LAPS * L - r.prog; r.finishT = raceT + Math.max(0.5, rem / Math.max(300, r.v || 400)); } });
    } else net.sendFin(me.finishT);
    showResult();
    hud();
  }

  /* ───────── lobby UI ───────── */
  const lobby = $('raceLobby');
  const VEH_ICON = { sedan: '🚗', sport: '🏎️', hatch: '🚘', suv: '🚙', jeep: '🚙', pickup: '🛻', van: '🚐', taxi: '🚕', police: '🚓', formula: '🏁', moto: '🏍️', scooter: '🛵', bus: '🚌', truck: '🚚' };
  const msg = (t, bad) => { $('rlMsg').textContent = t || ''; $('rlMsg').classList.toggle('bad', !!bad); };
  const busy = (on) => ['rlAI', 'rlHost', 'rlJoin'].forEach(id => { $(id).disabled = on; });
  function showLobby(view) {
    lobby.hidden = false;
    $('rlMenu').hidden = $('rlNameBox').hidden = view !== 'menu';
    $('rlRoom').hidden = $('rlRoomTop').hidden = view !== 'room';
    $('rlVPick').hidden = true;
    if (view === 'menu') { busy(false); $('rlName').value = localStorage.getItem(NAME_KEY) || ''; }
    renderSetup();
  }

  /* track cards + vehicle picker (the host picks the track for everyone in a room) */
  const canPickTrack = () => mode === 'ai' || (net && net.isHost);
  const trackCards = TRACKS.map(def => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'rl-track'; b.dataset.id = def.id;
    const cv = document.createElement('canvas'); cv.width = 132; cv.height = 84;
    const g = cv.getContext('2d'), pts = outline(def.cp, 140);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    pts.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
    const k = Math.min(112 / (x1 - x0), 64 / (y1 - y0)), ox = 66 - (x0 + x1) / 2 * k, oy = 42 - (y0 + y1) / 2 * k;
    g.fillStyle = def.th.mini; g.fillRect(0, 0, 132, 84);
    g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(ox + x * k, oy + y * k) : g.moveTo(ox + x * k, oy + y * k))); g.closePath();
    g.strokeStyle = '#f8fafc'; g.lineWidth = 7; g.stroke(); g.strokeStyle = '#1f2937'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#facc15'; g.beginPath(); g.arc(ox + pts[0][0] * k, oy + pts[0][1] * k, 4, 0, Math.PI * 2); g.fill();
    b.appendChild(cv);
    b.insertAdjacentHTML('beforeend', `<b>${def.icon} ${def.name}</b><small>${def.tag} · ${def.laps} lap</small>`);
    b.addEventListener('click', () => pickTrack(def.id));
    $('rlTracks').appendChild(b);
    return b;
  });
  function pickTrack(id) {
    if (!canPickTrack()) return;
    buildTrack(trackById(id)); grid(); camInit = false; hud();
    if (mode === 'online' && net.isHost) net.setTrack(id);
    renderSetup();
  }
  function renderSetup() {
    const can = canPickTrack();
    trackCards.forEach(b => { b.classList.toggle('on', b.dataset.id === TR.id); b.disabled = !can && b.dataset.id !== TR.id; });
    $('rlTrackNote').textContent = can ? '' : '(dipilih host)';
    const cur = trackCards.find(b => b.dataset.id === TR.id);
    if (cur && !lobby.hidden) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const { entry, color } = api.playerVehicle();
    $('rlVehIco').textContent = VEH_ICON[entry.id] || '🚗';
    $('rlVehName').textContent = entry.name;
    $('rlVehStat').textContent = Math.round(entry.st.max / 4.5) + ' km/h · ' + entry.desc;
    $('rlVehCol').style.background = color;
    if (!$('rlVPick').hidden) renderVPick();
  }
  function renderVPick() {
    const { entry, color } = api.playerVehicle();
    $('rlVGrid').innerHTML = api.V.CATALOG.map(e => `<button type="button" class="rl-v${e.id === entry.id ? ' on' : ''}" data-v="${e.id}" title="${e.name}"><span>${VEH_ICON[e.id] || '🚗'}</span><small>${e.name}</small></button>`).join('');
    $('rlVCols').innerHTML = entry.colors.map(c => `<button type="button" class="g-color${c === color ? ' on' : ''}" data-c="${c}" style="background:${c}" aria-label="Warna ${c}"></button>`).join('');
  }
  function setVehicle(id, color) {
    const e = api.CAT[id]; if (!e) return;
    if (!e.colors.includes(color)) color = e.colors[0];
    api.setPlayerVehicle(id, color);
    fitPlayer();
    if (mode === 'online') { placeSlot(me, me.slot || 0); net.setVehicle(myVeh()); } else grid();
    camInit = false;
    renderSetup();
  }
  $('rlVehBtn').addEventListener('click', () => { const p = $('rlVPick'); p.hidden = !p.hidden; $('rlVehBtn').innerHTML = p.hidden ? '<i class="fa-solid fa-repeat"></i> Ganti' : '<i class="fa-solid fa-check"></i> Selesai'; renderSetup(); });
  $('rlVGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) setVehicle(b.dataset.v, api.playerVehicle().color); });
  $('rlVCols').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) setVehicle(api.playerVehicle().entry.id, b.dataset.c); });
  function renderRoom(players) {
    if (lobby.hidden && phase !== 'lobby') return;
    $('rlCodeBig').textContent = net.code;
    const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    $('rlPlayers').innerHTML = players.slice().sort((a, b) => a.slot - b.slot).map(p => {
      const e = api.CAT[p.veh && p.veh.id];
      return `<li><i style="background:${COLORS[p.slot % COLORS.length]}"></i><b>${esc(p.name)}</b>${p.id === net.myId ? '<em>kamu</em>' : ''}${p.host ? '<em class="h">host</em>' : ''}<span>${e ? (VEH_ICON[e.id] || '🚗') + ' ' + esc(e.name) : ''}</span></li>`;
    }).join('');
    const n = players.length;
    if (net.isHost) {
      $('rlStart').hidden = false; $('rlStart').disabled = n < 2;
      $('rlWait').textContent = n < 2 ? 'Bagikan kode atau link ke temanmu, lalu kembali ke halaman ini dan biarkan tetap terbuka sampai temanmu masuk.' : n + ' pemain siap. Mulai kapan saja!';
    } else { $('rlStart').hidden = true; $('rlWait').textContent = 'Menunggu host memulai balapan…'; }
  }
  function backToMenu(text) {
    if (net) net.leave();
    setMode('ai'); phase = 'lobby'; grid();
    $('raceResult').hidden = true;
    showLobby('menu'); msg(text, !!text);
  }
  async function hostRoom() {
    if (!net) return msg('Mode online tidak tersedia.', true);
    busy(true); msg('Membuat room…');
    try {
      fitPlayer();
      await net.host(myName(), myVeh());
      net.setTrack(TR.id);
      setMode('online'); syncRemotes(net.players); grid();
      showLobby('room'); renderRoom(net.players); msg('');
    } catch (e) { busy(false); msg(e && e.message === 'lib' ? 'Gagal memuat modul online. Cek koneksi internet.' : 'Gagal membuat room. Coba lagi sebentar.', true); }
  }
  async function joinRoom(code) {
    if (!net) return msg('Mode online tidak tersedia.', true);
    code = net.cleanCode(code);
    if (code.length !== 4) { msg('Kode room terdiri dari 4 huruf/angka.', true); $('rlCode').focus(); return; }
    busy(true); msg('Menghubungkan ke room ' + code + '…');
    try {
      fitPlayer();
      await net.join(code, myName(), myVeh());
      setMode('online');
      if (net.track && net.track !== TR.id) buildTrack(trackById(net.track));
      grid(); camInit = false;
      showLobby('room'); msg('');
      syncRemotes(net.players); renderRoom(net.players);
    } catch (e) {
      busy(false);
      const t = e && e.type === 'peer-unavailable' ? 'Room ' + code + ' tidak ditemukan. Cek lagi kodenya, atau host sudah menutup room.'
        : e && e.message === 'nohost' ? 'Host room ' + code + ' tidak menjawab. Minta host membuka lagi halaman game (jangan ditinggal ke aplikasi lain), lalu tekan Gabung lagi.'
        : e && e.message === 'ice' ? 'Kamu dan host tidak bisa tersambung langsung: jaringan salah satu dari kalian memblokirnya (sering terjadi di data seluler atau Wi-Fi kantor/sekolah). Coba pakai Wi-Fi yang sama, atau ganti jaringan.'
        : e && e.message === 'timeout' ? 'Tidak bisa terhubung ke server room. Cek koneksi internet lalu coba lagi.'
        : e && e.message === 'lib' ? 'Gagal memuat modul online. Cek koneksi internet.' : 'Gagal bergabung. Coba lagi.';
      msg(t, true); net.leave();
    }
  }
  $('rlAI').addEventListener('click', () => { setMode('ai'); fitPlayer(); start(); });
  $('rlHost').addEventListener('click', hostRoom);
  $('rlJoin').addEventListener('click', () => joinRoom($('rlCode').value));
  $('rlCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); joinRoom($('rlCode').value); } });
  $('rlCode').addEventListener('input', () => { const v = net ? net.cleanCode($('rlCode').value) : $('rlCode').value; if (v !== $('rlCode').value) $('rlCode').value = v; });
  $('rlName').addEventListener('change', () => { try { localStorage.setItem(NAME_KEY, $('rlName').value.trim().slice(0, 16)); } catch (e) { /* ignore */ } });
  $('rlStart').addEventListener('click', () => { if (net && net.isHost && net.players.length >= 2) net.startRace(); });
  $('rlLeave').addEventListener('click', () => backToMenu(''));
  $('rlBack').addEventListener('click', () => api.exitToCity(api.gate));
  $('rlShare').addEventListener('click', async () => {
    const url = location.origin + location.pathname + '?race=' + net.code;
    const text = 'Ayo balapan di Mirhan Circuit! Kode room: ' + net.code;
    try {
      if (navigator.share && api.coarse) await navigator.share({ title: 'Mirhan Circuit', text, url });
      else { await navigator.clipboard.writeText(text + '\n' + url); msg('Link undangan disalin ✓'); }
    } catch (e) { msg('Bagikan kode ini: ' + net.code); }
  });

  if (net) {
    net.on('lobby', (players, code, track) => {
      if (mode !== 'online') return;
      if (track && track !== TR.id) { buildTrack(trackById(track)); grid(); camInit = false; }
      syncRemotes(players); renderRoom(players); renderSetup();
    });
    net.on('start', (players, track) => {
      if (mode !== 'online') return;
      if (track && track !== TR.id) buildTrack(trackById(track));
      syncRemotes(players);
      for (const r of remotes.values()) r.seen = false;
      start();
    });
    net.on('state', (d) => {
      const r = remotes.get(d.id); if (!r || mode !== 'online') return;
      if (!r.seen || Math.hypot(d.x - r.x, d.y - r.y) > 400) { r.x = d.x; r.y = d.y; r.a = d.a; }
      r.seen = true; r.tx = d.x; r.ty = d.y; r.ta = d.a; r.tv = d.v; r.trecv = performance.now();
      r.steer = d.st || 0; r.brake = !!d.b; r.lap = d.lap; r.prog = d.prog; r.idx = d.i | 0;
      if (d.done && !r.done) { r.done = true; r.finishT = d.ft; }
      r.v = d.v;
    });
    net.on('fin', (d) => {
      const r = remotes.get(d.id); if (!r) return;
      r.done = true; r.finishT = d.ft;
      if (phase === 'done') showResult();
    });
    net.on('left', (id) => {
      const r = remotes.get(id); if (!r) return;
      scene.remove(r.mesh); remotes.delete(id);
      if (mode === 'online') racers = [me, ...remotes.values()];
      if (phase === 'race' || phase === 'count') center(r.name + ' keluar', 1300, 'warn');
      if (phase === 'done') showResult();
    });
    net.on('end', () => { if (phase === 'done') showResult(); });
    net.on('hostLeft', () => { if (mode === 'online') { $('raceHud').hidden = false; backToMenu('Host menutup room.'); } });
    net.on('status', (t) => { if (!lobby.hidden) msg(t); });
    net.on('error', (t) => { if (!lobby.hidden) msg(t, true); else center('⚠️ ' + t, 2500, 'warn'); });
  }

  /* ───────── minimap ───────── */
  function drawMini() {
    const c = api.mctx, cw = api.mini.width, ch = api.mini.height;
    const s = Math.min((cw - 20) / (maxX - minX), (ch - 20) / (maxY - minY));
    const ox = cw / 2 - CX * s, oy = ch / 2 - CY * s;
    c.fillStyle = TR.th.mini; c.fillRect(0, 0, cw, ch);
    c.save(); c.translate(ox, oy); c.scale(s, s);
    c.lineJoin = 'round'; c.strokeStyle = '#f8fafc'; c.lineWidth = TW + 70; c.stroke(mapPath);
    c.strokeStyle = '#374151'; c.lineWidth = TW; c.stroke(mapPath);
    c.restore();
    c.fillStyle = '#fff'; c.fillRect(ox + S0.x * s - 1, oy + S0.y * s - 6, 3, 12);
    for (const r of racers.slice().reverse()) {
      c.fillStyle = r.col; c.strokeStyle = '#fff'; c.lineWidth = r === me ? 2 : 1;
      c.beginPath(); c.arc(ox + r.x * s, oy + r.y * s, r === me ? 5 : 3.8, 0, Math.PI * 2); c.fill(); c.stroke();
    }
  }

  /* ───────── extension interface ───────── */
  const ext = {
    enter(arg) {
      document.body.classList.add('mode-race');
      $('raceHud').hidden = false;
      api.setSceneDoor(api.gate);
      api.setPrompt(null);
      fitPlayer();
      api.setHint('<span><kbd>W</kbd><kbd>S</kbd> gas/rem</span><span><kbd>A</kbd><kbd>D</kbd> setir</span><span><kbd>Space</kbd> drift</span><span><kbd>R</kbd> ulang</span><span><kbd>Esc</kbd> keluar</span>');
      setMode('ai'); phase = 'lobby'; grid(); camInit = false; raceT = 0; hud();
      showLobby('menu'); msg('');
      if (!net) { $('rlHost').hidden = true; $('rlJoinBox').hidden = true; }
      if (arg && arg.join) { $('rlCode').value = arg.join; joinRoom(arg.join); }
    },
    exit() {
      document.body.classList.remove('mode-race');
      $('raceHud').hidden = true; $('raceCenter').hidden = true; $('raceResult').hidden = true; lobby.hidden = true;
      if (net) net.leave();
      setMode('ai');
      phase = 'idle';
    },
    escape() { api.exitToCity(api.gate); },
    listPanel() { api.exitToCity(api.gate); },
    action() { if (phase === 'done' && mode === 'ai') start(); },
    key(k, code) { if ((k === 'r' || code === 'KeyR') && mode === 'ai' && phase !== 'lobby') start(); },
    moving() { return Math.abs(me.v) > 40; },
    debug() { return { phase, mode, raceT, L, me: { x: Math.round(me.x), y: Math.round(me.y), lap: me.lap, done: me.done }, racers: racers.map(r => ({ name: r.name, lap: r.lap, idx: r.idx, v: Math.round(r.v), done: r.done, x: Math.round(r.x), y: Math.round(r.y) })) }; },
    update(dt) {
      if (phase === 'idle' || phase === 'lobby') return;
      clock += dt;
      if (centerTimer > 0) { centerTimer -= dt * 1000; if (centerTimer <= 0) $('raceCenter').hidden = true; }
      if (mode === 'online' && (sendT -= dt) <= 0) {
        sendT = 1 / 15;
        const r1 = (v) => Math.round(v * 10) / 10;
        net.sendState({ x: r1(me.x), y: r1(me.y), a: Math.round(me.a * 1000) / 1000, v: Math.round(me.v), st: Math.round(me.steer * 100) / 100, b: me.brake ? 1 : 0, lap: me.lap, prog: Math.round(me.prog), i: me.idx, done: me.done ? 1 : 0, ft: me.finishT });
      }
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
      if (mode === 'ai') for (let k = 1; k < racers.length; k++) ai(racers[k], dt);
      contacts();
      if (phase === 'race') {
        if (me.lap > prevLap && me.lap >= 1) {
          lastLap = raceT - lapStart; lapStart = raceT;
          if (!bestLap || lastLap < bestLap) bestLap = lastLap;
          if (me.lap < LAPS) center(me.lap === LAPS - 1 ? 'LAP TERAKHIR!' : 'LAP ' + (me.lap + 1), 1300, 'lap');
        }
        if (mode === 'ai') { for (const r of racers) if (!r.done && r.lap >= LAPS) { r.done = true; r.finishT = raceT; finished.push(r); } }
        else if (!me.done && me.lap >= LAPS) { me.done = true; me.finishT = raceT; }
        if (me.done) { center('FINISH! 🏁', 1500, 'go'); finishRace(); }
        // wrong way
        const fwd = Math.cos(me.a) * T[me.idx].tx + Math.sin(me.a) * T[me.idx].ty;
        wrongT = (fwd < -0.3 && Math.abs(me.v) > 60) ? wrongT + dt : 0;
        if (wrongT > 1.2 && centerTimer <= 0) center('⚠️ SALAH ARAH', 900, 'warn');
        if (offT > 4 && centerTimer <= 0) center('Kembali ke aspal!', 900, 'warn');
      }
      // host closes the race once everyone is in (or 60 s after the first finisher), so new friends can join
      if (mode === 'online' && net.isHost && phase === 'done') {
        hostEndT += dt;
        if (hostEndT > 0 && (racers.every(r => r.done) || hostEndT > 60)) { hostEndT = -1e9; net.endRace(); showResult(); }
      }
    },
    render(dt, t) {
      const now = performance.now();
      for (const r of racers) {
        if (r.remote && r.seen) {                 // smooth the network updates: dead-reckon, then ease toward it
          const ahead = Math.min(0.25, (now - r.trecv) / 1000);
          const px = r.tx + Math.cos(r.ta) * r.tv * ahead, py = r.ty + Math.sin(r.ta) * r.tv * ahead;
          const k = 1 - Math.exp(-dt * 12);
          r.x += (px - r.x) * k; r.y += (py - r.y) * k; r.a = wrapAng(r.a + wrapAng(r.ta - r.a) * k);
        }
        api.placeCar(r.mesh, r.x, r.y, r.a, r.v, r.steer, dt);
        r.mesh.position.x = X(r.x); r.mesh.position.z = X(r.y);
      }
      for (const r of racers) if (r.tag) r.tag.visible = mode === 'online' || Math.hypot(r.x - me.x, r.y - me.y) > 240;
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
  $('rrAgain').addEventListener('click', () => {
    if (mode === 'online') { if (net.isHost) net.startRace(); return; }
    $('raceResult').hidden = true; start();
  });
  $('rrExit').addEventListener('click', () => { $('raceResult').hidden = true; api.exitToCity(api.gate); });
  return ext;
};
