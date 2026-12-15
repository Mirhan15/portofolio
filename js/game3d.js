/* ============================================================
   KOTA MIRHAN 3D — driving portfolio (Three.js)
   Drive the car, stop at a building's door, press E to enter.
   Guestbook messages play on the city's videotron screens.
   ============================================================ */
(async () => {
'use strict';
let THREE;
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.160.0/';
try {
  try { THREE = await import('three'); }                       // via the page's import map
  catch (e) { THREE = await import(CDN + 'build/three.module.js'); }
} catch (e) {
  console.warn('3D engine failed to load, using 2D city', e);
  window.__cityFallback && window.__cityFallback();
  return;
}
// optional add-ons (sky, post-processing, geometry merging); the city still works without them
const ADD = {};
await Promise.all([
  ['Sky', 'objects/Sky.js'], ['BGU', 'utils/BufferGeometryUtils.js'], ['EC', 'postprocessing/EffectComposer.js'],
  ['RP', 'postprocessing/RenderPass.js'], ['UB', 'postprocessing/UnrealBloomPass.js'], ['OP', 'postprocessing/OutputPass.js'],
  ['RE', 'environments/RoomEnvironment.js']
].map(([k, f]) => import('three/addons/' + f).then(m => { ADD[k] = m; }).catch(() => {})));

const $ = (id) => document.getElementById(id);
if (window.__cityFallbackDone) return;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = window.matchMedia('(pointer: coarse)').matches;
const GFX_KEY = 'mirhan-gfx';
const NOOP = () => {};
const audio = window.CityAudio ? window.CityAudio() : { unlock: NOOP, engine: NOOP, ambience: NOOP, step: NOOP, thud: NOOP, horn: NOOP, blip: NOOP, setMuted: NOOP, muted: true };
let quality = localStorage.getItem(GFX_KEY) || 'medium';
if (!['high', 'medium', 'low'].includes(quality)) quality = 'medium';

/* ───────── WORLD LAYOUT (in "map pixels"; S converts to 3D units) ───────── */
const S = 0.05;
const W = 2900, H = 2000, RW = 120, SW = 14;
// the beach lies south of the city, outside the hedge; the sea starts at SHORE
const SHORE = H + 300;
const BEACH_GAPS = [[640, 860], [2160, 2340]];               // openings in the south hedge
const PIER = { x: 1420, y: SHORE - 60, w: 64, h: 440 };       // wooden pier out over the sea
const ROAD_Y = [400, 1000, 1600];
const ROAD_X = [400, 1100, 1800, 2500];
const COLS = [[460, 1040], [1160, 1740], [1860, 2440]];
const ROWS = [[0, 340], [460, 940], [1060, 1540]];

const BUILDINGS = [
  { id: 'services',     name: 'Toko Jasa',          sub: 'Services',                 label: '// what i do',       icon: '🛍️', col: 0, row: 0, roof: '#f59e0b', wall: '#fff7e6', style: 'shop',    ht: 6 },
  { id: 'github',       name: 'Menara GitHub',      sub: 'GitHub Activity',          label: '// coding activity', icon: '🐙', col: 1, row: 0, roof: '#334155', wall: '#1e293b', style: 'tower',   ht: 26 },
  { id: 'contact',      name: 'Kantor Pos',         sub: 'Contact',                  label: '// get in touch',    icon: '📮', col: 2, row: 0, roof: '#dc2626', wall: '#fff1f2', style: 'post',    ht: 6 },
  { id: 'about',        name: 'Rumah Mirhan',       sub: 'About Me',                 label: '// about me',        icon: '🏠', col: 0, row: 1, roof: '#ea580c', wall: '#fffbeb', style: 'house',   ht: 6 },
  { id: 'portfolio',    name: 'Perpustakaan',       sub: 'Portfolio & Projects',     label: '// projects',        icon: '📚', col: 1, row: 1, roof: '#a16207', wall: '#fef3c7', style: 'library', ht: 9 },
  { id: 'certificates', name: 'Gedung Sertifikat',  sub: 'Sertifikat & Penghargaan', label: '// certificates',    icon: '🏆', col: 2, row: 1, roof: '#7c3aed', wall: '#f5f3ff', style: 'hall',    ht: 9 },
  { id: 'skills',       name: 'Bengkel Skill',      sub: 'Skills & Technologies',    label: '// tech stack',      icon: '🔧', col: 0, row: 2, roof: '#0891b2', wall: '#ecfeff', style: 'garage',  ht: 6 },
  { id: 'experience',   name: 'Kantor Karier',      sub: 'Work Experience',          label: '// career path',     icon: '🏢', col: 1, row: 2, roof: '#2563eb', wall: '#dbeafe', style: 'office',  ht: 21 },
  { id: 'guestbook',    name: 'Kafe Kesan & Pesan', sub: 'Guestbook',                label: '// guestbook',       icon: '☕', col: 2, row: 2, roof: '#be185d', wall: '#fdf2f8', style: 'cafe',    ht: 6 }
];
BUILDINGS.forEach(b => {
  const [x0, x1] = COLS[b.col], [, y1] = ROWS[b.row];
  b.w = 380; b.h = b.row === 0 ? 210 : 290;
  const cx = (x0 + x1) / 2, bottom = y1 - 84;
  b.x = cx - b.w / 2; b.y = bottom - b.h; b.cx = cx; b.bottom = bottom;
  b.drive = { x: cx - 55, y: bottom, w: 110, h: y1 - bottom };
  b.zone = { x: cx - 100, y: bottom, w: 200, h: y1 - bottom + 60 };
});

const solids = BUILDINGS.map(b => ({ x: b.x, y: b.y, w: b.w, h: b.h }));
const billboard = { x: 60, y: 640, w: 220, h: 26 };
solids.push(billboard);

const parking = { x: 1890, y: 1700, w: 520, h: 260 };
const parked = [];
const PARK_COLORS = ['#22c55e', '#eab308', '#a855f7', '#0ea5e9', '#f97316', '#64748b'];
[0, 1, 3, 4, 6].forEach((slot, i) => { const r = { x: parking.x + 32 + slot * 70, y: parking.y + 18, w: 34, h: 62, c: PARK_COLORS[i % 6], a: Math.PI / 2 }; parked.push(r); solids.push(r); });
[1, 2, 5].forEach((slot, i) => { const r = { x: parking.x + 32 + slot * 70, y: parking.y + parking.h - 80, w: 34, h: 62, c: PARK_COLORS[(i + 3) % 6], a: -Math.PI / 2 }; parked.push(r); solids.push(r); });

const lake = { x: 1450, y: 1830, rx: 230, ry: 115 };
const fountain = { x: 750, y: 1830, r: 46 };
const tron = { x: 2725, y: 700, face: { x: 1100, y: 1000 } };   // main videotron, faces down the long avenue
const circles = [fountain];
const gate = { id: 'race', name: 'Sirkuit Balap', sub: 'Mirhan Grand Prix', icon: '🏁', roof: '#111827', x: 2700, y: 1300,
  zone: { x: 2562, y: 1248, w: 128, h: 104 } };
circles.push({ x: 2700, y: 1210, r: 16 }, { x: 2700, y: 1390, r: 16 });

const inRect = (px, py, r, pad) => px > r.x - pad && px < r.x + r.w + pad && py > r.y - pad && py < r.y + r.h + pad;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapAng = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

/* ───────── TREES ───────── */
let seed = 1337;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const trees = [];
function treeOk(x, y) {
  for (const ry of ROAD_Y) if (Math.abs(y - ry) < RW / 2 + SW + 26) return false;
  for (const rx of ROAD_X) if (Math.abs(x - rx) < RW / 2 + SW + 26) return false;
  for (const b of BUILDINGS) if (inRect(x, y, b, 40) || inRect(x, y, b.zone, 50)) return false;
  if (inRect(x, y, { x: 40, y: 560, w: 260, h: 140 }, 10) || inRect(x, y, parking, 30)) return false;
  const lx = (x - lake.x) / (lake.rx + 40), ly = (y - lake.y) / (lake.ry + 40);
  if (lx * lx + ly * ly < 1) return false;
  if (Math.hypot(x - fountain.x, y - fountain.y) < 150) return false;
  if (Math.hypot(x - tron.x, y - tron.y) < 230) return false;
  if (inRect(x, y, { x: 2540, y: 1150, w: 360, h: 300 }, 0)) return false;
  if (x > 460 && x < 1040 && y > 1660 && (Math.abs(x - fountain.x) < 34 || Math.abs(y - fountain.y) < 34)) return false;
  for (const t of trees) if (Math.hypot(t.x - x, t.y - y) < 58) return false;
  return x > 24 && x < W - 24 && y > 24 && y < H - 24;
}
for (let i = 0; i < 3000 && trees.length < 210; i++) {
  const x = rnd() * W, y = rnd() * H;
  if (treeOk(x, y)) { trees.push({ x, y, r: 16 + rnd() * 8, hue: 0.28 + rnd() * 0.1, light: 0.32 + rnd() * 0.1 }); circles.push({ x, y, r: 12 }); }
}
const flowers = [];
for (let i = 0; i < 500; i++) {
  const x = rnd() * W, y = rnd() * H; let ok = true;
  for (const ry of ROAD_Y) if (Math.abs(y - ry) < RW / 2 + SW + 6) ok = false;
  for (const rx of ROAD_X) if (Math.abs(x - rx) < RW / 2 + SW + 6) ok = false;
  for (const b of BUILDINGS) if (inRect(x, y, b, 12) || inRect(x, y, b.drive, 8)) ok = false;
  if (inRect(x, y, parking, 10)) ok = false;
  if (ok) flowers.push({ x, y, c: ['#fde047', '#f472b6', '#ffffff', '#fb923c'][i % 4] });
}

/* ───────── TRAFFIC + PLAYER STATE ───────── */
// Left-hand traffic, as in Indonesia. Each NPC drives along one axis: 'h' roads (ROAD_Y) or 'v' roads (ROAD_X).
const LANE = 30, STOP = RW / 2 + SW + 4;
const TRAFFIC_MIX = [['sedan', 4], ['hatch', 3], ['suv', 2], ['taxi', 2], ['van', 2], ['moto', 3], ['scooter', 3], ['bus', 1.2], ['truck', 1.2], ['pickup', 1.5], ['police', 0.6], ['sport', 0.8], ['jeep', 0.6]];
const car = { x: 700, y: 970, a: 0, v: 0, r: 15, half: 26, offs: [0], steer: 0, st: null, brake: false };
// the player on foot (get out of the vehicle with F)
const walker = { x: 0, y: 0, a: 0, v: 0, r: 7, half: 7, offs: [0], phase: 0, steer: 0, z: 0, vz: 0, run: 0 };
let onFoot = false, nearCar = false, nearVeh = null;
const me = () => (onFoot ? walker : car);
const npcs = [];
const abandoned = [];       // vehicles the player left behind; they stay parked and can be taken back
{
  const tot = TRAFFIC_MIX.reduce((a, m) => a + m[1], 0);
  const pick = () => { let r = rnd() * tot; for (const [id, w] of TRAFFIC_MIX) { r -= w; if (r <= 0) return id; } return 'sedan'; };
  const per = quality === 'low' ? [2, 1] : [3, 2];   // vehicles per lane on the long (h) / short (v) roads
  const lanes = [];
  ROAD_Y.forEach(ry => [1, -1].forEach(dir => lanes.push({ axis: 'h', road: ry, dir, len: W, n: per[0] })));
  ROAD_X.forEach(rx => [1, -1].forEach(dir => lanes.push({ axis: 'v', road: rx, dir, len: H, n: per[1] })));
  lanes.forEach(ln => {
    for (let i = 0; i < ln.n; i++) {
      const id = pick(), bike = id === 'moto' || id === 'scooter';
      const kerb = ln.axis === 'h' ? -ln.dir : ln.dir;          // which side of the centre line is the driver's left
      let sPos = (i + 0.3 + rnd() * 0.4) / ln.n * ln.len;
      const lat = ln.road + kerb * (LANE + (bike ? 12 : 0));
      if (ln.axis === 'h' && Math.abs(lat - car.y) < 40 && Math.abs(sPos - car.x) < 260) sPos += 420;
      npcs.push({ id, bike, axis: ln.axis, dir: ln.dir, len: ln.len, lat, road: ln.road, kerb, s: sPos, v: 0, hold: 0, npc: true,
        cruise: bike ? 175 + rnd() * 30 : id === 'bus' || id === 'truck' ? 120 : 145 + rnd() * 45,
        x: 0, y: 0, a: 0, half: 26, r: 15, offs: [0], hx: 1, hy: 0 });
    }
  });
}

/* ───────── RENDERER ───────── */
const canvas = $('world');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  window.__cityFallback && window.__cityFallback();
  return;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.82;
const MAX_ANISO = renderer.capabilities.getMaxAnisotropy();

const scene = new THREE.Scene();
const SKY = new THREE.Color('#bfdcec');                   // horizon haze colour
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 150, 340);
const camera = new THREE.PerspectiveCamera(55, 1, 0.5, 700);
const SUN_DIR = new THREE.Vector3(30, 60, 18).normalize();

/* physically based sky + image-based lighting from that sky */
function makeSky(size) {
  if (!ADD.Sky) return null;
  const sky = new ADD.Sky.Sky();
  sky.scale.setScalar(size);
  const u = sky.material.uniforms;
  u.turbidity.value = 5; u.rayleigh.value = 1.4; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.82;
  u.sunPosition.value.copy(SUN_DIR);
  return sky;
}
const sky = makeSky(560);
if (sky) scene.add(sky);
const pmrem = new THREE.PMREMGenerator(renderer);
let envTex = null, roomEnv = null;
try {
  const es = new THREE.Scene(); const s2 = makeSky(100);
  if (s2) {
    es.add(s2);
    const gnd = new THREE.Mesh(new THREE.CircleGeometry(60, 32), new THREE.MeshBasicMaterial({ color: '#4a6b3a' }));
    gnd.rotation.x = -Math.PI / 2; gnd.position.y = -2; es.add(gnd);
    envTex = pmrem.fromScene(es, 0, 0.1, 200).texture;
    scene.environment = envTex;
  }
  if (ADD.RE) roomEnv = pmrem.fromScene(new ADD.RE.RoomEnvironment(), 0.04).texture;
} catch (e) { console.warn('env map', e); }

const hemi = new THREE.HemisphereLight('#dff2ff', '#5b7a3c', envTex ? 0.3 : 1.1);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1d6', envTex ? 2.6 : 2.2);
sun.castShadow = quality !== 'low';
const SHADOW_RES = quality === 'high' ? 2048 : 1024;
sun.shadow.mapSize.set(SHADOW_RES, SHADOW_RES);
Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 200 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
renderer.shadowMap.enabled = quality !== 'low';

/* post-processing: MSAA + soft bloom on lights and screens */
let composer = null, renderPass = null, useComposer = false;
if (ADD.EC && ADD.RP && ADD.UB && ADD.OP) {
  try {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    composer = new ADD.EC.EffectComposer(renderer, rt);
    renderPass = new ADD.RP.RenderPass(scene, camera);
    composer.addPass(renderPass);
    composer.addPass(new ADD.UB.UnrealBloomPass(new THREE.Vector2(512, 512), 0.28, 0.55, 0.92));
    composer.addPass(new ADD.OP.OutputPass());
  } catch (e) { composer = null; console.warn('composer', e); }
}
useComposer = !!composer && quality === 'high';
function present(sc, cam) {
  if (useComposer && composer) { renderPass.scene = sc; renderPass.camera = cam; composer.render(); }
  else renderer.render(sc, cam);
}

/* ───────── HELPERS ───────── */
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MAX_ANISO;
  return t;
}
function rrect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...o });
const X = (px) => px * S;
const shadowAll = (o) => { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };

/* ───────── GROUND (one painted texture) ───────── */
const GK = coarse ? 0.75 : 1;
const groundTex = canvasTex(Math.round(W * GK), Math.round(H * GK), (g) => {
  g.scale(GK, GK);
  g.fillStyle = '#5f8f3f'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) {        // large soft patches of lighter / darker grass
    const x = rnd() * W, y = rnd() * H, r = 40 + rnd() * 160;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const c = rnd() > 0.5 ? '120,160,70' : '50,90,40';
    gr.addColorStop(0, `rgba(${c},0.35)`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 16000; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(200,230,140,0.08)' : 'rgba(20,50,10,0.1)'; g.fillRect(rnd() * W, rnd() * H, 2, 3); }
  g.fillStyle = '#d3c6a8';
  g.fillRect(460, fountain.y - 18, 580, 36); g.fillRect(fountain.x - 18, 1660, 36, 340);
  g.beginPath(); g.arc(fountain.x, fountain.y, 95, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(lake.x, lake.y, lake.rx + 16, lake.ry + 16, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#2d5e7e'; g.beginPath(); g.ellipse(lake.x, lake.y, lake.rx, lake.ry, 0, 0, Math.PI * 2); g.fill();
  // plaza under the videotron
  g.fillStyle = '#c4bfb5'; g.beginPath(); g.arc(tron.x, tron.y, 160, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#9c968b'; g.lineWidth = 3;
  for (let r = 40; r < 160; r += 40) { g.beginPath(); g.arc(tron.x, tron.y, r, 0, Math.PI * 2); g.stroke(); }
  g.fillStyle = '#c4bfb5'; g.fillRect(2560, tron.y - 30, tron.x - 2560, 60);
  // road stub into the race circuit gate + checkered line
  g.fillStyle = '#c4bfb5'; g.fillRect(2560, 1232, 340, 136);
  g.fillStyle = '#3a3e45'; g.fillRect(2560, 1246, 340, 108);
  for (let i = 0; i < 9; i++) for (let k = 0; k < 2; k++) { g.fillStyle = (i + k) % 2 ? '#fff' : '#111'; g.fillRect(2770 + k * 12, 1246 + i * 12, 12, 12); }
  // sidewalks + asphalt
  g.fillStyle = '#c4bfb5';
  for (const y of ROAD_Y) g.fillRect(0, y - RW / 2 - SW, W, RW + SW * 2);
  for (const x of ROAD_X) g.fillRect(x - RW / 2 - SW, 0, RW + SW * 2, H);
  g.fillStyle = '#3a3e45';
  for (const y of ROAD_Y) g.fillRect(0, y - RW / 2, W, RW);
  for (const x of ROAD_X) g.fillRect(x - RW / 2, 0, RW, H);
  // asphalt wear + patches
  for (let i = 0; i < 9000; i++) {
    const onH = rnd() > 0.43, k = onH ? ROAD_Y[(rnd() * 3) | 0] : ROAD_X[(rnd() * 4) | 0];
    const along = rnd() * (onH ? W : H), across = k + (rnd() - 0.5) * RW;
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
    if (onH) g.fillRect(along, across, 3, 2); else g.fillRect(across, along, 2, 3);
  }
  g.fillStyle = 'rgba(0,0,0,0.13)';     // darker tyre tracks in the middle of each lane
  for (const y of ROAD_Y) for (const o of [-38, -22, 22, 38]) g.fillRect(0, y + o - 3, W, 6);
  for (const x of ROAD_X) for (const o of [-38, -22, 22, 38]) g.fillRect(x + o - 3, 0, 6, H);
  // kerb stones between sidewalk and road
  g.fillStyle = '#9a958c';
  for (const y of ROAD_Y) { g.fillRect(0, y - RW / 2 - 3, W, 3); g.fillRect(0, y + RW / 2, W, 3); }
  for (const x of ROAD_X) { g.fillRect(x - RW / 2 - 3, 0, 3, H); g.fillRect(x + RW / 2, 0, 3, H); }
  // sidewalk paving joints
  g.strokeStyle = 'rgba(0,0,0,0.08)'; g.lineWidth = 1;
  g.beginPath();
  for (const y of ROAD_Y) for (let x = 0; x < W; x += 14) { g.moveTo(x, y - RW / 2 - SW); g.lineTo(x, y - RW / 2); g.moveTo(x, y + RW / 2); g.lineTo(x, y + RW / 2 + SW); }
  for (const x of ROAD_X) for (let y = 0; y < H; y += 14) { g.moveTo(x - RW / 2 - SW, y); g.lineTo(x - RW / 2, y); g.moveTo(x + RW / 2, y); g.lineTo(x + RW / 2 + SW, y); }
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3; g.setLineDash([30, 26]);
  g.beginPath();
  for (const y of ROAD_Y) { g.moveTo(0, y); g.lineTo(W, y); }
  for (const x of ROAD_X) { g.moveTo(x, 0); g.lineTo(x, H); }
  g.stroke(); g.setLineDash([]);
  g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 2.5; g.beginPath();
  for (const y of ROAD_Y) { g.moveTo(0, y - RW / 2 + 6); g.lineTo(W, y - RW / 2 + 6); g.moveTo(0, y + RW / 2 - 6); g.lineTo(W, y + RW / 2 - 6); }
  for (const x of ROAD_X) { g.moveTo(x - RW / 2 + 6, 0); g.lineTo(x - RW / 2 + 6, H); g.moveTo(x + RW / 2 - 6, 0); g.lineTo(x + RW / 2 - 6, H); }
  g.stroke();
  for (const x of ROAD_X) for (const y of ROAD_Y) {
    g.fillStyle = '#3a3e45'; g.fillRect(x - RW / 2, y - RW / 2, RW, RW);
    // stop lines on the approach lanes (left-hand traffic)
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.fillRect(x - STOP - 1, y - RW / 2, 4, RW / 2); g.fillRect(x + STOP - 3, y, 4, RW / 2);
    g.fillRect(x, y - STOP - 1, RW / 2, 4); g.fillRect(x - RW / 2, y + STOP - 3, RW / 2, 4);
    g.fillStyle = 'rgba(255,255,255,0.88)';
    for (let i = 0; i < 6; i++) {
      const o = -RW / 2 + 10 + i * 18;
      g.fillRect(x + o, y - RW / 2 - SW - 2, 10, SW + 2); g.fillRect(x + o, y + RW / 2, 10, SW + 2);
      g.fillRect(x - RW / 2 - SW - 2, y + o, SW + 2, 10); g.fillRect(x + RW / 2, y + o, SW + 2, 10);
    }
  }
  g.fillStyle = '#4b5158'; rrect(g, parking.x, parking.y, parking.w, parking.h, 12); g.fill();
  g.fillRect(parking.x + parking.w / 2 - 50, 1660, 100, 40);
  g.strokeStyle = '#f8fafc'; g.lineWidth = 3; g.beginPath();
  for (let i = 0; i <= 7; i++) { const x = parking.x + 20 + i * 70; g.moveTo(x, parking.y + 10); g.lineTo(x, parking.y + 90); g.moveTo(x, parking.y + parking.h - 90); g.lineTo(x, parking.y + parking.h - 10); }
  g.stroke();
  g.fillStyle = '#f8fafc'; g.font = '700 46px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('P', parking.x + parking.w / 2, parking.y + parking.h / 2);
  for (const b of BUILDINGS) {
    g.fillStyle = '#cbd5e1'; g.fillRect(b.drive.x, b.drive.y, b.drive.w, b.drive.h + SW);
    g.fillStyle = '#94a3b8'; g.fillRect(b.drive.x, b.drive.y, 4, b.drive.h + SW); g.fillRect(b.drive.x + b.drive.w - 4, b.drive.y, 4, b.drive.h + SW);
  }
  for (const f of flowers) { g.fillStyle = f.c; g.beginPath(); g.arc(f.x, f.y, 3, 0, Math.PI * 2); g.fill(); }
});
const detailTex = canvasTex(256, 256, (g, w, h) => {
  const img = g.createImageData(w, h);
  for (let i = 0; i < w * h; i++) { const v = 108 + Math.random() * 40 + (Math.random() < 0.04 ? -30 : 0); img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
});
detailTex.colorSpace = THREE.NoColorSpace; detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping;
// multiplies a fine tiled grain over a material's main texture (sharp detail on a big painted map)
function addDetail(material, repeat, strength) {
  material.onBeforeCompile = (sh) => {
    sh.uniforms.detailMap = { value: detailTex };
    sh.fragmentShader = 'uniform sampler2D detailMap;\n' + sh.fragmentShader.replace('#include <map_fragment>',
      `#include <map_fragment>\n  diffuseColor.rgb *= mix(1.0, texture2D(detailMap, vMapUv * ${repeat.toFixed(1)}).r * 1.95, ${strength.toFixed(2)});`);
  };
  material.customProgramCacheKey = () => 'detail' + repeat + strength;
  return material;
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(X(W), X(H)), addDetail(new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.92 }), 110, 0.9));
ground.rotation.x = -Math.PI / 2; ground.position.set(X(W / 2), 0, X(H / 2)); ground.receiveShadow = true;
scene.add(ground);
const outer = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), mat('#55803a', { roughness: 1 }));
outer.rotation.x = -Math.PI / 2; outer.position.set(X(W / 2), -0.05, X(H / 2)); outer.receiveShadow = true;
scene.add(outer);

/* city edge: hedges, with road tunnels where the streets leave town */
const hedgeMat = mat('#355f2c', { roughness: 0.95 });
{
  const GAP = RW / 2 + SW + 14;
  const spans = (len, roads) => { const out = []; let a = -16; for (const r of roads) { out.push([a, r - GAP]); a = r + GAP; } out.push([a, len + 16]); return out; };
  const hedge = (x, y, w, h) => { const m = new THREE.Mesh(new THREE.BoxGeometry(X(w), 1.5, X(h)), hedgeMat); m.position.set(X(x), 0.75, X(y)); m.castShadow = m.receiveShadow = true; scene.add(m); };
  for (const [a, b] of spans(W, ROAD_X)) {
    hedge((a + b) / 2, -8, b - a, 16);
    let pieces = [[a, b]];
    for (const [ga, gb] of BEACH_GAPS) pieces = pieces.flatMap(([p, q]) => (gb <= p || ga >= q ? [[p, q]] : [[p, ga], [gb, q]].filter(([u, v]) => v - u > 1)));
    for (const [p, q] of pieces) { hedge((p + q) / 2, H + 8, q - p, 16); solids.push({ x: p, y: H, w: q - p, h: 16 }); }
  }
  for (const rx of ROAD_X) { solids.push({ x: rx - GAP, y: H + 2, w: GAP * 2, h: 14 }); circles.push({ x: rx - 75, y: H + 75, r: 70 }, { x: rx + 75, y: H + 75, r: 70 }, { x: rx, y: H + 95, r: 80 }); }
  for (const [a, b] of spans(H, ROAD_Y)) { hedge(-8, (a + b) / 2, 16, b - a); hedge(W + 8, (a + b) / 2, 16, b - a); }
  const concrete = mat('#a8a39a', { roughness: 0.85 }), dark = new THREE.MeshBasicMaterial({ color: '#07090c' });
  const hill = mat('#4b7a34', { roughness: 1 });
  const ends = [];
  ROAD_Y.forEach(y => { ends.push([0, y, -Math.PI / 2]); ends.push([W, y, Math.PI / 2]); });
  ROAD_X.forEach(x => { ends.push([x, 0, Math.PI]); ends.push([x, H, 0]); });
  const tw = X(RW + SW * 2 + 16);
  for (const [x, y, rot] of ends) {
    const g = new THREE.Group();
    [-1, 1].forEach(sd => { const wall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 5.4, 3), concrete); wall.position.set(sd * (tw / 2 + 0.6), 2.7, 1.2); g.add(wall); });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(tw + 2.4, 1.6, 3), concrete); beam.position.set(0, 6.2, 1.2); g.add(beam);
    const mouth = new THREE.Mesh(new THREE.PlaneGeometry(tw, 5.4), dark); mouth.position.set(0, 2.7, 2.4); mouth.rotation.y = Math.PI; g.add(mouth);
    const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), hill);
    if (y === H) { mound.scale.set(tw / 2 + 3, 5.5, 4.6); mound.position.set(0, 0, 4.4); }   // smaller dune on the beach side
    else { mound.scale.set(tw / 2 + 6, 8, 7); mound.position.set(0, 0, 6); }
    g.add(mound);
    g.position.set(X(x), 0, X(y)); g.rotation.y = rot;
    shadowAll(g); mouth.castShadow = false; scene.add(g);
  }
}

