/* ============================================================
   KOTA MIRHAN — 3D building interiors
   Walk inside each building. Portfolio content hangs on the walls;
   walk up to an item and press E to see its details.
   Content is read from the page's own sections, so it stays in sync.
   ============================================================ */
window.CityInteriors = function (api) {
  'use strict';
  const { THREE, $, mat, canvasTex, rrect, clamp, wrapAng } = api;
  const camera = api.camera;
  const isFile = location.protocol === 'file:';     // browsers refuse file:// images as WebGL textures
  const loader = new THREE.TextureLoader();
  const cache = {};
  let cur = null, near = null, camYaw = -Math.PI / 2;
  const P = { x: 0, z: 0, a: -Math.PI / 2, v: 0, phase: 0 };
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const EXIT = { exit: true };
  const q = (sel, root) => (root || document).querySelector(sel);
  const qa = (sel, root) => [...(root || document).querySelectorAll(sel)];
  const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
  const sec = (id) => q(`.room-sec[data-room="${id}"]`);

  /* ───────── character ───────── */
  const person = (() => {
    const g = new THREE.Group();
    const skin = mat('#e0ac69'), shirt = mat('#2563eb'), pants = mat('#1e293b'), hair = mat('#111827'), shoe = mat('#0f172a');
    const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    const torso = box(0.36, 0.72, 0.6, shirt); torso.position.y = 1.28; g.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), skin); head.position.y = 1.9; g.add(head);
    const hr = new THREE.Mesh(new THREE.SphereGeometry(0.285, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), hair); hr.position.set(-0.03, 1.93, 0); hr.rotation.z = 0.35; g.add(hr);
    [-0.09, 0.09].forEach(z => { const e = box(0.04, 0.06, 0.05, hair); e.position.set(0.25, 1.94, z); g.add(e); });
    const limbs = [];
    [[-0.16, 0.95, 0.22, 0.85, pants, 'leg'], [0.16, 0.95, 0.22, 0.85, pants, 'leg'], [-0.4, 1.6, 0.18, 0.7, shirt, 'arm'], [0.4, 1.6, 0.18, 0.7, shirt, 'arm']].forEach(([z, y, w, h, m, kind]) => {
      const piv = new THREE.Group(); piv.position.set(0, y, z);
      const l = box(w, h, w + 0.04, m); l.position.y = -h / 2; piv.add(l);
      if (kind === 'leg') { const s = box(0.32, 0.1, 0.24, shoe); s.position.set(0.05, -h, 0); piv.add(s); }
      else { const hnd = box(0.14, 0.14, 0.14, skin); hnd.position.y = -h - 0.04; piv.add(hnd); }
      g.add(piv); limbs.push(piv);
    });
    g.traverse(m => { if (m.isMesh) m.castShadow = true; });
    return { g, limbs };
  })();
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.9, 32), new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.85, toneMapped: false }));
  ring.rotation.x = -Math.PI / 2;

  /* ───────── textures ───────── */
  function wrap(g, text, x, y, maxW, lh, maxLines) {
    const words = String(text || '').split(/\s+/); let line = '', n = 0;
    for (let i = 0; i < words.length; i++) {
      const test = line ? line + ' ' + words[i] : words[i];
      if (g.measureText(test).width > maxW && line) {
        n++;
        if (n === maxLines) { g.fillText(line.replace(/\s*\S*$/, '') + '…', x, y); return y + lh; }
        g.fillText(line, x, y); y += lh; line = words[i];
      } else line = test;
    }
    if (line) { g.fillText(line, x, y); y += lh; }
    return y;
  }
  function poster(o, pw, ph) {
    const cw = 768, ch = Math.round(768 * ph / pw);
    return canvasTex(cw, ch, (g, w, h) => {
      const acc = o.accent || '#2563eb', dark = !!o.dark;
      g.fillStyle = dark ? '#0f172a' : '#fffdf7'; g.fillRect(0, 0, w, h);
      const hb = Math.max(70, Math.min(110, h * 0.16));
      g.fillStyle = acc; g.fillRect(0, 0, w, hb);
      g.fillStyle = '#fff'; g.font = `700 ${Math.round(hb * 0.42)}px Fredoka, sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'left';
      g.fillText(((o.icon ? o.icon + '  ' : '') + (o.kicker || '')).slice(0, 40), 32, hb / 2 + 2);
      g.textBaseline = 'alphabetic';
      let y = hb + 64;
      if (o.big) {
        g.textAlign = 'center'; g.fillStyle = acc; g.font = `700 ${Math.round(h * 0.3)}px Fredoka, sans-serif`;
        g.fillText(o.big, w / 2, hb + (h - hb) * 0.55);
        g.fillStyle = dark ? '#fff' : '#0f172a'; g.font = '700 44px Fredoka, sans-serif';
        g.fillText(o.title || '', w / 2, hb + (h - hb) * 0.82); g.textAlign = 'left';
      } else {
        const ts = o.titleSize || 50;
        g.fillStyle = dark ? '#fff' : '#0f172a'; g.font = `700 ${ts}px Fredoka, sans-serif`;
        y = wrap(g, o.title, 32, y, w - 64, ts * 1.12, 3) + 6;
        if (o.meta) { g.font = '700 26px "Space Mono", monospace'; g.fillStyle = acc; y = wrap(g, o.meta, 32, y + 4, w - 64, 32, 2) + 8; }
        if (o.body) { const bs = o.bodySize || 28; g.font = `500 ${bs}px Inter, sans-serif`; g.fillStyle = dark ? '#cbd5e1' : '#334155'; y = wrap(g, o.body, 32, y + 6, w - 64, bs * 1.42, o.bodyLines || 9) + 8; }
        if (o.bullets) {
          g.font = '600 27px Inter, sans-serif';
          for (const t of o.bullets) { g.fillStyle = '#16a34a'; g.fillText('✔', 32, y + 6); g.fillStyle = dark ? '#e2e8f0' : '#0f172a'; y = wrap(g, t, 74, y + 6, w - 110, 34, 2) + 8; }
        }
        if (o.bar != null) {
          y += 12;
          g.fillStyle = '#e2e8f0'; rrect(g, 32, y, w - 64, 40, 20); g.fill();
          g.fillStyle = acc; rrect(g, 32, y, Math.max(40, (w - 64) * o.bar), 40, 20); g.fill();
          g.lineWidth = 4; g.strokeStyle = '#0f172a'; rrect(g, 32, y, w - 64, 40, 20); g.stroke();
          g.fillStyle = '#0f172a'; g.font = '700 30px "Space Mono", monospace'; g.fillText(o.barLabel || '', 32, y + 84); y += 100;
        }
      }
      if (o.tags && o.tags.length) {
        g.font = '700 22px "Space Mono", monospace';
        let x = 32, ty = h - 40;
        for (const t of o.tags) {
          const tw = g.measureText(t).width + 26;
          if (x + tw > w - 32) break;
          g.fillStyle = dark ? '#1e293b' : '#f1f5f9'; rrect(g, x, ty - 30, tw, 42, 10); g.fill();
          g.strokeStyle = dark ? '#475569' : '#0f172a'; g.lineWidth = 3; rrect(g, x, ty - 30, tw, 42, 10); g.stroke();
          g.fillStyle = dark ? '#e2e8f0' : '#0f172a'; g.fillText(t, x + 13, ty - 2); x += tw + 10;
        }
      }
      if (o.hint) { g.fillStyle = acc; g.font = '700 24px "Space Mono", monospace'; g.textAlign = 'right'; g.fillText(o.hint, w - 28, h - 22); g.textAlign = 'left'; }
      g.strokeStyle = '#0f172a'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
    });
  }
  function signTex(text, bg, fg) {
    return canvasTex(1024, 160, (g, w, h) => {
      g.fillStyle = bg || '#0f172a'; rrect(g, 4, 4, w - 8, h - 8, 36); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 6; rrect(g, 18, 18, w - 36, h - 36, 26); g.stroke();
      g.fillStyle = fg || '#fde047'; g.font = '700 76px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, w / 2, h / 2 + 4);
    });
  }
  function imgTex(src) {
    if (isFile) return null;
    const t = loader.load(src); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  function floorTex(kind) {
    const t = canvasTex(512, 512, (g, w, h) => {
      if (kind === 'wood' || kind === 'darkwood') {
        const base = kind === 'wood' ? ['#c08552', '#b0743f', '#cf9663', '#a86a38'] : ['#6b3f22', '#5a331b', '#7a4a2a', '#4e2b16'];
        for (let r = 0; r < 8; r++) { g.fillStyle = base[r % 4]; g.fillRect(0, r * 64, w, 64); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, r * 64, w, 3); g.fillRect(((r * 197) % 512), r * 64, 3, 64); }
      } else if (kind === 'tile' || kind === 'marble') {
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { g.fillStyle = (r + c) % 2 ? (kind === 'marble' ? '#f1f5f9' : '#e2e8f0') : (kind === 'marble' ? '#e2e8f0' : '#cbd5e1'); g.fillRect(c * 128, r * 128, 128, 128); }
        g.strokeStyle = 'rgba(0,0,0,0.15)'; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, h); g.moveTo(0, i * 128); g.lineTo(w, i * 128); g.stroke(); }
        if (kind === 'marble') { g.strokeStyle = 'rgba(100,116,139,0.25)'; g.lineWidth = 2; for (let i = 0; i < 10; i++) { g.beginPath(); g.moveTo(Math.random() * w, Math.random() * h); g.bezierCurveTo(Math.random() * w, Math.random() * h, Math.random() * w, Math.random() * h, Math.random() * w, Math.random() * h); g.stroke(); } }
      } else if (kind === 'carpet') {
        g.fillStyle = '#1e3a8a'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 3000; i++) { g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      } else if (kind === 'dark') {
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { g.fillStyle = (r + c) % 2 ? '#161b22' : '#0d1117'; g.fillRect(c * 128, r * 128, 128, 128); }
        g.strokeStyle = '#238636'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, h); g.moveTo(0, i * 128); g.lineTo(w, i * 128); g.stroke(); }
      } else {   // concrete
        g.fillStyle = '#9ca3af'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 4000; i++) { g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)'; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
        g.fillStyle = '#facc15'; g.fillRect(0, 0, w, 10);
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  /* ───────── room kit ───────── */
  const WALL_H = 5;
  function makeRoom(b, W, D, o) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(o.bg || '#2a2238');
    if (api.roomEnv) scene.environment = api.roomEnv;
    scene.add(new THREE.HemisphereLight('#fff7ed', '#6b5b4b', api.roomEnv ? 0.8 : 1.25));
    const dl = new THREE.DirectionalLight('#ffffff', 1.1); dl.position.set(W * 0.2, 12, D * 0.4); scene.add(dl);
    const R = { b, scene, W, D, cols: [], exhibits: [], anim: [], spawn: { x: 0, z: D / 2 - 4, a: -Math.PI / 2 } };
    // floor
    const ft = floorTex(o.floor || 'wood'); ft.repeat.set(W / 4, D / 4);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: ft, roughness: o.floor === 'marble' ? 0.25 : 0.8 }));
    floor.rotation.x = -Math.PI / 2; scene.add(floor);
    // walls (south wall has the entrance)
    const wm = mat(o.wall || '#fef3c7', { roughness: 0.9 });
    const trim = mat(o.accent || b.roof);
    const wall = (w, x, z, rot) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, WALL_H, 0.3), wm); m.position.set(x, WALL_H / 2, z); m.rotation.y = rot; scene.add(m);
      const bb = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, 0.36), trim); bb.position.set(x, 0.15, z); bb.rotation.y = rot; scene.add(bb);
    };
    wall(W, 0, -D / 2, 0); wall(D, -W / 2, 0, Math.PI / 2); wall(D, W / 2, 0, Math.PI / 2);
    const side = (W - 3.2) / 2;
    wall(side, -W / 2 + side / 2, D / 2, 0); wall(side, W / 2 - side / 2, D / 2, 0);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.2, WALL_H - 3.4, 0.3), wm); lintel.position.set(0, 3.4 + (WALL_H - 3.4) / 2, D / 2); scene.add(lintel);
    // exit doorway: glowing frame + sign + mat
    const glow = new THREE.MeshBasicMaterial({ color: '#fde68a', toneMapped: false });
    const outside = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.4), new THREE.MeshBasicMaterial({ color: '#bae6fd', toneMapped: false })); outside.position.set(0, 1.7, D / 2 + 0.2); outside.rotation.y = Math.PI; scene.add(outside);
    [-1.65, 1.65].forEach(x => { const f = new THREE.Mesh(new THREE.BoxGeometry(0.15, 3.4, 0.4), glow); f.position.set(x, 1.7, D / 2); scene.add(f); });
    const es = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.42), new THREE.MeshBasicMaterial({ map: signTex('🚪 KELUAR', '#15803d', '#fff'), transparent: true, toneMapped: false }));
    es.position.set(0, 3.85, D / 2 - 0.17); es.rotation.y = Math.PI; scene.add(es);
    const doormat = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.4), mat('#7c2d12')); doormat.rotation.x = -Math.PI / 2; doormat.position.set(0, 0.01, D / 2 - 0.9); scene.add(doormat);
    // title banner on the back wall
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.4), new THREE.MeshBasicMaterial({ map: signTex(b.icon + ' ' + b.name, b.roof, '#fff'), transparent: true, toneMapped: false }));
    ban.position.set(0, 4.25, -D / 2 + 0.17); scene.add(ban);
    // ceiling lamps
    const lampM = new THREE.MeshBasicMaterial({ color: '#fff7d6', toneMapped: false });
    for (let x = -W / 2 + W / 6; x < W / 2; x += W / 3) for (let z = -D / 2 + D / 4; z < D / 2; z += D / 2) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 0.25, 16), lampM); l.position.set(x, WALL_H - 0.2, z); scene.add(l);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 4), mat('#334155')); c.position.set(x, WALL_H + 0.3, z); scene.add(c);
    }
    const pl = new THREE.PointLight('#ffe8c2', 30, 0, 1.6); pl.position.set(0, 4.2, 0); scene.add(pl);
    return R;
  }
  const solid = (R, x0, z0, x1, z1) => R.cols.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1) });
  function box(R, w, h, d, color, x, y, z, collide, o) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'string' ? mat(color, o) : color);
    m.position.set(x, y, z); R.scene.add(m);
    if (collide) solid(R, x - w / 2 - 0.05, z - d / 2 - 0.05, x + w / 2 + 0.05, z + d / 2 + 0.05);
    return m;
  }
  function partition(R, x0, z0, x1, z1, color, h) {
    const horiz = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const len = horiz ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    const hh = h || WALL_H;
    box(R, horiz ? len : 0.3, hh, horiz ? 0.3 : len, color || R.wallColor || '#fef3c7', (x0 + x1) / 2, hh / 2, (z0 + z1) / 2, true, { roughness: 0.9 });
  }
  // Mount an object; rot 0 faces +z (south). Registers an exhibit spot in front of it.
  function place(R, obj, x, y, z, rot, ex) {
    obj.position.set(x, y, z); obj.rotation.y = rot; R.scene.add(obj);
    if (ex) { ex.x = x + Math.sin(rot) * (ex.reach || 1.7); ex.z = z + Math.cos(rot) * (ex.reach || 1.7); R.exhibits.push(ex); }
    return obj;
  }
  function framed(tex, w, h, frameColor) {
    const g = new THREE.Group();
    const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, h + 0.22, 0.1), mat(frameColor || '#78350f', { roughness: 0.5 }));
    back.position.z = -0.05; g.add(back);
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
    pic.position.z = 0.005; g.add(pic);
    return g;
  }
  function label(R, text, x, y, z, rot, w) {
    const t = canvasTex(1024, 128, (g, cw, ch) => {
      g.fillStyle = '#0f172a'; rrect(g, 0, 0, cw, ch, 24); g.fill();
      g.fillStyle = '#fff'; g.font = '600 46px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      let s = text; while (g.measureText(s).width > cw - 50 && s.length > 4) s = s.slice(0, -2);
      g.fillText(s === text ? s : s + '…', cw / 2, ch / 2 + 2);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w || 2.2, (w || 2.2) / 8), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false }));
    return place(R, m, x, y, z, rot);
  }
  function easel(tex, w, h, color) {
    const g = new THREE.Group();
    const f = framed(tex, w, h, color || '#0f172a'); f.position.y = 1.75; f.rotation.x = -0.08; g.add(f);
    const legM = mat('#334155', { metalness: 0.5 });
    [-w / 2 + 0.2, w / 2 - 0.2].forEach(x => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.9, 0.1), legM); l.position.set(x, 0.95, -0.08); g.add(l); });
    const foot = new THREE.Mesh(new THREE.BoxGeometry(w * 0.8, 0.08, 0.7), legM); foot.position.set(0, 0.04, -0.1); g.add(foot);
    return g;
  }
  function plant(R, x, z) {
    box(R, 0.7, 0.7, 0.7, '#b45309', x, 0.35, z, true);
    const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 0), mat('#16a34a', { flatShading: true })); f.position.set(x, 1.4, z); R.scene.add(f);
    const f2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 0), mat('#22c55e', { flatShading: true })); f2.position.set(x + 0.2, 1.95, z - 0.1); R.scene.add(f2);
  }
  function shelf(R, x, z, rot, w) {
    const g = new THREE.Group();
    const wood = mat('#78350f');
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w, 3.4, 0.6), wood); frame.position.y = 1.7; g.add(frame);
    const cols = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316', '#0ea5e9'];
    for (let r = 0; r < 4; r++) {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.06, 0.5), mat('#a16207')); sh.position.set(0, 0.35 + r * 0.8, 0.08); g.add(sh);
      let bx = -w / 2 + 0.2;
      while (bx < w / 2 - 0.25) { const bw = 0.1 + Math.random() * 0.1, bh = 0.45 + Math.random() * 0.25; const bk = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.36), mat(cols[(Math.random() * 7) | 0])); bk.position.set(bx + bw / 2, 0.38 + r * 0.8 + bh / 2, 0.12); g.add(bk); bx += bw + 0.02; }
    }
    place(R, g, x, 0, z, rot);
    const hw = (Math.abs(Math.sin(rot)) > 0.5) ? 0.35 : w / 2 + 0.05, hd = (Math.abs(Math.sin(rot)) > 0.5) ? w / 2 + 0.05 : 0.35;
    solid(R, x - hw, z - hd, x + hw, z + hd);
  }
  function table(R, x, z, color) {
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.08, 20), mat(color || '#f8fafc')); top.position.set(x, 1, z); R.scene.add(top);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1, 8), mat('#334155')); leg.position.set(x, 0.5, z); R.scene.add(leg);
    solid(R, x - 0.8, z - 0.8, x + 0.8, z + 0.8);
  }
  function chair(R, x, z, rot, color) {
    const g = new THREE.Group(); const m = mat(color || '#be185d');
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.6), m); seat.position.y = 0.6; g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 0.08), m); back.position.set(0, 0.95, -0.28); g.add(back);
    [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]].forEach(([a, c]) => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.6, 0.06), mat('#334155')); l.position.set(a, 0.3, c); g.add(l); });
    place(R, g, x, 0, z, rot);
  }
  function desk(R, x, z, rot, withMonitor, screenTex) {
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 1.1), mat('#f8fafc')); top.position.y = 1.05; g.add(top);
    [[-1.1, -0.45], [1.1, -0.45], [-1.1, 0.45], [1.1, 0.45]].forEach(([a, c]) => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 0.08), mat('#334155')); l.position.set(a, 0.52, c); g.add(l); });
    if (withMonitor) {
      const mon = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.8, 0.06), mat('#0f172a')); mon.position.set(0, 1.65, -0.3); g.add(mon);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.7), screenTex ? new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }) : new THREE.MeshBasicMaterial({ color: '#1d4ed8', toneMapped: false }));
      scr.position.set(0, 1.65, -0.265); g.add(scr);
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.1), mat('#334155')); st.position.set(0, 1.25, -0.3); g.add(st);
      const kb = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.25), mat('#1e293b')); kb.position.set(0, 1.12, 0.15); g.add(kb);
    }
    place(R, g, x, 0, z, rot);
    const sx = Math.abs(Math.sin(rot)) > 0.5;
    solid(R, x - (sx ? 0.6 : 1.25), z - (sx ? 1.25 : 0.6), x + (sx ? 0.6 : 1.25), z + (sx ? 1.25 : 0.6));
  }
  function rug(R, x, z, w, d, color) { const r = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(color)); r.rotation.x = -Math.PI / 2; r.position.set(x, 0.012, z); R.scene.add(r); }

  /* ───────── detail modal ───────── */
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function openModal(m) {
    const media = $('exMedia');
    media.innerHTML = m.img ? `<img src="${esc(m.img)}" alt="${esc(m.title)}">` : (m.icon ? `<div class="ex-icon" style="--c:${esc(m.color || '#2563eb')}">${esc(m.icon)}</div>` : '');
    media.hidden = !m.img && !m.icon;
    $('exKicker').textContent = m.kicker || '';
    $('exTitle').textContent = m.title || '';
    $('exMeta').textContent = m.meta || '';
    $('exMeta').hidden = !m.meta;
    let html = '';
    if (m.body) html += (Array.isArray(m.body) ? m.body : [m.body]).map(p => `<p>${esc(p)}</p>`).join('');
    if (m.bullets) html += '<ul class="ex-list">' + m.bullets.map(b => `<li>${esc(b)}</li>`).join('') + '</ul>';
    if (m.bar != null) html += `<div class="bar ex-bar"><span style="--w:${Math.round(m.bar * 100)}%"></span></div><small class="ex-small">${esc(m.barLabel || '')}</small>`;
    if (m.code) html += `<pre class="ex-code">${esc(m.code)}</pre>`;
    if (m.tags) html += '<div class="mini-tags">' + m.tags.map(t => `<span>${esc(t)}</span>`).join('') + '</div>';
    $('exText').innerHTML = html;
    const acts = $('exActions'); acts.innerHTML = '';
    (m.actions || []).forEach((a, i) => {
      const el = document.createElement(a.href ? 'a' : 'button');
      el.className = 'btn-game' + (i ? ' alt' : '');
      if (a.href) { el.href = a.href; if (a.download) el.setAttribute('download', ''); if (/^https?:/.test(a.href)) { el.target = '_blank'; el.rel = 'noopener noreferrer'; } }
      else el.type = 'button';
      el.innerHTML = (a.icon ? `<i class="${esc(a.icon)}"></i> ` : '') + esc(a.label);
      if (a.panel) el.addEventListener('click', () => { api.closeExhibit(); api.openPanel(a.panel); });
      acts.appendChild(el);
    });
    $('exhibit').hidden = false;
    $('exClose').focus({ preventScroll: true });
  }
  const listAction = (id, label) => ({ label: label || 'Lihat daftar lengkap', icon: 'fa-solid fa-list', panel: id });

  /* ───────── content per building ───────── */
  const BUILD = {};

  BUILD.about = (b) => {
    const R = makeRoom(b, 22, 18, { floor: 'wood', wall: '#fef3c7', bg: '#2b2118' });
    R.wallColor = '#fde68a';
    const s = sec('about');
    const paras = qa('.two-col > div:first-child > p', s).map(txt);
    const lead = txt(q('.lead', s));
    const tags = qa('.tags span', s).map(txt);
    const stats = qa('.stats .stat', s).map(st => ({ n: (q('b', st).dataset.target || '') + (q('b', st).dataset.suffix || ''), l: txt(q('span', st)) }));
    const code = q('.code-window code', s) ? q('.code-window code', s).textContent : '';
    // walls: front hall (south) | living room (NW) | study (NE)
    partition(R, -11, -1, -6.5, -1); partition(R, -3.5, -1, 3.5, -1); partition(R, 6.5, -1, 11, -1);
    partition(R, 0, -9, 0, -1);
    const lintelM = mat('#fde68a');
    [-5, 5].forEach(x => { const l = new THREE.Mesh(new THREE.BoxGeometry(3, 1.6, 0.3), lintelM); l.position.set(x, 4.2, -1); R.scene.add(l); });
    label(R, '🛋️ Ruang Tamu', -5, 3.7, -0.82, 0, 2.8);
    label(R, '💻 Ruang Kerja', 5, 3.7, -0.82, 0, 2.8);
    // living room
    const photo = imgTex('assets/images/hero-photo.jpg') || poster({ icon: '📸', kicker: 'Foto', title: 'Mirhan Maulana', body: 'Foto tampil saat situs dibuka lewat server (GitHub Pages / Live Server).' }, 2.2, 2.6);
    place(R, framed(photo, 2.2, 2.6, '#92400e'), -5.5, 2.3, -8.82, 0, {
      icon: '📸', name: 'Foto Mirhan', sub: 'Halo, saya Mirhan!',
      modal: { img: 'assets/images/hero-photo.jpg', kicker: '// about me', title: 'Mirhan Maulana', meta: 'Fullstack Developer · Jakarta', body: [lead], actions: [{ label: 'Download CV', icon: 'fa-solid fa-download', href: 'assets/CV_MIRHAN_MAULANA.pdf', download: true }, listAction('about')] }
    });
    [[paras[0], 'Tentang Saya', -9, -8.82, 0], [paras[1], 'Teknologi', -2.4, -8.82, 0], [paras[2], 'Filosofi Kerja', -10.82, -4.5, Math.PI / 2]].forEach(([p, t, x, z, rot], i) => {
      if (!p) return;
      place(R, framed(poster({ icon: ['👋', '🧰', '💡'][i], kicker: '// about me', title: t, body: p, bodySize: 26, bodyLines: 12 }, 2.4, 2.6), 2.4, 2.6, '#92400e'), x, 2.3, z, rot, {
        icon: ['👋', '🧰', '💡'][i], name: t, sub: 'Baca selengkapnya',
        modal: { icon: ['👋', '🧰', '💡'][i], kicker: '// about me', title: t, body: [p], actions: [listAction('about')] }
      });
    });
    rug(R, -5.5, -4.6, 6, 4, '#be123c');
    box(R, 4.2, 0.55, 1.1, '#475569', -5.5, 0.4, -3.2, true); box(R, 4.2, 0.9, 0.3, '#475569', -5.5, 0.85, -2.75, false); // sofa
    box(R, 1.8, 0.45, 1, '#78350f', -5.5, 0.25, -5.2, true);                                                              // coffee table
    plant(R, -10.2, -1.8);
    // study
    const codeTex = canvasTex(512, 300, (g, w, h) => {
      g.fillStyle = '#0f172a'; g.fillRect(0, 0, w, h);
      g.font = '15px "Space Mono", monospace';
      code.split('\n').slice(0, 15).forEach((ln, i) => { g.fillStyle = i % 3 === 0 ? '#c084fc' : i % 3 === 1 ? '#86efac' : '#7dd3fc'; g.fillText(ln, 14, 22 + i * 18); });
    });
    desk(R, 5.5, -7.6, 0, true, codeTex);
    R.exhibits.push({ x: 5.5, z: -5.9, icon: '💻', name: 'DeveloperProfile.php', sub: 'Kode di layar', modal: { icon: '💻', color: '#0f172a', kicker: '// code', title: 'DeveloperProfile.php', code, actions: [listAction('about')] } });
    chair(R, 5.5, -6.3, Math.PI, '#1e293b');
    shelf(R, 9.5, -8.4, 0, 2.4);
    place(R, framed(poster({ icon: '📄', kicker: 'Curriculum Vitae', title: 'Download CV saya', body: 'Ringkasan pendidikan, pengalaman, dan keahlian dalam satu file PDF.', hint: 'Tekan E' }, 2.2, 2.2), 2.2, 2.2, '#1e293b'), 10.82, 2.3, -6.6, -Math.PI / 2, {
      icon: '📄', name: 'CV Mirhan', sub: 'Download PDF',
      modal: { icon: '📄', kicker: 'Curriculum Vitae', title: 'CV Mirhan Maulana', body: ['Unduh CV lengkap dalam format PDF.'], actions: [{ label: 'Download CV', icon: 'fa-solid fa-download', href: 'assets/CV_MIRHAN_MAULANA.pdf', download: true }] }
    });
    place(R, framed(poster({ icon: '🟢', kicker: 'Available for hire', title: 'Siap untuk project baru!', body: 'Punya project menarik? Mari diskusikan dan wujudkan bersama.', accent: '#16a34a', hint: 'Tekan E' }, 2.2, 2.2), 2.2, 2.2, '#1e293b'), 10.82, 2.3, -3, -Math.PI / 2, {
      icon: '🤝', name: 'Hire Me', sub: 'Hubungi Mirhan',
      modal: { icon: '🤝', color: '#16a34a', kicker: 'Available for hire', title: 'Ayo kerja sama!', body: [lead], actions: [{ label: 'Hubungi saya', icon: 'fa-solid fa-paper-plane', panel: 'contact' }, { label: 'WhatsApp', icon: 'fa-brands fa-whatsapp', href: 'https://wa.me/6285224750924' }] }
    });
    // front hall: stats as trophies + tags
    stats.forEach((st, i) => {
      const x = -6 + i * 4;
      const g = new THREE.Group();
      const ped = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 1.2), mat('#f8fafc')); ped.position.y = 0.55; g.add(ped);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.15, 0.6, 16), mat('#facc15', { metalness: 0.4, roughness: 0.3, emissive: '#a16207', emissiveIntensity: 0.35 })); cup.position.y = 1.45; g.add(cup);
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.1), new THREE.MeshBasicMaterial({ map: poster({ kicker: 'STAT', big: st.n, title: st.l, accent: '#ea580c' }, 1.5, 1.1), toneMapped: false })); sg.position.set(0, 2.6, 0); g.add(sg);
      place(R, g, x, 0, 2.2, 0, { icon: '🏆', name: st.n + ' ' + st.l, sub: 'Statistik', modal: { icon: '🏆', color: '#ea580c', kicker: 'Statistik', title: st.n + ' ' + st.l, actions: [listAction('about')] } });
      solid(R, x - 0.65, 1.55, x + 0.65, 2.85);
      R.anim.push((t) => { cup.rotation.y = t / 800 + i; });
    });
    place(R, framed(poster({ icon: '🏷️', kicker: 'Profil singkat', title: 'Tentang Mirhan', bullets: tags }, 2.4, 2.4), 2.4, 2.4, '#92400e'), -10.82, 2.3, 4.2, Math.PI / 2, {
      icon: '🏷️', name: 'Profil singkat', sub: 'Pendidikan, lokasi, bahasa',
      modal: { icon: '🏷️', kicker: 'Profil singkat', title: 'Tentang Mirhan', bullets: tags, actions: [listAction('about')] }
    });
    place(R, framed(poster({ icon: '📂', kicker: 'My Work', title: 'Lihat proyek saya', body: 'Kunjungi Perpustakaan di seberang jalan untuk melihat semua proyek.', accent: '#a16207', hint: 'Tekan E' }, 2.2, 2.2), 2.2, 2.2, '#92400e'), 10.82, 2.3, 4.2, -Math.PI / 2, {
      icon: '📂', name: 'My Work', sub: 'Daftar proyek',
      modal: { icon: '📚', color: '#a16207', kicker: 'My Work', title: 'Portfolio & Projects', body: ['Proyek-proyek pilihan ada di Perpustakaan.'], actions: [{ label: 'Lihat proyek', icon: 'fa-solid fa-folder-open', panel: 'portfolio' }] }
    });
    plant(R, -10.2, 8.2); plant(R, 10.2, 8.2);
    return R;
  };

  BUILD.certificates = (b) => {
    const R = makeRoom(b, 28, 20, { floor: 'marble', wall: '#f5f3ff', bg: '#1c1530', accent: '#7c3aed' });
    const certs = (window.CERTS || []).slice().sort((a, c) => ['kompetensi', 'pelatihan', 'organisasi'].indexOf(a.cat) - ['kompetensi', 'pelatihan', 'organisasi'].indexOf(c.cat));
    const slots = [];
    for (let x = -12; x <= 12.01; x += 3) slots.push([x, -9.82, 0]);
    for (let z = -6.5; z <= 6.6; z += 3.2) slots.push([-13.82, z, Math.PI / 2]);
    for (let z = -6.5; z <= 6.6; z += 3.2) slots.push([13.82, z, -Math.PI / 2]);
    partition(R, -5, 0.2, 5, 0.2, '#ede9fe', 3.6);
    [-2.5, 2.5].forEach(x => { slots.push([x, 0.2 - 0.17, Math.PI]); slots.push([x, 0.2 + 0.17, 0]); });
    const CAT = { kompetensi: ['🎖️', '#7c3aed', 'Kompetensi'], pelatihan: ['📘', '#2563eb', 'Pelatihan & Seminar'], organisasi: ['🤝', '#059669', 'Organisasi & Kegiatan'] };
    certs.slice(0, slots.length).forEach((c, i) => {
      const [x, z, rot] = slots[i];
      const [icon, color, catName] = CAT[c.cat] || ['📜', '#7c3aed', 'Sertifikat'];
      const w = c.portrait ? 1.5 : 2.4, h = c.portrait ? 2.1 : 1.7;
      const tex = imgTex('assets/certs/' + c.img + '.jpg') || poster({ icon, kicker: catName, title: c.title, meta: c.issuer + (c.date ? ' · ' + c.date : ''), accent: color, titleSize: 44 }, w, h);
      place(R, framed(tex, w, h, '#ca8a04'), x, 2.4, z, rot, {
        icon, name: c.title, sub: c.issuer,
        modal: {
          img: 'assets/certs/' + c.img + '.jpg', kicker: catName, title: c.title, meta: c.issuer + (c.date ? ' · ' + c.date : ''),
          actions: [{ label: 'Buka file asli', icon: 'fa-solid fa-arrow-up-right-from-square', href: 'sertifikat/' + encodeURIComponent(c.file) }, listAction('certificates', 'Semua sertifikat')]
        }
      });
      label(R, c.title, x + Math.sin(rot) * 0.01, 1.25, z + Math.cos(rot) * 0.01, rot, 2.4);
      const spot = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.3, 10), mat('#1e293b')); spot.position.set(x + Math.sin(rot) * 0.4, 4.3, z + Math.cos(rot) * 0.4); spot.rotation.x = Math.PI; R.scene.add(spot);
    });
    // centrepiece trophy + benches + rope posts
    const gold = mat('#facc15', { metalness: 0.9, roughness: 0.2, emissive: '#a16207', emissiveIntensity: 0.25 });
    const ped = box(R, 1.6, 1.2, 1.6, '#f8fafc', 0, 0.6, 4.5, true);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.2, 0.9, 20), gold); cup.position.set(0, 1.9, 4.5); R.scene.add(cup);
    R.anim.push((t) => { cup.rotation.y = t / 900; });
    const sgn = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.65), new THREE.MeshBasicMaterial({ map: signTex(certs.length + ' Sertifikat & Penghargaan', '#7c3aed', '#fff'), transparent: true, toneMapped: false }));
    sgn.position.set(0, 3.2, 0.2 + 0.17); R.scene.add(sgn);
    R.exhibits.push({ x: 0, z: 6.1, icon: '🏆', name: 'Semua sertifikat', sub: 'Daftar & filter', panel: 'certificates' });
    [-8, 8].forEach(x => { box(R, 3, 0.45, 0.9, '#334155', x, 0.4, 4.5, true); });
    void ped;
    return R;
  };

  BUILD.portfolio = (b) => {
    const R = makeRoom(b, 24, 18, { floor: 'darkwood', wall: '#fef3c7', bg: '#231a10', accent: '#a16207' });
    for (let x = -10; x <= 10; x += 4) shelf(R, x, -8.5, 0, 3.4);
    for (let z = -5; z <= 5; z += 4) { shelf(R, -11.5, z, Math.PI / 2, 3.4); shelf(R, 11.5, z, -Math.PI / 2, 3.4); }
    const books = qa('.room-sec[data-room="portfolio"] .book');
    const xs = books.length > 3 ? [-8, -4, 0, 4, 8] : [-4, 0, 4];
    books.forEach((bk, i) => {
      const color = (bk.getAttribute('style') || '').match(/--c:\s*([^;]+)/)?.[1]?.trim() || '#2563eb';
      const cat = txt(q('.book-cat', bk)), title = txt(q('h4', bk)), body = txt(q('p', bk)), tags = qa('.mini-tags span', bk).map(txt);
      const x = xs[i % xs.length], z = i < 5 ? -3 : 1.5;
      place(R, easel(poster({ icon: '📖', kicker: cat, title, body, tags, accent: color, bodySize: 26, bodyLines: 6 }, 2.4, 2.8), 2.4, 2.8, color), x, 0, z, 0, {
        icon: '📖', name: title, sub: cat,
        modal: { icon: '📖', color, kicker: cat, title, body: [body], tags, actions: [listAction('portfolio', 'Semua proyek')] }
      });
      solid(R, x - 1.3, z - 0.5, x + 1.3, z + 0.3);
      // a giant book prop at the foot of each stand
      const book = new THREE.Group();
      const cover = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 1.2), mat(color)); book.add(cover);
      const pages = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 1.1), mat('#fffbeb')); pages.position.set(0.04, 0.01, 0); book.add(pages);
      book.position.set(x + 1.6, 0.09, z + 0.3); book.rotation.y = 0.4; R.scene.add(book);
    });
    table(R, -4, 4.5, '#a16207'); table(R, 4, 4.5, '#a16207');
    chair(R, -4, 5.8, Math.PI, '#92400e'); chair(R, 4, 5.8, Math.PI, '#92400e');
    return R;
  };

  BUILD.skills = (b) => {
    const R = makeRoom(b, 24, 18, { floor: 'concrete', wall: '#e0f2fe', bg: '#0c1a24', accent: '#0891b2' });
    const ICON = { Laravel: '🧱', 'Node.js': '🟢', PHP: '🐘', PostgreSQL: '🗄️', MySQL: '🐬', Bootstrap: '🅱️', 'Vue.js': '💚', React: '⚛️', Angular: '🅰️', CodeIgniter: '🔥', Golang: '🐹', TypeScript: '🔷' };
    const skills = qa('.room-sec[data-room="skills"] .skill').map(el => ({
      name: txt(q('h4', el)), desc: txt(q('p', el)), lvl: txt(q('small', el)),
      pct: parseInt((q('.bar span', el).getAttribute('style') || '').match(/--w:\s*(\d+)/)?.[1] || '0', 10) / 100
    }));
    const slots = [];
    for (let x = -10; x <= 10.01; x += 4) slots.push([x, -8.82, 0]);
    for (let z = -4.5; z <= 4.6; z += 4.2) { slots.push([-11.82, z, Math.PI / 2]); slots.push([11.82, z, -Math.PI / 2]); }
    skills.slice(0, slots.length).forEach((sk, i) => {
      const [x, z, rot] = slots[i];
      const icon = ICON[sk.name] || '🛠️';
      place(R, framed(poster({ icon, kicker: 'Skill', title: sk.name, body: sk.desc, bar: sk.pct, barLabel: sk.lvl, accent: '#0891b2', bodySize: 27, bodyLines: 3 }, 2.4, 2.2), 2.4, 2.2, '#0f172a'), x, 2.4, z, rot, {
        icon, name: sk.name, sub: sk.lvl,
        modal: { icon, color: '#0891b2', kicker: '// tech stack', title: sk.name, body: [sk.desc], bar: sk.pct, barLabel: sk.lvl, actions: [listAction('skills', 'Semua skill')] }
      });
    });
    // garage props: car on a lift, tool chests, tyres
    const carM = api.makeCar('#0ea5e9'); carM.scale.setScalar(1.25); carM.position.set(0, 1.1, 1); carM.rotation.y = 0.3; R.scene.add(carM);
    box(R, 4.4, 0.15, 2.2, '#facc15', 0, 1, 1, false);
    [-1.9, 1.9].forEach(x => box(R, 0.25, 1, 0.25, '#334155', x, 0.5, 1, false));
    solid(R, -2.3, -0.3, 2.3, 2.3);
    R.anim.push((t) => { carM.position.y = 1.1 + Math.sin(t / 1500) * 0.15; });
    [[-8, 4], [8, 4]].forEach(([x, z]) => { box(R, 1.8, 1.4, 0.8, '#dc2626', x, 0.7, z, true); for (let k = 0; k < 4; k++) box(R, 1.6, 0.04, 0.05, '#7f1d1d', x, 0.4 + k * 0.28, z + 0.41, false); });
    for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.22, 8, 16), mat('#111827')); t.rotation.x = Math.PI / 2; t.position.set(-10.5, 0.22 + i * 0.42, 7.5); R.scene.add(t); }
    solid(R, -11.2, 6.8, -9.8, 8.2);
    return R;
  };

  BUILD.services = (b) => {
    const R = makeRoom(b, 22, 16, { floor: 'tile', wall: '#fff7e6', bg: '#2a1d08', accent: '#f59e0b' });
    const ICON = ['🌐', '⚙️', '🔌', '📊', '🎨', '🗃️'];
    const cards = qa('.room-sec[data-room="services"] .g-card');
    cards.forEach((c, i) => {
      const title = txt(q('h4', c)), body = txt(q('p', c)), bullets = qa('li', c).map(txt);
      const x = -7 + (i % 3) * 7, z = i < 3 ? -4.2 : 1.2;
      place(R, easel(poster({ icon: ICON[i], kicker: 'Layanan', title, bullets, accent: '#f59e0b', titleSize: 46 }, 2.4, 2.6), 2.4, 2.6, '#92400e'), x, 0, z, 0, {
        icon: ICON[i], name: title, sub: 'Layanan',
        modal: { icon: ICON[i], color: '#f59e0b', kicker: '// what i do', title, body: [body], bullets, actions: [{ label: 'Pesan layanan ini', icon: 'fa-solid fa-paper-plane', panel: 'contact' }, listAction('services', 'Semua layanan')] }
      });
      solid(R, x - 1.3, z - 0.5, x + 1.3, z + 0.3);
      box(R, 2.6, 0.9, 0.9, '#fde68a', x, 0.45, z - 0.9, true);
    });
    box(R, 3.4, 1.1, 1, '#b45309', 7.5, 0.55, 5.5, true);
    const reg = box(R, 0.7, 0.4, 0.5, '#0f172a', 7.5, 1.3, 5.5, false); void reg;
    shelf(R, -10.6, 5, Math.PI / 2, 3);
    return R;
  };

  BUILD.experience = (b) => {
    const R = makeRoom(b, 24, 18, { floor: 'carpet', wall: '#dbeafe', bg: '#0b1630', accent: '#2563eb' });
    const jobs = qa('.room-sec[data-room="experience"] .timeline li').map(li => ({
      date: txt(q('.tl-date', li)).replace('● Current', '').trim(), current: li.classList.contains('current'),
      role: txt(q('h4', li)), org: txt(q('.tl-org', li)), body: txt(q('p:not(.tl-org)', li)), tags: qa('.mini-tags span', li).map(txt)
    }));
    const line = box(R, 20, 0.12, 0.05, '#0f172a', 0, 4.05, -8.8, false); void line;
    jobs.forEach((j, i) => {
      const x = -8.4 + i * 5.6;
      const icon = j.current ? '🟢' : '💼';
      place(R, framed(poster({ icon, kicker: j.date, title: j.role, meta: j.org, body: j.body, tags: j.tags, accent: j.current ? '#16a34a' : '#2563eb', bodySize: 24, bodyLines: 6, titleSize: 44 }, 2.8, 3), 2.8, 3, '#0f172a'), x, 2.3, -8.82, 0, {
        icon, name: j.role, sub: j.org,
        modal: { icon, color: j.current ? '#16a34a' : '#2563eb', kicker: j.date + (j.current ? ' · Current' : ''), title: j.role, meta: j.org, body: [j.body], tags: j.tags, actions: [listAction('experience', 'Timeline lengkap')] }
      });
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), mat(j.current ? '#16a34a' : '#2563eb')); dot.position.set(x, 4.05, -8.75); R.scene.add(dot);
    });
    const stats = qa('.room-sec[data-room="experience"] .stats .stat').map(st => ({ b: txt(q('b', st)), s: txt(q('span', st)) }));
    stats.forEach((st, i) => {
      const z = -4.5 + i * 4;
      place(R, framed(poster({ kicker: 'Highlight', big: st.b.split(' ')[0], title: st.b.split(' ').slice(1).join(' ') + ' · ' + st.s, accent: '#2563eb' }, 2.2, 1.8), 2.2, 1.8, '#0f172a'), -11.82, 2.4, z, Math.PI / 2, {
        icon: ['🏆', '✅', '⭐'][i] || '⭐', name: st.b, sub: st.s, modal: { icon: ['🏆', '✅', '⭐'][i] || '⭐', kicker: 'Highlight', title: st.b, body: [st.s], actions: [listAction('experience')] }
      });
    });
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) { desk(R, -5 + c * 5, -2 + r * 4.4, 0, true); chair(R, -5 + c * 5, -0.8 + r * 4.4, Math.PI, '#1e3a8a'); }
    plant(R, 10.8, -7.8); plant(R, 10.8, 7.8);
    box(R, 0.6, 1.5, 0.6, '#e0f2fe', 10.8, 0.75, 2, true);
    return R;
  };

  BUILD.github = (b) => {
    const R = makeRoom(b, 20, 16, { floor: 'dark', wall: '#161b22', bg: '#010409', accent: '#238636' });
    const greens = ['#161b22', '#0e4429', '#006d32', '#26a641', '#39d353'];
    const scr = canvasTex(1024, 512, (g, w, h) => {
      g.fillStyle = '#0d1117'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#e6edf3'; g.font = '700 54px Fredoka, sans-serif'; g.fillText('🐙 GitHub · @Mirhan15', 40, 80);
      g.font = '600 26px Inter, sans-serif'; g.fillStyle = '#7d8590'; g.fillText('Contribution activity — tekan E untuk grafik asli', 40, 124);
      for (let c = 0; c < 52; c++) for (let r = 0; r < 7; r++) { g.fillStyle = greens[(c * 7 + r * 3 + ((c * r) % 5)) % 5]; rrect(g, 40 + c * 18.3, 170 + r * 40, 15, 34, 3); g.fill(); }
    });
    const tv = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), new THREE.MeshBasicMaterial({ map: scr, toneMapped: false }));
    place(R, tv, 0, 2.6, -7.82, 0, { icon: '📈', name: 'Contribution Graph', sub: 'Lihat grafik asli', panel: 'github', reach: 3.2 });
    box(R, 12.4, 6.4, 0.1, '#30363d', 0, 2.6, -7.9, false);
    place(R, framed(poster({ icon: '🐙', kicker: 'GitHub', title: '@Mirhan15', body: 'Lihat semua repository dan project open source saya di GitHub.', dark: true, accent: '#238636', hint: 'Tekan E' }, 2.4, 2.4), 2.4, 2.4, '#30363d'), -9.82, 2.4, 0, Math.PI / 2, {
      icon: '🐙', name: 'Profil GitHub', sub: 'github.com/Mirhan15',
      modal: { icon: '🐙', color: '#238636', kicker: 'GitHub', title: '@Mirhan15', body: ['Repository, kontribusi, dan project saya.'], actions: [{ label: 'Buka GitHub', icon: 'fa-brands fa-github', href: 'https://github.com/Mirhan15' }, listAction('github', 'Grafik kontribusi')] }
    });
    // server racks with blinking LEDs
    const ledM = [new THREE.MeshBasicMaterial({ color: '#39d353', toneMapped: false }), new THREE.MeshBasicMaterial({ color: '#0e4429', toneMapped: false })];
    for (let i = 0; i < 4; i++) {
      const x = 5 + (i % 2) * 2.2, z = -2 + Math.floor(i / 2) * 4;
      box(R, 1.6, 3.6, 1.2, '#1f2937', x, 1.8, z, true);
      for (let k = 0; k < 8; k++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.02), ledM[0]); l.position.set(x - 0.5 + (k % 4) * 0.3, 0.6 + Math.floor(k / 4) * 1.5, z + 0.61); R.scene.add(l); R.anim.push((t) => { l.material = ledM[(Math.floor(t / 200) + k + i) % 3 ? 0 : 1]; }); }
    }
    return R;
  };

  BUILD.contact = (b) => {
    const R = makeRoom(b, 20, 16, { floor: 'tile', wall: '#fff1f2', bg: '#2a0f12', accent: '#dc2626' });
    const cards = qa('.room-sec[data-room="contact"] .contact-card');
    const ICON = ['💬', '✉️', '🐙'], COL = ['#16a34a', '#dc2626', '#0f172a'];
    box(R, 13, 1.1, 1, '#b91c1c', 0, 0.55, -4, true);
    box(R, 13, 0.08, 1.2, '#fecaca', 0, 1.14, -4, false);
    cards.forEach((c, i) => {
      const x = -4.5 + i * 4.5, name = txt(q('h4', c)), val = txt(q('b', c)), note = txt(q('small', c)), href = c.getAttribute('href');
      place(R, framed(poster({ icon: ICON[i], kicker: 'Loket ' + (i + 1), title: name, meta: val, body: note, accent: COL[i], hint: 'Tekan E' }, 2.6, 2.2), 2.6, 2.2, '#7f1d1d'), x, 2.6, -7.82, 0, {
        icon: ICON[i], name, sub: val, reach: 5.4,
        modal: { icon: ICON[i], color: COL[i], kicker: '// get in touch', title: name, meta: val, body: [note], actions: [{ label: 'Buka ' + name, icon: 'fa-solid fa-arrow-up-right-from-square', href }, listAction('contact', 'Halaman kontak')] }
      });
    });
    const socials = qa('.room-sec[data-room="contact"] .socials a').map(a => ({ title: a.title, href: a.getAttribute('href') }));
    place(R, framed(poster({ icon: '🌐', kicker: 'Sosial media', title: 'Temukan saya di', bullets: socials.map(s => s.title) }, 2.2, 2.4), 2.2, 2.4, '#7f1d1d'), -9.82, 2.4, 1, Math.PI / 2, {
      icon: '🌐', name: 'Sosial media', sub: socials.map(s => s.title).join(' · '),
      modal: { icon: '🌐', kicker: 'Sosial media', title: 'Temukan saya di', actions: socials.map(s => ({ label: s.title, href: s.href })) }
    });
    const dk = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 1.2), mat('#f8fafc')); top.position.y = 1.1; dk.add(top);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.02, 1), mat('#fff')); pad.position.set(0, 1.16, 0); dk.add(pad);
    const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), mat('#1d4ed8')); pen.rotation.z = Math.PI / 2; pen.position.set(0.6, 1.2, 0.2); dk.add(pen);
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.05, 1), mat('#b91c1c')); base.position.y = 0.52; dk.add(base);
    place(R, dk, 7.5, 0, 2, -Math.PI / 2, { icon: '✍️', name: 'Meja Surat', sub: 'Kirim pesan lewat form', panel: 'contact' });
    solid(R, 6.8, 0.6, 8.2, 3.4);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) box(R, 0.6, 0.5, 0.1, (r + c) % 2 ? '#fca5a5' : '#fecaca', 9.8 - 0.06, 0.8 + r * 0.6, -6 + c * 0.7, false).rotation.y = Math.PI / 2;
    return R;
  };

  BUILD.guestbook = (b) => {
    const R = makeRoom(b, 20, 16, { floor: 'wood', wall: '#fdf2f8', bg: '#2a0f1e', accent: '#be185d' });
    const tvm = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 5.4), new THREE.MeshBasicMaterial({ map: api.tvTex, toneMapped: false }));
    place(R, tvm, 0, 2.6, -7.8, 0, { icon: '📺', name: 'Videotron Kesan & Pesan', sub: 'Baca & tulis pesan', panel: 'guestbook', reach: 3.2 });
    box(R, 10, 5.8, 0.1, '#111827', 0, 2.6, -7.9, false);
    // counter with coffee machine
    box(R, 1, 1.1, 5, '#9d174d', 8, 0.55, 1, true);
    const cm = box(R, 0.6, 0.8, 0.7, '#1f2937', 8, 1.5, 0, false); void cm;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.22, 12), mat('#fff')); cup.position.set(8, 1.21, 1.2); R.scene.add(cup);
    R.exhibits.push({ x: 6.4, z: 1, icon: '✍️', name: 'Tulis Pesan', sub: 'Pesanmu tayang di videotron', panel: 'guestbook' });
    place(R, framed(poster({ icon: '☕', kicker: 'Menu hari ini', title: 'Kesan & Pesan', bullets: ['Tulis nama & pesanmu', 'Tayang di videotron kota', 'Gratis, tanpa login ✨'], accent: '#be185d', hint: 'Tekan E di kasir' }, 2.4, 2.6), 2.4, 2.6, '#831843'), -9.82, 2.4, -2, Math.PI / 2, {
      icon: '☕', name: 'Papan Menu', sub: 'Cara menulis pesan', panel: 'guestbook'
    });
    const um = ['#f472b6', '#facc15', '#34d399', '#60a5fa'];
    [[-5, -2], [-1, -2], [-5, 3], [-1, 3]].forEach(([x, z], i) => { table(R, x, z, um[i]); chair(R, x, z - 1.3, 0, '#be185d'); chair(R, x, z + 1.3, Math.PI, '#be185d'); });
    plant(R, 9, -7); plant(R, -9, 7);
    return R;
  };

  /* ───────── runtime ───────── */
  function build(b) {
    if (cache[b.id]) return cache[b.id];
    const R = (BUILD[b.id] || BUILD.about)(b);
    R.scene.add(person.g, ring);
    cache[b.id] = R;
    return R;
  }

  function collide() {
    const r = 0.42, R = cur;
    P.x = clamp(P.x, -R.W / 2 + 0.6, R.W / 2 - 0.6);
    P.z = clamp(P.z, -R.D / 2 + 0.6, R.D / 2 - 0.5);
    for (const c of R.cols) {
      const qx = clamp(P.x, c.x0, c.x1), qz = clamp(P.z, c.z0, c.z1);
      const dx = P.x - qx, dz = P.z - qz, d = Math.hypot(dx, dz);
      if (d < r) { if (d === 0) { P.z += r; } else { P.x += dx / d * (r - d); P.z += dz / d * (r - d); } }
    }
  }

  function updateNear() {
    let best = null, bd = 1e9;
    for (const ex of cur.exhibits) {
      const d = Math.hypot(P.x - ex.x, P.z - ex.z);
      if (d < 1.6 && d < bd) { bd = d; best = ex; }
    }
    if (!best && P.z > cur.D / 2 - 1.9 && Math.abs(P.x) < 1.8) best = EXIT;
    near = best;
    if (!near) api.setPrompt(null);
    else if (near === EXIT) api.setPrompt({ icon: '🚪', name: 'Keluar', sub: 'Kembali ke kota', btn: 'Keluar' });
    else api.setPrompt({ icon: near.icon, name: near.name.length > 34 ? near.name.slice(0, 32) + '…' : near.name, sub: near.sub || '', btn: 'Lihat' });
  }

  return {
    enter(b) {
      cur = build(b);
      P.x = cur.spawn.x; P.z = cur.spawn.z; P.a = cur.spawn.a; P.v = 0; camYaw = P.a;
      cur.scene.add(person.g, ring);
      document.body.classList.add('mode-interior');
      api.setSceneDoor(b);
      api.setHint('<span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> jalan</span><span><kbd>Shift</kbd> lari</span><span><kbd>E</kbd> lihat isi</span><span><kbd>Esc</kbd> keluar</span>');
      near = null; api.setPrompt(null);
      snapCam();
    },
    exit() { document.body.classList.remove('mode-interior'); cur = null; near = null; api.setPrompt(null); },
    escape() { if (cur) api.exitToCity(cur.b); },
    listPanel() { if (cur) api.openPanel(cur.b.id); },
    action() {
      if (!cur || !near) return;
      if (near === EXIT) return api.exitToCity(cur.b);
      if (near.panel) return api.openPanel(near.panel);
      if (near.modal) openModal(near.modal);
    },
    moving() { return Math.abs(P.v) > 0.5; },
    key(k, code) { if (k === 'e' || code === 'KeyE' || k === 'enter') this.action(); if (k === 'm' || code === 'KeyM') this.listPanel(); },
    update(dt) {
      if (!cur) return;
      if (api.state !== 'scene' || api.modalOpen) { P.v = 0; return; }
      const inp = api.readInput();
      const max = inp.run ? 7.5 : 4.4;
      P.a = wrapAng(P.a + inp.steer * 2.9 * dt);
      const target = inp.throttle * (inp.throttle < 0 ? max * 0.55 : max);
      P.v += (target - P.v) * Math.min(1, dt * 12);
      P.x += Math.cos(P.a) * P.v * dt; P.z += Math.sin(P.a) * P.v * dt;
      collide();
      P.phase += Math.abs(P.v) * dt * 2.4;
      updateNear();
    },
    render(dt, t) {
      if (!cur) return;
      const g = person.g;
      g.position.set(P.x, 0, P.z); g.rotation.y = -P.a;
      const sw = Math.sin(P.phase) * 0.7 * Math.min(1, Math.abs(P.v) / 3);
      person.limbs[0].rotation.z = sw; person.limbs[1].rotation.z = -sw; person.limbs[2].rotation.z = -sw * 0.8; person.limbs[3].rotation.z = sw * 0.8;
      g.position.y = Math.abs(Math.sin(P.phase)) * 0.06 * Math.min(1, Math.abs(P.v) / 3);
      ring.visible = !!near && near !== EXIT;
      if (ring.visible) { ring.position.set(near.x, 0.03, near.z); ring.scale.setScalar(1 + Math.sin(t / 200) * 0.08); }
      cur.anim.forEach(f => f(t));
      // camera: behind and above, kept inside the room
      camYaw += wrapAng(P.a - camYaw) * (1 - Math.exp(-dt * 4));
      placeCam();
      api.present(cur.scene, camera);
      drawMini();
    }
  };

  function placeCam() {
    const R = cur, o = api.orbit, dist = (innerWidth < innerHeight ? 7.2 : 6.2) * o.zoom, yaw = camYaw + o.yaw;
    let cx = P.x - Math.cos(yaw) * dist, cz = P.z - Math.sin(yaw) * dist;
    cx = clamp(cx, -R.W / 2 + 0.5, R.W / 2 - 0.5); cz = clamp(cz, -R.D / 2 + 0.5, R.D / 2 - 0.5);
    const close = Math.hypot(cx - P.x, cz - P.z);
    camPos.set(cx, clamp(4.1 + Math.max(0, 4 - close) * 0.3 + o.pitch * 3, 1.2, WALL_H - 0.4), cz);
    camLook.set(P.x + Math.cos(camYaw) * 1.5, 1.5, P.z + Math.sin(camYaw) * 1.5);
    camera.position.copy(camPos); camera.lookAt(camLook);
  }
  function snapCam() { placeCam(); }

  function drawMini() {
    const c = api.mctx, cw = api.mini.width, ch = api.mini.height, R = cur;
    const s = Math.min((cw - 16) / R.W, (ch - 16) / R.D), ox = cw / 2, oy = ch / 2;
    c.fillStyle = '#1e293b'; c.fillRect(0, 0, cw, ch);
    c.fillStyle = '#fef3c7'; c.fillRect(ox - R.W / 2 * s, oy - R.D / 2 * s, R.W * s, R.D * s);
    c.fillStyle = '#94a3b8';
    for (const k of R.cols) c.fillRect(ox + k.x0 * s, oy + k.z0 * s, (k.x1 - k.x0) * s, (k.z1 - k.z0) * s);
    c.fillStyle = '#22c55e'; c.fillRect(ox - 1.6 * s, oy + R.D / 2 * s - 3, 3.2 * s, 5);
    for (const ex of R.exhibits) { c.fillStyle = ex === near ? '#fde047' : R.b.roof; c.beginPath(); c.arc(ox + ex.x * s, oy + ex.z * s, 3.2, 0, Math.PI * 2); c.fill(); }
    c.save(); c.translate(ox + P.x * s, oy + P.z * s); c.rotate(P.a);
    c.fillStyle = '#2563eb'; c.strokeStyle = '#fff'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(7, 0); c.lineTo(-5, -5); c.lineTo(-5, 5); c.closePath(); c.fill(); c.stroke();
    c.restore();
  }
};
