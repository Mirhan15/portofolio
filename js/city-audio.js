/* ============================================================
   KOTA MIRHAN — sound, synthesised with the Web Audio API
   (no audio files: engine, footsteps, horn, city ambience, UI blips)
   ============================================================ */
window.CityAudio = function () {
  'use strict';
  const KEY = 'mirhan-sound';
  let muted = localStorage.getItem(KEY) === 'off';
  let ctx = null, master = null, eng = null, amb = null, noiseBuf = null, hornNodes = null;
  let night = 0, chirpT = 0, lastStep = 0;

  function unlock() {
    if (ctx) { if (ctx.state === 'suspended' && !muted && !document.hidden) ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch (e) { ctx = null; return; }
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ctx.destination);

    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = w * 0.5 + b * 3; }   // white + a little brown

    // engine: two detuned oscillators + a growl of filtered noise through a lowpass
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o1.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 500; f.Q.value = 3;
    const nz = ctx.createBufferSource(); nz.buffer = noiseBuf; nz.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 180; nf.Q.value = 1.2;
    const ng = ctx.createGain(); ng.gain.value = 0.35;
    o1.connect(f); o2.connect(f); nz.connect(nf); nf.connect(ng); ng.connect(f); f.connect(g); g.connect(master);
    g.gain.value = 0; o1.frequency.value = 40; o2.frequency.value = 20;
    o1.start(); o2.start(); nz.start();
    eng = { o1, o2, f, g, nf };

    // city ambience: distant traffic rumble
    const an = ctx.createBufferSource(); an.buffer = noiseBuf; an.loop = true;
    const af = ctx.createBiquadFilter(); af.type = 'lowpass'; af.frequency.value = 380;
    const ag = ctx.createGain(); ag.gain.value = 0;
    an.connect(af); af.connect(ag); ag.connect(master); an.start();
    amb = { g: ag };
    document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (!muted) ctx.resume(); });
  }

  const now = () => ctx.currentTime;
  const ramp = (p, v, t = 0.08) => p.setTargetAtTime(v, now(), t);

  // kind: car | bike | heavy | formula · speed 0..1 of top speed · throttle −1..1
  const ENG = { car: [34, 92, 0.06], bike: [58, 175, 0.05], heavy: [24, 52, 0.075], formula: [70, 270, 0.055] };
  function engine(on, kind, speed, throttle) {
    if (!ctx || !eng) return;
    if (!on) { ramp(eng.g.gain, 0, 0.12); return; }
    const [idle, span, vol] = ENG[kind] || ENG.car;
    const gears = kind === 'heavy' ? [0.22, 0.45, 0.7, 1.01] : [0.16, 0.32, 0.5, 0.7, 1.01];
    let lo = 0, rpm = 0;
    for (const hi of gears) { if (speed <= hi) { rpm = (speed - lo) / (hi - lo); break; } lo = hi; }
    rpm = 0.18 + rpm * 0.82 + Math.max(0, throttle) * 0.06;
    const hz = idle + rpm * span;
    ramp(eng.o1.frequency, hz, 0.05); ramp(eng.o2.frequency, hz * 0.5 + 0.7, 0.05);
    ramp(eng.f.frequency, 240 + rpm * 900 + Math.max(0, throttle) * 400, 0.06);
    ramp(eng.nf.frequency, 120 + rpm * 260, 0.06);
    ramp(eng.g.gain, vol * (0.55 + rpm * 0.45 + Math.max(0, throttle) * 0.35), 0.08);
  }

  function ambience(level, dt) {
    if (!ctx || !amb) return;
    ramp(amb.g.gain, level * 0.05, 0.5);
    if (level <= 0) return;
    chirpT -= dt;
    if (chirpT <= 0) { chirpT = night > 0.5 ? 0.9 + Math.random() * 1.6 : 2.5 + Math.random() * 5; if (night > 0.5) cricket(); else bird(); }
  }
  function tone(type, f0, f1, dur, vol, at = 0) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = now() + at;
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function bird() { const b = 2400 + Math.random() * 1600, n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) tone('sine', b, b * (1.25 + Math.random() * 0.3), 0.09, 0.025, i * 0.13); }
  function cricket() { for (let i = 0; i < 3; i++) tone('triangle', 4300, 4200, 0.035, 0.012, i * 0.06); }

  function step(run) {
    if (!ctx) return;
    const t = now(); if (t - lastStep < 0.12) return; lastStep = t;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = run ? 1100 : 800;
    const g = ctx.createGain(); g.gain.setValueAtTime(run ? 0.16 : 0.11, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 1.5, 0.12);
  }
  function thud(k) {
    if (!ctx) return;
    const t = now(), s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.5 * k, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random(), 0.4);
    tone('sine', 90, 40, 0.25, 0.25 * k);
  }
  function horn(on, kind) {
    if (!ctx) return;
    if (on && !hornNodes) {
      const g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
      const base = kind === 'bike' ? 560 : kind === 'heavy' ? 220 : 380;
      const os = [base, base * 1.26].map(fr => { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = fr; o.connect(f); o.start(); return o; });
      f.connect(g); g.connect(master); g.gain.setValueAtTime(0.0001, now()); g.gain.exponentialRampToValueAtTime(0.09, now() + 0.02);
      hornNodes = { g, os };
    } else if (!on && hornNodes) {
      const h = hornNodes; hornNodes = null;
      h.g.gain.setTargetAtTime(0.0001, now(), 0.03); h.os.forEach(o => o.stop(now() + 0.2));
    }
  }
  function blip(kind) {
    if (!ctx) return;
    if (kind === 'door') { tone('sine', 660, 660, 0.18, 0.08); tone('sine', 880, 880, 0.3, 0.07, 0.12); }
    else if (kind === 'tour') { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.22, 0.07, i * 0.09)); }
    else if (kind === 'done') { [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, 0.35, 0.08, i * 0.11)); }
    else tone('sine', 740, 990, 0.1, 0.05);
  }

  function setMuted(m) {
    muted = m;
    try { localStorage.setItem(KEY, m ? 'off' : 'on'); } catch (e) { /* ignore */ }
    if (!ctx) { if (!m) unlock(); return; }
    master.gain.setTargetAtTime(m ? 0 : 0.9, now(), 0.05);
    if (m) horn(false); else if (ctx.state === 'suspended') ctx.resume();
  }

  return {
    unlock, engine, ambience, step, thud, horn, blip, setMuted,
    get muted() { return muted; },
    set night(v) { night = v; }
  };
};