const water = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.75 }));
water.rotation.x = -Math.PI / 2; water.scale.set(X(lake.rx), X(lake.ry), 1); water.position.set(X(lake.x), 0.04, X(lake.y));
scene.add(water);

/* ───────── BUILDINGS ───────── */
function labelTexture(b) {
  return canvasTex(1024, 256, (g, w, h) => {
    g.fillStyle = 'rgba(15,23,42,0.35)'; rrect(g, 14, 22, w - 20, h - 30, 48); g.fill();
    g.fillStyle = '#0f172a'; rrect(g, 6, 8, w - 20, h - 30, 48); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 8; rrect(g, 20, 22, w - 48, h - 58, 38); g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 82px Fredoka, sans-serif'; g.fillText(b.icon + ' ' + b.name, w / 2 - 4, 104);
    g.font = '700 38px "Space Mono", monospace'; g.fillStyle = '#fde047'; g.fillText(b.sub.toUpperCase(), w / 2 - 4, 178);
  });
}
// facade colour map + a matching roughness/metalness map so the glass reflects the sky
function wallTexture(b, floors, cols, tall) {
  const cells = [];
  const map = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = b.wall; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
    const ch = h / floors, cw = w / cols;
    for (let r = 0; r < floors; r++) {
      g.fillStyle = 'rgba(0,0,0,0.07)'; g.fillRect(0, r * ch, w, 4);
      for (let c = 0; c < cols; c++) {
        const x = c * cw + cw * 0.2, y = r * ch + ch * 0.22, ww = cw * 0.6, wh = ch * (tall ? 0.62 : 0.48);
        g.fillStyle = shade(b.roof, -70); g.fillRect(x - 5, y - 5, ww + 10, wh + 10);
        g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x - 7, y + wh + 5, ww + 14, 5);           // sill shadow
        const lit = ((r * 7 + c * 3) % 5) === 0;
        const grd = g.createLinearGradient(x, y, x, y + wh);
        grd.addColorStop(0, lit ? '#e8d9a8' : '#4b6478'); grd.addColorStop(1, lit ? '#c7a65f' : '#1f2f3d');
        g.fillStyle = grd; g.fillRect(x, y, ww, wh);
        g.fillStyle = shade(b.roof, -70); g.fillRect(x + ww / 2 - 2, y, 4, wh); g.fillRect(x, y + wh * 0.35, ww, 3);
        cells.push([x, y, ww, wh]);
      }
    }
    g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(0, h - 14, w, 14);
  });
  const rough = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = 'rgb(0,235,0)'; g.fillRect(0, 0, w, h);                 // G = roughness, B = metalness
    g.fillStyle = 'rgb(0,18,170)'; cells.forEach(([x, y, ww, wh]) => g.fillRect(x, y, ww, wh));
  });
  rough.colorSpace = THREE.NoColorSpace;
  const glow = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    cells.forEach(([x, y, ww, wh], i) => {
      if (((i * 37 + 11) % 100) > 52) return;                             // about half the rooms have the lights on
      const warm = (i * 13) % 4;
      const grd = g.createLinearGradient(x, y, x, y + wh);
      grd.addColorStop(0, ['#ffd98a', '#fff1c9', '#ffc46b', '#cfe6ff'][warm]); grd.addColorStop(1, ['#b8792f', '#d9b77a', '#a8641f', '#7fa6d6'][warm]);
      g.fillStyle = grd; g.fillRect(x, y, ww, wh);
    });
  });
  return { map, rough, glow };
}
// materials whose glow follows day / night: [material, day intensity, night intensity]
const nightMats = [];
function gableRoof(w, d, rise, color) {
  const shape = new THREE.Shape();
  shape.moveTo(-d / 2, 0); shape.lineTo(d / 2, 0); shape.lineTo(0, rise); shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
  geo.translate(0, 0, -w / 2); geo.rotateY(Math.PI / 2);
  return new THREE.Mesh(geo, mat(color, { roughness: 0.6 }));
}

const buildingMeshes = [];
const animated = [];
const sigMats = {};
// one shared cycle for every junction: east–west green, then north–south green, with all-red clearance
const SIG_T = 20;
function lightFor(axis, t) {
  const k = t % SIG_T;
  if (axis === 'h') return k < 7 ? 'g' : k < 9 ? 'y' : 'r';
  return k < 10 ? 'r' : k < 17 ? 'g' : k < 19 ? 'y' : 'r';
}
let simT = 0;
function tickSignals() {
  for (const ax of ['h', 'v']) {
    const st = lightFor(ax, simT);
    for (const c of ['r', 'y', 'g']) { const m = sigMats[ax + c]; if (m) m.emissiveIntensity = st === c ? 2.4 : 0.05; }
  }
}
const doorMats = new Map();

function buildBuilding(b) {
  const g = new THREE.Group();
  const w = X(b.w), d = X(b.h), ht = b.ht;
  const cx = X(b.cx), cz = X(b.y + b.h / 2), front = d / 2;
  g.position.set(cx, 0, cz);
  const roofMat = mat(b.roof, { roughness: 0.6 });

  let wallMats;
  if (b.style === 'office') {
    const glass = canvasTex(512, 1024, (c, tw, th) => {
      c.fillStyle = '#1e3a8a'; c.fillRect(0, 0, tw, th);
      for (let r = 0; r < 24; r++) for (let k = 0; k < 8; k++) {
        const lit = ((r * 5 + k * 3) % 7) === 0;
        c.fillStyle = lit ? '#fde68a' : (k + r) % 3 ? '#60a5fa' : '#93c5fd';
        c.fillRect(k * 64 + 6, r * 42.6 + 6, 52, 32);
      }
    });
    const glassGlow = canvasTex(512, 1024, (c, tw, th) => {
      c.fillStyle = '#000'; c.fillRect(0, 0, tw, th);
      for (let r = 0; r < 24; r++) for (let k = 0; k < 8; k++) {
        if (((r * 5 + k * 3) % 7) !== 0 && ((r * 11 + k * 7) % 5) > 1) continue;
        c.fillStyle = (r + k) % 3 ? '#ffe3a3' : '#d6ecff'; c.fillRect(k * 64 + 6, r * 42.6 + 6, 52, 32);
      }
    });
    const gm = mat('#ffffff', { map: glass, roughness: 0.15, metalness: 0.4, emissive: '#ffffff', emissiveMap: glassGlow, emissiveIntensity: 0.12 });
    nightMats.push([gm, 0.12, 1.5]);
    wallMats = [gm, gm, roofMat, roofMat, gm, gm];
  } else if (b.style === 'tower') {
    const side = canvasTex(256, 1024, (c, tw, th) => {
      c.fillStyle = '#0d1117'; c.fillRect(0, 0, tw, th);
      for (let r = 0; r < 26; r++) for (let k = 0; k < 4; k++) { c.fillStyle = ((r + k) % 4) ? '#1f2937' : '#334155'; c.fillRect(k * 64 + 8, r * 39 + 8, 48, 26); }
    });
    const greens = ['#161b22', '#0e4429', '#006d32', '#26a641', '#39d353'];
    const faceTex = canvasTex(512, 1024, (c, tw) => {
      c.fillStyle = '#0d1117'; c.fillRect(0, 0, tw, 1024);
      c.fillStyle = '#e6edf3'; c.font = '700 64px Fredoka, sans-serif'; c.textAlign = 'center'; c.fillText('GitHub', tw / 2, 110);
      c.font = '700 30px "Space Mono", monospace'; c.fillStyle = '#7d8590'; c.fillText('@Mirhan15', tw / 2, 160);
      for (let r = 0; r < 30; r++) for (let k = 0; k < 10; k++) {
        c.fillStyle = greens[(r * 7 + k * 3 + ((k * r) % 4)) % 5]; rrect(c, 36 + k * 45, 210 + r * 26, 36, 20, 4); c.fill();
      }
    });
    const sideGlow = canvasTex(256, 1024, (c, tw, th) => {
      c.fillStyle = '#000'; c.fillRect(0, 0, tw, th);
      for (let r = 0; r < 26; r++) for (let k = 0; k < 4; k++) if (((r * 7 + k * 5) % 3) === 0) { c.fillStyle = '#9fe8b8'; c.fillRect(k * 64 + 8, r * 39 + 8, 48, 26); }
    });
    const sm = mat('#ffffff', { map: side, roughness: 0.3, metalness: 0.4, emissive: '#ffffff', emissiveMap: sideGlow, emissiveIntensity: 0 });
    nightMats.push([sm, 0, 1.1]);
    const fm = mat('#ffffff', { map: faceTex, emissive: '#ffffff', emissiveMap: faceTex, emissiveIntensity: 0.55, roughness: 0.3 });
    wallMats = [sm, sm, roofMat, roofMat, fm, sm];
  } else {
    let floors = Math.max(1, Math.round(ht / 3.2)), cols = 6;
    if (b.style === 'library' || b.style === 'hall') cols = 5;
    if (b.style === 'garage') { floors = 1; cols = 4; }
    const wt = wallTexture(b, floors, cols, b.style === 'library' || b.style === 'hall');
    const wm = mat('#ffffff', { map: wt.map, roughnessMap: wt.rough, metalnessMap: wt.rough, roughness: 1, metalness: 1, emissive: '#ffffff', emissiveMap: wt.glow, emissiveIntensity: 0 });
    nightMats.push([wm, 0, 1.25]);
    wallMats = [wm, wm, roofMat, roofMat, wm, wm];
  }

  const recess = b.style === 'library' ? 1.4 : 0;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, ht, d - recess), wallMats);
  body.position.set(0, ht / 2, -recess / 2); g.add(body);
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.4, d + 0.4 - recess), mat('#94a3b8'));
  plinth.position.set(0, 0.2, -recess / 2); g.add(plinth);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.5, d + 0.6 - recess), roofMat);
  trim.position.set(0, ht + 0.25, -recess / 2); g.add(trim);

  // door, frame, canopy
  const doorMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.5, emissive: '#fde047', emissiveIntensity: 0 });
  doorMats.set(b, doorMat);
  const fz = front - recess;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.9, 3.2, 0.18), mat(shade(b.roof, -60))); frame.position.set(0, 1.6, fz); g.add(frame);
  const door = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.8, 0.25), doorMat); door.position.set(0, 1.6, fz + 0.05); g.add(door);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.2, 1.4), roofMat); canopy.position.set(0, 3.5, fz + 0.65); g.add(canopy);

  // facade sign + floating label
  const lt = labelTexture(b);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), new THREE.MeshBasicMaterial({ map: lt, transparent: true, toneMapped: false }));
  sign.position.set(0, b.style === 'tower' || b.style === 'office' ? 6 : Math.max(4.9, Math.min(ht - 1.3, 5.4)), front + 0.06);
  g.add(sign);
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: lt, transparent: true, toneMapped: false, depthWrite: false }));
  spr.scale.set(11, 2.75, 1);
  const baseY = ht + ({ house: 8, hall: 10, cafe: 14, tower: 10, garage: 7 }[b.style] || 4);
  spr.position.set(0, baseY, 0); spr.renderOrder = 5; g.add(spr);
  animated.push({ update: (t) => { spr.position.y = baseY + Math.sin(t / 700 + b.col * 2 + b.row) * 0.35; } });

  switch (b.style) {
    case 'house': {
      const r = gableRoof(w + 1.2, d + 1.2, 4.2, b.roof); r.position.y = ht + 0.4; g.add(r);
      const ch = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3, 1.4), mat('#78716c')); ch.position.set(w / 2 - 3, ht + 3, -1.5); g.add(ch);
      const puffs = [0, 1, 2].map(() => { const p = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), new THREE.MeshStandardMaterial({ color: '#f1f5f9', transparent: true, opacity: 0.8 })); g.add(p); return p; });
      animated.push({ update: (t) => puffs.forEach((p, i) => { const k = (t / 2400 + i / 3) % 1; p.position.set(w / 2 - 3 + k * 1.5, ht + 4.6 + k * 4, -1.5); p.scale.setScalar(0.6 + k * 1.4); p.material.opacity = 0.8 * (1 - k); }) });
      const fence = mat('#ffffff');
      for (const i of [-1, 1]) for (let k = 0; k < 6; k++) { const pk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1, 0.18), fence); pk.position.set(i * (3.2 + k * 1.1), 0.5, front + 1.2); g.add(pk); }
      break;
    }
    case 'library': {
      const colMat = mat('#fffbeb', { roughness: 0.4 });
      for (let i = 0; i < 6; i++) {
        const x = -w / 2 + 1.2 + i * ((w - 2.4) / 5);
        if (Math.abs(x) < 1.8) continue;
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, ht - 0.4, 14), colMat); c.position.set(x, ht / 2 + 0.2, front - 0.6); g.add(c);
      }
      const tri = new THREE.Shape(); tri.moveTo(-w / 2 - 0.3, 0); tri.lineTo(w / 2 + 0.3, 0); tri.lineTo(0, 3.2); tri.closePath();
      const pg = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 1.6, bevelEnabled: false }), mat('#fef3c7'));
      pg.position.set(0, ht + 0.5, front - 1.6); g.add(pg);
      const roofTop = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.3, 1.7), roofMat); roofTop.position.set(0, ht + 0.4, front - 0.8); g.add(roofTop);
      const steps = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 0.3, 1.2), mat('#e7e5e4')); steps.position.set(0, 0.15, front + 0.5); g.add(steps);
      const bookCols = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7'];
      for (let i = 0; i < 5; i++) { const bk = new THREE.Mesh(new THREE.BoxGeometry(1, 3 + (i % 3) * 0.6, 2.4), mat(bookCols[i])); bk.position.set(-3 + i * 1.1, ht + 2, -3); bk.rotation.z = i === 4 ? -0.25 : 0; g.add(bk); }
      break;
    }
    case 'hall': {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 1.4, 32), mat(b.wall)); drum.position.set(0, ht + 1.2, -1); g.add(drum);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(4.2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat('#eab308', { metalness: 0.8, roughness: 0.25 }));
      dome.position.set(0, ht + 1.9, -1); g.add(dome);
      const trophy = new THREE.Group();
      const gold = mat('#facc15', { metalness: 0.9, roughness: 0.2, emissive: '#a16207', emissiveIntensity: 0.3 });
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.35, 1.3, 20), gold); cup.position.y = 1.4;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.7, 8), gold); stem.position.y = 0.5;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.3, 0.9), gold); base.position.y = 0.1;
      [-1, 1].forEach(s => { const h = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.08, 8, 16, Math.PI), gold); h.position.set(s * 0.85, 1.5, 0); h.rotation.z = s * -Math.PI / 2; trophy.add(h); });
      trophy.add(cup, stem, base); trophy.position.set(0, ht + 6, -1); trophy.scale.setScalar(1.4); g.add(trophy);
      animated.push({ update: (t) => { trophy.rotation.y = t / 1200; } });
      const carpet = new THREE.Mesh(new THREE.PlaneGeometry(2.2, X(b.drive.h)), mat('#b91c1c'));
      carpet.rotation.x = -Math.PI / 2; carpet.position.set(0, 0.03, front + X(b.drive.h) / 2); g.add(carpet);
      break;
    }
    case 'garage': {
      const roll = canvasTex(256, 256, (c, tw, th) => { c.fillStyle = '#94a3b8'; c.fillRect(0, 0, tw, th); c.fillStyle = '#64748b'; for (let y = 0; y < th; y += 22) c.fillRect(0, y, tw, 6); });
      [-1, 1].forEach(s => { const rd = new THREE.Mesh(new THREE.BoxGeometry(5, 3.6, 0.2), mat('#ffffff', { map: roll })); rd.position.set(s * 5.6, 1.9, front + 0.05); g.add(rd); });
      const gear = new THREE.Group();
      const gm = mat('#e2e8f0', { metalness: 0.7, roughness: 0.3 });
      gear.add(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.5, 24), gm));
      for (let i = 0; i < 10; i++) { const tth = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.6), gm); const a = i / 10 * Math.PI * 2; tth.position.set(Math.cos(a) * 1.8, 0, Math.sin(a) * 1.8); tth.rotation.y = -a; gear.add(tth); }
      const gp = new THREE.Group(); gp.add(gear); gp.rotation.x = Math.PI / 2; gp.position.set(0, ht + 3, 0);
      const holder = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.6, 0.4), mat('#475569')); holder.position.set(0, ht + 0.8, 0); g.add(holder, gp);
      animated.push({ update: (t) => { gear.rotation.y = t / 900; } });
      const tm = mat('#111827');
      for (let i = 0; i < 3; i++) { const ti = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.22, 8, 16), tm); ti.rotation.x = Math.PI / 2; ti.position.set(w / 2 - 1, 0.25 + i * 0.42, front + 1); g.add(ti); }
      break;
    }
    case 'office': {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.3, 32), mat('#334155')); pad.position.set(0, ht + 0.65, 0); g.add(pad);
      const hTex = canvasTex(256, 256, (c) => { c.fillStyle = '#334155'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#fde047'; c.lineWidth = 14; c.beginPath(); c.arc(128, 128, 100, 0, Math.PI * 2); c.stroke(); c.fillStyle = '#fff'; c.font = '700 150px Fredoka'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('H', 128, 138); });
      const hm = new THREE.Mesh(new THREE.CircleGeometry(3, 32), new THREE.MeshStandardMaterial({ map: hTex })); hm.rotation.x = -Math.PI / 2; hm.position.set(0, ht + 0.81, 0); g.add(hm);
      const ac = mat('#cbd5e1'); [-6, 6].forEach(x => { const a = new THREE.Mesh(new THREE.BoxGeometry(2, 1.2, 2), ac); a.position.set(x, ht + 1.1, -2); g.add(a); });
      break;
    }
    case 'tower': {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 7, 8), mat('#94a3b8', { metalness: 0.7 })); ant.position.set(0, ht + 4, 0); g.add(ant);
      const blink = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 2 });
      const bl = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), blink); bl.position.set(0, ht + 7.6, 0); g.add(bl);
      animated.push({ update: (t) => { blink.emissiveIntensity = (Math.floor(t / 600) % 2) ? 2.5 : 0.1; } });
      break;
    }
    case 'shop': {
      const stripes = canvasTex(256, 64, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#ffffff' : '#ef4444'; c.fillRect(i * 32, 0, 32, 64); } });
      stripes.wrapS = THREE.RepeatWrapping; stripes.repeat.set(3, 1);
      const awn = new THREE.Mesh(new THREE.BoxGeometry(w - 1, 0.15, 2.4), mat('#ffffff', { map: stripes }));
      awn.position.set(0, 4.1, front + 1.1); awn.rotation.x = 0.28; g.add(awn);
      ['#ec4899', '#22c55e', '#3b82f6'].forEach((c, i) => { const bag = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.5, 0.6), mat(c)); bag.position.set(-3 + i * 3, ht + 1.2, 0); g.add(bag); });
      break;
    }
    case 'post': {
      const r = gableRoof(w + 1, d + 1, 3, b.roof); r.position.y = ht + 0.4; g.add(r);
      const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.6, d + 0.05), mat('#1d4ed8')); band.position.y = ht - 0.8; g.add(band);
      const mb = new THREE.Group(), mbm = mat('#dc2626', { roughness: 0.4 });
      const boxm = new THREE.Mesh(new THREE.BoxGeometry(1, 1.4, 0.9), mbm); boxm.position.y = 1.2;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.6, 0.2), mat('#1e293b')); leg.position.y = 0.3;
      mb.add(boxm, leg); mb.position.set(4.2, 0, front + 1.6); g.add(mb);
      circles.push({ x: b.cx + 84, y: b.bottom + 32, r: 14 });
      const env = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 0.08), mat('#ffffff')); g.add(env);
      animated.push({ update: (t) => { const k = (t / 2600) % 1; env.position.set(-6 + k * 10, ht + 3 + Math.sin(k * Math.PI) * 4, -1); env.rotation.set(0, k * 6, 0.3); } });
      break;
    }
    case 'cafe': {
      const um = ['#f472b6', '#facc15', '#34d399', '#60a5fa'];
      [[b.cx - 150, b.bottom + 40], [b.cx - 100, b.bottom + 62], [b.cx + 100, b.bottom + 40], [b.cx + 150, b.bottom + 62]].forEach(([px, py], i) => {
        const tg = new THREE.Group();
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6), mat('#f8fafc')); pole.position.y = 1.2;
        const top = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.6, 8), mat(um[i])); top.position.y = 2.5;
        const table = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.08, 16), mat('#f8fafc')); table.position.y = 0.8;
        tg.add(pole, top, table); tg.position.set(X(px) - cx, 0, X(py) - cz); g.add(tg);
        circles.push({ x: px, y: py, r: 16 });
      });
      break;
    }
  }
  shadowAll(g);
  sign.castShadow = false;
  g.traverse(m => { m.userData.b = b; });
  buildingMeshes.push(g);
  scene.add(g);
  b.group = g;
}
BUILDINGS.forEach(buildBuilding);

