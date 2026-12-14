/* ============================================================
   KOTA MIRHAN — vehicle factory
   Detailed low-poly vehicles built from code (no model files):
   sedan, hatchback, sport, SUV, jeep, pick-up, angkot, taxi, police,
   formula, motorbike, scooter, city bus, box truck.
   Conventions: forward = +x, up = +y, right = +z.
   userData: wheels (spin on z), front (steer pivots, y), body (lean groups),
             wr (wheel radius), len, wid, brake (material), siren ([red, blue]).
   ============================================================ */
window.CityVehicles = function (THREE, deps) {
  'use strict';
  const { canvasTex, merge } = deps;
  const matCache = new Map();
  const std = (key, make) => { if (!matCache.has(key)) matCache.set(key, make()); return matCache.get(key); };

  /* ───────── materials ───────── */
  const M = {
    paint: (c) => std('paint' + c, () => new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.45, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 })),
    matte: (c) => std('matte' + c, () => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, metalness: 0.05 })),
    glass: () => std('glass', () => new THREE.MeshPhysicalMaterial({ color: '#16202c', metalness: 0.3, roughness: 0.04, clearcoat: 1, side: THREE.DoubleSide })),
    trim: () => std('trim', () => new THREE.MeshStandardMaterial({ color: '#17191e', roughness: 0.55, metalness: 0.1 })),
    chrome: () => std('chrome', () => new THREE.MeshStandardMaterial({ color: '#e8eaee', roughness: 0.12, metalness: 1 })),
    tire: () => std('tire', () => new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.92 })),
    rim: () => std('rim', () => new THREE.MeshStandardMaterial({ color: '#c9ced6', roughness: 0.25, metalness: 0.9 })),
    rimDark: () => std('rimDark', () => new THREE.MeshStandardMaterial({ color: '#2b2f36', roughness: 0.3, metalness: 0.8 })),
    head: () => std('head', () => new THREE.MeshStandardMaterial({ color: '#fffbe8', emissive: '#fff3c4', emissiveIntensity: 1.6, roughness: 0.1 })),
    tail: () => std('tail', () => new THREE.MeshStandardMaterial({ color: '#7f1d1d', emissive: '#ff2a2a', emissiveIntensity: 0.7, roughness: 0.2 })),
    amber: () => std('amber', () => new THREE.MeshStandardMaterial({ color: '#b45309', emissive: '#f59e0b', emissiveIntensity: 0.4 })),
    skin: () => std('skin', () => new THREE.MeshStandardMaterial({ color: '#c68b59', roughness: 0.7 })),
    seat: () => std('seat', () => new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.8 })),
    plate: () => std('plate', () => new THREE.MeshStandardMaterial({ roughness: 0.5, map: canvasTex(256, 64, (g, w, h) => {
      g.fillStyle = '#f8fafc'; g.fillRect(0, 0, w, h); g.strokeStyle = '#111'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
      g.fillStyle = '#111'; g.font = '700 40px "Space Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('B 2026 MH', w / 2, h / 2 + 2);
    }) }))
  };
  const shadowTex = canvasTex(128, 128, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    r.addColorStop(0, 'rgba(0,0,0,0.75)'); r.addColorStop(0.55, 'rgba(0,0,0,0.45)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.8, toneMapped: false });
  shadowMat.color.set('#000');

  /* ───────── geometry collector (merges parts per material) ───────── */
  function Parts() {
    const by = new Map();
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    const api = {
      add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
        m4.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz));
        return api.addM(geo, mat, m4);
      },
      addM(geo, mat, matrix) {
        const g = geo.index ? geo.toNonIndexed() : geo.clone();
        g.applyMatrix4(matrix); g.clearGroups();
        for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
        if (!by.has(mat)) by.set(mat, []);
        by.get(mat).push(g);
        return api;
      },
      box(w, h, d, mat, x, y, z, rx, ry, rz) { return api.add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz); },
      mirrorZ(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) { api.add(geo, mat, x, y, z, rx, ry, rz); api.add(geo, mat, x, y, -z, -rx, -ry, rz); return api; },
      build(parent) {
        for (const [mat, list] of by) {
          let geo = null;
          try { geo = merge && list.length > 1 ? merge(list, false) : null; } catch (err) { geo = null; }
          if (geo) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); }
          else list.forEach(gg => { const m = new THREE.Mesh(gg, mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); });
        }
        return parent;
      }
    };
    return api;
  }

  /* ───────── helpers ───────── */
  function inset(poly, d) {
    const n = poly.length; let area = 0;
    for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    const sg = area > 0 ? 1 : -1, lines = [];
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      lines.push([a[0] - dy / l * d * sg, a[1] + dx / l * d * sg, dx, dy]);
    }
    return poly.map((_, i) => {
      const A = lines[(i - 1 + n) % n], B = lines[i];
      const den = A[2] * B[3] - A[3] * B[2];
      if (Math.abs(den) < 1e-6) return [B[0], B[1]];
      const t = ((B[0] - A[0]) * B[3] - (B[1] - A[1]) * B[2]) / den;
      return [A[0] + A[2] * t, A[1] + A[3] * t];
    });
  }
  const shapeOf = (pts) => { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath(); return s; };
  function extrude(shape, width, bevel, segs) {
    const b = bevel || 0;
    const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.01, width - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: segs || 3, curveSegments: 14 });
    g.translate(0, 0, -(width - 2 * b) / 2);
    return g;
  }
  function bodyShape(top, yb, axles, wr) {
    const s = new THREE.Shape();
    s.moveTo(top[0][0], top[0][1]);
    for (let i = 1; i < top.length; i++) s.lineTo(top[i][0], top[i][1]);
    const ar = wr + 0.035;
    for (const x of axles.slice().sort((a, b) => a - b)) {
      s.lineTo(x - ar, yb); s.absarc(x, wr, ar, Math.PI, 0, true); s.lineTo(x + ar, yb);
    }
    s.closePath();
    return s;
  }
  // a flat panel lying on the segment p0→p1 (in the x/y side profile), spanning width along z
  function panel(P, mat, p0, p1, width, shrink, off) {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dx, dy);
    const ux = dx / l, uy = dy / l, nx = uy, ny = -ux;
    const geo = new THREE.PlaneGeometry(l - shrink * 2, width);
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(ux, uy, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(nx, ny, 0));
    m.setPosition((p0[0] + p1[0]) / 2 + nx * off, (p0[1] + p1[1]) / 2 + ny * off, 0);
    P.addM(geo, mat, m);
  }
  // pillar strip along a segment on both sides
  function strip(P, mat, p0, p1, z, th) {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dx, dy);
    const geo = new THREE.BoxGeometry(l, th, 0.03);
    P.mirrorZ(geo, mat, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, z, 0, 0, Math.atan2(dy, dx));
  }

  const wheelCache = new Map();
  function wheelGeos(r, w, sport) {
    const key = r + ':' + w + ':' + !!sport;
    if (wheelCache.has(key)) return wheelCache.get(key);
    const tire = new THREE.CylinderGeometry(r, r, w, 30, 1); tire.rotateX(Math.PI / 2);
    const P = [];
    const disc = new THREE.CylinderGeometry(r * 0.66, r * 0.66, w + 0.012, 26); disc.rotateX(Math.PI / 2); P.push(disc);
    const spokes = sport ? 10 : 5;
    for (const sz of [1, -1]) {
      for (let i = 0; i < spokes; i++) {
        const sp = new THREE.BoxGeometry(r * 1.18, r * (sport ? 0.07 : 0.13), 0.035);
        sp.rotateZ(i / spokes * Math.PI * 2); sp.translate(0, 0, sz * (w / 2 + 0.012)); P.push(sp);
      }
      const hub = new THREE.CylinderGeometry(r * 0.17, r * 0.17, 0.05, 12); hub.rotateX(Math.PI / 2); hub.translate(0, 0, sz * (w / 2 + 0.02)); P.push(hub);
    }
    const ok = P.map(g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; });
    let rim = null;
    try { rim = merge ? merge(ok, false) : null; } catch (e) { rim = null; }
    const out = { tire, rim: rim || disc };
    wheelCache.set(key, out);
    return out;
  }
  function addWheel(g, x, z, r, w, front, o = {}) {
    const pivot = new THREE.Group(); pivot.position.set(x, r, z);
    const spin = new THREE.Group();
    const { tire, rim } = wheelGeos(r, w, o.sport);
    const t = new THREE.Mesh(tire, M.tire()), rm = new THREE.Mesh(rim, o.darkRim ? M.rimDark() : M.rim());
    t.castShadow = true; spin.add(t, rm);
    pivot.add(spin); g.add(pivot);
    g.userData.wheels.push(spin);
    if (front) g.userData.front.push(pivot);
    return pivot;
  }
  function addShadow(g, L, W) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(L * 1.22, W * 1.6), shadowMat);
    s.rotation.x = -Math.PI / 2; s.position.y = 0.02; s.renderOrder = -1; g.add(s);
  }
  function newVehicle(L, W, wr) {
    const g = new THREE.Group();
    const body = new THREE.Group(); g.add(body);
    g.userData = { wheels: [], front: [], body: [body], wr, len: L, wid: W, bodyGroup: body };
    addShadow(g, L, W);
    return g;
  }
  function signTex(text, bg, fg, w = 256, h = 64, font = 40) {
    return canvasTex(w, h, (c) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.font = `700 ${font}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 2); });
  }

  /* ───────── cars from a side profile ───────── */
  const SPEC = {
    sedan:  { L: 2.6, W: 1.2, wr: 0.27, ax: [0.8, -0.8], yb: 0.22,
              top: [[1.3, .24], [1.33, .48], [1.22, .62], [.48, .72], [-.78, .74], [-1.24, .70], [-1.32, .48], [-1.3, .24]],
              gh: [[.5, .70], [0, 1.1], [-.58, 1.1], [-.98, .72]], hl: [1.29, .53], tl: [-1.31, .6] },
    hatch:  { L: 2.3, W: 1.16, wr: 0.26, ax: [0.7, -0.7], yb: 0.22,
              top: [[1.15, .24], [1.18, .48], [1.06, .62], [.38, .72], [-1.08, .76], [-1.15, .5], [-1.15, .24]],
              gh: [[.4, .70], [-.06, 1.12], [-.9, 1.1], [-1.07, .74]], hl: [1.14, .53], tl: [-1.15, .64] },
    sport:  { L: 2.7, W: 1.32, wr: 0.27, ax: [0.86, -0.86], yb: 0.18, sportRim: true,
              top: [[1.35, .2], [1.38, .4], [1.22, .56], [.35, .68], [-.9, .72], [-1.32, .7], [-1.38, .42], [-1.35, .2]],
              gh: [[.37, .66], [-.18, .98], [-.6, .98], [-1.12, .72]], hl: [1.3, .47], tl: [-1.37, .6] },
    suv:    { L: 2.75, W: 1.34, wr: 0.33, ax: [0.9, -0.9], yb: 0.32,
              top: [[1.38, .34], [1.41, .68], [1.3, .84], [.62, .94], [-1.3, .96], [-1.39, .7], [-1.38, .34]],
              gh: [[.64, .92], [.18, 1.42], [-1.16, 1.42], [-1.3, .94]], hl: [1.36, .74], tl: [-1.38, .8] },
    jeep:   { L: 2.5, W: 1.3, wr: 0.36, ax: [0.8, -0.78], yb: 0.36, darkRim: true,
              top: [[1.25, .4], [1.28, .86], [.5, .9], [-1.22, .92], [-1.25, .4]],
              gh: [[.5, .88], [.4, 1.46], [-1.12, 1.46], [-1.2, .9]], hl: [1.27, .72], tl: [-1.25, .72] },
    van:    { L: 2.6, W: 1.28, wr: 0.27, ax: [0.82, -0.8], yb: 0.24,
              top: [[1.3, .26], [1.33, .62], [1.2, .76], [.95, .82], [-1.28, .86], [-1.3, .26]],
              gh: [[.97, .80], [.58, 1.5], [-1.22, 1.5], [-1.28, .84]], hl: [1.31, .66], tl: [-1.3, .7] },
    pickup: { L: 2.9, W: 1.34, wr: 0.33, ax: [0.95, -0.9], yb: 0.32,
              top: [[1.45, .34], [1.48, .7], [1.36, .84], [.72, .92], [-1.45, .94], [-1.46, .34]],
              gh: [[.74, .9], [.34, 1.4], [-.24, 1.4], [-.3, .92]], hl: [1.43, .74], tl: [-1.46, .8] }
  };

  function profileCar(type, color, o = {}) {
    const sp = SPEC[type];
    const { L, W, wr } = sp;
    const g = newVehicle(L, W, wr);
    const P = Parts();
    const paint = o.paintMat || M.paint(color);
    const glass = M.glass(), trim = M.trim();
    // lower body + greenhouse
    P.add(extrude(bodyShape(sp.top, sp.yb, sp.ax, wr), W, 0.09), paint);
    const Wg = W - 0.16;
    P.add(extrude(shapeOf(sp.gh), Wg, 0.06), paint);
    // windows
    const win = inset(sp.gh, 0.07);
    const side = new THREE.ShapeGeometry(shapeOf(win));
    P.mirrorZ(side, glass, 0, 0, Wg / 2 + 0.004);
    panel(P, glass, sp.gh[0], sp.gh[1], Wg - 0.14, 0.05, 0.012);
    panel(P, glass, sp.gh[2], sp.gh[3], Wg - 0.14, 0.05, 0.012);
    // B-pillar
    const xb = (sp.gh[1][0] + sp.gh[2][0]) / 2 - 0.05, beltY = (sp.gh[0][1] + sp.gh[3][1]) / 2, roofY = sp.gh[1][1];
    if (type !== 'van') P.mirrorZ(new THREE.BoxGeometry(0.08, roofY - beltY - 0.04, 0.02), paint, xb, (roofY + beltY) / 2, Wg / 2 + 0.012);
    else for (const xx of [0.2, -0.45]) P.mirrorZ(new THREE.BoxGeometry(0.06, roofY - beltY - 0.04, 0.02), paint, xx, (roofY + beltY) / 2, Wg / 2 + 0.012);
    // lights, grille, bumpers, plates, mirrors
    const fx = sp.top[1][0], rx = sp.top[sp.top.length - 2][0];
    P.mirrorZ(new THREE.BoxGeometry(0.1, 0.09, 0.3), M.head(), sp.hl[0], sp.hl[1], W / 2 - 0.22);
    P.mirrorZ(new THREE.BoxGeometry(0.1, 0.1, 0.3), o.tailMat || M.tail(), sp.tl[0], sp.tl[1], W / 2 - 0.2);
    P.box(0.06, 0.12, W * 0.42, trim, fx + 0.02, sp.hl[1] - 0.04, 0);
    P.box(0.14, 0.14, W - 0.04, trim, fx + 0.01, sp.yb + 0.09, 0);
    P.box(0.14, 0.14, W - 0.04, trim, rx - 0.01, sp.yb + 0.09, 0);
    P.add(new THREE.PlaneGeometry(0.34, 0.085), M.plate(), fx + 0.085, sp.yb + 0.1, 0, 0, Math.PI / 2, 0);
    P.add(new THREE.PlaneGeometry(0.34, 0.085), M.plate(), rx - 0.085, sp.yb + 0.1, 0, 0, -Math.PI / 2, 0);
    P.mirrorZ(new THREE.BoxGeometry(0.12, 0.08, 0.14), paint, sp.gh[0][0] - 0.06, sp.gh[0][1] + 0.06, W / 2 + 0.02);
    P.mirrorZ(new THREE.BoxGeometry(0.16, 0.025, 0.02), M.chrome(), xb - 0.25, beltY - 0.08, W / 2 + 0.005);
    P.box(L - 0.5, 0.08, W - 0.2, trim, 0, sp.yb + 0.02, 0);   // underbody

    switch (type) {
      case 'sport': {
        P.box(0.32, 0.04, W - 0.04, trim, -1.2, 0.96, 0);
        P.mirrorZ(new THREE.BoxGeometry(0.06, 0.26, 0.05), trim, -1.18, 0.82, 0.42);
        P.box(0.6, 0.03, 0.08, trim, 0.9, 0.6, 0.25, 0, 0, -0.1);
        P.box(0.6, 0.03, 0.08, trim, 0.9, 0.6, -0.25, 0, 0, -0.1);
        P.mirrorZ(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 10), M.chrome(), -1.4, 0.28, 0.3, 0, 0, Math.PI / 2);
        break;
      }
      case 'suv': {
        P.mirrorZ(new THREE.BoxGeometry(1.2, 0.04, 0.04), M.chrome(), -0.5, 1.46, Wg / 2 - 0.08);
        P.box(0.05, 0.4, 0.5, trim, -1.4, 0.95, 0);
        break;
      }
      case 'jeep': {
        const spare = new THREE.CylinderGeometry(0.34, 0.34, 0.2, 24); spare.rotateZ(Math.PI / 2);
        P.add(spare, M.tire(), -1.36, 0.78, 0);
        P.box(0.05, 0.35, W - 0.2, M.chrome(), 1.36, 0.62, 0);
        P.mirrorZ(new THREE.BoxGeometry(0.05, 0.5, 0.05), M.chrome(), 1.34, 0.62, 0.4);
        P.box(1.1, 0.05, Wg - 0.1, trim, -0.35, 1.5, 0);
        P.mirrorZ(new THREE.BoxGeometry(0.9, 0.2, 0.06), trim, 0, 0.52, W / 2 + 0.02);
        break;
      }
      case 'van': {
        const stripe = o.stripe || '#ffffff';
        P.mirrorZ(new THREE.BoxGeometry(L - 0.4, 0.08, 0.02), M.matte(stripe), -0.1, 0.6, W / 2 + 0.002);
        P.box(0.04, 0.12, 0.6, M.matte('#0f172a'), 0.79, 1.42, 0, 0, 0, 0.5);
        P.mirrorZ(new THREE.BoxGeometry(1.0, 0.03, 0.03), M.chrome(), -0.4, 1.55, Wg / 2 - 0.1);
        break;
      }
      case 'pickup': {
        const bedM = paint;
        P.mirrorZ(new THREE.BoxGeometry(1.12, 0.28, 0.06), bedM, -0.9, 1.06, W / 2 - 0.05);
        P.box(0.06, 0.28, W - 0.1, bedM, -1.43, 1.06, 0);
        P.box(0.06, 0.32, W - 0.1, bedM, -0.33, 1.08, 0);
        P.box(1.1, 0.02, W - 0.16, trim, -0.88, 0.95, 0);
        break;
      }
    }
    if (o.extra === 'taxi') {
      const t = signTex('TAXI', '#facc15', '#111827');
      P.box(0.34, 0.14, 0.5, new THREE.MeshStandardMaterial({ color: '#fff', map: t, emissive: '#fde68a', emissiveIntensity: 0.35, emissiveMap: t }), -0.3, 1.17, 0);
      P.mirrorZ(new THREE.BoxGeometry(1.4, 0.05, 0.02), M.matte('#facc15'), -0.15, 0.58, W / 2 + 0.003);
    }
    if (o.extra === 'police') {
      const red = new THREE.MeshStandardMaterial({ color: '#7f1d1d', emissive: '#ff1f1f', emissiveIntensity: 1 });
      const blue = new THREE.MeshStandardMaterial({ color: '#1e3a8a', emissive: '#2f6bff', emissiveIntensity: 1 });
      P.box(0.22, 0.09, 0.3, red, -0.3, 1.15, 0.2); P.box(0.22, 0.09, 0.3, blue, -0.3, 1.15, -0.2);
      P.box(0.24, 0.04, 0.84, trim, -0.3, 1.11, 0);
      P.mirrorZ(new THREE.BoxGeometry(2.0, 0.12, 0.02), M.matte('#1e3a8a'), 0, 0.5, W / 2 + 0.003);
      const pt = signTex('POLISI', '#1e3a8a', '#ffffff', 256, 64, 40);
      P.add(new THREE.PlaneGeometry(0.6, 0.15), new THREE.MeshStandardMaterial({ map: pt, transparent: true }), -0.1, 0.5, W / 2 + 0.008);
      P.add(new THREE.PlaneGeometry(0.6, 0.15), new THREE.MeshStandardMaterial({ map: pt, transparent: true }), -0.1, 0.5, -W / 2 - 0.008, 0, Math.PI, 0);
      g.userData.siren = [red, blue];
    }
    P.build(g.userData.bodyGroup);
    const tw = type === 'sport' ? 0.26 : type === 'jeep' ? 0.3 : 0.23;
    for (const x of sp.ax) for (const sz of [1, -1]) addWheel(g, x, sz * (W / 2 - tw / 2 + 0.03), wr, tw, x > 0, { sport: sp.sportRim, darkRim: sp.darkRim });
    return g;
  }

  /* ───────── city bus ───────── */
  function bus(color, o = {}) {
    const L = 6.6, W = 1.62, wr = 0.42;
    const g = newVehicle(L, W, wr);
    const P = Parts(), paint = M.paint(color), glass = M.glass(), trim = M.trim();
    const top = [[3.3, .32], [3.33, 2.12], [3.2, 2.36], [-3.2, 2.36], [-3.3, 2.15], [-3.3, .32]];
    P.add(extrude(bodyShape(top, 0.32, [2.05, -1.95], wr), W, 0.12, 4), paint);
    // window band with pillars
    for (const sz of [1, -1]) {
      P.add(new THREE.PlaneGeometry(5.6, 0.82), glass, -0.25, 1.68, sz * (W / 2 + 0.004), 0, sz > 0 ? 0 : Math.PI, 0);
      for (let x = -2.9; x <= 2.5; x += 0.8) P.box(0.08, 0.84, 0.02, paint, x, 1.68, sz * (W / 2 + 0.012));
    }
    // door on the kerb (left) side
    P.add(new THREE.PlaneGeometry(0.75, 1.6), glass, 2.55, 1.15, -(W / 2 + 0.006), 0, Math.PI, 0);
    P.box(0.04, 1.6, 0.02, trim, 2.55, 1.15, -(W / 2 + 0.014));
    P.add(new THREE.PlaneGeometry(1.0, W - 0.2), glass, 3.335, 1.55, 0, 0, Math.PI / 2, 0, 1, 1, 1);
    P.add(new THREE.PlaneGeometry(0.7, W - 0.3), glass, -3.335, 1.75, 0, 0, -Math.PI / 2, 0);
    const dest = signTex('KOTA MIRHAN', '#111', '#fbbf24', 512, 64, 42);
    P.add(new THREE.PlaneGeometry(W - 0.4, 0.2), new THREE.MeshStandardMaterial({ map: dest, emissive: '#ffffff', emissiveMap: dest, emissiveIntensity: 0.8 }), 3.34, 2.2, 0, 0, Math.PI / 2, 0);
    P.mirrorZ(new THREE.BoxGeometry(6.4, 0.16, 0.02), M.matte(o.stripe || '#facc15'), 0, 0.9, W / 2 + 0.004);
    P.mirrorZ(new THREE.BoxGeometry(0.1, 0.14, 0.32), M.head(), 3.3, 0.62, W / 2 - 0.28);
    P.mirrorZ(new THREE.BoxGeometry(0.1, 0.3, 0.16), M.tail(), -3.3, 0.8, W / 2 - 0.16);
    P.box(0.16, 0.2, W - 0.04, trim, 3.32, 0.42, 0); P.box(0.16, 0.2, W - 0.04, trim, -3.32, 0.42, 0);
    P.box(1.4, 0.3, 1.1, M.matte('#e5e7eb'), -1.2, 2.5, 0);
    P.mirrorZ(new THREE.BoxGeometry(0.06, 0.4, 0.06), trim, 3.4, 1.7, W / 2 + 0.05);
    P.add(new THREE.PlaneGeometry(0.4, 0.1), M.plate(), 3.42, 0.44, 0, 0, Math.PI / 2, 0);
    P.build(g.userData.bodyGroup);
    for (const x of [2.05, -1.95]) for (const sz of [1, -1]) addWheel(g, x, sz * (W / 2 - 0.17), wr, 0.3, x > 0);
    return g;
  }

  /* ───────── box truck ───────── */
  function truck(color, o = {}) {
    const L = 5.4, W = 1.6, wr = 0.4;
    const g = newVehicle(L, W, wr);
    const P = Parts(), paint = M.paint(color), glass = M.glass(), trim = M.trim();
    const cab = [[2.7, .45], [2.72, 1.3], [2.55, 2.0], [1.4, 2.05], [1.4, .45]];
    P.add(extrude(shapeOf(cab), W, 0.08), paint);
    P.add(new THREE.PlaneGeometry(0.72, W - 0.24), glass, 2.64, 1.66, 0, 0, Math.PI / 2, 0.24);
    P.mirrorZ(new THREE.PlaneGeometry(0.8, 0.55), glass, 2.0, 1.65, W / 2 + 0.004);
    P.box(0.08, 0.3, W * 0.6, trim, 2.73, 0.9, 0);
    P.mirrorZ(new THREE.BoxGeometry(0.1, 0.14, 0.3), M.head(), 2.72, 0.75, W / 2 - 0.25);
    P.box(0.16, 0.2, W, trim, 2.74, 0.5, 0);
    P.add(new THREE.PlaneGeometry(0.4, 0.1), M.plate(), 2.83, 0.5, 0, 0, Math.PI / 2, 0);
    P.box(4.2, 0.22, 1.1, trim, -0.6, 0.55, 0);
    const box = signTex('MIRHAN LOGISTIK', '#f8fafc', '#1d4ed8', 1024, 256, 120);
    const bm = new THREE.MeshStandardMaterial({ color: '#ffffff', map: box, roughness: 0.6 });
    const plain = M.matte('#f1f5f9');
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(3.9, 2.0, W + 0.04), [plain, plain, plain, plain, bm, bm]);
    cargo.position.set(-0.6, 1.7, 0); cargo.castShadow = true; cargo.receiveShadow = true;
    g.userData.bodyGroup.add(cargo);
    P.mirrorZ(new THREE.BoxGeometry(0.1, 0.24, 0.14), M.tail(), -2.6, 0.82, W / 2 - 0.14);
    P.mirrorZ(new THREE.BoxGeometry(0.06, 0.4, 0.06), trim, 2.6, 1.6, W / 2 + 0.06);
    P.build(g.userData.bodyGroup);
    for (const x of [1.9, -1.0, -1.85]) for (const sz of [1, -1]) addWheel(g, x, sz * (W / 2 - 0.16), wr, 0.3, x > 0);
    return g;
  }

  /* ───────── motorbike / scooter (with rider) ───────── */
  function rider(P, o) {
    const jacket = M.matte(o.jacket || '#1f2937'), pants = M.matte('#1e293b'), helmet = M.paint(o.helmet || '#f8fafc');
    const lean = o.lean || 0.45;
    P.add(new THREE.BoxGeometry(0.34, 0.56, 0.42), jacket, o.x - 0.02, o.y + 0.32, 0, 0, 0, -lean);
    P.add(new THREE.SphereGeometry(0.17, 16, 12), helmet, o.x + 0.2 * Math.sin(lean) + 0.06, o.y + 0.72, 0);
    P.add(new THREE.BoxGeometry(0.05, 0.12, 0.26), M.glass(), o.x + 0.2 * Math.sin(lean) + 0.2, o.y + 0.72, 0);
    for (const sz of [1, -1]) {
      P.add(new THREE.BoxGeometry(0.5, 0.1, 0.1), jacket, o.x + 0.22, o.y + 0.42, sz * 0.2, 0, -sz * 0.15, -0.5);
      P.add(new THREE.BoxGeometry(0.42, 0.14, 0.14), pants, o.x + 0.12, o.y - 0.02, sz * 0.16, 0, 0, -0.15);
      P.add(new THREE.BoxGeometry(0.14, 0.42, 0.13), pants, o.x + 0.3, o.y - 0.24, sz * 0.18, 0, 0, 0.25);
    }
  }
  function motorbike(color, o = {}) {
    const L = 1.5, W = 0.5, wr = 0.3;
    const g = newVehicle(L, 0.7, wr);
    const P = Parts(), paint = M.paint(color), trim = M.trim(), chrome = M.chrome();
    P.add(new THREE.SphereGeometry(0.22, 16, 12), paint, 0.12, 0.86, 0, 0, 0, -0.15, 1.25, 0.65, 0.85);
    P.box(0.46, 0.08, 0.24, M.seat(), -0.25, 0.84, 0, 0, 0, 0.05);
    P.box(0.5, 0.14, 0.18, paint, -0.52, 0.8, 0, 0, 0, 0.25);
    P.box(0.42, 0.34, 0.26, trim, 0, 0.5, 0);
    P.add(new THREE.CylinderGeometry(0.045, 0.045, 0.6, 8), chrome, -0.3, 0.45, 0.17, 0, 0, Math.PI / 2 - 0.15);
    P.add(new THREE.BoxGeometry(0.62, 0.05, 0.05), trim, 0.02, 0.62, 0, 0, 0, -0.5);
    P.mirrorZ(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 8), chrome, 0.5, 0.62, 0.07, 0, 0, 0.42);
    P.add(new THREE.CylinderGeometry(0.02, 0.02, 0.56, 8), trim, 0.38, 1.0, 0, Math.PI / 2, 0, 0);
    P.add(new THREE.CylinderGeometry(0.08, 0.07, 0.08, 14), M.head(), 0.52, 0.92, 0, 0, 0, Math.PI / 2);
    P.box(0.06, 0.06, 0.12, M.tail(), -0.78, 0.82, 0);
    P.add(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 20, 1, false, 0, Math.PI), paint, 0.62, 0.3, 0, Math.PI / 2, 0, 0, 1.05, 1, 1.05);
    rider(P, { x: -0.18, y: 0.92, jacket: o.jacket, helmet: o.helmet, lean: 0.55 });
    P.build(g.userData.bodyGroup);
    addWheel(g, 0.62, 0, wr, 0.12, true, { sport: true });
    addWheel(g, -0.6, 0, wr, 0.14, false, { sport: true });
    g.userData.bike = true;
    return g;
  }
  function scooter(color, o = {}) {
    const L = 1.4, wr = 0.23;
    const g = newVehicle(L, 0.6, wr);
    const P = Parts(), paint = M.paint(color), trim = M.trim();
    P.box(0.18, 0.62, 0.4, paint, 0.42, 0.62, 0, 0, 0, -0.3);
    P.box(0.62, 0.08, 0.32, trim, 0.02, 0.32, 0);
    P.add(new THREE.CapsuleGeometry(0.16, 0.42, 6, 12), paint, -0.38, 0.55, 0, 0, 0, Math.PI / 2);
    P.box(0.52, 0.09, 0.26, M.seat(), -0.32, 0.76, 0);
    P.add(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 8), trim, 0.5, 0.65, 0, 0, 0, 0.3);
    P.add(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 8), trim, 0.42, 0.98, 0, Math.PI / 2, 0, 0);
    P.box(0.1, 0.12, 0.22, M.head(), 0.56, 0.82, 0);
    P.box(0.06, 0.06, 0.16, M.tail(), -0.66, 0.6, 0);
    rider(P, { x: -0.26, y: 0.84, jacket: o.jacket || '#475569', helmet: o.helmet || '#facc15', lean: 0.12 });
    P.build(g.userData.bodyGroup);
    addWheel(g, 0.52, 0, wr, 0.12, true);
    addWheel(g, -0.5, 0, wr, 0.13, false);
    g.userData.bike = true;
    return g;
  }

  /* ───────── formula ───────── */
  function formula(color) {
    const L = 3.1, W = 1.6, wr = 0.32;
    const g = newVehicle(L, W, wr);
    const P = Parts(), paint = M.paint(color), trim = M.trim();
    const prof = [[1.6, .22], [1.6, .3], [.6, .5], [.1, .62], [-.5, .66], [-1.1, .58], [-1.4, .4], [-1.4, .22]];
    P.add(extrude(shapeOf(prof), 0.62, 0.08), paint);
    P.mirrorZ(new THREE.BoxGeometry(1.1, 0.34, 0.34), paint, -0.45, 0.38, 0.42);
    P.box(0.34, 0.04, 1.5, trim, 1.6, 0.16, 0);
    P.mirrorZ(new THREE.BoxGeometry(0.4, 0.2, 0.03), paint, 1.6, 0.24, 0.74);
    P.box(0.36, 0.05, 1.2, trim, -1.5, 0.92, 0);
    P.mirrorZ(new THREE.BoxGeometry(0.4, 0.42, 0.03), paint, -1.5, 0.76, 0.6);
    P.box(0.06, 0.5, 0.06, trim, -1.36, 0.64, 0);
    P.add(new THREE.SphereGeometry(0.17, 16, 12), M.paint('#facc15'), -0.15, 0.82, 0);
    P.box(0.42, 0.16, 0.44, trim, -0.55, 0.78, 0);
    P.mirrorZ(new THREE.BoxGeometry(0.1, 0.08, 0.06), M.tail(), -1.45, 0.42, 0.16);
    P.build(g.userData.bodyGroup);
    for (const x of [1.1, -1.05]) for (const sz of [1, -1]) addWheel(g, x, sz * (x > 0 ? 0.7 : 0.72), x > 0 ? 0.3 : 0.34, x > 0 ? 0.28 : 0.36, x > 0, { darkRim: true });
    g.userData.wr = 0.32;
    return g;
  }

  /* ───────── catalogue ───────── */
  const CATALOG = [
    { id: 'sedan',   name: 'Sedan',          type: 'sedan',   colors: ['#b91c1c', '#1d4ed8', '#f8fafc', '#111827', '#9ca3af', '#065f46'], desc: 'Seimbang, nyaman untuk keliling kota.', st: { max: 560, acc: 430, turn: 2.5, r: 19 } },
    { id: 'sport',   name: 'Sport GT',       type: 'sport',   colors: ['#dc2626', '#facc15', '#16a34a', '#111827', '#f97316', '#e5e7eb'], desc: 'Cepat dan responsif. Cocok buat sirkuit.', st: { max: 740, acc: 600, turn: 2.6, r: 19 } },
    { id: 'hatch',   name: 'Hatchback',      type: 'hatch',   colors: ['#0ea5e9', '#f43f5e', '#84cc16', '#f8fafc', '#a855f7'], desc: 'Kecil, lincah, gampang belok.', st: { max: 520, acc: 470, turn: 2.9, r: 17 } },
    { id: 'suv',     name: 'SUV',            type: 'suv',     colors: ['#111827', '#f8fafc', '#78716c', '#1e3a8a', '#7f1d1d'], desc: 'Tinggi dan kokoh.', st: { max: 540, acc: 400, turn: 2.2, r: 21 } },
    { id: 'jeep',    name: 'Jeep Offroad',   type: 'jeep',    colors: ['#4d7c0f', '#ca8a04', '#111827', '#f97316', '#e7e5e4'], desc: 'Tidak melambat di rumput & air.', st: { max: 500, acc: 420, turn: 2.4, r: 20, offroad: true } },
    { id: 'pickup',  name: 'Pick-up',        type: 'pickup',  colors: ['#f8fafc', '#b91c1c', '#1d4ed8', '#525252'], desc: 'Bak terbuka, tenaga besar.', st: { max: 510, acc: 370, turn: 2.1, r: 22 } },
    { id: 'van',     name: 'Angkot',         type: 'van',     colors: ['#0d9488', '#2563eb', '#ea580c', '#be123c', '#ca8a04'], desc: 'Angkutan kota khas Indonesia.', st: { max: 450, acc: 340, turn: 2.3, r: 21 } },
    { id: 'taxi',    name: 'Taksi',          type: 'sedan',   colors: ['#1d4ed8', '#f8fafc', '#facc15'], extra: 'taxi', desc: 'Lengkap dengan lampu TAXI di atap.', st: { max: 560, acc: 430, turn: 2.5, r: 19 } },
    { id: 'police',  name: 'Mobil Polisi',   type: 'sedan',   colors: ['#f8fafc'], extra: 'police', desc: 'Sirene merah-biru menyala.', st: { max: 660, acc: 520, turn: 2.6, r: 19 } },
    { id: 'formula', name: 'Formula',        type: 'formula', colors: ['#dc2626', '#0ea5e9', '#f97316', '#16a34a', '#111827'], desc: 'Mobil balap roda terbuka. Paling kencang!', st: { max: 860, acc: 720, turn: 3.0, r: 20 } },
    { id: 'moto',    name: 'Motor Sport',    type: 'motorbike', colors: ['#dc2626', '#16a34a', '#111827', '#2563eb', '#f97316'], desc: 'Akselerasi tinggi, miring saat menikung.', st: { max: 700, acc: 650, turn: 3.1, r: 12, lean: 0.4 } },
    { id: 'scooter', name: 'Skuter Matic',   type: 'scooter', colors: ['#f43f5e', '#f8fafc', '#0ea5e9', '#facc15', '#111827'], desc: 'Motor harian, lincah di jalan kota.', st: { max: 430, acc: 480, turn: 3.3, r: 11, lean: 0.3 } },
    { id: 'bus',     name: 'Bus Kota',       type: 'bus',     colors: ['#1d4ed8', '#ea580c', '#b91c1c', '#0d9488'], desc: 'Besar dan berat. Belok pelan-pelan!', st: { max: 400, acc: 230, turn: 1.5, r: 26, len: 132 } },
    { id: 'truck',   name: 'Truk Box',       type: 'truck',   colors: ['#dc2626', '#1d4ed8', '#f8fafc', '#16a34a'], desc: 'Truk logistik bermuatan.', st: { max: 420, acc: 250, turn: 1.6, r: 26, len: 108 } }
  ];

  function build(type, color, o = {}) {
    let g;
    if (type === 'bus') g = bus(color, o);
    else if (type === 'truck') g = truck(color, o);
    else if (type === 'motorbike') g = motorbike(color, o);
    else if (type === 'scooter') g = scooter(color, o);
    else if (type === 'formula') g = formula(color, o);
    else g = profileCar(SPEC[type] ? type : 'sedan', color, o);
    return g;
  }
  function buildEntry(entry, color, o = {}) {
    const g = build(entry.type, color || entry.colors[0], Object.assign({ extra: entry.extra }, o));
    g.userData.entry = entry;
    return g;
  }
  // a private brake-light material so the player's lights can brighten when braking
  function buildPlayer(entry, color) {
    const tail = M.tail().clone();
    const g = buildEntry(entry, color, { tailMat: tail });
    g.traverse(m => { if (m.isMesh && m.material === M.tail()) m.material = tail; });
    g.userData.brake = tail;
    return g;
  }
  return { CATALOG, build, buildEntry, buildPlayer, M };
};
