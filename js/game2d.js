/* ============================================================
   KOTA MIRHAN — top-down driving portfolio
   Drive the car, stop at a building's door, press E to enter.
   ============================================================ */
(function () {
  'use strict';

  const canvas = document.getElementById('world');
  const ctx = canvas.getContext('2d');
  const mini = document.getElementById('minimap');
  const mctx = mini.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ───────── WORLD LAYOUT ───────── */
  const W = 2900, H = 2000, RW = 120, SW = 14;           // world size, road width, sidewalk
  const ROAD_Y = [400, 1000, 1600];
  const ROAD_X = [400, 1100, 1800, 2500];
  const COLS = [[460, 1040], [1160, 1740], [1860, 2440]];
  const ROWS = [[0, 340], [460, 940], [1060, 1540]];

  const BUILDINGS = [
    { id: 'services',     name: 'Toko Jasa',          sub: 'Services',           label: '// what i do',      icon: '🛍️', col: 0, row: 0, roof: '#f59e0b', wall: '#fff7e6', style: 'shop' },
    { id: 'github',       name: 'Menara GitHub',      sub: 'GitHub Activity',    label: '// coding activity', icon: '🐙', col: 1, row: 0, roof: '#334155', wall: '#e2e8f0', style: 'tower' },
    { id: 'contact',      name: 'Kantor Pos',         sub: 'Contact',            label: '// get in touch',   icon: '📮', col: 2, row: 0, roof: '#dc2626', wall: '#fff1f2', style: 'post' },
    { id: 'about',        name: 'Rumah Mirhan',       sub: 'About Me',           label: '// about me',       icon: '🏠', col: 0, row: 1, roof: '#ea580c', wall: '#fffbeb', style: 'house' },
    { id: 'portfolio',    name: 'Perpustakaan',       sub: 'Portfolio & Projects', label: '// projects',     icon: '📚', col: 1, row: 1, roof: '#a16207', wall: '#fefce8', style: 'library' },
    { id: 'certificates', name: 'Gedung Sertifikat',  sub: 'Sertifikat & Penghargaan', label: '// certificates', icon: '🏆', col: 2, row: 1, roof: '#7c3aed', wall: '#f5f3ff', style: 'hall' },
    { id: 'skills',       name: 'Bengkel Skill',      sub: 'Skills & Technologies', label: '// tech stack',  icon: '🔧', col: 0, row: 2, roof: '#0891b2', wall: '#ecfeff', style: 'garage' },
    { id: 'experience',   name: 'Kantor Karier',      sub: 'Work Experience',    label: '// career path',    icon: '🏢', col: 1, row: 2, roof: '#2563eb', wall: '#eff6ff', style: 'office' },
    { id: 'guestbook',    name: 'Kafe Kesan & Pesan', sub: 'Guestbook',          label: '// guestbook',      icon: '☕', col: 2, row: 2, roof: '#be185d', wall: '#fdf2f8', style: 'cafe' }
  ];

  BUILDINGS.forEach(b => {
    const [x0, x1] = COLS[b.col], [y0, y1] = ROWS[b.row];
    b.w = 380; b.h = b.row === 0 ? 210 : 290;
    const cx = (x0 + x1) / 2, bottom = y1 - 84;
    b.x = cx - b.w / 2; b.y = bottom - b.h; b.cx = cx; b.bottom = bottom;
    b.drive = { x: cx - 55, y: bottom, w: 110, h: y1 - bottom };
    b.zone = { x: cx - 100, y: bottom, w: 200, h: y1 - bottom + 60 };
    b.wallH = 48;
  });

  // Static obstacles (rects) besides buildings
  const solids = BUILDINGS.map(b => ({ x: b.x, y: b.y, w: b.w, h: b.h }));
  const billboard = { x: 60, y: 640, w: 220, h: 26 };
  solids.push(billboard);

  // Parking lot with parked cars
  const parking = { x: 1890, y: 1700, w: 520, h: 260 };
  const parked = [];
  const PARK_COLORS = ['#22c55e', '#eab308', '#a855f7', '#0ea5e9', '#f97316', '#64748b'];
  [0, 1, 3, 4, 6].forEach((slot, i) => {
    const r = { x: parking.x + 20 + slot * 70 + 12, y: parking.y + 18, w: 34, h: 62, c: PARK_COLORS[i % 6] };
    parked.push(r); solids.push(r);
  });
  [1, 2, 5].forEach((slot, i) => {
    const r = { x: parking.x + 20 + slot * 70 + 12, y: parking.y + parking.h - 80, w: 34, h: 62, c: PARK_COLORS[(i + 3) % 6] };
    parked.push(r); solids.push(r);
  });

  const lake = { x: 1450, y: 1830, rx: 230, ry: 115 };
  const fountain = { x: 750, y: 1830, r: 46 };

  /* ───────── TREES (seeded) ───────── */
  let seed = 1337;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const trees = [];
  const inRect = (px, py, r, pad) => px > r.x - pad && px < r.x + r.w + pad && py > r.y - pad && py < r.y + r.h + pad;
  function treeOk(x, y) {
    for (const ry of ROAD_Y) if (Math.abs(y - ry) < RW / 2 + SW + 22) return false;
    for (const rx of ROAD_X) if (Math.abs(x - rx) < RW / 2 + SW + 22) return false;
    for (const b of BUILDINGS) { if (inRect(x, y, b, 34) || inRect(x, y, b.zone, 30)) return false; }
    if (inRect(x, y, billboard, 40) || inRect(x, y, { x: 40, y: 560, w: 260, h: 120 }, 10)) return false;
    if (inRect(x, y, parking, 30)) return false;
    const lx = (x - lake.x) / (lake.rx + 40), ly = (y - lake.y) / (lake.ry + 40);
    if (lx * lx + ly * ly < 1) return false;
    if (Math.hypot(x - fountain.x, y - fountain.y) < 150) return false;
    if (Math.abs(x - fountain.x) < 30 || Math.abs(y - fountain.y) < 30) { if (x > 460 && x < 1040 && y > 1660) return false; }
    for (const t of trees) if (Math.hypot(t.x - x, t.y - y) < 52) return false;
    return x > 20 && x < W - 20 && y > 20 && y < H - 20;
  }
  for (let i = 0; i < 2600 && trees.length < 230; i++) {
    const x = rnd() * W, y = rnd() * H;
    if (treeOk(x, y)) trees.push({ x, y, r: 16 + rnd() * 8, hue: 110 + rnd() * 35, light: 34 + rnd() * 10 });
  }
  const flowers = [];
  for (let i = 0; i < 400; i++) {
    const x = rnd() * W, y = rnd() * H;
    let ok = true;
    for (const ry of ROAD_Y) if (Math.abs(y - ry) < RW / 2 + SW + 6) ok = false;
    for (const rx of ROAD_X) if (Math.abs(x - rx) < RW / 2 + SW + 6) ok = false;
    for (const b of BUILDINGS) if (inRect(x, y, b, 12) || inRect(x, y, b.drive, 8)) ok = false;
    if (inRect(x, y, parking, 10)) ok = false;
    if (ok) flowers.push({ x, y, c: ['#fde047', '#f472b6', '#ffffff', '#fb923c'][i % 4] });
  }

  /* ───────── NPC CARS (horizontal roads) ───────── */
  const NPC_COLORS = ['#0ea5e9', '#facc15', '#22c55e', '#f97316', '#e11d48', '#8b5cf6'];
  const npcs = [];
  ROAD_Y.forEach((ry, i) => {
    npcs.push({ x: 300 + i * 700, y: ry + 30, dir: 1, v: 120 + i * 25, c: NPC_COLORS[i * 2] });
    npcs.push({ x: 2400 - i * 600, y: ry - 30, dir: -1, v: 110 + i * 30, c: NPC_COLORS[i * 2 + 1] });
  });

  /* ───────── PLAYER CAR ───────── */
  const car = { x: 750, y: 1000, a: 0, v: 0, r: 19, steer: 0 };
  const skids = [];
  let shake = 0;

  /* ───────── INPUT ───────── */
  const keys = {};
  const joy = { active: false, x: 0, y: 0, id: null };
  let state = 'intro';   // intro | drive | room | travel
  let nearB = null;

  const typing = () => { const t = document.activeElement; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'); };

  window.addEventListener('keydown', (e) => {
    if (typing()) return;
    const k = e.key.toLowerCase();
    const cert = document.querySelector('.cert-box:not([hidden])');
    if (k === 'escape') {
      if (cert) return;                       // certificates.js closes its own lightbox
      if (state === 'room') closeRoom();
      else if (state === 'travel') closeTravel();
      return;
    }
    if (state === 'intro' && (k === 'enter' || k === ' ')) { e.preventDefault(); startGame(); return; }
    if (state !== 'drive') return;
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    keys[k] = true;
    if ((k === 'e' || k === 'enter') && nearB) enterBuilding(nearB);
    if (k === 'm') openTravel();
  }, true);   // capture: runs before certificates.js closes its lightbox
  window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  // Touch joystick
  const joyEl = $('joy'), knob = $('joyKnob');
  function joyMove(e) {
    const r = joyEl.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, max = r.width / 2 - 14;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    joy.x = dx / max; joy.y = dy / max;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  joyEl.addEventListener('pointerdown', (e) => { joy.active = true; joy.id = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyMove(e); });
  joyEl.addEventListener('pointermove', (e) => { if (joy.active && e.pointerId === joy.id) joyMove(e); });
  const joyEnd = () => { joy.active = false; joy.x = joy.y = 0; knob.style.transform = ''; };
  joyEl.addEventListener('pointerup', joyEnd);
  joyEl.addEventListener('pointercancel', joyEnd);

  // Click a building on the map → go inside
  let cam = { x: car.x, y: car.y, z: 1 };
  function screenToWorld(sx, sy) {
    return { x: (sx - innerWidth / 2) / cam.z + cam.x, y: (sy - innerHeight / 2) / cam.z + cam.y };
  }
  function buildingAt(sx, sy) {
    const p = screenToWorld(sx, sy);
    return BUILDINGS.find(b => inRect(p.x, p.y, b, 0) || inRect(p.x, p.y, b.zone, 0));
  }
  canvas.addEventListener('click', (e) => {
    if (state !== 'drive') return;
    const b = buildingAt(e.clientX, e.clientY);
    if (b) travelTo(b);
  });
  canvas.addEventListener('mousemove', (e) => {
    canvas.style.cursor = state === 'drive' && buildingAt(e.clientX, e.clientY) ? 'pointer' : '';
  });

  /* ───────── PHYSICS ───────── */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrapAng = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

  function inLake(x, y) { const dx = (x - lake.x) / lake.rx, dy = (y - lake.y) / lake.ry; return dx * dx + dy * dy < 1; }

  function update(dt) {
    let throttle = 0, steer = 0, hand = false;
    if (state === 'drive') {
      if (keys['w'] || keys['arrowup']) throttle += 1;
      if (keys['s'] || keys['arrowdown']) throttle -= 1;
      if (keys['a'] || keys['arrowleft']) steer -= 1;
      if (keys['d'] || keys['arrowright']) steer += 1;
      hand = !!keys[' '];
      if (joy.active) {
        const m = Math.min(1, Math.hypot(joy.x, joy.y));
        if (m > 0.15) {
          const want = Math.atan2(joy.y, joy.x);
          const diff = wrapAng(want - car.a);
          if (Math.abs(diff) > 2.4 && car.v < 60) { throttle = -m; steer = clamp(-wrapAng(want + Math.PI - car.a) * 2, -1, 1); }
          else { steer = clamp(diff * 2.2, -1, 1); throttle = m * (Math.abs(diff) < 1.4 ? 1 : 0.35); }
        }
      }
    }

    const water = inLake(car.x, car.y);
    const MAXF = water ? 120 : 560, MAXR = -200, ACC = 430, BRAKE = 950, FRIC = water ? 600 : 240;
    if (throttle > 0) car.v += (car.v < 0 ? BRAKE : ACC) * throttle * dt;
    else if (throttle < 0) car.v -= (car.v > 0 ? BRAKE : ACC * 0.6) * -throttle * dt;
    else { const f = FRIC * dt; car.v = Math.abs(car.v) <= f ? 0 : car.v - Math.sign(car.v) * f; }
    if (hand) { const f = 700 * dt; car.v = Math.abs(car.v) <= f ? 0 : car.v - Math.sign(car.v) * f; }
    car.v = clamp(car.v, MAXR, MAXF);
    if (water && car.v > MAXF) car.v = MAXF;

    car.steer += (steer - car.steer) * Math.min(1, dt * 10);
    const grip = clamp(Math.abs(car.v) / 160, 0, 1);
    car.a = wrapAng(car.a + car.steer * (hand ? 3.6 : 2.7) * grip * Math.sign(car.v) * dt);

    const nx = car.x + Math.cos(car.a) * car.v * dt;
    const ny = car.y + Math.sin(car.a) * car.v * dt;
    car.x = nx; car.y = ny;
    collide();

    // skid marks
    if (Math.abs(car.v) > 250 && (Math.abs(car.steer) > 0.75 || hand)) {
      const bx = car.x - Math.cos(car.a) * 14, by = car.y - Math.sin(car.a) * 14;
      const px = -Math.sin(car.a) * 9, py = Math.cos(car.a) * 9;
      skids.push({ x1: bx + px, y1: by + py, x2: bx - px, y2: by - py, life: 1 });
      if (skids.length > 500) skids.shift();
    }
    for (const s of skids) s.life -= dt * 0.12;
    while (skids.length && skids[0].life <= 0) skids.shift();

    // NPCs
    for (const n of npcs) {
      const blocked = Math.abs(car.y - n.y) < 34 && (n.dir > 0 ? car.x - n.x > 0 && car.x - n.x < 90 : n.x - car.x > 0 && n.x - car.x < 90);
      if (!blocked) n.x += n.v * n.dir * dt;
      if (n.x > W + 60) n.x = -60;
      if (n.x < -60) n.x = W + 60;
    }

    // Door detection
    nearB = null;
    if (state === 'drive') for (const b of BUILDINGS) if (inRect(car.x, car.y, b.zone, 0)) nearB = b;
    updatePrompt();

    shake = Math.max(0, shake - dt * 30);
  }

  function bump(nx, ny, pen) {
    car.x += nx * pen; car.y += ny * pen;
    const vx = Math.cos(car.a) * car.v, vy = Math.sin(car.a) * car.v;
    const into = vx * nx + vy * ny;
    if (into < 0) {
      if (Math.abs(car.v) > 200 && !reduceMotion) shake = Math.min(10, Math.abs(car.v) / 40);
      car.v *= -0.3;
    }
  }

  function collide() {
    const r = car.r;
    for (const s of solids) {
      const qx = clamp(car.x, s.x, s.x + s.w), qy = clamp(car.y, s.y, s.y + s.h);
      const dx = car.x - qx, dy = car.y - qy, d = Math.hypot(dx, dy);
      if (d < r) {
        if (d === 0) { bump(0, 1, r); continue; }
        bump(dx / d, dy / d, r - d);
      }
    }
    const circles = trees.map(t => ({ x: t.x, y: t.y, r: 12 }));
    circles.push(fountain);
    for (const n of npcs) circles.push({ x: n.x, y: n.y, r: 18 });
    for (const c of circles) {
      const dx = car.x - c.x, dy = car.y - c.y, d = Math.hypot(dx, dy), m = r + c.r;
      if (d < m && d > 0) bump(dx / d, dy / d, m - d);
    }
    if (car.x < r) bump(1, 0, r - car.x);
    if (car.y < r) bump(0, 1, r - car.y);
    if (car.x > W - r) bump(-1, 0, car.x - (W - r));
    if (car.y > H - r) bump(0, -1, car.y - (H - r));
  }

  /* ───────── RENDER ───────── */
  let vw = 0, vh = 0, dpr = 1;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    vw = innerWidth; vh = innerHeight;
    canvas.width = vw * dpr; canvas.height = vh * dpr;
    canvas.style.width = vw + 'px'; canvas.style.height = vh + 'px';
  }
  window.addEventListener('resize', resize);
  resize();

  function rrect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  // grass texture pattern
  const grassPat = (() => {
    const p = document.createElement('canvas'); p.width = p.height = 64;
    const g = p.getContext('2d');
    g.fillStyle = '#7ccf5b'; g.fillRect(0, 0, 64, 64);
    let s = 7; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 40; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,60,0,0.07)'; g.fillRect(r() * 64, r() * 64, 2, 3); }
    return ctx.createPattern(p, 'repeat');
  })();

  function drawGround(view) {
    ctx.fillStyle = grassPat; ctx.fillRect(0, 0, W, H);

    // park paths
    ctx.fillStyle = '#e7d9b8';
    ctx.fillRect(460, fountain.y - 18, 580, 36);
    ctx.fillRect(fountain.x - 18, 1660, 36, 340);
    ctx.beginPath(); ctx.arc(fountain.x, fountain.y, 95, 0, Math.PI * 2); ctx.fill();

    // lake
    ctx.fillStyle = '#e7d9b8';
    ctx.beginPath(); ctx.ellipse(lake.x, lake.y, lake.rx + 14, lake.ry + 14, 0, 0, Math.PI * 2); ctx.fill();
    const lg = ctx.createRadialGradient(lake.x, lake.y, 10, lake.x, lake.y, lake.rx);
    lg.addColorStop(0, '#60a5fa'); lg.addColorStop(1, '#2563eb');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.ellipse(lake.x, lake.y, lake.rx, lake.ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
    const t = performance.now() / 1000;
    for (let i = 0; i < 4; i++) {
      const k = ((t * 0.25 + i / 4) % 1);
      ctx.globalAlpha = 1 - k;
      ctx.beginPath(); ctx.ellipse(lake.x + 40 - i * 30, lake.y - 10 + i * 12, 20 + k * 50, 6 + k * 18, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // sidewalks then asphalt
    ctx.fillStyle = '#d6d3d1';
    for (const y of ROAD_Y) ctx.fillRect(0, y - RW / 2 - SW, W, RW + SW * 2);
    for (const x of ROAD_X) ctx.fillRect(x - RW / 2 - SW, 0, RW + SW * 2, H);
    ctx.fillStyle = '#475569';
    for (const y of ROAD_Y) ctx.fillRect(0, y - RW / 2, W, RW);
    for (const x of ROAD_X) ctx.fillRect(x - RW / 2, 0, RW, H);

    // lane dashes
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 4; ctx.setLineDash([26, 22]);
    ctx.beginPath();
    for (const y of ROAD_Y) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    for (const x of ROAD_X) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    ctx.stroke(); ctx.setLineDash([]);
    // edge lines
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (const y of ROAD_Y) { ctx.moveTo(0, y - RW / 2 + 6); ctx.lineTo(W, y - RW / 2 + 6); ctx.moveTo(0, y + RW / 2 - 6); ctx.lineTo(W, y + RW / 2 - 6); }
    for (const x of ROAD_X) { ctx.moveTo(x - RW / 2 + 6, 0); ctx.lineTo(x - RW / 2 + 6, H); ctx.moveTo(x + RW / 2 - 6, 0); ctx.lineTo(x + RW / 2 - 6, H); }
    ctx.stroke();

    // intersections + crosswalks
    for (const x of ROAD_X) for (const y of ROAD_Y) {
      ctx.fillStyle = '#475569';
      ctx.fillRect(x - RW / 2, y - RW / 2, RW, RW);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 6; i++) {
        const o = -RW / 2 + 10 + i * 18;
        ctx.fillRect(x + o, y - RW / 2 - SW - 2, 10, SW + 2);   // top
        ctx.fillRect(x + o, y + RW / 2, 10, SW + 2);            // bottom
        ctx.fillRect(x - RW / 2 - SW - 2, y + o, SW + 2, 10);   // left
        ctx.fillRect(x + RW / 2, y + o, SW + 2, 10);            // right
      }
    }

    // parking lot
    ctx.fillStyle = '#64748b'; rrect(ctx, parking.x, parking.y, parking.w, parking.h, 12); ctx.fill();
    ctx.fillStyle = '#64748b'; ctx.fillRect(parking.x + parking.w / 2 - 50, 1660, 100, 40);
    ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 7; i++) {
      const x = parking.x + 20 + i * 70;
      ctx.moveTo(x, parking.y + 10); ctx.lineTo(x, parking.y + 90);
      ctx.moveTo(x, parking.y + parking.h - 90); ctx.lineTo(x, parking.y + parking.h - 10);
    }
    ctx.stroke();
    ctx.fillStyle = '#f8fafc'; ctx.font = '700 40px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('P', parking.x + parking.w / 2, parking.y + parking.h / 2);

    // driveways
    for (const b of BUILDINGS) {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(b.drive.x, b.drive.y, b.drive.w, b.drive.h + SW);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      for (let y = b.drive.y + 8; y < b.drive.y + b.drive.h; y += 18) ctx.fillRect(b.cx - 3, y, 6, 9);
    }

    // flowers
    for (const f of flowers) {
      if (f.x < view.x0 || f.x > view.x1 || f.y < view.y0 || f.y > view.y1) continue;
      ctx.fillStyle = f.c; ctx.beginPath(); ctx.arc(f.x, f.y, 2.6, 0, Math.PI * 2); ctx.fill();
    }

    // skid marks
    ctx.lineCap = 'round'; ctx.lineWidth = 4;
    for (const s of skids) {
      ctx.strokeStyle = `rgba(20,20,20,${0.28 * s.life})`;
      ctx.beginPath(); ctx.arc(s.x1, s.y1, 2, 0, Math.PI * 2); ctx.arc(s.x2, s.y2, 2, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }

  function drawFountain() {
    const f = fountain;
    ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.beginPath(); ctx.arc(f.x + 6, f.y + 6, f.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#cbd5e1'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r - 8, 0, Math.PI * 2); ctx.fill();
    const t = performance.now() / 300;
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + t * 0.2, d = 12 + Math.sin(t + i) * 6;
      ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.arc(f.x, f.y, 8, 0, Math.PI * 2); ctx.fill();
  }

  function drawBillboard() {
    const b = billboard;
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(b.x + 10, b.y - 92, b.w, 110);
    ctx.fillStyle = '#334155'; ctx.fillRect(b.x + 30, b.y - 10, 10, 36); ctx.fillRect(b.x + b.w - 40, b.y - 10, 10, 36);
    ctx.fillStyle = '#0f172a'; rrect(ctx, b.x, b.y - 100, b.w, 100, 10); ctx.fill();
    const g = ctx.createLinearGradient(b.x, 0, b.x + b.w, 0); g.addColorStop(0, '#2563eb'); g.addColorStop(1, '#7c3aed');
    ctx.fillStyle = g; rrect(ctx, b.x + 6, b.y - 94, b.w - 12, 88, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '600 13px "Space Mono", monospace'; ctx.fillText('SELAMAT DATANG DI', b.x + b.w / 2, b.y - 76);
    ctx.font = '700 24px Fredoka, sans-serif'; ctx.fillText('KOTA MIRHAN', b.x + b.w / 2, b.y - 52);
    ctx.font = '600 12px Inter, sans-serif'; ctx.fillStyle = '#fde047'; ctx.fillText('Fullstack Developer  →', b.x + b.w / 2, b.y - 26);
  }

  function windowsRow(x, y, w, n, ww, wh, color) {
    const gap = (w - n * ww) / (n + 1);
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = color; rrect(ctx, x + gap + i * (ww + gap), y, ww, wh, 3); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(x + gap + i * (ww + gap) + 3, y + 3, ww * 0.35, 3);
    }
  }

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) + amt, g = ((n >> 8) & 255) + amt, b = (n & 255) + amt;
    r = clamp(r, 0, 255); g = clamp(g, 0, 255); b = clamp(b, 0, 255);
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }

  function drawBuilding(b, time) {
    const { x, y, w, h, wallH } = b;
    const roofH = h - wallH, wy = y + roofH;

    // shadow
    ctx.fillStyle = 'rgba(15,23,42,0.22)';
    rrect(ctx, x + 16, y + 14, w, h, 10); ctx.fill();

    // front wall
    ctx.fillStyle = b.wall; ctx.fillRect(x, wy, w, wallH);
    ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(x, wy + wallH - 6, w, 6);
    ctx.strokeStyle = shade(b.roof, -60); ctx.lineWidth = 3; ctx.strokeRect(x, wy, w, wallH);

    // door
    const dw = 46, dh = 38, dx = b.cx - dw / 2, dy = wy + wallH - dh;
    const open = nearB === b;
    ctx.fillStyle = shade(b.roof, -70); rrect(ctx, dx - 4, dy - 4, dw + 8, dh + 4, 5); ctx.fill();
    ctx.fillStyle = open ? '#fde68a' : '#78350f'; ctx.fillRect(dx, dy, dw, dh);
    if (!open) { ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(b.cx - 1, dy, 2, dh); ctx.fillStyle = '#fbbf24'; ctx.fillRect(b.cx + 5, dy + dh / 2, 4, 4); ctx.fillRect(b.cx - 9, dy + dh / 2, 4, 4); }

    // windows on wall (left/right of door)
    const wc = b.style === 'tower' ? '#38bdf8' : '#7dd3fc';
    windowsRow(x, wy + 10, w / 2 - 34, 3, 28, 20, wc);
    windowsRow(b.cx + 34, wy + 10, w / 2 - 34, 3, 28, 20, wc);

    // roof base
    const rc = b.roof;
    ctx.fillStyle = rc; rrect(ctx, x - 6, y - 6, w + 12, roofH + 8, 10); ctx.fill();
    ctx.fillStyle = shade(rc, 30); rrect(ctx, x, y, w, roofH - 4, 7); ctx.fill();

    ctx.save();
    switch (b.style) {
      case 'house': {
        ctx.fillStyle = shade(rc, 45); ctx.fillRect(x, y, w, roofH / 2 - 2);
        ctx.fillStyle = shade(rc, 10); ctx.fillRect(x, y + roofH / 2 - 2, w, roofH / 2 - 2);
        ctx.strokeStyle = shade(rc, -40); ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(x, y + roofH / 2 - 2); ctx.lineTo(x + w, y + roofH / 2 - 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(0,0,0,0.08)'; ctx.lineWidth = 2;
        for (let i = 1; i < 9; i++) { ctx.beginPath(); ctx.moveTo(x, y + i * roofH / 9); ctx.lineTo(x + w, y + i * roofH / 9); ctx.stroke(); }
        ctx.fillStyle = '#78716c'; ctx.fillRect(x + w - 70, y + 20, 30, 40);
        ctx.fillStyle = '#44403c'; ctx.fillRect(x + w - 66, y + 24, 22, 10);
        // smoke
        for (let i = 0; i < 3; i++) {
          const k = ((time / 2200 + i / 3) % 1);
          ctx.fillStyle = `rgba(241,245,249,${0.7 * (1 - k)})`;
          ctx.beginPath(); ctx.arc(x + w - 55 + k * 30, y + 20 - k * 60, 8 + k * 14, 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'library': {
        ctx.fillStyle = '#fef3c7'; ctx.fillRect(x + 20, y + 20, w - 40, roofH - 44);
        ctx.fillStyle = shade(rc, 20);
        ctx.beginPath(); ctx.moveTo(x + 10, y + roofH - 4); ctx.lineTo(b.cx, y + roofH - 50); ctx.lineTo(x + w - 10, y + roofH - 4); ctx.fill();
        // columns on wall
        ctx.fillStyle = '#fffbeb';
        for (let i = 0; i < 6; i++) { const cx = x + 30 + i * ((w - 60) / 5); if (Math.abs(cx - b.cx) > 40) { ctx.fillRect(cx - 7, wy, 14, wallH); ctx.strokeStyle = '#d6d3d1'; ctx.lineWidth = 1; ctx.strokeRect(cx - 7, wy, 14, wallH); } }
        // book stacks on roof
        const bc = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7'];
        for (let i = 0; i < 10; i++) { ctx.fillStyle = bc[i % 5]; ctx.fillRect(x + 40 + i * 14, y + 34, 11, 46 - (i % 3) * 8); }
        for (let i = 0; i < 10; i++) { ctx.fillStyle = bc[(i + 2) % 5]; ctx.fillRect(x + w - 180 + i * 14, y + 34, 11, 46 - (i % 4) * 7); }
        break;
      }
      case 'hall': {
        ctx.fillStyle = shade(rc, 55);
        ctx.beginPath(); ctx.arc(b.cx, y + roofH / 2 - 6, 70, 0, Math.PI * 2); ctx.fill();
        const g = ctx.createRadialGradient(b.cx - 20, y + roofH / 2 - 26, 5, b.cx, y + roofH / 2 - 6, 60);
        g.addColorStop(0, '#fef08a'); g.addColorStop(1, '#ca8a04');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.cx, y + roofH / 2 - 6, 56, 0, Math.PI * 2); ctx.fill();
        // star sparkles
        for (let i = 0; i < 4; i++) {
          const a = time / 1200 + i * Math.PI / 2;
          ctx.fillStyle = '#fef9c3';
          ctx.beginPath(); ctx.arc(b.cx + Math.cos(a) * 110, y + roofH / 2 - 6 + Math.sin(a) * 50, 4, 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'garage': {
        ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 3;
        for (let i = x + 14; i < x + w; i += 16) { ctx.beginPath(); ctx.moveTo(i, y + 4); ctx.lineTo(i, y + roofH - 8); ctx.stroke(); }
        // roll-up doors over windows
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(x + 22, wy + 6, 100, wallH - 6); ctx.fillRect(x + w - 122, wy + 6, 100, wallH - 6);
        ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2;
        for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(x + 22, wy + 12 + i * 8); ctx.lineTo(x + 122, wy + 12 + i * 8); ctx.moveTo(x + w - 122, wy + 12 + i * 8); ctx.lineTo(x + w - 22, wy + 12 + i * 8); ctx.stroke(); }
        // gear
        ctx.translate(x + 70, y + 60); ctx.rotate(time / 1500);
        ctx.fillStyle = '#e2e8f0';
        for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); ctx.fillRect(-5, -26, 10, 12); }
        ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = shade(rc, 30); ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'office': {
        ctx.fillStyle = '#93c5fd';
        for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) {
          ctx.globalAlpha = ((r * 9 + c) * 7 % 5) === 0 ? 1 : 0.55;
          ctx.fillRect(x + 22 + c * 38, y + 22 + r * 44, 26, 30);
        }
        ctx.globalAlpha = 1;
        break;
      }
      case 'tower': {
        ctx.fillStyle = '#1e293b'; rrect(ctx, x + 20, y + 16, w - 40, roofH - 36, 8); ctx.fill();
        // contribution grid on roof
        const greens = ['#0e4429', '#006d32', '#26a641', '#39d353', '#161b22'];
        for (let r = 0; r < 5; r++) for (let c = 0; c < 22; c++) {
          ctx.fillStyle = greens[(r * 7 + c * 3 + ((c * r) % 4)) % 5];
          ctx.fillRect(x + 34 + c * 14.5, y + 30 + r * 14.5, 11, 11);
        }
        // antenna
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(x + w - 50, y + roofH - 30); ctx.lineTo(x + w - 50, y + roofH - 90); ctx.stroke();
        ctx.fillStyle = (Math.floor(time / 600) % 2) ? '#ef4444' : '#7f1d1d';
        ctx.beginPath(); ctx.arc(x + w - 50, y + roofH - 92, 6, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'shop': {
        // awning stripes on the wall top
        for (let i = 0; i < w / 24; i++) {
          ctx.fillStyle = i % 2 ? '#fff' : '#ef4444';
          ctx.beginPath(); ctx.moveTo(x + i * 24, wy - 4); ctx.lineTo(x + i * 24 + 24, wy - 4); ctx.lineTo(x + i * 24 + 24, wy + 10); ctx.arc(x + i * 24 + 12, wy + 10, 12, 0, Math.PI); ctx.closePath(); ctx.fill();
        }
        ctx.strokeStyle = 'rgba(0,0,0,0.1)'; ctx.lineWidth = 2;
        for (let i = y + 14; i < y + roofH - 8; i += 14) { ctx.beginPath(); ctx.moveTo(x + 4, i); ctx.lineTo(x + w - 4, i); ctx.stroke(); }
        break;
      }
      case 'post': {
        ctx.fillStyle = '#fff'; ctx.fillRect(x + 20, y + roofH / 2 - 14, w - 40, 10);
        ctx.fillStyle = '#1d4ed8'; ctx.fillRect(x + 20, y + roofH / 2, w - 40, 10);
        // mailbox
        ctx.fillStyle = '#dc2626'; rrect(ctx, b.cx + 70, wy + wallH + 12, 26, 30, 6); ctx.fill();
        ctx.fillStyle = '#1e293b'; ctx.fillRect(b.cx + 76, wy + wallH + 20, 14, 4);
        // envelope flying
        const k = (time / 2500) % 1;
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = '#fff'; ctx.fillRect(x + 60 + k * 80, y + 40 - k * 30, 26, 18);
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + 60 + k * 80, y + 40 - k * 30); ctx.lineTo(x + 73 + k * 80, y + 50 - k * 30); ctx.lineTo(x + 86 + k * 80, y + 40 - k * 30); ctx.stroke();
        ctx.globalAlpha = 1;
        break;
      }
      case 'cafe': {
        ctx.strokeStyle = 'rgba(0,0,0,0.1)'; ctx.lineWidth = 6;
        for (let i = x + 20; i < x + w; i += 30) { ctx.beginPath(); ctx.moveTo(i, y + 4); ctx.lineTo(i - 14, y + roofH - 8); ctx.stroke(); }
        // outdoor tables either side of the driveway
        const um = ['#f472b6', '#facc15', '#34d399', '#60a5fa'];
        [[x + 40, wy + wallH + 40], [x + 110, wy + wallH + 52], [x + w - 110, wy + wallH + 40], [x + w - 40, wy + wallH + 52]].forEach(([tx, ty], i) => {
          ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.beginPath(); ctx.arc(tx + 5, ty + 5, 22, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = um[i];
          ctx.beginPath(); for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; ctx.lineTo(tx + Math.cos(a) * 22, ty + Math.sin(a) * 22); } ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
          for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI; ctx.beginPath(); ctx.moveTo(tx - Math.cos(a) * 22, ty - Math.sin(a) * 22); ctx.lineTo(tx + Math.cos(a) * 22, ty + Math.sin(a) * 22); ctx.stroke(); }
        });
        // steam cup
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 70, y + 60, 20, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#78350f'; ctx.beginPath(); ctx.arc(x + 70, y + 60, 14, 0, Math.PI * 2); ctx.fill();
        break;
      }
    }
    ctx.restore();

    // sign plate
    ctx.font = '700 22px Fredoka, sans-serif';
    const label = b.icon + '  ' + b.name;
    const tw = ctx.measureText(label).width + 36;
    const sy = b.style === 'hall' ? y + 14 : y + roofH / 2 - 22;
    const sx = b.style === 'hall' ? b.cx - tw / 2 : b.cx - tw / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; rrect(ctx, sx + 3, sy + 4, tw, 40, 12); ctx.fill();
    ctx.fillStyle = '#0f172a'; rrect(ctx, sx, sy, tw, 40, 12); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; rrect(ctx, sx + 3, sy + 3, tw - 6, 34, 9); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, b.cx, sy + 21);
    ctx.font = '600 12px "Space Mono", monospace'; ctx.fillStyle = '#fde047';
    ctx.fillText(b.sub.toUpperCase(), b.cx, sy + 56);

    // door zone marker
    const z = b.zone, active = nearB === b;
    const pulse = 0.5 + Math.sin(time / 250) * 0.5;
    ctx.save();
    ctx.setLineDash([10, 8]); ctx.lineDashOffset = -time / 40;
    ctx.strokeStyle = active ? '#fde047' : 'rgba(255,255,255,0.75)'; ctx.lineWidth = active ? 4 : 3;
    rrect(ctx, z.x + 8, z.y + 8, z.w - 16, b.drive.h - 4, 10); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = active ? '#fde047' : 'rgba(255,255,255,0.9)';
    const ay = z.y + 26 + (active ? 0 : pulse * 6);
    ctx.beginPath(); ctx.moveTo(b.cx - 14, ay + 10); ctx.lineTo(b.cx, ay - 6); ctx.lineTo(b.cx + 14, ay + 10); ctx.closePath(); ctx.fill();
  }

  function drawCarShape(c, x, y, a, color, isPlayer) {
    c.save(); c.translate(x, y); c.rotate(a);
    c.fillStyle = 'rgba(0,0,0,0.25)'; rrect(c, -22, -11, 48, 28, 8); c.fill();
    c.fillStyle = '#111827';
    c.fillRect(-16, -14, 10, 5); c.fillRect(8, -14, 10, 5); c.fillRect(-16, 9, 10, 5); c.fillRect(8, 9, 10, 5);
    c.fillStyle = color; rrect(c, -24, -12, 48, 24, 8); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.18)'; rrect(c, -22, -10, 44, 8, 5); c.fill();
    c.fillStyle = '#1e293b'; rrect(c, -10, -9, 22, 18, 4); c.fill();      // cabin
    c.fillStyle = '#7dd3fc'; rrect(c, 4, -8, 8, 16, 3); c.fill();          // windshield
    c.fillStyle = '#93c5fd'; rrect(c, -10, -8, 5, 16, 2); c.fill();        // rear glass
    c.fillStyle = '#fef9c3'; c.fillRect(21, -10, 3, 5); c.fillRect(21, 5, 3, 5);   // headlights
    c.fillStyle = '#ef4444'; c.fillRect(-24, -10, 3, 5); c.fillRect(-24, 5, 3, 5); // tail
    if (isPlayer) {
      c.fillStyle = '#fff'; c.fillRect(-6, -2, 14, 4);                     // racing stripe on roof
    }
    c.restore();
  }

  function drawTrees(view) {
    for (const t of trees) {
      if (t.x < view.x0 - 40 || t.x > view.x1 + 40 || t.y < view.y0 - 40 || t.y > view.y1 + 40) continue;
      ctx.fillStyle = 'rgba(15,40,15,0.25)'; ctx.beginPath(); ctx.arc(t.x + 8, t.y + 8, t.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `hsl(${t.hue},50%,${t.light - 8}%)`; ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `hsl(${t.hue},55%,${t.light}%)`; ctx.beginPath(); ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `hsla(${t.hue},60%,${t.light + 14}%,0.8)`; ctx.beginPath(); ctx.arc(t.x - t.r * 0.4, t.y - t.r * 0.4, t.r * 0.3, 0, Math.PI * 2); ctx.fill();
    }
  }

  const clouds = [0, 1, 2, 3, 4].map(i => ({ x: i * 700, y: 200 + (i * 431) % 1600, s: 1 + (i % 3) * 0.4 }));
  function drawClouds(dt) {
    ctx.fillStyle = 'rgba(15,23,42,0.07)';
    for (const c of clouds) {
      c.x += 14 * dt; if (c.x > W + 300) c.x = -300;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 120 * c.s, 60 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + 90 * c.s, c.y + 20, 90 * c.s, 50 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x - 80 * c.s, c.y + 15, 80 * c.s, 45 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function render(dt, time) {
    // camera
    const look = 0.35;
    const tx = car.x + Math.cos(car.a) * car.v * look, ty = car.y + Math.sin(car.a) * car.v * look;
    const k = state === 'intro' ? 0.02 : Math.min(1, dt * 4);
    cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
    const baseZ = clamp(Math.min(vw, vh) / 760, 0.55, 1.15);
    const tz = state === 'intro' ? baseZ * 0.8 : baseZ * (1 - Math.min(Math.abs(car.v), 560) / 560 * 0.12);
    cam.z += (tz - cam.z) * Math.min(1, dt * 2);
    const hw = vw / 2 / cam.z, hh = vh / 2 / cam.z;
    cam.x = W < hw * 2 ? W / 2 : clamp(cam.x, hw, W - hw);
    cam.y = H < hh * 2 ? H / 2 : clamp(cam.y, hh, H - hh);
    if (state === 'intro') { cam.x = W / 2 + Math.sin(time / 6000) * 500; cam.y = H / 2 + Math.cos(time / 7000) * 260; }

    const sx = shake ? (Math.random() - 0.5) * shake : 0, sy = shake ? (Math.random() - 0.5) * shake : 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#5fb04a'; ctx.fillRect(0, 0, vw, vh);
    ctx.translate(vw / 2 + sx, vh / 2 + sy); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y);
    const view = { x0: cam.x - hw, x1: cam.x + hw, y0: cam.y - hh, y1: cam.y + hh };

    drawGround(view);
    drawFountain();
    for (const p of parked) drawCarShape(ctx, p.x + p.w / 2, p.y + p.h / 2, p.y < parking.y + 100 ? Math.PI / 2 : -Math.PI / 2, p.c, false);
    for (const n of npcs) drawCarShape(ctx, n.x, n.y, n.dir > 0 ? 0 : Math.PI, n.c, false);
    for (const b of BUILDINGS) {
      if (b.x + b.w + 40 < view.x0 || b.x - 40 > view.x1 || b.y - 40 > view.y1 || b.y + b.h + 140 < view.y0) continue;
      drawBuilding(b, time);
    }
    drawBillboard();
    drawCarShape(ctx, car.x, car.y, car.a, '#e11d48', true);
    if (inLake(car.x, car.y) && Math.abs(car.v) > 20) {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(car.x, car.y, 30 + (time / 20) % 20, 0, Math.PI * 2); ctx.stroke();
    }
    drawTrees(view);
    drawClouds(dt);

    drawMinimap();
    $('speedVal').textContent = Math.round(Math.abs(car.v) / 4.5);
  }

  /* ───────── MINIMAP ───────── */
  function drawMinimap() {
    const s = mini.width / W;
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.fillStyle = '#7ccf5b'; mctx.fillRect(0, 0, mini.width, mini.height);
    mctx.fillStyle = '#475569';
    for (const y of ROAD_Y) mctx.fillRect(0, (y - RW / 2) * s, mini.width, RW * s);
    for (const x of ROAD_X) mctx.fillRect((x - RW / 2) * s, 0, RW * s, mini.height);
    mctx.fillStyle = '#3b82f6'; mctx.beginPath(); mctx.ellipse(lake.x * s, lake.y * s, lake.rx * s, lake.ry * s, 0, 0, Math.PI * 2); mctx.fill();
    for (const b of BUILDINGS) {
      mctx.fillStyle = nearB === b ? '#fde047' : b.roof;
      mctx.fillRect(b.x * s, b.y * s, b.w * s, b.h * s);
    }
    mctx.font = '11px sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
    for (const b of BUILDINGS) mctx.fillText(b.icon, b.cx * s, (b.y + b.h / 2) * s);
    // view rect
    mctx.strokeStyle = 'rgba(255,255,255,0.8)'; mctx.lineWidth = 1;
    const hw = vw / 2 / cam.z, hh = vh / 2 / cam.z;
    mctx.strokeRect((cam.x - hw) * s, (cam.y - hh) * s, hw * 2 * s, hh * 2 * s);
    // car
    mctx.save(); mctx.translate(car.x * s, car.y * s); mctx.rotate(car.a);
    mctx.fillStyle = '#e11d48'; mctx.strokeStyle = '#fff'; mctx.lineWidth = 1.5;
    mctx.beginPath(); mctx.moveTo(7, 0); mctx.lineTo(-5, -5); mctx.lineTo(-5, 5); mctx.closePath(); mctx.fill(); mctx.stroke();
    mctx.restore();
  }
  document.querySelector('.hud-minimap').addEventListener('click', () => { if (state === 'drive') openTravel(); });

  /* ───────── PROMPT / ROOMS ───────── */
  const prompt = $('prompt');
  let promptFor = null;
  function updatePrompt() {
    if (nearB === promptFor) return;
    promptFor = nearB;
    if (!nearB) { prompt.hidden = true; return; }
    $('promptIcon').textContent = nearB.icon;
    $('promptName').textContent = nearB.name;
    $('promptSub').textContent = nearB.sub;
    prompt.hidden = false;
  }
  $('promptBtn').addEventListener('click', () => { if (nearB) enterBuilding(nearB); });

  const room = $('room'), fade = $('fade');
  let lastFocus = null;

  function enterBuilding(b) {
    if (state === 'room') return;
    state = 'room';
    car.v = 0; for (const k in keys) keys[k] = false; joyEnd();
    lastFocus = document.activeElement;
    fade.classList.add('on');
    setTimeout(() => {
      showRoom(b);
      fade.classList.remove('on');
    }, reduceMotion ? 0 : 380);
  }

  function showRoom(b) {
    document.querySelectorAll('.room-sec').forEach(s => { s.hidden = s.dataset.room !== b.id; });
    $('roomEmoji').textContent = b.icon;
    $('roomTitle').textContent = b.name + ' — ' + b.sub;
    $('roomLabel').textContent = b.label;
    $('roomHead').style.setProperty('--roof', b.roof);
    room.hidden = false;
    room.classList.remove('show'); void room.offsetWidth; room.classList.add('show');
    $('roomBody').scrollTop = 0;
    $('roomClose').focus({ preventScroll: true });
    if (b.id === 'about') runCounters();
    if (b.id === 'skills') document.querySelectorAll('.skill .bar span').forEach(s => { s.style.width = '0'; requestAnimationFrame(() => requestAnimationFrame(() => { s.style.width = ''; })); });
    history.replaceState(null, '', '#' + b.id);
  }

  function closeRoom() {
    if (state !== 'room') return;
    room.hidden = true;
    state = 'drive';
    history.replaceState(null, '', location.pathname + location.search);
    // nudge the car back out of the door zone, facing the road
    const b = BUILDINGS.find(x => inRect(car.x, car.y, x.zone, 0));
    if (b) { car.x = b.cx + 30; car.y = b.zone.y + b.zone.h + 12; car.a = 0; nearB = null; }
    if (lastFocus && lastFocus.focus) lastFocus.blur();
    canvas.focus && canvas.focus();
  }
  $('roomClose').addEventListener('click', closeRoom);
  room.addEventListener('click', (e) => { if (e.target === room) closeRoom(); });

  // buttons inside rooms that jump to another building
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-goto]');
    if (!g) return;
    const b = BUILDINGS.find(x => x.id === g.dataset.goto);
    if (b) { room.hidden = true; state = 'drive'; travelTo(b); }
  });

  /* ───────── FAST TRAVEL ───────── */
  const travel = $('travel'), grid = $('travelGrid');
  BUILDINGS.forEach(b => {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'travel-item';
    btn.style.setProperty('--roof', b.roof);
    btn.innerHTML = `<span class="t-emoji">${b.icon}</span><span><b>${b.name}</b><small>${b.sub}</small></span>`;
    btn.addEventListener('click', () => { closeTravel(); travelTo(b); });
    grid.appendChild(btn);
  });
  function openTravel() { state = 'travel'; travel.hidden = false; grid.querySelector('button').focus(); }
  function closeTravel() { travel.hidden = true; if (state === 'travel') state = 'drive'; }
  travel.addEventListener('click', (e) => { if (e.target === travel || e.target.closest('[data-close-travel]')) closeTravel(); });
  $('btnMap').addEventListener('click', () => { if (state === 'intro') startGame(); openTravel(); });

  function travelTo(b) {
    car.x = b.cx; car.y = b.zone.y + 40; car.a = -Math.PI / 2; car.v = 0;
    cam.x = car.x; cam.y = car.y;
    state = 'drive';
    nearB = b;
    enterBuilding(b);
  }

  /* ───────── INTRO ───────── */
  const intro = $('intro');
  function startGame() {
    if (state !== 'intro') return;
    intro.classList.add('hide');
    setTimeout(() => { intro.hidden = true; }, 500);
    state = 'drive';
    document.body.classList.add('playing');
    cam.x = car.x; cam.y = car.y;
    setTimeout(() => $('hint').classList.add('fade'), 9000);
  }
  $('btnStart').addEventListener('click', startGame);
  $('btnStartMap').addEventListener('click', () => { startGame(); openTravel(); });

  // deep link: index.html#certificates opens that building directly
  const deep = BUILDINGS.find(b => '#' + b.id === location.hash);
  if (deep) { intro.hidden = true; state = 'drive'; document.body.classList.add('playing'); travelTo(deep); }

  /* ───────── TYPED ROLE + COUNTERS (from the classic page) ───────── */
  const typeEl = $('typedText');
  const phrases = ['Fullstack Developer', 'Laravel Expert', 'Flutter Developer', 'PHP Enthusiast', 'Open Source Lover'];
  let pi = 0, ci = 0, del = false;
  (function typeLoop() {
    const p = phrases[pi];
    if (!del) { typeEl.textContent = p.slice(0, ++ci); if (ci === p.length) { del = true; return setTimeout(typeLoop, 2000); } }
    else { typeEl.textContent = p.slice(0, --ci); if (ci === 0) { del = false; pi = (pi + 1) % phrases.length; } }
    setTimeout(typeLoop, del ? 60 : 100);
  })();

  function runCounters() {
    document.querySelectorAll('.stat-num[data-target]').forEach(el => {
      const target = +el.dataset.target, suf = el.dataset.suffix || '';
      const t0 = performance.now();
      (function step(now) {
        const k = Math.min(1, (now - t0) / 1200);
        el.textContent = Math.round(target * (1 - Math.pow(1 - k, 3))) + suf;
        if (k < 1) requestAnimationFrame(step);
      })(t0);
    });
  }

  /* ───────── PORTFOLIO FILTER ───────── */
  document.querySelectorAll('.proj-filter').forEach(btn => btn.addEventListener('click', () => {
    document.querySelectorAll('.proj-filter').forEach(b => b.classList.toggle('active', b === btn));
    const f = btn.dataset.filter;
    document.querySelectorAll('.book').forEach(card => { card.hidden = !(f === 'all' || card.dataset.category === f); });
  }));

  /* ───────── FORMS ───────── */
  const contactForm = $('contactForm');
  contactForm.addEventListener('submit', () => {
    const btn = contactForm.querySelector('button[type="submit"]');
    btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i>&nbsp; Mengirim...';
    btn.disabled = true;
  });
  const msgText = $('msgText'), charCount = $('charCount');
  msgText.addEventListener('input', () => { charCount.textContent = msgText.value.length; });

  /* ───────── LOOP ───────── */
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!document.hidden) { update(dt); render(dt, now); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