/* ───────── DOOR ZONE MARKERS ───────── */
const zoneTex = canvasTex(256, 256, (g, w, h) => {
  g.strokeStyle = '#ffffff'; g.lineWidth = 12; g.setLineDash([26, 18]); rrect(g, 12, 12, w - 24, h - 24, 30); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(w / 2 - 46, 120); g.lineTo(w / 2, 60); g.lineTo(w / 2 + 46, 120); g.lineTo(w / 2 + 20, 120); g.lineTo(w / 2 + 20, 190); g.lineTo(w / 2 - 20, 190); g.lineTo(w / 2 - 20, 120); g.closePath(); g.fill();
});
BUILDINGS.forEach(b => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(X(b.zone.w - 30), X(b.drive.h)), new THREE.MeshBasicMaterial({ map: zoneTex, transparent: true, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(X(b.cx), 0.05, X(b.drive.y + b.drive.h / 2));
  scene.add(m); b.marker = m;
});

/* ───────── TREES, LAMPS, PROPS ───────── */
const LAMPS = [];
let lampPools = null;
{
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, 1.6, 6); trunkGeo.translate(0, 0.8, 0);
  const leafGeo = new THREE.IcosahedronGeometry(1, 2);
  { const p = leafGeo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + Math.sin(v.x * 5.1) * 0.08 + Math.sin(v.y * 6.3 + v.z * 4.7) * 0.09; p.setXYZ(i, v.x * n, v.y * n, v.z * n); }
    leafGeo.computeVertexNormals(); }
  const trunks = new THREE.InstancedMesh(trunkGeo, mat('#5b3a22', { roughness: 0.95 }), trees.length);
  const leaves = new THREE.InstancedMesh(leafGeo, mat('#ffffff', { roughness: 0.85 }), trees.length * 3);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), v3 = new THREE.Vector3(), sc = new THREE.Vector3();
  trees.forEach((t, i) => {
    const s = X(t.r) * 1.7;
    q.identity();
    m4.compose(v3.set(X(t.x), 0, X(t.y)), q, sc.set(1, 1 + s * 0.3, 1)); trunks.setMatrixAt(i, m4);
    q.setFromEuler(new THREE.Euler(rnd(), rnd() * 3, rnd()));
    m4.compose(v3.set(X(t.x), 1.6 + s * 0.8, X(t.y)), q, sc.set(s, s * 1.1, s)); leaves.setMatrixAt(i * 2, m4);
    leaves.setColorAt(i * 2, col.setHSL(t.hue * 0.85, 0.42, t.light * 0.62));
    m4.compose(v3.set(X(t.x) + 0.2, 2.2 + s * 1.3, X(t.y) - 0.2), q, sc.set(s * 0.65, s * 0.7, s * 0.65)); leaves.setMatrixAt(i * 2 + 1, m4);
    leaves.setColorAt(i * 2 + 1, col.setHSL(t.hue * 0.85, 0.45, t.light * 0.72));
    m4.compose(v3.set(X(t.x) - s * 0.45, 1.5 + s * 0.7, X(t.y) + s * 0.3), q, sc.set(s * 0.7, s * 0.6, s * 0.7)); leaves.setMatrixAt(trees.length * 2 + i, m4);
    leaves.setColorAt(trees.length * 2 + i, col.setHSL(t.hue * 0.85, 0.4, t.light * 0.55));
  });
  trunks.castShadow = leaves.castShadow = true; leaves.receiveShadow = true;
  scene.add(trunks, leaves);

  const lamps = LAMPS;
  for (const x of ROAD_X) for (const y of ROAD_Y) for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) lamps.push([x + sx * 68, y + sy * 68, sx]);
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 4.6, 6); poleGeo.translate(0, 2.3, 0);
  const poles = new THREE.InstancedMesh(poleGeo, mat('#334155', { metalness: 0.5 }), lamps.length);
  const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.2, 0.4), new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fde68a', emissiveIntensity: 0.6 }), lamps.length);
  lamps.forEach(([x, y, sx], i) => {
    poles.setMatrixAt(i, m4.makeTranslation(X(x), 0, X(y)));
    heads.setMatrixAt(i, m4.makeTranslation(X(x) - sx * 0.35, 4.6, X(y)));
    circles.push({ x, y, r: 5 });
  });
  poles.castShadow = true; scene.add(poles, heads);
  nightMats.push([heads.material, 0.6, 4]);
  // warm pools of light under the lamps (only visible at night)
  const poolTex = canvasTex(128, 128, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, 'rgba(255,214,140,1)'); r.addColorStop(0.45, 'rgba(255,190,110,0.45)'); r.addColorStop(1, 'rgba(255,170,90,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  });
  const poolGeo = new THREE.PlaneGeometry(9, 9); poolGeo.rotateX(-Math.PI / 2);
  lampPools = new THREE.InstancedMesh(poolGeo, new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }), lamps.length);
  lamps.forEach(([x, y, sx], i) => lampPools.setMatrixAt(i, m4.makeTranslation(X(x) - sx * 1.2, 0.06, X(y))));
  lampPools.renderOrder = 2; lampPools.visible = false; scene.add(lampPools);

  // traffic lights on the corner poles, one head per approach (left-hand traffic → kerb on the left)
  const sigParts = new Map();
  const sigPush = (key, geo, m) => { const g = geo.clone(); g.applyMatrix4(m); if (!sigParts.has(key)) sigParts.set(key, []); sigParts.get(key).push(g); };
  const housing = new THREE.BoxGeometry(0.34, 1.0, 0.3), bulb = new THREE.CircleGeometry(0.11, 14), arm = new THREE.BoxGeometry(0.08, 0.08, 0.5);
  const qq = new THREE.Quaternion(), ee = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), lm = new THREE.Matrix4(), pos = new THREE.Vector3();
  for (const x of ROAD_X) for (const y of ROAD_Y) {
    for (const [cx, cy, fx, fy, grp] of [[x - 68, y - 68, -1, 0, 'h'], [x + 68, y + 68, 1, 0, 'h'], [x + 68, y - 68, 0, -1, 'v'], [x - 68, y + 68, 0, 1, 'v']]) {
      const ry = Math.atan2(fx, fy);
      qq.setFromEuler(ee.set(0, ry, 0));
      const hx = X(cx) + fx * 0.35, hz = X(cy) + fy * 0.35;
      lm.compose(pos.set(hx, 3.1, hz), qq, one); sigPush('box', housing, lm);
      lm.compose(pos.set(X(cx) + fx * 0.15, 3.1, X(cy) + fy * 0.15), qq, one); sigPush('box', arm, lm);
      ['r', 'y', 'g'].forEach((c, k) => {
        lm.compose(pos.set(hx + fx * 0.16, 3.42 - k * 0.32, hz + fy * 0.16), qq, one);
        sigPush(grp + c, bulb, lm);
      });
    }
  }
  const SIG_COL = { r: '#ff2a1a', y: '#ffb300', g: '#25ff6a' };
  for (const [key, list] of sigParts) {
    const material = key === 'box' ? mat('#1f2328', { roughness: 0.5 })
      : new THREE.MeshStandardMaterial({ color: '#1a1a1a', emissive: SIG_COL[key[1]], emissiveIntensity: 0.05 });
    if (key !== 'box') sigMats[key] = material;
    const geos = list.map(g => { const n = g.index ? g.toNonIndexed() : g; return n; });
    const merged = ADD.BGU ? ADD.BGU.mergeGeometries(geos, false) : null;
    if (merged) { const m = new THREE.Mesh(merged, material); m.castShadow = key === 'box'; scene.add(m); }
    else geos.forEach(g => scene.add(new THREE.Mesh(g, material)));
  }

  // fountain
  const f = new THREE.Group(), stone = mat('#cbd5e1');
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(X(fountain.r), X(fountain.r) + 0.2, 0.8, 32), stone); rim.position.y = 0.4; f.add(rim);
  const fw = new THREE.Mesh(new THREE.CylinderGeometry(X(fountain.r) - 0.3, X(fountain.r) - 0.3, 0.1, 32), mat('#38bdf8', { roughness: 0.1 })); fw.position.y = 0.78; f.add(fw);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 2.2, 12), stone); pillar.position.y = 1.4; f.add(pillar);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.4, 0.4, 20), stone); bowl.position.y = 2.5; f.add(bowl);
  const drops = [], dm = new THREE.MeshStandardMaterial({ color: '#e0f2fe', emissive: '#7dd3fc', emissiveIntensity: 0.3, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 14; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 6), dm); f.add(d); drops.push(d); }
  animated.push({ update: (t) => drops.forEach((d, i) => { const k = ((t / 1100) + i / 14) % 1, a = i / 14 * Math.PI * 2; d.position.set(Math.cos(a) * (0.4 + k * 1.6), 2.7 + Math.sin(k * Math.PI) * 1.4 - k * 1.8, Math.sin(a) * (0.4 + k * 1.6)); }) });
  f.position.set(X(fountain.x), 0, X(fountain.y)); shadowAll(f); scene.add(f);

  const benchMat = mat('#92400e');
  [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dx, dy]) => {
    const bn = new THREE.Mesh(new THREE.BoxGeometry(dy ? 2.4 : 0.7, 0.5, dy ? 0.7 : 2.4), benchMat);
    bn.position.set(X(fountain.x + dx * 120), 0.45, X(fountain.y + dy * 120)); bn.castShadow = true; scene.add(bn);
  });

  // welcome billboard
  const bbTex = canvasTex(1024, 460, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2563eb'); gr.addColorStop(1, '#7c3aed');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 46px "Space Mono", monospace'; g.fillText('SELAMAT DATANG DI', w / 2, 90);
    g.font = '700 130px Fredoka, sans-serif'; g.fillText('KOTA MIRHAN', w / 2, 210);
    g.font = '700 54px Inter, sans-serif'; g.fillStyle = '#fde047'; g.fillText('Fullstack Developer  →', w / 2, 340);
  });
  const bb = new THREE.Group(), frameM = mat('#0f172a');
  const board = new THREE.Mesh(new THREE.BoxGeometry(X(billboard.w), 5, 0.4), [frameM, frameM, frameM, frameM, new THREE.MeshBasicMaterial({ map: bbTex, toneMapped: false }), frameM]);
  board.position.y = 6.5; bb.add(board);
  [-1, 1].forEach(s => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.5, 0.5), mat('#334155')); p.position.set(s * 3.5, 2.25, 0); bb.add(p); });
  bb.position.set(X(billboard.x + billboard.w / 2), 0, X(billboard.y + billboard.h / 2)); shadowAll(bb); scene.add(bb);
}

const clouds = [];
{
  const cm = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true });
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Group();
    for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(3 + rnd() * 3, 0), cm); s.position.set(k * 3.5 - 5, rnd() * 1.5, rnd() * 3); c.add(s); }
    c.position.set(rnd() * X(W), 36 + rnd() * 10, rnd() * X(H)); c.scale.y = 0.55;
    scene.add(c); clouds.push(c);
  }
}

/* ───────── VIDEOTRON (guestbook on LED screens) ───────── */
const TV_W = 1024, TV_H = 576;
const tvCanvas = document.createElement('canvas'); tvCanvas.width = TV_W; tvCanvas.height = TV_H;
const tv = tvCanvas.getContext('2d');
const tvTex = new THREE.CanvasTexture(tvCanvas); tvTex.colorSpace = THREE.SRGBColorSpace; tvTex.anisotropy = MAX_ANISO;
const ledMask = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 6;
  const g = c.getContext('2d'); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 4, 6, 2); g.fillRect(4, 0, 2, 6);
  return tv.createPattern(c, 'repeat');
})();
const TV_GRAD = [['#2563eb', '#7c3aed'], ['#db2777', '#f97316'], ['#059669', '#0ea5e9'], ['#7c3aed', '#ec4899'], ['#ea580c', '#eab308'], ['#0891b2', '#16a34a']];
const TV_ICONS = ['💬', '✨', '🚀', '❤️', '👋', '🔥', '💡', '🌟', '😊', '👍', '🎉', '💎'];
let guest = [];               // newest first: {name, text, time}
let tvIdx = 0, tvT0 = 0, tvFresh = 0, tvLast = 0, tickerX = TV_W, wallReady = false;

function wrapLines(g, text, maxW, maxLines) {
  const words = text.split(/\s+/), lines = []; let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (g.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; if (lines.length === maxLines) { cur = ''; break; } }
    else cur = test;
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.join(' ').length < text.length - 1) lines[lines.length - 1] = lines[lines.length - 1].replace(/\s*\S{0,3}$/, '…');
  return lines;
}

function drawTV(t) {
  const g = tv;
  const n = guest.length, cur = n ? guest[tvIdx % n] : null;
  const pal = TV_GRAD[tvIdx % TV_GRAD.length];
  const bg = g.createLinearGradient(0, 0, TV_W, TV_H); bg.addColorStop(0, '#050816'); bg.addColorStop(1, '#0b1030');
  g.fillStyle = bg; g.fillRect(0, 0, TV_W, TV_H);

  g.fillStyle = '#0f172a'; g.fillRect(0, 0, TV_W, 70);
  g.fillStyle = '#fde047'; g.font = '700 34px Fredoka, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText('📺 KOTA MIRHAN TV · KESAN & PESAN', 24, 37);
  g.fillStyle = '#dc2626'; rrect(g, TV_W - 150, 16, 126, 40, 20); g.fill();
  g.fillStyle = Math.floor(t / 600) % 2 ? '#fff' : '#fca5a5'; g.beginPath(); g.arc(TV_W - 126, 36, 8, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff'; g.font = '700 26px "Space Mono", monospace'; g.fillText('LIVE', TV_W - 108, 37);

  const k = Math.min(1, (t - tvT0) / 600), ease = 1 - Math.pow(1 - k, 3);
  g.save(); g.globalAlpha = ease; g.translate((1 - ease) * 120, 0);
  const cg = g.createLinearGradient(40, 100, TV_W - 40, 430); cg.addColorStop(0, pal[0]); cg.addColorStop(1, pal[1]);
  g.fillStyle = cg; rrect(g, 40, 96, TV_W - 80, 344, 36); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.12)'; rrect(g, 40, 96, TV_W - 80, 110, 36); g.fill();
  if (cur) {
    g.font = '92px sans-serif'; g.textAlign = 'center'; g.fillText(TV_ICONS[tvIdx % TV_ICONS.length], 130, 190);
    g.textAlign = 'left'; g.fillStyle = '#fff';
    g.font = '700 42px Fredoka, sans-serif'; g.fillText(cur.name.slice(0, 30), 220, 148);
    if (cur.time) { g.font = '700 22px "Space Mono", monospace'; g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillText(cur.time, 220, 190); }
    g.fillStyle = '#fff'; g.font = '600 44px Inter, sans-serif';
    wrapLines(g, '“' + cur.text + '”', TV_W - 290, 3).forEach((ln, i) => g.fillText(ln, 220, 262 + i * 56));
    if (tvFresh > t) { g.fillStyle = '#fde047'; rrect(g, TV_W - 210, 112, 150, 46, 23); g.fill(); g.fillStyle = '#0f172a'; g.font = '700 28px Fredoka, sans-serif'; g.textAlign = 'center'; g.fillText('BARU!', TV_W - 135, 136); g.textAlign = 'left'; }
    g.fillStyle = 'rgba(255,255,255,0.75)'; g.font = '700 22px "Space Mono", monospace';
    g.fillText((tvIdx % n + 1) + ' / ' + n, 64, 414);
  } else {
    g.fillStyle = '#fff'; g.textAlign = 'center';
    g.font = '92px sans-serif'; g.fillText('☕', TV_W / 2, 200);
    g.font = '700 44px Fredoka, sans-serif'; g.fillText('Memuat kesan & pesan…', TV_W / 2, 300);
    g.font = '600 30px Inter, sans-serif'; g.fillText('Tulis pesanmu di Kafe Kesan & Pesan!', TV_W / 2, 360);
  }
  g.restore();

  // ticker
  g.fillStyle = '#fde047'; g.fillRect(0, TV_H - 96, TV_W, 96);
  g.fillStyle = '#0f172a'; g.fillRect(0, TV_H - 96, 190, 96);
  g.fillStyle = '#fde047'; g.font = '700 30px Fredoka, sans-serif'; g.textAlign = 'center'; g.fillText('PESAN ▶', 95, TV_H - 48);
  g.save(); g.beginPath(); g.rect(190, TV_H - 96, TV_W - 190, 96); g.clip();
  g.fillStyle = '#0f172a'; g.font = '700 34px Inter, sans-serif'; g.textAlign = 'left';
  const tick = n ? guest.map(m => m.name + ': ' + m.text).join('   ★   ') + '   ★   '
                 : 'Tinggalkan kesan & pesan kamu di ☕ Kafe Kesan & Pesan   ★   Terima kasih sudah berkunjung ke Kota Mirhan!   ★   ';
  const tw = g.measureText(tick).width;
  if (tickerX < 190 - tw) tickerX += tw;
  for (let x = tickerX; x < TV_W; x += tw) g.fillText(tick, x, TV_H - 47);
  g.restore();

  g.fillStyle = ledMask; g.fillRect(0, 0, TV_W, TV_H);
  g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, (t / 8) % TV_H, TV_W, 30);
  tvTex.needsUpdate = true;
}

function makeTron(sw, legH) {
  const g = new THREE.Group(), sh = sw * 9 / 16;
  const frameM = mat('#334155', { metalness: 0.4, roughness: 0.4 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(sw + 1, sh + 1, 0.8), frameM); frame.position.set(0, legH + sh / 2, -0.25); g.add(frame);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ map: tvTex, toneMapped: false }));
  screen.position.set(0, legH + sh / 2, 0.17); g.add(screen);
  const back = new THREE.Mesh(screen.geometry, screen.material); back.rotation.y = Math.PI; back.position.set(0, legH + sh / 2, -0.67); g.add(back);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(sw + 1.2, 0.35, 1), new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#fde047', emissiveIntensity: 1 }));
  bar.position.set(0, legH + sh + 0.7, -0.2); g.add(bar);
  [-1, 1].forEach(s => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(1.1, legH + 0.5, 1.1), frameM); leg.position.set(s * sw * 0.32, (legH + 0.5) / 2, -0.3); g.add(leg);
    const sp = new THREE.Mesh(new THREE.BoxGeometry(1.2, sh * 0.7, 1), frameM); sp.position.set(s * (sw / 2 + 1.2), legH + sh / 2, -0.2); g.add(sp);
  });
  shadowAll(g); screen.castShadow = back.castShadow = false;
  return g;
}
{
  const main = makeTron(24, 4.5);
  main.position.set(X(tron.x), 0, X(tron.y));
  main.rotation.y = Math.atan2(X(tron.face.x - tron.x), X(tron.face.y - tron.y));
  scene.add(main);
  const ang = main.rotation.y;
  [-1, 1].forEach(s => { const lx = s * 24 * 0.32 / S; circles.push({ x: tron.x + Math.cos(ang) * lx, y: tron.y - Math.sin(ang) * lx, r: 30 }); });
  const cafe = BUILDINGS.find(b => b.id === 'guestbook');
  const roofTv = makeTron(13, 1.4); roofTv.position.set(0, cafe.ht + 0.5, 0);
  roofTv.traverse(m => { m.userData.b = cafe; });
  cafe.group.add(roofTv);
}

{
  const gg = new THREE.Group();
  const pm = mat('#111827', { metalness: 0.5, roughness: 0.4 });
  [-1, 1].forEach(sd => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.3, 8, 1.3), pm); p.position.set(0, 4, sd * 4.5); gg.add(p);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1), new THREE.MeshStandardMaterial({ map: canvasTex(64, 40, (c) => { for (let i = 0; i < 8; i++) for (let k = 0; k < 5; k++) { c.fillStyle = (i + k) % 2 ? '#fff' : '#111'; c.fillRect(i * 8, k * 8, 8, 8); } }), side: THREE.DoubleSide }));
    fl.position.set(0, 10.6, sd * 4.5 + 0.8); gg.add(fl);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), pm); pole.position.set(0, 10, sd * 4.5); gg.add(pole);
    animated.push({ update: (t) => { fl.rotation.y = Math.sin(t / 300 + sd) * 0.4; } });
  });
  const ban = canvasTex(1024, 220, (c, w, h) => {
    c.fillStyle = '#111827'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 64; i++) for (let k = 0; k < 2; k++) { c.fillStyle = (i + k) % 2 ? '#fff' : '#111'; c.fillRect(i * 16, k * 16, 16, 16); c.fillRect(i * 16, h - 32 + k * 16, 16, 16); }
    c.fillStyle = '#fde047'; c.font = '700 92px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('🏁 MIRHAN CIRCUIT', w / 2, h / 2 + 4);
  });
  const bm = new THREE.MeshBasicMaterial({ map: ban, toneMapped: false });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(1, 2.4, 10.4), [bm, bm, pm, pm, pm, pm]);
  beam.position.y = 8.4; gg.add(beam);
  gg.position.set(X(gate.x), 0, X(gate.y)); shadowAll(gg); scene.add(gg);
  const zg = new THREE.Group(); zg.rotation.y = -Math.PI / 2;
  const zm = new THREE.Mesh(new THREE.PlaneGeometry(X(gate.zone.h - 10), X(gate.zone.w - 10)), new THREE.MeshBasicMaterial({ map: zoneTex, transparent: true, depthWrite: false, toneMapped: false }));
  zm.rotation.x = -Math.PI / 2; zg.add(zm);
  zg.position.set(X(gate.zone.x + gate.zone.w / 2), 0.05, X(gate.zone.y + gate.zone.h / 2)); scene.add(zg);
  gate.marker = zm;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(gate), transparent: true, toneMapped: false, depthWrite: false }));
  spr.scale.set(11, 2.75, 1); spr.position.set(X(gate.x), 13.5, X(gate.y)); scene.add(spr);
}

function readWall() {
  const wall = $('msgWall'); if (!wall) return;
  const prev = guest[0] ? guest[0].name + guest[0].text : '';
  guest = [...wall.querySelectorAll('.msg-wall-item')].map(it => ({
    name: (it.querySelector('.msg-wall-name') || {}).textContent || '',
    text: (it.querySelector('.msg-wall-text') || {}).textContent || '',
    time: (it.querySelector('.msg-wall-time') || {}).textContent || ''
  })).filter(m => m.name && m.text);
  const first = guest[0] ? guest[0].name + guest[0].text : '';
  if (wallReady && first && first !== prev) { tvIdx = 0; tvT0 = performance.now(); tvFresh = tvT0 + 9000; }
}
if ($('msgWall')) new MutationObserver(readWall).observe($('msgWall'), { childList: true });
readWall();
setTimeout(() => { wallReady = true; }, 2500);

/* ───────── VEHICLES ───────── */
const V = window.CityVehicles(THREE, { canvasTex, merge: ADD.BGU ? ADD.BGU.mergeGeometries : null });
const CAT = Object.fromEntries(V.CATALOG.map(e => [e.id, e]));
function makeCar(color) { return V.build('sport', color); }          // kept for the interiors (car on the lift)
const offsFor = (half, r) => { if (half <= r * 1.3) return [0]; const k = Math.ceil((half - r) / r), out = []; for (let i = -k; i <= k; i++) out.push(i * (half - r) / k); return out; };
function sizeOf(mesh) { const half = mesh.userData.len / S / 2, r = mesh.userData.wid / S / 2 + 3; return { half, r, offs: offsFor(half, r) }; }

const VEH_KEY = 'mirhan-vehicle';
let playerChoice = (() => { try { const v = JSON.parse(localStorage.getItem(VEH_KEY)); if (v && CAT[v.id]) return v; } catch (e) { /* ignore */ } return { id: 'sedan', color: '#b91c1c' }; })();
let playerMesh = null;
let curVeh = { id: playerChoice.id, color: playerChoice.color };   // what the player drives right now (may be a taken car)
function useVehicle(id, color, keepMesh) {
  const entry = CAT[id] || CAT.sedan;
  curVeh = { id: entry.id, color };
  if (playerMesh && playerMesh !== keepMesh) scene.remove(playerMesh);
  playerMesh = V.buildPlayer(entry, color); scene.add(playerMesh);
  car.st = entry.st; Object.assign(car, sizeOf(playerMesh));
  camDistT = camDist = clamp(7 + playerMesh.userData.len * 1.5, 8, 26);
}
function setPlayerVehicle(id, color) {               // the garage choice (saved)
  const entry = CAT[id] || CAT.sedan;
  if (!entry.colors.includes(color)) color = entry.colors[0];
  playerChoice = { id: entry.id, color };
  try { localStorage.setItem(VEH_KEY, JSON.stringify(playerChoice)); } catch (e) { /* private mode */ }
  useVehicle(entry.id, color);
}

const JACKETS = ['#1f2937', '#7f1d1d', '#1e3a8a', '#365314', '#78350f', '#4c1d95'], HELMETS = ['#f8fafc', '#111827', '#dc2626', '#facc15', '#2563eb', '#16a34a'];
function npcPose(n) {
  const lat = n.lat + (n.shift || 0);
  if (n.axis === 'h') { n.x = n.s; n.y = lat; n.a = n.dir > 0 ? 0 : Math.PI; n.hx = n.dir; n.hy = 0; }
  else { n.x = lat; n.y = n.s; n.a = n.dir > 0 ? Math.PI / 2 : -Math.PI / 2; n.hx = 0; n.hy = n.dir; }
}
function dressNpc(n, rand) {
  const e = CAT[n.id];
  n.color = e.colors[Math.floor(rand() * e.colors.length)];
  const m = V.buildEntry(e, n.color, { jacket: JACKETS[Math.floor(rand() * 6)], helmet: HELMETS[Math.floor(rand() * 6)] });
  if (n.mesh) scene.remove(n.mesh);
  scene.add(m); Object.assign(n, sizeOf(m)); n.mesh = m; npcPose(n);
  m.traverse(o => { if (o.userData && o.userData.siren && !sirens.includes(o.userData.siren)) sirens.push(o.userData.siren); });
}
const sirens = [];
npcs.forEach(n => dressNpc(n, rnd));
const PARK_TYPES = ['sedan', 'hatch', 'suv', 'van', 'pickup', 'taxi', 'sedan', 'hatch'];
parked.forEach((p, i) => {
  const e = CAT[PARK_TYPES[i % PARK_TYPES.length]];
  const m = V.buildEntry(e, e.id === 'taxi' ? e.colors[0] : p.c); m.position.set(X(p.x + p.w / 2), 0, X(p.y + p.h / 2)); m.rotation.y = -p.a; scene.add(m);
});
scene.traverse(o => { if (o.userData && o.userData.siren && !sirens.includes(o.userData.siren)) sirens.push(o.userData.siren); });

/* the on-foot character (faces +x; limbs swing around z) */
const person = (() => {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const skin = mat('#c68b59'), shirt = mat('#e11d48', { roughness: 0.8 }), pants = mat('#1e293b'), hair = mat('#111827'), shoe = mat('#f8fafc');
  const bx = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  const torso = bx(0.36, 0.7, 0.58, shirt); torso.position.y = 1.28; body.add(torso);
  const neck = bx(0.12, 0.1, 0.12, skin); neck.position.y = 1.68; body.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 18, 14), skin); head.position.y = 1.9; body.add(head);
  const hr = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), hair); hr.position.set(-0.03, 1.93, 0); hr.rotation.z = 0.35; body.add(hr);
  [-0.09, 0.09].forEach(z => { const e = bx(0.03, 0.05, 0.05, hair); e.position.set(0.245, 1.94, z); body.add(e); });
  const bag = bx(0.2, 0.5, 0.44, mat('#1d4ed8')); bag.position.set(-0.28, 1.3, 0); body.add(bag);
  const limbs = [];
  [[-0.15, 0.93, 0.2, 0.85, pants, 'leg'], [0.15, 0.93, 0.2, 0.85, pants, 'leg'], [-0.38, 1.6, 0.16, 0.68, shirt, 'arm'], [0.38, 1.6, 0.16, 0.68, shirt, 'arm']].forEach(([z, y, w, h, m, kind]) => {
    const piv = new THREE.Group(); piv.position.set(0, y, z);
    const l = bx(w, h, w + 0.04, m); l.position.y = -h / 2; piv.add(l);
    if (kind === 'leg') { const sh = bx(0.3, 0.1, 0.22, shoe); sh.position.set(0.05, -h, 0); piv.add(sh); }
    else { const hd = bx(0.13, 0.13, 0.13, skin); hd.position.y = -h - 0.04; piv.add(hd); }
    body.add(piv); limbs.push(piv);
  });
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.3, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02; g.add(sh);
  g.traverse(m => { if (m.isMesh && m !== sh) m.castShadow = true; });
  g.scale.setScalar(0.62);
  g.visible = false; scene.add(g);
  return { g, body, limbs };
})();

/* ───────── DAY / NIGHT ───────── */
const TIME_KEY = 'mirhan-time';
let nightT = localStorage.getItem(TIME_KEY) === 'night' ? 1 : 0, nightK = nightT, nightApplied = -1, nightEnv = null;
function makeNightEnv() {
  try {
    const es = new THREE.Scene(); es.background = new THREE.Color('#141c36');
    const gnd = new THREE.Mesh(new THREE.CircleGeometry(60, 32), new THREE.MeshBasicMaterial({ color: '#07090f' }));
    gnd.rotation.x = -Math.PI / 2; gnd.position.y = -2; es.add(gnd);
    const glowM = new THREE.MeshBasicMaterial({ color: '#ffb866' });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, m = new THREE.Mesh(new THREE.SphereGeometry(1.4, 8, 6), glowM); m.position.set(Math.cos(a) * 40, 1 + (i % 3) * 2, Math.sin(a) * 40); es.add(m); }
    return pmrem.fromScene(es, 0, 0.1, 200).texture;
  } catch (e) { return null; }
}
const stars = (() => {
  const n = 800, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const th = Math.random() * Math.PI * 2, y = 0.06 + Math.random() * 0.94, r = Math.sqrt(1 - y * y);
    pos.set([Math.cos(th) * r * 240, y * 240, Math.sin(th) * r * 240], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  p.visible = false; p.frustumCulled = false; scene.add(p);
  return p;
})();
const moon = new THREE.Mesh(new THREE.CircleGeometry(8, 40), new THREE.MeshBasicMaterial({ color: '#f6f1df', transparent: true, opacity: 0, fog: false, toneMapped: false, depthWrite: false }));
moon.visible = false; scene.add(moon);
const MOON_DIR = new THREE.Vector3(-0.55, 0.4, -0.73).normalize();
// headlight beams painted on the road (no real lights: those would cost every pixel, even by day)
const beamTex = canvasTex(128, 256, (g, w, h) => {
  for (let y = 0; y < h; y++) {
    const k = y / h, half = (0.12 + k * 0.38) * w, a = Math.pow(1 - k, 1.6) * 0.9;
    const gr = g.createLinearGradient(w / 2 - half, 0, w / 2 + half, 0);
    gr.addColorStop(0, 'rgba(255,240,200,0)'); gr.addColorStop(0.5, `rgba(255,240,200,${a})`); gr.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = gr; g.fillRect(0, y, w, 1);
  }
});
const beamGeo = new THREE.PlaneGeometry(1, 1); beamGeo.rotateX(-Math.PI / 2); beamGeo.rotateY(Math.PI / 2); beamGeo.translate(0.5, 0, 0);   // starts at the bumper, points +x
const beams = new THREE.InstancedMesh(beamGeo, new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }), 64);
beams.count = 0; beams.frustumCulled = false; beams.renderOrder = 2; beams.visible = false; scene.add(beams);
const _bq = new THREE.Quaternion(), _bs = new THREE.Vector3(), _bp = new THREE.Vector3(), _by = new THREE.Vector3(0, 1, 0);
const DAYC = { fog: new THREE.Color('#bfdcec'), hs: new THREE.Color('#dff2ff'), hg: new THREE.Color('#5b7a3c'), sun: new THREE.Color('#fff1d6'), cloud: new THREE.Color('#ffffff') };
const DUSK = { sun: new THREE.Color('#ff9a52'), fog: new THREE.Color('#e0a582') };
const NIGHTC = { fog: new THREE.Color('#0d1529'), hs: new THREE.Color('#5068a8'), hg: new THREE.Color('#151b28'), sun: new THREE.Color('#9fb4ff'), cloud: new THREE.Color('#2b3550') };
const SUN_AZ = new THREE.Vector2(SUN_DIR.x, SUN_DIR.z).normalize(), SUN_EL = Math.asin(SUN_DIR.y);
const HEMI_DAY = hemi.intensity, SUN_DAY = sun.intensity;
const cloudMat = clouds.length ? clouds[0].children[0].material : null;
let tailBase = 0.7;
const tri = (out, a, b, c, k) => (k < 0.5 ? out.copy(a).lerp(b, k * 2) : out.copy(b).lerp(c, k * 2 - 1));
function applyNight(k) {
  nightApplied = k;
  const e = SUN_EL + (-0.12 - SUN_EL) * k;
  if (sky) sky.material.uniforms.sunPosition.value.set(SUN_AZ.x * Math.cos(e), Math.sin(e), SUN_AZ.y * Math.cos(e));
  tri(scene.fog.color, DAYC.fog, DUSK.fog, NIGHTC.fog, k); scene.background.copy(scene.fog.color);
  hemi.color.copy(DAYC.hs).lerp(NIGHTC.hs, k); hemi.groundColor.copy(DAYC.hg).lerp(NIGHTC.hg, k);
  hemi.intensity = HEMI_DAY + ((envTex ? 0.75 : 0.9) - HEMI_DAY) * k;
  tri(sun.color, DAYC.sun, DUSK.sun, NIGHTC.sun, k); sun.intensity = SUN_DAY + (0.5 - SUN_DAY) * k;
  if (envTex) scene.environment = k > 0.6 ? (nightEnv || (nightEnv = makeNightEnv()) || envTex) : envTex;
  for (const [m, d, n] of nightMats) m.emissiveIntensity = d + (n - d) * k;
  lampPools.visible = k > 0.02; lampPools.material.opacity = clamp(k * 1.4 - 0.3, 0, 0.9);
  const sk = clamp(k * 2 - 1, 0, 1);
  stars.visible = moon.visible = sk > 0; stars.material.opacity = sk * 0.9; moon.material.opacity = sk;
  if (cloudMat) cloudMat.color.copy(DAYC.cloud).lerp(NIGHTC.cloud, k);
  V.M.head().emissiveIntensity = 1.6 + 2.8 * k; tailBase = 0.7 + 0.9 * k; V.M.tail().emissiveIntensity = tailBase;
  audio.night = k;
}
function setNight(on) {
  nightT = on ? 1 : 0;
  try { localStorage.setItem(TIME_KEY, on ? 'night' : 'day'); } catch (e) { /* ignore */ }
  const b = $('btnTime'); if (b) { b.classList.toggle('on', on); b.innerHTML = on ? '<i class="fa-solid fa-sun"></i>' : '<i class="fa-solid fa-moon"></i>'; b.title = on ? 'Jadikan siang (N)' : 'Jadikan malam (N)'; }
}
function tickNight(dt) {
  if (nightK !== nightT) nightK = nightT > nightK ? Math.min(nightT, nightK + dt * 0.55) : Math.max(nightT, nightK - dt * 0.55);
  if (nightK !== nightApplied) applyNight(nightK);
  if (stars.visible) { stars.position.copy(camera.position); moon.position.copy(camera.position).addScaledVector(MOON_DIR, 230); moon.lookAt(camera.position); }
  beams.visible = nightK > 0.05;
  if (!beams.visible) return;
  beams.material.opacity = clamp(nightK * 1.3 - 0.3, 0, 0.75);
  let i = 0;
  const put = (x, y, a, half, wid) => {
    _bq.setFromAxisAngle(_by, -a);
    _bp.set(X(x + Math.cos(a) * (half - 2)), 0.07, X(y + Math.sin(a) * (half - 2)));
    _bs.set(wid * 4.2, 1, wid * 1.6);
    beams.setMatrixAt(i++, _m.compose(_bp, _bq, _bs));
  };
  put(car.x, car.y, car.a, car.half, X(car.r * 2));
  for (const n of npcs) if (i < 64) put(n.x, n.y, n.a, n.half, X(n.r * 2));
  beams.count = i; beams.instanceMatrix.needsUpdate = true;
}

/* ───────── PEDESTRIANS (walk the pavements, cross at the zebra crossings on red) ───────── */
const PED_OFF = 64;
const pedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
function tint(geo, hex) {
  const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
function joinGeos(list) {
  const norm = list.map(g => (g.index ? g.toNonIndexed() : g));
  const m = ADD.BGU ? ADD.BGU.mergeGeometries(norm, false) : null;
  if (m) return [m];
  return norm;
}
const SKINS = ['#8d5524', '#c68642', '#e0ac69', '#a0662f', '#f1c27d'], HAIRS = ['#111827', '#1f1309', '#3b2414', '#0b0b0b'];
const SHIRTS = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6', '#f8fafc', '#334155', '#eab308'];
const PANTS = ['#1e293b', '#334155', '#1e3a8a', '#44403c', '#0f172a', '#78716c'], HIJABS = ['#be185d', '#0f766e', '#7c3aed', '#f5f5f4', '#1e3a8a', '#b45309'];
function makePed(o) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const at = (geo, col, x, y, z, rz) => { if (rz) geo.rotateZ(rz); geo.translate(x, y, z); return tint(geo, col); };
  const parts = [
    at(B(0.36, 0.7, 0.58), o.shirt, 0, 1.28, 0),
    at(B(0.12, 0.1, 0.12), o.skin, 0, 1.68, 0),
    at(new THREE.SphereGeometry(0.25, 12, 10), o.skin, 0, 1.9, 0)
  ];
  if (o.hijab) {
    parts.push(at(new THREE.SphereGeometry(0.28, 12, 10, Math.PI * 1.28, Math.PI * 1.44), o.hijab, 0, 1.9, 0));   // open at the face (+x)
    parts.push(at(B(0.34, 0.3, 0.56), o.hijab, -0.02, 1.6, 0));
  } else parts.push(at(new THREE.SphereGeometry(0.27, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), o.hair, -0.03, 1.93, 0, 0.35));
  if (o.bag) parts.push(at(B(0.2, 0.46, 0.4), o.bag, -0.28, 1.3, 0));
  for (const geo of joinGeos(parts)) { const m = new THREE.Mesh(geo, pedMat); m.castShadow = true; body.add(m); }
  const limbs = [];
  [[-0.15, 0.93, 0.2, 0.85, o.pants, 'leg'], [0.15, 0.93, 0.2, 0.85, o.pants, 'leg'], [-0.38, 1.6, 0.16, 0.68, o.shirt, 'arm'], [0.38, 1.6, 0.16, 0.68, o.shirt, 'arm']].forEach(([z, y, w, h, col, kind]) => {
    const piv = new THREE.Group(); piv.position.set(0, y, z);
    const lp = [at(B(w, h, w + 0.04), col, 0, -h / 2, 0)];
    if (kind === 'leg') lp.push(at(B(0.3, 0.1, 0.22), '#1f2937', 0.05, -h, 0)); else lp.push(at(B(0.13, 0.13, 0.13), o.skin, 0, -h - 0.04, 0));
    for (const geo of joinGeos(lp)) piv.add(new THREE.Mesh(geo, pedMat));
    body.add(piv); limbs.push(piv);
  });
  g.scale.setScalar(o.scale || 0.62);
  scene.add(g);
  return { g, body, limbs };
}
const peds = [];
{
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const lines = [];
  ROAD_Y.forEach(r => [-1, 1].forEach(side => lines.push({ axis: 'h', road: r, side })));
  ROAD_X.forEach(r => [-1, 1].forEach(side => lines.push({ axis: 'v', road: r, side })));
  const n = quality === 'low' ? 16 : quality === 'high' ? 44 : 32;
  for (let i = 0; i < n; i++) {
    const L = lines[i % lines.length], len = L.axis === 'h' ? W : H, cross = L.axis === 'h' ? ROAD_X : ROAD_Y;
    let s = 0;
    for (let k = 0; k < 20; k++) { s = 30 + Math.random() * (len - 60); if (cross.every(c => Math.abs(s - c) > PED_OFF + 12)) break; }
    const hijab = Math.random() < 0.3;
    const p = { axis: L.axis, road: L.road, side: L.side, s, dir: Math.random() < 0.5 ? 1 : -1, v: 0, spd: 36 + Math.random() * 20,
      mode: 'walk', tgt: null, x: 0, y: 0, a: 0, phase: Math.random() * 6, r: 7, half: 7, offs: [0], hx: 1, hy: 0, stuck: 0 };
    p.mesh = makePed({ skin: pick(SKINS), hair: pick(HAIRS), shirt: pick(SHIRTS), pants: pick(PANTS), hijab: hijab ? pick(HIJABS) : null,
      bag: Math.random() < 0.35 ? pick(['#1d4ed8', '#7c2d12', '#111827', '#be123c']) : null, scale: 0.58 + Math.random() * 0.08 });
    peds.push(p);
  }
}
const pedLat = (p) => p.road + p.side * PED_OFF + p.dir * 2;
function pedPose(p) {
  const lat = pedLat(p);
  if (p.axis === 'h') { p.x = p.s; p.y = lat; p.hx = p.dir; p.hy = 0; p.a = p.dir > 0 ? 0 : Math.PI; }
  else { p.x = lat; p.y = p.s; p.hx = 0; p.hy = p.dir; p.a = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
}
function pedNext(p) {
  const cross = p.axis === 'h' ? ROAD_X : ROAD_Y, len = p.axis === 'h' ? W : H;
  let best = null;
  for (const c of cross) { const cs = c - p.dir * PED_OFF, d = (cs - p.s) * p.dir; if (d > 0.5 && (!best || d < best.d)) best = { s: cs, c, d }; }
  return best || { s: p.dir > 0 ? len - 14 : 14, c: null };
}
// seconds of red already shown / still left for the traffic the pedestrian has to cross
function redWindow(axis, t) {
  const k = t % SIG_T;
  if (axis === 'v') return k < 10 ? [k + 1, 10 - k] : k >= 19 ? [k - 19, 30 - k] : [0, 0];
  return k >= 9 ? [k - 9, 20 - k] : [0, 0];
}
function updatePeds(dt) {
  for (const p of peds) {
    if (p.mode === 'flee') {
      const f = p.flee, dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy);
      if (d < 4) {
        p.axis = f.axis; p.road = f.road; p.side = f.side; p.s = f.axis === 'h' ? p.x : p.y;
        p.dir = Math.random() < 0.5 ? 1 : -1; p.mode = 'walk'; p.flee = null; p.tgt = pedNext(p); pedPose(p);
      } else {
        p.v = 125; p.x += dx / d * p.v * dt; p.y += dy / d * p.v * dt;
        p.a = Math.atan2(dy, dx); p.hx = dx / d; p.hy = dy / d; p.phase += p.v * dt * 0.11;
      }
      continue;
    }
    if (!p.tgt) p.tgt = pedNext(p);
    let target = p.spd;
    if (p.mode === 'wait') {
      const [shown, left] = redWindow(p.axis === 'h' ? 'v' : 'h', simT);
      if (shown > 1.2 && left > 3.6) { p.mode = 'cross'; p.tgt = { s: p.tgt.c + p.dir * PED_OFF, cross: true }; }
      else target = 0;
    }
    if (p.mode === 'cross') target = p.spd * 1.3;
    // keep clear of the player and of each other
    const block = (ox, oy, rr) => {
      const dx = ox - p.x, dy = oy - p.y, f = dx * p.hx + dy * p.hy;
      return f > 0 && f < rr + 16 && Math.abs(dx * -p.hy + dy * p.hx) < rr + 5;
    };
    let blocked = false;
    const ca = Math.cos(car.a), sa = Math.sin(car.a);
    for (const o of car.offs) if (block(car.x + ca * o, car.y + sa * o, car.r)) blocked = true;
    if (onFoot && block(walker.x, walker.y, walker.r)) blocked = true;
    if (!blocked) for (const q of peds) if (q !== p && q.dir === p.dir && q.axis === p.axis && Math.abs(q.x - p.x) < 30 && Math.abs(q.y - p.y) < 30 && block(q.x, q.y, 4)) { blocked = true; break; }
    if (blocked) { target = 0; p.stuck += dt; } else p.stuck = 0;
    if (p.stuck > 4 && p.mode !== 'cross') { p.dir = -p.dir; p.tgt = pedNext(p); p.mode = 'walk'; p.stuck = 0; }   // give up and turn round
    p.v += (target - p.v) * Math.min(1, dt * 6);
    p.s += p.v * p.dir * dt;
    p.phase += p.v * dt * 0.11;
    if ((p.tgt.s - p.s) * p.dir <= 0) {
      p.s = p.tgt.s;
      if (p.tgt.cross) { p.mode = 'walk'; p.tgt = pedNext(p); }
      else if (p.tgt.c == null) { p.dir = -p.dir; p.tgt = pedNext(p); }
      else if (p.mode === 'walk') {
        const r = Math.random();
        if (r < 0.5) p.mode = 'wait';
        else if (r < 0.88) {                                    // turn the corner onto the crossing pavement
          const c = p.tgt.c, oldLat = p.road + p.side * PED_OFF, newSide = -p.dir, newDir = p.side;
          p.axis = p.axis === 'h' ? 'v' : 'h'; p.road = c; p.side = newSide; p.s = oldLat; p.dir = newDir; p.tgt = pedNext(p);
        } else { p.dir = -p.dir; p.tgt = pedNext(p); }
      }
    }
    pedPose(p);
  }
}
function renderPeds() {
  for (const p of peds) {
    const m = p.mesh;
    m.g.position.set(X(p.x), 0, X(p.y)); m.g.rotation.y = -p.a;
    const k = Math.min(1, Math.abs(p.v) / 40), sw = Math.sin(p.phase) * 0.7 * k;
    m.limbs[0].rotation.z = sw; m.limbs[1].rotation.z = -sw; m.limbs[2].rotation.z = -sw * 0.8; m.limbs[3].rotation.z = sw * 0.8;
    m.body.position.y = Math.abs(Math.sin(p.phase)) * 0.05 * k;
  }
}
peds.forEach(pedPose);

/* ───────── BEACH (south of the city, through the gaps in the hedge) ───────── */
const beach = (() => {
  const BW = W + 1600, x0 = -800, y0 = H, y1 = SHORE + 80;
  const sandTex = canvasTex(1024, 256, (g, w, h) => {
    g.fillStyle = '#ead6a6'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,250,235' : '170,140,90'},${0.08 + Math.random() * 0.12})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    const wet = h * (SHORE - 30 - y0) / (y1 - y0);
    const gr = g.createLinearGradient(0, wet - 26, 0, h); gr.addColorStop(0, 'rgba(160,125,75,0)'); gr.addColorStop(0.25, 'rgba(160,125,75,0.55)'); gr.addColorStop(1, 'rgba(120,95,60,0.7)');
    g.fillStyle = gr; g.fillRect(0, wet - 26, w, h);
  });
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(X(BW), X(y1 - y0)), new THREE.MeshStandardMaterial({ map: sandTex, roughness: 1 }));
  sand.rotation.x = -Math.PI / 2; sand.position.set(X(x0 + BW / 2), 0.002, X((y0 + y1) / 2)); sand.receiveShadow = true; scene.add(sand);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(X(BW + 6000), 420), new THREE.MeshStandardMaterial({ color: '#1f8fc4', roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.9 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(X(W / 2), 0.03, X(SHORE) + 210); scene.add(sea);
  const foamTex = canvasTex(512, 32, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { g.fillStyle = 'rgba(31,143,196,0.5)'; g.beginPath(); g.arc(Math.random() * w, h / 2 + (Math.random() - 0.5) * 10, 2 + Math.random() * 5, 0, 7); g.fill(); }
  });
  foamTex.wrapS = THREE.RepeatWrapping; foamTex.repeat.set(30, 1);
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(X(BW), 2.2), new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, depthWrite: false }));
  foam.rotation.x = -Math.PI / 2; foam.position.set(X(x0 + BW / 2), 0.045, X(SHORE)); scene.add(foam);

  // wooden boardwalks through the hedge gaps
  const plank = mat('#a87b4f', { roughness: 0.9 });
  for (const [a, b] of BEACH_GAPS) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(X(b - a - 70), 0.06, X(110)), plank);
    p.position.set(X((a + b) / 2), 0.03, X(H + 20)); p.receiveShadow = true; scene.add(p);
  }
  // the pier
  const pier = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(X(PIER.w), 0.16, X(PIER.h)), plank); deck.position.set(0, 0.36, 0); pier.add(deck);
  const post = new THREE.CylinderGeometry(0.12, 0.12, 1.6, 8), postM = mat('#6b4a2b');
  for (let i = 0; i <= 8; i++) [-1, 1].forEach(s => {
    const z = -X(PIER.h) / 2 + X(PIER.h) * i / 8;
    const p = new THREE.Mesh(post, postM); p.position.set(s * (X(PIER.w) / 2 - 0.1), 0.3, z); pier.add(p);
    const top = new THREE.Mesh(post, postM); top.scale.y = 0.5; top.position.set(s * (X(PIER.w) / 2 - 0.1), 0.85, z); pier.add(top);
  });
  [-1, 1].forEach(s => { const r = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, X(PIER.h)), postM); r.position.set(s * (X(PIER.w) / 2 - 0.1), 1.2, 0); pier.add(r); });
  pier.position.set(X(PIER.x + PIER.w / 2), 0, X(PIER.y + PIER.h / 2)); shadowAll(pier); scene.add(pier);

  // palms
  const trunkG = new THREE.CylinderGeometry(0.14, 0.24, 6, 8); trunkG.translate(0, 3, 0);
  const trunkM = mat('#8b6b43', { roughness: 0.95 }), frondM = mat('#2f8f3a', { roughness: 0.8, side: THREE.DoubleSide });
  const frondG = new THREE.PlaneGeometry(2.8, 0.7); frondG.translate(1.4, 0, 0);
  const palm = (x, y, s) => {
    const g = new THREE.Group(), lean = (Math.random() - 0.5) * 0.35;
    const t = new THREE.Mesh(trunkG, trunkM); t.rotation.z = lean; g.add(t);
    const crown = new THREE.Group(); crown.position.set(-Math.sin(lean) * 6, Math.cos(lean) * 6, 0); g.add(crown);
    for (let i = 0; i < 7; i++) { const f = new THREE.Mesh(frondG, frondM); f.rotation.set(0, i / 7 * Math.PI * 2, -0.45); crown.add(f); }
    g.position.set(X(x), 0, X(y)); g.rotation.y = Math.random() * 6; g.scale.setScalar(s); shadowAll(g); scene.add(g);
    circles.push({ x, y, r: 6 });
  };
  // umbrellas, towels and loungers
  const towelCols = ['#ef4444', '#3b82f6', '#f59e0b', '#22c55e', '#ec4899', '#8b5cf6'];
  const umbrella = (x, y, col) => {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), mat('#f8fafc')); pole.position.y = 1.2; g.add(pole);
    const top = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.6, 10, 1, true), mat(col, { side: THREE.DoubleSide })); top.position.y = 2.3; g.add(top);
    const towel = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.02, 1.9), mat(towelCols[Math.floor(Math.random() * 6)])); towel.position.set(1.1, 0.02, 0.4); g.add(towel);
    const chair = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 1.2), mat('#f8fafc')); seat.position.y = 0.35; chair.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.7), mat('#f8fafc')); back.position.set(0, 0.6, -0.75); back.rotation.x = -0.9; chair.add(back);
    chair.position.set(-1.1, 0, 0.3); g.add(chair);
    g.position.set(X(x), 0, X(y)); g.rotation.y = Math.random() * 0.6 - 0.3; shadowAll(g); scene.add(g);
    circles.push({ x, y, r: 5 }, { x: x - 22, y: y + 6, r: 10 });
    return { x: X(x) + 1.1, z: X(y) + 0.4 };
  };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const people = [];
  const person = (x, z, lying) => {
    const m = makePed({ skin: pick(SKINS), hair: pick(HAIRS), shirt: pick(SHIRTS), pants: pick(PANTS), scale: 0.6 });
    m.g.position.set(x, lying ? 0.13 : 0, z);
    if (lying) { m.g.rotation.y = Math.PI / 2 + (Math.random() - 0.5) * 0.4; m.body.rotation.z = Math.PI / 2; m.body.position.x = 1; }
    else m.g.rotation.y = Math.random() * 6;
    people.push({ m, lying, ph: Math.random() * 6 });
  };
  const N = quality === 'low' ? 0.5 : 1;
  for (let x = 120; x < W - 60; x += 230) {
    if (Math.abs(x - (PIER.x + PIER.w / 2)) < 110) continue;
    const px = x + (Math.random() - 0.5) * 60;
    if (!BEACH_GAPS.some(([a, b]) => px > a - 20 && px < b + 20) && ROAD_X.every(rx => Math.abs(px - rx) > 170)) palm(px, H + 60 + Math.random() * 40, 0.85 + Math.random() * 0.35);
    if (Math.random() < 0.85 * N) {
      const ux = x + 90 + Math.random() * 40, uy = SHORE - 130 + Math.random() * 50;
      if (Math.abs(ux - (PIER.x + PIER.w / 2)) < 90 || BEACH_GAPS.some(([a, b]) => ux > a && ux < b && uy < H + 140)) continue;
      const tw = umbrella(ux, uy, pick(['#ef4444', '#f59e0b', '#0ea5e9', '#22c55e', '#ec4899']));
      if (Math.random() < 0.8) person(tw.x, tw.z, true);
    }
  }
  // people standing around / at the water's edge
  for (let i = 0; i < 14 * N; i++) {
    const x = 160 + Math.random() * (W - 320), y = SHORE - 20 - Math.random() * 120;
    if (Math.abs(x - (PIER.x + PIER.w / 2)) < 60) continue;
    person(X(x), X(y), false); circles.push({ x, y, r: 6 });
  }
  // lifeguard tower
  {
    const g = new THREE.Group(), wood = mat('#f8fafc'), red = mat('#dc2626');
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.15, 3, 0.15), wood); l.position.set(a * 0.8, 1.5, b * 0.8); g.add(l); });
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 2.2), red); cab.position.y = 3.6; g.add(cab);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.8, 0.8, 4), wood); roof.position.y = 4.6; roof.rotation.y = Math.PI / 4; g.add(roof);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5), mat('#facc15', { side: THREE.DoubleSide })); flag.position.set(0.4, 5.6, 0); g.add(flag);
    const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4), wood); fp.position.y = 5.3; g.add(fp);
    g.position.set(X(1000), 0, X(SHORE - 110)); shadowAll(g); scene.add(g);
    circles.push({ x: 1000, y: SHORE - 110, r: 26 });
  }
  // volleyball net
  {
    const g = new THREE.Group(), pm = mat('#f8fafc');
    [-1, 1].forEach(s => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6), pm); p.position.set(s * 3.5, 1.3, 0); g.add(p); circles.push({ x: 1900 + s * 70, y: SHORE - 150, r: 4 }); });
    const net = new THREE.Mesh(new THREE.PlaneGeometry(7, 0.9), new THREE.MeshStandardMaterial({ color: '#111827', transparent: true, opacity: 0.55, side: THREE.DoubleSide })); net.position.y = 2.1; g.add(net);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), mat('#facc15')); ball.position.set(1.5, 0.2, 2); g.add(ball);
    g.position.set(X(1900), 0, X(SHORE - 150)); shadowAll(g); scene.add(g);
  }
  // a boat bobbing offshore
  const boat = new THREE.Group();
  {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(5, 0.9, 1.8), mat('#f8fafc')); hull.position.y = 0.3; boat.add(hull);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.04, 0.2, 1.84), mat('#1d4ed8')); stripe.position.y = 0.5; boat.add(stripe);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 1.3), mat('#e2e8f0')); cab.position.set(-0.6, 1.2, 0); boat.add(cab);
    boat.position.set(X(1700), 0, X(SHORE + 240)); shadowAll(boat); scene.add(boat);
  }
  // sign at the main gap
  {
    const tex = canvasTex(512, 128, (g, w, h) => {
      g.fillStyle = '#0ea5e9'; rrect(g, 4, 4, w - 8, h - 8, 26); g.fill(); g.lineWidth = 8; g.strokeStyle = '#0f172a'; g.stroke();
      g.fillStyle = '#fff'; g.font = 'bold 58px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🏖️ PANTAI MIRHAN', w / 2, h / 2 + 4);
    });
    const g = new THREE.Group();
    const board = new THREE.Mesh(new THREE.BoxGeometry(5, 1.25, 0.12), [mat('#0f172a'), mat('#0f172a'), mat('#0f172a'), mat('#0f172a'), new THREE.MeshStandardMaterial({ map: tex }), new THREE.MeshStandardMaterial({ map: tex })]);
    board.position.y = 2.6; g.add(board);
    [-1, 1].forEach(s => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.14), mat('#6b4a2b')); p.position.set(s * 2, 1.1, 0); g.add(p); });
    const [a, b] = BEACH_GAPS[0];
    g.position.set(X((a + b) / 2), 0, X(H + 120)); g.rotation.y = Math.PI; shadowAll(g); scene.add(g);
    circles.push({ x: (a + b) / 2 - 40, y: H + 120, r: 4 }, { x: (a + b) / 2 + 40, y: H + 120, r: 4 });
  }
  function tick(t) {
    foamTex.offset.x = (t * 0.00002) % 1;
    foam.position.z = X(SHORE) + Math.sin(t * 0.0011) * 0.5;
    foam.material.opacity = 0.75 + Math.sin(t * 0.0011 + 1) * 0.2;
    boat.position.y = Math.sin(t * 0.0013) * 0.12; boat.rotation.z = Math.sin(t * 0.0009) * 0.05; boat.rotation.x = Math.sin(t * 0.0011) * 0.04;
    for (const p of people) if (!p.lying) { p.m.limbs[2].rotation.z = Math.sin(t * 0.002 + p.ph) * 0.25; p.m.body.rotation.y = Math.sin(t * 0.0006 + p.ph) * 0.3; }
  }
  return { tick };
})();
const onPier = (x, y) => x > PIER.x - 2 && x < PIER.x + PIER.w + 2 && y > PIER.y && y < PIER.y + PIER.h;

/* ───────── TOUR (a short guided route for first-time visitors) ───────── */
const TOUR_KEY = 'mirhan-tour';
const TOUR = ['about', 'experience', 'portfolio', 'certificates'];
let tour = (() => { try { const t = JSON.parse(localStorage.getItem(TOUR_KEY)); if (t && Array.isArray(t.done)) return t; } catch (e) { /* ignore */ } return { done: [], closed: false, min: innerWidth < 640 }; })();
let tourTarget = null;
const guide = (() => {
  const sh = new THREE.Shape();
  sh.moveTo(0.9, 0); sh.lineTo(-0.3, 0.75); sh.lineTo(-0.05, 0); sh.lineTo(-0.3, -0.75); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.18, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 });
  geo.rotateX(Math.PI / 2);
  const arrow = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#facc15', emissiveIntensity: 0.9, roughness: 0.4 }));
  arrow.castShadow = true; arrow.visible = false; scene.add(arrow);
  const beamTex = canvasTex(4, 128, (g, w, h) => { const r = g.createLinearGradient(0, h, 0, 0); r.addColorStop(0, 'rgba(253,224,71,0.95)'); r.addColorStop(1, 'rgba(253,224,71,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 34, 20, 1, true), new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
  beam.visible = false; scene.add(beam);
  return { arrow, beam };
})();

const SKID_N = 500;
const skidGeo = new THREE.PlaneGeometry(0.34, 0.34); skidGeo.rotateX(-Math.PI / 2);
const skidMesh = new THREE.InstancedMesh(skidGeo, new THREE.MeshBasicMaterial({ color: '#111111', transparent: true, opacity: 0.32, depthWrite: false }), SKID_N);
skidMesh.count = 0; skidMesh.frustumCulled = false; scene.add(skidMesh);
let skidI = 0;
const _m = new THREE.Matrix4();
function addSkid(px, py) {
  skidMesh.setMatrixAt(skidI, _m.makeTranslation(X(px), 0.03, X(py)));
  skidI = (skidI + 1) % SKID_N; skidMesh.count = Math.min(SKID_N, skidMesh.count + 1); skidMesh.instanceMatrix.needsUpdate = true;
}

/* ───────── INPUT ───────── */
const keys = {};
const joy = { active: false, x: 0, y: 0, id: null };
let state = 'intro', nearB = null, viewMode = 0, camDist = 11, camDistT = 11, camBlend = 1, ready = false;
setPlayerVehicle(playerChoice.id, playerChoice.color);

const typing = () => { const t = document.activeElement; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'); };
window.addEventListener('keydown', (e) => {
  if (typing()) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') {
    if (document.querySelector('.cert-box:not([hidden])')) return;     // certificates.js closes its own lightbox
    if (!$('exhibit').hidden) { closeExhibit(); return; }
    if (!$('raceResult').hidden) return;
    if (state === 'garage') { closeGarage(); return; }
    if (state === 'room') closeRoom(); else if (state === 'travel') closeTravel();
    else if (state === 'scene' && active && active.escape) active.escape();
    return;
  }
  if (state === 'intro' && (k === 'enter' || k === ' ') && ready) { e.preventDefault(); startGame(); return; }
  if (state === 'scene' && active) {
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    keys[k] = true; keys[e.code] = true;
    if (!e.repeat && active.key) active.key(k, e.code);
    return;
  }
  if (state !== 'drive') return;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys[k] = true; keys[e.code] = true;
  if (e.repeat) return;
  const keyE = k === 'e' || e.code === 'KeyE' || k === 'enter';
  if (keyE && nearCar) toggleFoot();     // boarding wins when standing at the car
  else if (keyE && nearVeh) useNearVehicle();
  else if (keyE && nearB) enterBuilding(nearB);
  if (onFoot && (k === ' ' || e.code === 'Space')) jump();
  if (k === 'f' || e.code === 'KeyF') toggleFoot();
  if (k === 'm' || e.code === 'KeyM') openTravel();
  if (k === 'c' || e.code === 'KeyC') toggleView();
  if (k === 'g' || e.code === 'KeyG') openGarage();
  if (k === 'n' || e.code === 'KeyN') setNight(!nightT);
  if ((k === 'h' || e.code === 'KeyH') && !onFoot) audio.horn(true, engineKind());
}, true);
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; keys[e.code] = false; if (e.code === 'KeyH') audio.horn(false); });
window.addEventListener('pointerdown', () => audio.unlock(), true);
window.addEventListener('keydown', () => audio.unlock(), true);
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; audio.horn(false); });
canvas.addEventListener('wheel', (e) => { if (state === 'drive' || state === 'scene') { e.preventDefault(); zoomBy(e.deltaY * 0.01); } }, { passive: false });

/* free camera: drag (mouse or one finger) to look around, pinch / wheel to zoom.
   It drifts back behind the vehicle a moment after you let go and drive on. */
const orbit = { yaw: 0, pitch: 0, zoom: 1, drag: false, last: -1e9 };
const ptrs = new Map(); let pinch0 = 0;
function zoomBy(d) { if (state === 'drive') camDistT = clamp(camDistT + d, 6, 30); else orbit.zoom = clamp(orbit.zoom + d * 0.08, 0.55, 2.2); }
canvas.addEventListener('pointerdown', (e) => {
  if (state !== 'drive' && state !== 'scene') return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  orbit.drag = true; orbit.last = performance.now();
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); }
});
canvas.addEventListener('pointermove', (e) => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  orbit.last = performance.now();
  if (ptrs.size === 1) {
    orbit.yaw = wrapAng(orbit.yaw - dx * 0.0065); orbit.pitch = clamp(orbit.pitch + dy * 0.004, -0.38, 0.95);
    if (Math.abs(dx) + Math.abs(dy) > 1) canvas.style.cursor = 'grabbing';
  } else if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch0) zoomBy((pinch0 - d) * 0.04); pinch0 = d;
  }
});
const endPtr = (e) => { ptrs.delete(e.pointerId); pinch0 = 0; orbit.last = performance.now(); if (!ptrs.size) { orbit.drag = false; canvas.style.cursor = ''; } };
canvas.addEventListener('pointerup', endPtr);
canvas.addEventListener('pointercancel', endPtr);
function resetOrbit() { orbit.yaw = 0; orbit.pitch = 0; orbit.zoom = 1; }

function toggleView() { viewMode = 1 - viewMode; camBlend = 0; $('btnView').classList.toggle('on', viewMode === 1); }
$('btnView').addEventListener('click', toggleView);

const joyEl = $('joy'), knob = $('joyKnob');
function joyMove(e) {
  const r = joyEl.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2, max = r.width / 2 - 14;
  let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
  if (d > max) { dx = dx / d * max; dy = dy / d * max; }
  joy.x = dx / max; joy.y = dy / max;
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
}
joyEl.addEventListener('pointerdown', (e) => { joy.active = true; joy.id = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyMove(e); });
joyEl.addEventListener('pointermove', (e) => { if (joy.active && e.pointerId === joy.id) joyMove(e); });
function joyEnd() { joy.active = false; joy.x = joy.y = 0; knob.style.transform = ''; }
joyEl.addEventListener('pointerup', joyEnd);
joyEl.addEventListener('pointercancel', joyEnd);

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function buildingAt(cx, cy) {
  ndc.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(buildingMeshes, true).find(h => !h.object.isSprite);
  return hit ? hit.object.userData.b : null;
}
let downAt = null, hoverT = 0;
canvas.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  if (state !== 'drive' || !downAt || e.pointerType === 'touch') return;
  if (Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
  const b = buildingAt(e.clientX, e.clientY); if (b) travelTo(b);
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' || performance.now() - hoverT < 90) return; hoverT = performance.now();
  canvas.style.cursor = state === 'drive' && buildingAt(e.clientX, e.clientY) ? 'pointer' : '';
});

/* ───────── PHYSICS ───────── */
const inLake = (x, y) => { const dx = (x - lake.x) / lake.rx, dy = (y - lake.y) / lake.ry; return dx * dx + dy * dy < 1; };

function readInput() {
  let throttle = 0, steer = 0;
  if (keys['w'] || keys['arrowup'] || keys.KeyW) throttle += 1;
  if (keys['s'] || keys['arrowdown'] || keys.KeyS) throttle -= 1;
  if (keys['a'] || keys['arrowleft'] || keys.KeyA) steer -= 1;
  if (keys['d'] || keys['arrowright'] || keys.KeyD) steer += 1;
  const hand = !!(keys[' '] || keys.Space);
  let run = !!(keys.shift || keys.ShiftLeft || keys.ShiftRight);
  if (joy.active) {
    if (Math.abs(joy.x) > 0.12) steer = clamp(joy.x * 1.3, -1, 1);
    if (Math.abs(joy.y) > 0.15) throttle = clamp(-joy.y * 1.2, -1, 1);
    if (Math.hypot(joy.x, joy.y) > 0.9) run = true;
  }
  return { throttle, steer, hand, run };
}
function clearKeys() { for (const k in keys) keys[k] = false; joyEnd(); }

const onPaved = (x, y) => {
  for (const ry of ROAD_Y) if (Math.abs(y - ry) < RW / 2 + SW + 4) return true;
  for (const rx of ROAD_X) if (Math.abs(x - rx) < RW / 2 + SW + 4) return true;
  for (const b of BUILDINGS) if (inRect(x, y, b.zone, 6)) return true;
  if (inRect(x, y, parking, 4) || inRect(x, y, { x: 2540, y: 1220, w: 360, h: 160 }, 0)) return true;
  if (Math.hypot(x - tron.x, y - tron.y) < 165 || Math.hypot(x - fountain.x, y - fountain.y) < 100) return true;
  return false;
};

function updateWalker(dt) {
  let throttle = 0, steer = 0, run = false;
  if (state === 'drive') ({ throttle, steer, run } = readInput());
  const max = run ? 175 : 80;
  walker.run += ((run && throttle > 0 ? 1 : 0) - walker.run) * Math.min(1, dt * 6);
  walker.a = wrapAng(walker.a + steer * (walker.z > 0 ? 1.6 : 2.9) * dt);
  const target = throttle * (throttle < 0 ? max * 0.55 : max);
  walker.v += (target - walker.v) * Math.min(1, dt * (walker.z > 0 ? 1.5 : 10));
  if (walker.z > 0 || walker.vz > 0) {
    walker.vz -= 16 * dt; walker.z += walker.vz * dt;
    if (walker.z <= 0) { walker.z = 0; walker.vz = 0; audio.step(true); }
  }
  walker.x += Math.cos(walker.a) * walker.v * dt; walker.y += Math.sin(walker.a) * walker.v * dt;
  const ph0 = Math.floor(walker.phase / Math.PI);
  walker.phase += Math.abs(walker.v) * dt * 0.11;
  if (Math.floor(walker.phase / Math.PI) !== ph0 && Math.abs(walker.v) > 15 && walker.z === 0) audio.step(run);
  // collisions: buildings, trees/poles, traffic, the parked vehicle, city edge
  const r = walker.r, push = (nx, ny, pen) => { walker.x += nx * pen; walker.y += ny * pen; };
  for (const s of solids) {
    const qx = clamp(walker.x, s.x, s.x + s.w), qy = clamp(walker.y, s.y, s.y + s.h);
    const dx = walker.x - qx, dy = walker.y - qy, d = Math.hypot(dx, dy);
    if (d < r) { if (d === 0) push(0, 1, r); else push(dx / d, dy / d, r - d); }
  }
  for (const c of circles) {
    const dx = walker.x - c.x, dy = walker.y - c.y, m = r + c.r;
    if (Math.abs(dx) > m || Math.abs(dy) > m) continue;
    const d = Math.hypot(dx, dy); if (d < m && d > 0) push(dx / d, dy / d, m - d);
  }
  const bodies = npcs.concat(peds, abandoned, [{ x: car.x, y: car.y, hx: Math.cos(car.a), hy: Math.sin(car.a), offs: car.offs, r: car.r }]);
  for (const n of bodies) {
    if (Math.abs(n.x - walker.x) > 160 || Math.abs(n.y - walker.y) > 160) continue;
    for (const k of n.offs) {
      const dx = walker.x - (n.x + n.hx * k), dy = walker.y - (n.y + n.hy * k), d = Math.hypot(dx, dy), m = r + n.r;
      if (d < m && d > 0) push(dx / d, dy / d, m - d);
    }
  }
  if (inLake(walker.x, walker.y)) { const dx = walker.x - lake.x, dy = walker.y - lake.y, d = Math.hypot(dx / lake.rx, dy / lake.ry) || 1; walker.x = lake.x + dx / d * 1.01; walker.y = lake.y + dy / d * 1.01; }
  walker.x = clamp(walker.x, 10, W - 10); walker.y = clamp(walker.y, 10, PIER.y + PIER.h - 8);
  if (walker.y > SHORE + 25) {                       // only the pier goes out over the sea
    if (walker.x > PIER.x - 6 && walker.x < PIER.x + PIER.w + 6) walker.x = clamp(walker.x, PIER.x + 8, PIER.x + PIER.w - 8);
    else walker.y = SHORE + 25;
  }
}

function update(dt) {
  let throttle = 0, steer = 0, hand = false;
  if (state === 'drive' && !onFoot) ({ throttle, steer, hand } = readInput());
  if (onFoot) { hand = true; updateWalker(dt); }
  const st = car.st;
  const wet = inLake(car.x, car.y), rough = !st.offroad && !wet && !onPaved(car.x, car.y);
  const MAXF = wet ? (st.offroad ? st.max * 0.7 : 120) : rough ? st.max * 0.72 : st.max;
  const MAXR = -200, ACC = st.acc, BRAKE = 950, FRIC = wet && !st.offroad ? 600 : rough ? 320 : 240;
  car.brake = (throttle < 0 && car.v > 20) || (throttle > 0 && car.v < -20) || hand;
  if (throttle > 0) car.v += (car.v < 0 ? BRAKE : ACC * (1 - clamp(car.v / (MAXF * 1.12), 0, 0.85))) * throttle * dt;
  else if (throttle < 0) car.v -= (car.v > 0 ? BRAKE : ACC * 0.6) * -throttle * dt;
  else { const f = FRIC * dt; car.v = Math.abs(car.v) <= f ? 0 : car.v - Math.sign(car.v) * f; }
  if (hand) { const f = 700 * dt; car.v = Math.abs(car.v) <= f ? 0 : car.v - Math.sign(car.v) * f; }
  if (car.v > MAXF) car.v = Math.max(MAXF, car.v - 600 * dt);
  car.v = Math.max(car.v, MAXR);

  car.steer += (steer - car.steer) * Math.min(1, dt * 10);
  const grip = clamp(Math.abs(car.v) / 160, 0, 1) * (1 - clamp((Math.abs(car.v) - 520) / 1000, 0, 0.3));
  car.a = wrapAng(car.a + car.steer * (hand ? st.turn * 1.45 : st.turn) * grip * Math.sign(car.v) * dt);
  car.x += Math.cos(car.a) * car.v * dt;
  car.y += Math.sin(car.a) * car.v * dt;
  collide();

  if (Math.abs(car.v) > 250 && (Math.abs(car.steer) > 0.75 || hand)) {
    const bx = car.x - Math.cos(car.a) * (car.half - 8), by = car.y - Math.sin(car.a) * (car.half - 8);
    if (st.lean) addSkid(bx, by);
    else { const px = -Math.sin(car.a) * (car.r - 4), py = Math.cos(car.a) * (car.r - 4); addSkid(bx + px, by + py); addSkid(bx - px, by - py); }
  }
  simT += dt;
  updateTraffic(dt);
  updatePeds(dt);
  nearB = null;
  const P = me();
  if (state === 'drive') { for (const b of BUILDINGS) if (inRect(P.x, P.y, b.zone, 0)) nearB = b; if (inRect(P.x, P.y, gate.zone, 0)) nearB = gate; }
  nearCar = onFoot && Math.hypot(walker.x - car.x, walker.y - car.y) < car.half + 30;
  nearVeh = null;
  if (onFoot && !nearCar && state === 'drive') {
    let bd = 1e9;
    const test = (o, isNpc) => {
      if (Math.abs(o.x - walker.x) > 160 || Math.abs(o.y - walker.y) > 160) return;
      const ca = o.hx != null ? o.hx : Math.cos(o.a), sa = o.hy != null ? o.hy : Math.sin(o.a);
      for (const k of o.offs) { const d = Math.hypot(walker.x - (o.x + ca * k), walker.y - (o.y + sa * k)) - o.r; if (d < (isNpc ? 30 : 22) && d < bd) { bd = d; nearVeh = o; } }
    };
    for (const n of npcs) test(n, true);
    for (const o of abandoned) test(o, false);
  }
  updatePrompt();
}

/* traffic: keep lane, stop at red lights and behind anything ahead (including the player) */
function updateTraffic(dt) {
  for (const n of npcs) {
    let target = n.cruise;
    // signal ahead
    const front = n.s + n.dir * n.half, junctions = n.axis === 'h' ? ROAD_X : ROAD_Y;
    let dStop = 1e9;
    for (const c of junctions) { const d = ((c - n.dir * STOP) - front) * n.dir; if (d > -3 && d < dStop) dStop = d; }
    const light = lightFor(n.axis, simT);
    if (light !== 'g' && dStop < 170 && !(light === 'y' && dStop < 28)) target = Math.min(target, Math.max(0, dStop - 3) * 1.7);
    // anything in front
    const look = (o, oh) => {
      const dx = o.x - n.x, dy = o.y - n.y, fwd = dx * n.hx + dy * n.hy;
      if (fwd <= 0 || fwd > 260) return false;
      if (Math.abs(dx * -n.hy + dy * n.hx) > (n.bike ? 15 : 22) + (o.r || 12) * 0.6) return false;
      const gap = fwd - n.half - oh;
      target = Math.min(target, Math.max(0, (gap - 12) * 1.9));
      return gap < 90;
    };
    for (const o of npcs) if (o !== n) look(o, o.half);
    // a parked / stopped player (or a car left behind) gets overtaken after a short wait instead of blocking the lane forever
    if (onFoot) look(walker, walker.half);
    let blocker = look(car, car.half) && Math.abs(car.v) < 25 ? car : null;
    for (const o of abandoned) if (look(o, o.half) && !blocker) blocker = o;
    if (n.hold > 0) { n.hold -= dt; target = 0; }       // waved down by the player
    n.blockT = blocker ? (n.blockT || 0) + dt : 0;
    const kerb = n.axis === 'h' ? -n.dir : n.dir;
    if (n.blockT > 1.8) { n.shiftT = -kerb * 46; n.blocker = blocker; }
    const B = n.blocker || car, pdx = B.x - n.x, pdy = B.y - n.y, pf = pdx * n.hx + pdy * n.hy;
    if (n.shiftT && (pf < -(n.half + B.half + 16) || Math.abs(pf) > 300)) { n.shiftT = 0; n.blocker = null; }
    n.shift = (n.shift || 0) + ((n.shiftT || 0) - (n.shift || 0)) * Math.min(1, dt * 2.2);
    const acc = n.bike ? 320 : n.id === 'bus' || n.id === 'truck' ? 140 : 230;
    n.v = n.v < target ? Math.min(target, n.v + acc * dt) : Math.max(target, n.v - 650 * dt);
    n.s += n.v * n.dir * dt;
    if (n.s > n.len + 90) n.s = -90; else if (n.s < -90) n.s = n.len + 90;   // through the tunnels at the city edge
    npcPose(n);
  }
}

let thudAt = 0;
function bump(nx, ny, pen, soft) {
  car.x += nx * pen; car.y += ny * pen;
  const into = Math.cos(car.a) * nx + Math.sin(car.a) * ny;   // <0 when driving into the obstacle
  if (car.v * into < -0.35 * Math.abs(car.v)) {
    if (Math.abs(car.v) > 120 && performance.now() - thudAt > 350) { thudAt = performance.now(); audio.thud(Math.min(1, Math.abs(car.v) / 500) * (soft ? 0.6 : 1)); }
    car.v *= soft ? 0.5 : -0.25;
  }
}
function collide() {
  const r = car.r, ca = Math.cos(car.a), sa = Math.sin(car.a);
  for (const o of car.offs) {
    const px = car.x + ca * o, py = car.y + sa * o;
    for (const s of solids) {
      const qx = clamp(px, s.x, s.x + s.w), qy = clamp(py, s.y, s.y + s.h);
      const dx = px - qx, dy = py - qy, d = Math.hypot(dx, dy);
      if (d < r) { if (d === 0) bump(0, 1, r); else bump(dx / d, dy / d, r - d); }
    }
    for (const c of circles) {
      const dx = px - c.x, dy = py - c.y, m = r + c.r;
      if (Math.abs(dx) > m || Math.abs(dy) > m) continue;
      const d = Math.hypot(dx, dy);
      if (d < m && d > 0) bump(dx / d, dy / d, m - d);
    }
    for (const n of npcs) {
      if (Math.abs(n.x - px) > 160 || Math.abs(n.y - py) > 160) continue;
      for (const k of n.offs) {
        const qx = n.x + n.hx * k, qy = n.y + n.hy * k;
        const dx = px - qx, dy = py - qy, d = Math.hypot(dx, dy), m = r + n.r;
        if (d < m && d > 0) bump(dx / d, dy / d, m - d, true);
      }
    }
    for (const n of abandoned) {
      if (Math.abs(n.x - px) > 160 || Math.abs(n.y - py) > 160) continue;
      for (const k of n.offs) {
        const dx = px - (n.x + n.hx * k), dy = py - (n.y + n.hy * k), d = Math.hypot(dx, dy), m = r + n.r;
        if (d < m && d > 0) bump(dx / d, dy / d, m - d, true);
      }
    }
    {
      const qx = clamp(px, PIER.x, PIER.x + PIER.w), qy = clamp(py, PIER.y, PIER.y + PIER.h);
      const dx = px - qx, dy = py - qy, d = Math.hypot(dx, dy);
      if (d < r) { if (d === 0) bump(0, -1, r); else bump(dx / d, dy / d, r - d); }
    }
    for (const q of peds) {
      if (Math.abs(q.x - px) > 40 || Math.abs(q.y - py) > 40) continue;
      const dx = px - q.x, dy = py - q.y, d = Math.hypot(dx, dy), m = r + q.r;
      if (d < m && d > 0) bump(dx / d, dy / d, m - d, true);
    }
  }
  const e = car.half * 0.6 + 4;
  if (car.x < e) bump(1, 0, e - car.x);
  if (car.y < e) bump(0, 1, e - car.y);
  if (car.x > W - e) bump(-1, 0, car.x - (W - e));
  if (car.y > SHORE - e) bump(0, -1, car.y - (SHORE - e));
}

/* ───────── RENDER ───────── */
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  canvas.style.width = innerWidth + 'px'; canvas.style.height = innerHeight + 'px';
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 0.8 ? 70 : 55;
  camera.updateProjectionMatrix();
  if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); }
}
window.addEventListener('resize', resize);
resize();

const camPos = new THREE.Vector3(X(W / 2), 80, X(H / 2) + 90);
const camLook = new THREE.Vector3(X(W / 2), 0, X(H / 2));
const _v = new THREE.Vector3(), _l = new THREE.Vector3();
let camYaw = 0;

function placeCar(mesh, x, y, a, v, steer, dt) {
  mesh.position.set(X(x), 0, X(y));
  mesh.rotation.y = -a;
  const spin = (v * S) / (mesh.userData.wr || 0.3) * dt;
  mesh.userData.wheels.forEach(w => { w.rotation.z -= spin; });
  mesh.userData.front.forEach(p => { p.rotation.y = -steer * 0.45; });
}

// brake lights, police lights and body roll (bikes lean into the turn, cars roll outward)
function styleVehicle(mesh, c, t, dt) {
  const ud = mesh.userData, st = c.st || {};
  if (ud.brake) ud.brake.emissiveIntensity = c.brake ? 3 : tailBase;
  if (ud.siren) { const on = Math.floor(t / 170) % 2; ud.siren[0].emissiveIntensity = on ? 2.6 : 0.15; ud.siren[1].emissiveIntensity = on ? 0.15 : 2.6; }
  const k = clamp(Math.abs(c.v) / 500, 0, 1);
  const target = st.lean ? c.steer * k * st.lean * 1.6 : -c.steer * k * 0.05;
  ud.roll = (ud.roll || 0) + (target - (ud.roll || 0)) * Math.min(1, dt * 8);
  ud.body.forEach(m => { m.rotation.x = ud.roll; });
}

// pull the chase camera in front of any building between it and the car
function keepCamOutside(v, cx, cz) {
  const dx = v.x - cx, dz = v.z - cz;
  let k = 1;
  for (let i = 1; i <= 24; i++) {
    const f = i / 24, px = (cx + dx * f) / S, py = (cz + dz * f) / S, y = 1.4 + (v.y - 1.4) * f;
    let hit = false;
    for (const b of BUILDINGS) if (y < b.ht + 2 && inRect(px, py, b, 10)) { hit = true; break; }
    if (hit) { k = Math.max(0.12, (i - 1) / 24); break; }
  }
  if (k < 1) v.set(cx + dx * k, 1.4 + (v.y - 1.4) * k + (1 - k) * 2.5, cz + dz * k);
  if (v.y < 0.7) v.y = 0.7;
}

function render(dt, t) {
  placeCar(playerMesh, car.x, car.y, car.a, car.v, car.steer, dt);
  styleVehicle(playerMesh, car, t, dt);
  if (onFoot) {
    person.g.position.set(X(walker.x), (onPier(walker.x, walker.y) ? 0.44 : 0) + walker.z, X(walker.y)); person.g.rotation.y = -walker.a;
    const k = Math.min(1, Math.abs(walker.v) / 60), sw = Math.sin(walker.phase) * (0.75 + walker.run * 0.35) * k;
    if (walker.z > 0) {                               // in the air: knees up, arms out
      person.limbs[0].rotation.z = 0.8; person.limbs[1].rotation.z = -0.3; person.limbs[2].rotation.z = -0.9; person.limbs[3].rotation.z = 1.1;
      person.body.position.y = 0;
    } else {
      person.limbs[0].rotation.z = sw; person.limbs[1].rotation.z = -sw; person.limbs[2].rotation.z = -sw * 0.8; person.limbs[3].rotation.z = sw * 0.8;
      person.body.position.y = Math.abs(Math.sin(walker.phase)) * (0.06 + walker.run * 0.05) * k;
    }
    person.body.rotation.z = -0.2 * walker.run * k;
  }
  npcs.forEach(n => placeCar(n.mesh, n.x, n.y, n.a, n.v, 0, dt));
  for (const o of abandoned) styleVehicle(o.mesh, o, t, dt);
  beach.tick(t);
  renderPeds();
  const sOn = Math.floor(t / 170) % 2;
  for (const [r, b] of sirens) { r.emissiveIntensity = sOn ? 2.6 : 0.15; b.emissiveIntensity = sOn ? 0.15 : 2.6; }
  if (sky) sky.position.copy(camera.position);

  for (const b of BUILDINGS) {
    const on = nearB === b;
    doorMats.get(b).emissiveIntensity = on ? 0.9 : 0;
    b.marker.material.color.set(on ? '#fde047' : '#ffffff');
    b.marker.material.opacity = on ? 1 : 0.55 + Math.sin(t / 300) * 0.3;
  }
  gate.marker.material.color.set(nearB === gate ? '#fde047' : '#ffffff');
  gate.marker.material.opacity = nearB === gate ? 1 : 0.55 + Math.sin(t / 300) * 0.3;
  animated.forEach(a => a.update(t));
  for (const c of clouds) { c.position.x += dt * 1.2; if (c.position.x > X(W) + 40) c.position.x = -40; }


  if (state === 'intro') {
    const a = t / 9000;
    _v.set(X(W / 2) + Math.cos(a) * 75, 55, X(H / 2) + Math.sin(a) * 60);
    _l.set(X(W / 2), 0, X(H / 2));
    const k = 1 - Math.exp(-dt * 1.5);
    camPos.lerp(_v, k); camLook.lerp(_l, k);
  } else {
    // yaw eases toward the car's heading; the player's drag (orbit) is added on top
    const P = me(), lookY = onFoot ? 1.0 : 1.4;
    camYaw += wrapAng(P.a - camYaw) * (1 - Math.exp(-dt * (onFoot ? 5 : 3.5)));
    camDist += (camDistT - camDist) * (1 - Math.exp(-dt * 8));
    const cx = X(P.x), cz = X(P.y);
    if (viewMode === 0) {
      const yaw = camYaw + orbit.yaw, el = clamp((onFoot ? 0.32 : 0.42) + orbit.pitch, 0.06, 1.35);
      const lead = Math.max(0, Math.cos(orbit.yaw)) * (onFoot ? 1 : 3);
      _v.set(cx - Math.cos(yaw) * camDist * Math.cos(el), lookY - 0.2 + camDist * Math.sin(el), cz - Math.sin(yaw) * camDist * Math.cos(el));
      _l.set(cx + Math.cos(camYaw) * lead, lookY, cz + Math.sin(camYaw) * lead);
    } else {
      const r = 10 + camDist, sy = Math.sin(orbit.yaw), cy = Math.cos(orbit.yaw);
      _v.set(cx + sy * r, 20 + camDist * 2 + orbit.pitch * 12, cz + cy * r); _l.set(cx, 0, cz);
    }
    keepCamOutside(_v, cx, cz);
    if (camBlend < 1) {
      camBlend = Math.min(1, camBlend + dt * 1.2);
      const k = 1 - Math.exp(-dt * 6);
      camPos.lerp(_v, camBlend >= 1 ? 1 : k); camLook.lerp(_l, camBlend >= 1 ? 1 : k);
    } else { camPos.copy(_v); camLook.copy(_l); }
  }
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  tickNight(dt);
  tickTour(t);

  // sun follows the action, snapped to a grid so shadows don't shimmer
  const fx = Math.round((state === 'intro' ? camLook.x : X(me().x)) / 6) * 6;
  const fz = Math.round((state === 'intro' ? camLook.z : X(me().y)) / 6) * 6;
  sun.position.set(fx + 30, 60, fz + 18); sun.target.position.set(fx, 0, fz);

  present(scene, camera);
  drawMinimap();
  $('speedVal').textContent = Math.round(Math.abs(me().v) / 4.5);
}

function tickTV(t) {
  if (t - tvLast < 33) return;
  tickerX -= (t - tvLast) * 0.12;
  if (guest.length && t - tvT0 > 6500) { tvIdx = (tvIdx + 1) % guest.length; tvT0 = t; }
  tvLast = t; drawTV(t);
}

/* ───────── MINIMAP ───────── */
const mini = $('minimap'), mctx = mini.getContext('2d');
function drawMinimap() {
  const s = mini.width / W;
  mctx.fillStyle = '#1f8fc4'; mctx.fillRect(0, 0, mini.width, mini.height);
  mctx.fillStyle = '#ead6a6'; mctx.fillRect(0, H * s, mini.width, (SHORE - H) * s);
  mctx.fillStyle = '#a87b4f'; mctx.fillRect(PIER.x * s, PIER.y * s, PIER.w * s, PIER.h * s);
  mctx.fillStyle = '#7ccf5b'; mctx.fillRect(0, 0, mini.width, H * s);
  mctx.fillStyle = '#475569';
  for (const y of ROAD_Y) mctx.fillRect(0, (y - RW / 2) * s, mini.width, RW * s);
  for (const x of ROAD_X) mctx.fillRect((x - RW / 2) * s, 0, RW * s, H * s);
  mctx.fillStyle = '#3b82f6'; mctx.beginPath(); mctx.ellipse(lake.x * s, lake.y * s, lake.rx * s, lake.ry * s, 0, 0, Math.PI * 2); mctx.fill();
  for (const b of BUILDINGS) { mctx.fillStyle = nearB === b ? '#fde047' : b.roof; mctx.fillRect(b.x * s, b.y * s, b.w * s, b.h * s); }
  mctx.font = '11px sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
  for (const b of BUILDINGS) mctx.fillText(b.icon, b.cx * s, (b.y + b.h / 2) * s);
  mctx.fillText('📺', tron.x * s, tron.y * s);
  mctx.fillText('🏁', gate.x * s, gate.y * s);
  mctx.fillText('🏖️', 1000 * s, (H + SHORE) / 2 * s);
  mctx.save(); mctx.translate(car.x * s, car.y * s); mctx.rotate(car.a);
  mctx.fillStyle = '#e11d48'; mctx.strokeStyle = '#fff'; mctx.lineWidth = 1.5;
  mctx.beginPath(); mctx.moveTo(7, 0); mctx.lineTo(-5, -5); mctx.lineTo(-5, 5); mctx.closePath(); mctx.fill(); mctx.stroke();
  mctx.restore();
  if (tourTarget && !tour.closed) {
    const k = (performance.now() / 900) % 1;
    mctx.strokeStyle = `rgba(250,204,21,${1 - k})`; mctx.lineWidth = 2.5;
    mctx.beginPath(); mctx.arc(tourTarget.cx * s, (tourTarget.y + tourTarget.h / 2) * s, 6 + k * 10, 0, Math.PI * 2); mctx.stroke();
  }
  if (onFoot) { mctx.fillStyle = '#facc15'; mctx.strokeStyle = '#0f172a'; mctx.lineWidth = 1.5; mctx.beginPath(); mctx.arc(walker.x * s, walker.y * s, 4, 0, Math.PI * 2); mctx.fill(); mctx.stroke(); }
}
document.querySelector('.hud-minimap').addEventListener('click', () => { if (state === 'drive' || state === 'scene') openTravel(); });

/* ───────── PROMPT / ROOMS ───────── */
const promptEl = $('prompt');
let promptKey = '';
function setPrompt(o) {
  const key = o ? o.icon + o.name + o.sub + o.btn : '';
  if (key === promptKey) return;
  promptKey = key;
  if (!o) { promptEl.hidden = true; return; }
  $('promptIcon').textContent = o.icon; $('promptName').textContent = o.name; $('promptSub').textContent = o.sub;
  $('promptBtn').innerHTML = (o.btn || 'Masuk') + ' <kbd>E</kbd>';
  promptEl.hidden = false;
}
function updatePrompt() {
  if (nearCar) setPrompt({ icon: V_ICON[curVeh.id] || '🚗', name: CAT[curVeh.id].name, sub: 'Kendaraanmu', btn: 'Naik' });
  else if (nearVeh) {
    const moving = nearVeh.npc && Math.abs(nearVeh.v) > 30;
    setPrompt({ icon: V_ICON[nearVeh.id] || '🚗', name: CAT[nearVeh.id].name, sub: moving ? 'Hentikan kendaraan ini' : nearVeh.npc ? 'Ambil alih kendaraan' : 'Kendaraan yang kamu tinggal', btn: moving ? '✋ Stop' : 'Ambil' });
  }
  else if (nearB) setPrompt({ icon: nearB.icon, name: nearB.name, sub: nearB.sub, btn: nearB === gate ? 'Balapan' : 'Masuk' });
  else setPrompt(null);
}
$('promptBtn').addEventListener('click', () => {
  if (state === 'scene' && active && active.action) active.action();
  else if (state === 'drive' && nearCar) toggleFoot();
  else if (state === 'drive' && nearVeh) useNearVehicle();
  else if (state === 'drive' && nearB) enterBuilding(nearB);
});

/* get out of / back into the vehicle */
function toggleFoot() {
  if (state !== 'drive') return;
  if (!onFoot) {
    if (Math.abs(car.v) > 70) { setHint('<span>Pelankan dulu kendaraanmu untuk turun</span>'); return; }
    car.v = 0; car.steer = 0;
    const rx = -Math.sin(car.a), ry = Math.cos(car.a);              // right-hand side = driver's door
    walker.x = car.x + rx * (car.r + 12); walker.y = car.y + ry * (car.r + 12);
    walker.a = car.a; walker.v = 0;
    onFoot = true; camDistT = 6.5; camYaw = walker.a;
  } else {
    if (!nearCar) { setHint('<span>Jalan ke dekat kendaraanmu untuk naik lagi</span>'); return; }
    onFoot = false; camDistT = clamp(7 + playerMesh.userData.len * 1.5, 8, 26); camYaw = car.a;
  }
  walker.z = walker.vz = 0;
  setFootUI();
  nearCar = false; updatePrompt();
}
function boardIfWalking() { if (onFoot) { onFoot = false; walker.z = walker.vz = 0; setFootUI(); camDistT = clamp(7 + playerMesh.userData.len * 1.5, 8, 26); } }
$('btnFoot').addEventListener('click', toggleFoot);

/* ───────── on foot: run, jump, stop and take other vehicles ───────── */
function setFootUI() {
  person.g.visible = onFoot;
  $('btnFoot').classList.toggle('on', onFoot);
  $('btnFoot').querySelector('span').textContent = onFoot ? 'Naik' : 'Turun';
  document.body.classList.toggle('on-foot', onFoot);
}
function jump() {
  if (!onFoot || state !== 'drive' || walker.z > 0.02) return;
  walker.vz = 5.6; audio.blip('jump');
}
const TRAFFIC_TOT = TRAFFIC_MIX.reduce((a, m) => a + m[1], 0);
function pickTraffic() { let r = Math.random() * TRAFFIC_TOT; for (const [id, w] of TRAFFIC_MIX) { r -= w; if (r <= 0) return id; } return 'sedan'; }
// a taken NPC is replaced by a fresh vehicle that enters through the tunnel at the end of its road
function respawnNpc(n) {
  n.id = pickTraffic(); n.bike = n.id === 'moto' || n.id === 'scooter';
  n.lat = n.road + n.kerb * (LANE + (n.bike ? 12 : 0));
  n.cruise = n.bike ? 175 + Math.random() * 30 : n.id === 'bus' || n.id === 'truck' ? 120 : 145 + Math.random() * 45;
  n.s = n.dir > 0 ? -80 : n.len + 80; n.v = n.cruise * 0.6; n.hold = 0; n.shift = n.shiftT = 0; n.blockT = 0;
  dressNpc(n, Math.random);
}
// the driver climbs out on the pavement side and runs off, then carries on as a pedestrian
function driverFlees(n) {
  const far = peds.filter(p => p.mode !== 'flee' && Math.hypot(p.x - walker.x, p.y - walker.y) > 500);
  const p = far.length ? far[Math.floor(Math.random() * far.length)] : peds[0];
  if (!p) return;
  const kx = n.axis === 'h' ? 0 : n.kerb, ky = n.axis === 'h' ? n.kerb : 0;
  p.x = n.x + kx * (n.r + 6); p.y = n.y + ky * (n.r + 6);
  const along = (Math.random() < 0.5 ? -1 : 1) * 50;
  p.flee = n.axis === 'h' ? { x: n.x + along, y: n.road + n.kerb * PED_OFF, axis: 'h', road: n.road, side: n.kerb }
                          : { x: n.road + n.kerb * PED_OFF, y: n.y + along, axis: 'v', road: n.road, side: n.kerb };
  p.mode = 'flee'; p.v = 0;
}
function leaveCurrentCar() {
  const o = { id: curVeh.id, color: curVeh.color, mesh: playerMesh, x: car.x, y: car.y, a: car.a, hx: Math.cos(car.a), hy: Math.sin(car.a),
    half: car.half, r: car.r, offs: car.offs.slice(), v: 0, steer: 0, brake: false, st: car.st, npc: false };
  abandoned.push(o);
  if (abandoned.length > 4) scene.remove(abandoned.shift().mesh);
  return o;
}
function useNearVehicle() {
  const o = nearVeh;
  if (!o || state !== 'drive' || !onFoot) return;
  if (o.npc && Math.abs(o.v) > 30) {                  // first press: wave it down
    o.hold = 6; audio.blip();
    setHint('<span>✋ Kendaraan berhenti. Tekan <kbd>E</kbd> lagi untuk mengambil alih</span>');
    return;
  }
  const left = leaveCurrentCar();
  car.x = o.x; car.y = o.y; car.a = o.a; car.v = 0; car.steer = 0;
  if (o.npc) {
    useVehicle(o.id, o.color, left.mesh);
    driverFlees(o);
    respawnNpc(o);
    setHint('<span>🔑 Kamu mengambil alih ' + CAT[curVeh.id].name + '. Kendaraan lamamu diparkir di tempat tadi.</span>');
  } else {
    abandoned.splice(abandoned.indexOf(o), 1); scene.remove(o.mesh);
    useVehicle(o.id, o.color, left.mesh);
  }
  onFoot = false; walker.z = walker.vz = 0; setFootUI();
  camYaw = car.a; camBlend = 0; nearVeh = null; nearCar = false;
  audio.blip('door'); updatePrompt();
}
$('btnJump').addEventListener('pointerdown', (e) => { e.preventDefault(); jump(); });

/* ───────── SOUND + DAY/NIGHT BUTTONS ───────── */
let sceneV = 0;
function engineKind() {
  const t = CAT[curVeh.id].type;
  return t === 'moto' || t === 'scooter' || t === 'motorbike' ? 'bike' : t === 'bus' || t === 'truck' ? 'heavy' : t === 'formula' ? 'formula' : 'car';
}
function tickAudio(dt) {
  if (audio.muted) return;
  const max = CAT[curVeh.id].st.max;
  if (state === 'drive' && !active && !onFoot) audio.engine(true, engineKind(), Math.abs(car.v) / max, readInput().throttle);
  else if (active && active === raceExt) audio.engine(true, engineKind(), Math.abs(sceneV) / max, keys.KeyW || keys.ArrowUp ? 1 : 0);
  else audio.engine(false);
  audio.ambience(state === 'intro' || active ? 0 : 1, dt);
}
function showSound() {
  const b = $('btnSound'); if (!b) return;
  b.classList.toggle('on', audio.muted);
  b.innerHTML = audio.muted ? '<i class="fa-solid fa-volume-xmark"></i>' : '<i class="fa-solid fa-volume-high"></i>';
  b.title = audio.muted ? 'Nyalakan suara' : 'Matikan suara';
  b.setAttribute('aria-pressed', String(!audio.muted));
}
$('btnSound').addEventListener('click', () => { audio.unlock(); audio.setMuted(!audio.muted); showSound(); });
$('btnTime').addEventListener('click', () => setNight(!nightT));
showSound(); setNight(!!nightT);

/* ───────── TOUR UI ───────── */
const tourEl = $('tour');
function saveTour() { try { localStorage.setItem(TOUR_KEY, JSON.stringify(tour)); } catch (e) { /* ignore */ } }
function nextTourTarget() { const id = TOUR.find(x => !tour.done.includes(x)); return id ? BUILDINGS.find(b => b.id === id) : null; }
function renderTour() {
  if (!tourEl) return;
  tourEl.hidden = tour.closed;
  tourEl.classList.toggle('min', !!tour.min);
  const n = tour.done.length, all = n >= TOUR.length;
  $('tourCount').textContent = n + '/' + TOUR.length;
  $('tourMin').innerHTML = tour.min ? '<i class="fa-solid fa-chevron-down"></i>' : '<i class="fa-solid fa-chevron-up"></i>';
  if (all) {
    $('tourBody').innerHTML = '<p class="tour-done">🎉 Tur selesai! Terima kasih sudah mampir. Tertarik bekerja sama?</p>'
      + '<div class="tour-actions"><button type="button" class="tour-go" data-goto="contact"><i class="fa-solid fa-envelope"></i> Hubungi Saya</button>'
      + '<a class="tour-go ghost" href="assets/CV_MIRHAN_MAULANA.pdf" download><i class="fa-solid fa-file-arrow-down"></i> CV</a></div>';
    return;
  }
  $('tourBody').innerHTML = '<ol class="tour-list">' + TOUR.map(id => {
    const b = BUILDINGS.find(x => x.id === id), done = tour.done.includes(id), cur = tourTarget === b;
    return `<li><button type="button" class="tour-item${done ? ' done' : ''}${cur ? ' cur' : ''}" data-tour="${id}"><span>${b.icon}</span><b>${b.name}</b><i>${done ? '✓' : cur ? '➜' : ''}</i></button></li>`;
  }).join('') + '</ol><p class="tour-next" id="tourNext"></p>';
}
function tourVisit(id) {
  if (!TOUR.includes(id) || tour.done.includes(id)) return;
  tour.done.push(id); saveTour();
  const all = tour.done.length >= TOUR.length;
  if (!tourTarget || tourTarget.id === id) tourTarget = nextTourTarget();
  audio.blip(all ? 'done' : 'tour');
  renderTour();
  if (tourEl) { tourEl.classList.remove('flash'); void tourEl.offsetWidth; tourEl.classList.add('flash'); }
}
if (tourEl) {
  tourEl.addEventListener('click', (e) => {
    const it = e.target.closest('[data-tour]');
    if (it) { tourTarget = BUILDINGS.find(b => b.id === it.dataset.tour); renderTour(); if (document.activeElement) document.activeElement.blur(); }
  });
  $('tourMin').addEventListener('click', () => { tour.min = !tour.min; saveTour(); renderTour(); });
  $('tourClose').addEventListener('click', () => { tour.closed = true; saveTour(); renderTour(); });
}
tourTarget = nextTourTarget();
renderTour();
let tourTextT = 0;
function tickTour(t) {
  const show = state === 'drive' && !active && tourTarget && !tour.closed;
  guide.arrow.visible = guide.beam.visible = !!show;
  if (!show) return;
  const b = tourTarget, P = me();
  const tx = b.cx, ty = b.zone.y + b.zone.h * 0.45, dx = tx - P.x, dy = ty - P.y, d = Math.hypot(dx, dy);
  guide.beam.position.set(X(tx), 17, X(ty));
  guide.beam.material.opacity = clamp((d - 120) / 400, 0, 1) * (0.32 + Math.sin(t / 260) * 0.1);   // fades out as you arrive
  guide.beam.visible = d > 130;
  guide.arrow.visible = d > 110;
  if (guide.arrow.visible) {
    const ang = Math.atan2(dy, dx), lead = onFoot ? 34 : car.half + 46;
    guide.arrow.position.set(X(P.x + Math.cos(ang) * lead), (onFoot ? 0.35 : 0.5) + Math.sin(t / 220) * 0.12, X(P.y + Math.sin(ang) * lead));
    guide.arrow.rotation.y = -ang;
    guide.arrow.scale.setScalar(onFoot ? 0.6 : 1);
  }
  if (t - tourTextT > 300) {
    tourTextT = t;
    const el = $('tourNext');
    if (el) el.innerHTML = d < 110 ? `📍 Sudah sampai! Tekan <b>Masuk</b>` : `📍 Ikuti panah kuning ke <b>${b.name}</b> · ${Math.round(d * S)} m`;
  }
}

const room = $('room'), fade = $('fade');
let active = null, roomReturn = 'drive', hintTimer = 0;
const cityHint = $('hint').innerHTML;
function setHint(html) {
  $('hint').innerHTML = html; $('hint').classList.remove('fade');
  clearTimeout(hintTimer); hintTimer = setTimeout(() => $('hint').classList.add('fade'), 9000);
}
function fadeThen(fn) {
  fade.classList.add('on');
  setTimeout(() => { fn(); fade.classList.remove('on'); }, reduceMotion ? 0 : 380);
}
function goScene(ext, arg, after) {
  if (!ext) return false;
  state = 'busy'; car.v = 0; clearKeys(); setPrompt(null);
  fadeThen(() => {
    if (active && active !== ext) active.exit();
    active = ext; state = 'scene'; document.body.classList.add('in-scene'); resetOrbit();
    ext.enter(arg);
    if (after) after();
  });
  return true;
}
function leaveSceneNow() {
  sceneV = 0;
  if (!active) return;
  active.exit(); active = null;
  document.body.classList.remove('in-scene', 'mode-interior', 'mode-race');
  setHint(cityHint); setPrompt(null);
}
function exitToCity(place) {
  if (!active) return;
  state = 'busy'; clearKeys(); setPrompt(null);
  fadeThen(() => {
    leaveSceneNow();
    if (place) place();
    car.v = 0; camYaw = me().a; camBlend = 1; nearB = null; resetOrbit();
    if (onFoot) { orbit.yaw = Math.PI * 0.88; orbit.pitch = 0.06; orbit.last = performance.now() + 1500; }
    state = 'drive';
  });
}
function enterBuilding(b) {
  if (state !== 'drive') return;
  audio.blip('door'); tourVisit(b.id);
  if (b === gate) { if (!goScene(raceExt)) return; return; }
  if (!goScene(interiorExt, b)) {               // no 3D interiors available → classic panel
    state = 'room'; roomReturn = 'drive'; car.v = 0; clearKeys();
    fadeThen(() => showRoom(b));
  }
}
function openPanel(id) {
  const b = BUILDINGS.find(x => x.id === id); if (!b) return;
  tourVisit(id);
  roomReturn = state === 'scene' ? 'scene' : 'drive';
  state = 'room'; clearKeys(); setPrompt(null);
  showRoom(b);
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
  if (roomReturn === 'scene' && active) {
    room.hidden = true; state = 'scene';
    history.replaceState(null, '', location.pathname + location.search);
    if (document.activeElement) document.activeElement.blur();
    return;
  }
  room.hidden = true; state = 'drive';
  history.replaceState(null, '', location.pathname + location.search);
  const b = onFoot ? null : BUILDINGS.find(x => inRect(car.x, car.y, x.zone, 0));
  if (b) { car.x = b.cx + 30; car.y = b.zone.y + b.zone.h + 12; car.a = 0; camYaw = 0; camBlend = 0; nearB = null; }
  if (document.activeElement) document.activeElement.blur();
}
$('roomClose').addEventListener('click', closeRoom);
room.addEventListener('click', (e) => { if (e.target === room) closeRoom(); });
document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-goto]'); if (!g) return;
  const b = BUILDINGS.find(x => x.id === g.dataset.goto);
  if (b) { room.hidden = true; state = 'drive'; travelTo(b, true); }
});

/* ───────── FAST TRAVEL ───────── */
const travel = $('travel'), grid = $('travelGrid');
BUILDINGS.forEach(b => {
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'travel-item'; btn.style.setProperty('--roof', b.roof);
  btn.innerHTML = `<span class="t-emoji">${b.icon}</span><span><b>${b.name}</b><small>${b.sub}</small></span>`;
  btn.addEventListener('click', () => { closeTravel(); travelTo(b); });
  grid.appendChild(btn);
});
{
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'travel-item race'; btn.style.setProperty('--roof', '#111827');
  btn.innerHTML = `<span class="t-emoji">🏁</span><span><b>Sirkuit Balap</b><small>Balapan 3 lap lawan AI</small></span>`;
  btn.addEventListener('click', () => { closeTravel(); travelTo(gate); });
  grid.appendChild(btn);
}
{
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'travel-item'; btn.style.setProperty('--roof', '#0ea5e9');
  btn.innerHTML = `<span class="t-emoji">🏖️</span><span><b>Pantai Mirhan</b><small>Pasir, laut & dermaga</small></span>`;
  btn.addEventListener('click', () => {
    closeTravel();
    if (active) leaveSceneNow();
    boardIfWalking();
    car.x = 1450; car.y = H + 110; car.a = Math.PI / 2; car.v = 0; camYaw = car.a; camBlend = 1; nearB = null; state = 'drive';
  });
  grid.appendChild(btn);
}
function openTravel() {
  if (state === 'scene') { leaveSceneNow(); placeAtDoorOfCurrent(); }
  state = 'travel'; travel.hidden = false; grid.querySelector('button').focus();
}
let lastScenePlace = null;
function placeAtDoorOfCurrent() { if (lastScenePlace) lastScenePlace(); camYaw = car.a; camBlend = 1; }
function closeTravel() { travel.hidden = true; if (state === 'travel') state = 'drive'; }
travel.addEventListener('click', (e) => { if (e.target === travel || e.target.closest('[data-close-travel]')) closeTravel(); });
$('btnMap').addEventListener('click', () => { if (!ready || state === 'busy') return; if (state === 'intro') startGame(); if (state === 'garage') closeGarage(); if (state === 'room') { room.hidden = true; state = active ? 'scene' : 'drive'; } openTravel(); });
$('btnExitScene').addEventListener('click', () => { if (state === 'scene' && active && active.escape) active.escape(); });
$('btnList').addEventListener('click', () => { if (state === 'scene' && active && active.listPanel) active.listPanel(); });

function doorPlace(b) {
  return b === gate
    ? () => { boardIfWalking(); car.x = 2525; car.y = 1330; car.a = Math.PI / 2; }
    : () => {
      if (onFoot) { walker.x = b.cx; walker.y = b.bottom + 40; walker.a = Math.PI / 2; walker.v = 0; return; }
      car.x = b.cx + 30; car.y = b.zone.y + b.zone.h + 12; car.a = 0;
    };
}
function travelTo(b, withPanel) {
  if (active) leaveSceneNow();
  tourVisit(b.id);
  boardIfWalking();
  doorPlace(b)();
  car.v = 0; camYaw = car.a; camBlend = 1; nearB = null;
  state = 'drive';
  if (b === gate) { goScene(raceExt); return; }
  if (!goScene(interiorExt, b, withPanel ? () => openPanel(b.id) : null)) {
    state = 'room'; roomReturn = 'drive'; fadeThen(() => showRoom(b));
  }
}

/* ───────── GARAGE (choose a vehicle) ───────── */
const garage = $('garage');
const V_ICON = { sedan: '🚗', sport: '🏎️', hatch: '🚘', suv: '🚙', jeep: '🚙', pickup: '🛻', van: '🚐', taxi: '🚕', police: '🚓', formula: '🏁', moto: '🏍️', scooter: '🛵', bus: '🚌', truck: '🚚' };
let gSel = playerChoice.id, gColor = playerChoice.color, gPrev = null, gRAF = 0, gLast = 0, gDrag = null;
V.CATALOG.forEach(e => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'g-item'; b.dataset.id = e.id; b.setAttribute('role', 'option');
  b.innerHTML = `<span class="g-ico">${V_ICON[e.id] || '🚗'}</span><span><b>${e.name}</b><small>${Math.round(e.st.max / 4.5)} km/h</small></span>`;
  b.addEventListener('click', () => { gSel = e.id; if (!e.colors.includes(gColor)) gColor = e.colors[0]; showGarageSel(); });
  $('garageList').appendChild(b);
});
function showGarageSel() {
  const e = CAT[gSel];
  $('garageList').querySelectorAll('.g-item').forEach(b => {
    b.classList.toggle('on', b.dataset.id === gSel); b.classList.toggle('cur', b.dataset.id === playerChoice.id);
    b.setAttribute('aria-selected', b.dataset.id === gSel);
  });
  $('gName').textContent = (V_ICON[e.id] || '') + ' ' + e.name;
  $('gDesc').textContent = e.desc;
  const stat = (label, v, max, txt) => `<div class="g-stat"><span>${label}</span><div class="bar"><span style="--w:${Math.round(clamp(v / max, 0.05, 1) * 100)}%"></span></div><span>${txt}</span></div>`;
  $('gStats').innerHTML = stat('Kecepatan', e.st.max, 860, Math.round(e.st.max / 4.5) + ' km/h') + stat('Akselerasi', e.st.acc, 720, Math.round(e.st.acc / 7.2) + '%') + stat('Handling', e.st.turn, 3.3, Math.round(e.st.turn / 3.3 * 100) + '%');
  $('gColors').innerHTML = '';
  e.colors.forEach(c => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'g-color' + (c === gColor ? ' on' : '');
    b.style.background = c; b.title = c; b.setAttribute('aria-label', 'Warna ' + c);
    b.addEventListener('click', () => { gColor = c; showGarageSel(); });
    $('gColors').appendChild(b);
  });
  const using = gSel === playerChoice.id && gColor === playerChoice.color;
  $('gUse').innerHTML = using ? '<i class="fa-solid fa-check"></i> Sedang dipakai — Ayo jalan!' : '<i class="fa-solid fa-key"></i> Pakai kendaraan ini';
  setPreviewMesh();
}
function setPreviewMesh() {
  if (!gPrev) return;
  if (gPrev.mesh) gPrev.turn.remove(gPrev.mesh);
  gPrev.mesh = V.buildEntry(CAT[gSel], gColor);
  gPrev.turn.scale.setScalar(1); gPrev.turn.add(gPrev.mesh);
  const box = new THREE.Box3().setFromObject(gPrev.mesh), size = box.getSize(new THREE.Vector3());
  const k = 3.4 / Math.max(size.x, size.z, size.y * 1.5);
  gPrev.turn.scale.setScalar(k);
  gPrev.lookY = size.y * k * 0.45;
}
function startPreview() {
  const cv = $('garageCanvas');
  if (!gPrev) {
    try {
      const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true;
      const sc = new THREE.Scene();
      if (ADD.RE) { const pm = new THREE.PMREMGenerator(r); sc.environment = pm.fromScene(new ADD.RE.RoomEnvironment(), 0.04).texture; }
      sc.add(new THREE.HemisphereLight('#ffffff', '#64748b', ADD.RE ? 0.5 : 1.3));
      const dl = new THREE.DirectionalLight('#ffffff', 2.2); dl.position.set(4, 9, 5); dl.castShadow = true;
      dl.shadow.mapSize.set(1024, 1024); Object.assign(dl.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 }); sc.add(dl);
      const floor = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.8, 0.24, 64), new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35, metalness: 0.2 }));
      floor.position.y = -0.12; floor.receiveShadow = true; sc.add(floor);
      const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
      gPrev = { r, sc, cam, turn: new THREE.Group(), mesh: null, yaw: 0.6 };
      sc.add(gPrev.turn);
      cv.addEventListener('pointerdown', (e) => { gDrag = e.clientX; cv.setPointerCapture(e.pointerId); });
      cv.addEventListener('pointermove', (e) => { if (gDrag == null) return; gPrev.yaw += (e.clientX - gDrag) * 0.012; gDrag = e.clientX; });
      cv.addEventListener('pointerup', () => { gDrag = null; });
      cv.addEventListener('pointercancel', () => { gDrag = null; });
    } catch (err) { console.warn('preview', err); return; }
  }
  setPreviewMesh();
  gLast = performance.now();
  cancelAnimationFrame(gRAF);
  const loop = (now) => {
    if (garage.hidden) return;
    const dt = Math.min(0.05, (now - gLast) / 1000); gLast = now;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (w && h && (cv.width !== Math.round(w * Math.min(2, devicePixelRatio)) || cv.height !== Math.round(h * Math.min(2, devicePixelRatio)))) {
      gPrev.r.setPixelRatio(Math.min(2, devicePixelRatio)); gPrev.r.setSize(w, h, false);
      gPrev.cam.aspect = w / h; gPrev.cam.updateProjectionMatrix();
    }
    if (gDrag == null && !reduceMotion) gPrev.yaw += dt * 0.45;
    gPrev.turn.rotation.y = gPrev.yaw;
    const far = gPrev.cam.aspect < 1 ? 9.5 : 7.4;
    gPrev.cam.position.set(far * 0.72, 2.4, far * 0.7); gPrev.cam.lookAt(0, gPrev.lookY || 0.55, 0);
    gPrev.r.render(gPrev.sc, gPrev.cam);
    gRAF = requestAnimationFrame(loop);
  };
  gRAF = requestAnimationFrame(loop);
}
function openGarage() {
  if (!ready || state === 'busy' || state === 'garage') return;
  if (state === 'intro') startGame();
  if (state === 'travel') closeTravel();
  if (state === 'room') { room.hidden = true; state = active ? 'scene' : 'drive'; }
  if (state === 'scene') { leaveSceneNow(); placeAtDoorOfCurrent(); }
  state = 'garage'; clearKeys(); car.v = 0; setPrompt(null);
  gSel = playerChoice.id; gColor = playerChoice.color;
  $('gfxSel').value = quality;
  garage.hidden = false;
  showGarageSel(); startPreview();
  $('garageList').querySelector('.g-item.on')?.focus({ preventScroll: true });
}
function closeGarage() {
  garage.hidden = true; cancelAnimationFrame(gRAF);
  if (state === 'garage') state = 'drive';
  if (document.activeElement) document.activeElement.blur();
}
$('gUse').addEventListener('click', () => { setPlayerVehicle(gSel, gColor); camYaw = car.a; closeGarage(); });
$('garageClose').addEventListener('click', closeGarage);
garage.addEventListener('click', (e) => { if (e.target === garage) closeGarage(); });
$('btnGarage').addEventListener('click', openGarage);
$('btnPickCar').addEventListener('click', () => { if (ready) openGarage(); });
$('gfxSel').value = quality;
$('gfxSel').addEventListener('change', (e) => applyQuality(e.target.value));

/* ───────── INTRO ───────── */
const intro = $('intro');
function startGame() {
  if (state !== 'intro') return;
  intro.classList.add('hide'); setTimeout(() => { intro.hidden = true; }, 500);
  state = 'drive'; camYaw = car.a; camBlend = 0;
  document.body.classList.add('playing');
  setTimeout(() => $('hint').classList.add('fade'), 10000);
}
$('btnStart').addEventListener('click', () => { if (ready) startGame(); });
$('btnStartMap').addEventListener('click', () => { if (!ready) return; startGame(); openTravel(); });

/* ───────── TYPED ROLE + COUNTERS ───────── */
{
  const typeEl = $('typedText');
  const phrases = ['Fullstack Developer', 'Laravel Expert', 'Flutter Developer', 'PHP Enthusiast', 'Open Source Lover'];
  let pi = 0, ci = 0, del = false;
  (function typeLoop() {
    const p = phrases[pi];
    if (!del) { typeEl.textContent = p.slice(0, ++ci); if (ci === p.length) { del = true; return setTimeout(typeLoop, 2000); } }
    else { typeEl.textContent = p.slice(0, --ci); if (ci === 0) { del = false; pi = (pi + 1) % phrases.length; } }
    setTimeout(typeLoop, del ? 60 : 100);
  })();
}
function runCounters() {
  document.querySelectorAll('.stat-num[data-target]').forEach(el => {
    const target = +el.dataset.target, suf = el.dataset.suffix || '', t0 = performance.now();
    (function step(now) { const k = Math.min(1, (now - t0) / 1200); el.textContent = Math.round(target * (1 - Math.pow(1 - k, 3))) + suf; if (k < 1) requestAnimationFrame(step); })(t0);
  });
}

/* ───────── PORTFOLIO FILTER + FORMS ───────── */
document.querySelectorAll('.proj-filter').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('.proj-filter').forEach(b => b.classList.toggle('active', b === btn));
  const f = btn.dataset.filter;
  document.querySelectorAll('.book').forEach(card => { card.hidden = !(f === 'all' || card.dataset.category === f); });
}));
const contactForm = $('contactForm');
contactForm.addEventListener('submit', () => {
  const btn = contactForm.querySelector('button[type="submit"]');
  btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i>&nbsp; Mengirim...'; btn.disabled = true;
});
$('msgText').addEventListener('input', () => { $('charCount').textContent = $('msgText').value.length; });

/* ───────── START ───────── */
const STEP = 1 / 120;
const prCap = () => Math.min(window.devicePixelRatio || 1, quality === 'high' ? 2 : quality === 'medium' ? 1.5 : 1);
let last = performance.now(), acc = 0, pr = Math.min(prCap(), 1.5), perfT = 0, perfN = 0, autoDowngraded = false;
renderer.setPixelRatio(pr); resize();
function applyQuality(q) {
  quality = q;
  try { localStorage.setItem(GFX_KEY, q); } catch (e) { /* ignore */ }
  const shadows = q !== 'low';
  if (renderer.shadowMap.enabled !== shadows) {
    renderer.shadowMap.enabled = shadows; sun.castShadow = shadows;
    scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
  }
  useComposer = !!composer && q === 'high';
  pr = Math.min(prCap(), q === 'low' ? 1 : 1.5); renderer.setPixelRatio(pr); resize();
  autoDowngraded = false;
}
function adaptQuality(dt) {
  perfT += dt; perfN++;
  if (perfT < 1.5) return;
  const avg = perfT / perfN * 1000; perfT = 0; perfN = 0;
  if (avg > 26 && useComposer) { useComposer = false; autoDowngraded = true; }              // bloom is the first thing to go
  else if (avg > 24 && pr > 0.75) { pr = Math.max(0.75, pr - 0.25); renderer.setPixelRatio(pr); resize(); }
  else if (avg > 30 && renderer.shadowMap.enabled && pr <= 0.75) { renderer.shadowMap.enabled = false; scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); }); }
  else if (avg < 13 && pr < prCap()) { pr = Math.min(prCap(), pr + 0.25); renderer.setPixelRatio(pr); resize(); }
  else if (avg < 11 && autoDowngraded && quality === 'high' && composer) { useComposer = true; autoDowngraded = false; }
}
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!document.hidden) {
    acc += dt; let n = 0;
    while (acc >= STEP && n < 14) { if (active) active.update(STEP); else update(STEP); acc -= STEP; n++; }
    if (n === 14) acc = 0;
    tickTV(now);
    if (!active) tickSignals();
    tickAudio(dt);
    const moving = active ? !!(active.moving && active.moving()) : Math.abs(me().v) > (onFoot ? 20 : 40);
    if (!orbit.drag && now - orbit.last > 2200 && moving) { const k = Math.exp(-dt * 1.6); orbit.yaw *= k; orbit.pitch *= k; }
    if (state === 'garage') { /* the garage preview has its own renderer */ }
    else if (active) active.render(dt, now); else render(dt, now);
    if (state !== 'intro') adaptQuality(dt);
  }
  requestAnimationFrame(frame);
}

/* ───────── EXTENSIONS: 3D interiors + race circuit ───────── */
const exModal = $('exhibit');
function closeExhibit() { exModal.hidden = true; if (document.activeElement) document.activeElement.blur(); }
$('exClose').addEventListener('click', closeExhibit);
exModal.addEventListener('click', (e) => { if (e.target === exModal) closeExhibit(); });
const api = {
  THREE, renderer, camera, $, keys, joy, clamp, wrapAng, mat, canvasTex, rrect, shade, makeCar, placeCar, shadowAll,
  BUILDINGS, tvTex, coarse, reduceMotion, mini, mctx,
  readInput, setPrompt, setHint, openPanel, closeExhibit,
  get state() { return state; },
  get modalOpen() { return !exModal.hidden || !room.hidden || !$('raceResult').hidden; },
  exitToCity(b) { lastScenePlace = doorPlace(b || gate); exitToCity(lastScenePlace); },
  setSceneDoor(b) { lastScenePlace = doorPlace(b); },
  speed(v) { sceneV = v; $('speedVal').textContent = Math.round(Math.abs(v) / 4.5); },
  present, orbit, V, CAT, makeSky, styleVehicle, sizeOf,
  get envTex() { return envTex; }, get roomEnv() { return roomEnv; }, get quality() { return quality; },
  playerVehicle() { return { entry: CAT[playerChoice.id], color: playerChoice.color }; },
  setPlayerVehicle
};
let interiorExt = null, raceExt = null;
try { interiorExt = window.CityInteriors ? window.CityInteriors(api) : null; } catch (e) { console.error('interiors', e); }
try { raceExt = window.CityRace ? window.CityRace(api) : null; } catch (e) { console.error('race', e); }
api.gate = gate;

requestAnimationFrame(frame);

ready = true;
window.__cityReady = true;
window.__city = { car, walker, peds, npcs, abandoned, cam: camera, get veh() { return curVeh; }, get onFoot() { return onFoot; }, get active() { return active; }, get state() { return state; } };
const sb = $('btnStart');
sb.disabled = false; sb.innerHTML = '<i class="fa-solid fa-car-side"></i> Mulai Berkendara';

const deep = BUILDINGS.find(b => '#' + b.id === location.hash);
const raceCode = new URLSearchParams(location.search).get('race');   // invite link: ?race=KODE
if (raceCode && raceExt) {
  intro.hidden = true; document.body.classList.add('playing');
  history.replaceState(null, '', location.pathname + location.hash);
  doorPlace(gate)(); state = 'drive'; camYaw = car.a;
  goScene(raceExt, { join: raceCode.slice(0, 8) });
} else if (deep) { intro.hidden = true; document.body.classList.add('playing'); travelTo(deep, true); }
})();
