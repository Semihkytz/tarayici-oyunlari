(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const W = 1280, H = 720;          // world size (letterboxed to the screen)
  const CW = 1000, CH = 420;        // car-local box
  const R = 1.5;                    // car layer resolution multiplier
  const SS = 10, SW = CW / SS, SH = CH / SS; // progress sampling grid
  const CAR_X = 140, CAR_Y = 200, FLOOR = CAR_Y + Cars.GROUND;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rand = (a, b) => a + Math.random() * (b - a);
  const rr = Cars.rr;

  // ---------- canvas / scaling ----------
  const canvas = $('game'), ctx = canvas.getContext('2d');
  let dpr = 1, scale = 1, offX = 0, offY = 0, vw = 0, vh = 0;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    vw = window.innerWidth; vh = window.innerHeight;
    canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
    canvas.style.width = vw + 'px'; canvas.style.height = vh + 'px';
    scale = Math.min(vw / W, vh / H); offX = (vw - W * scale) / 2; offY = (vh - H * scale) / 2;
    if (vw < vh) { // portrait phone: zoom in on the car instead of showing the whole bay
      scale = Math.min(vw / 930, vh / H); offX = vw / 2 - 640 * scale; offY = (vh - H * scale) / 2 + vh * 0.04;
    }
  }
  window.addEventListener('resize', resize); resize();

  function mk(w, h, read, res) {
    const c = document.createElement('canvas');
    c.width = Math.round(w * (res || 1)); c.height = Math.round(h * (res || 1));
    const x = c.getContext('2d', read ? { willReadFrequently: true } : undefined);
    if (res) x.setTransform(res, 0, 0, res, 0, 0);
    return { c, x };
  }
  const L = {
    car: mk(CW, CH, 0, R), mask: mk(CW, CH, 0, R), haze: mk(CW, CH, 0, R), stains: mk(CW, CH, 0, R),
    dirt: mk(CW, CH, 0, R), foam: mk(CW, CH, 0, R), foamFull: mk(CW, CH, 0, R)
  };
  const shine = mk(CW, CH, 0, R), gloss = mk(CW, CH, 0, 0.5), sample = mk(SW, SH, true), bg = mk(W, H);

  function rngFrom(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function hexRgb(h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function rgba(h, a) { const c = hexRgb(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
  const fmt = (t) => { const s = Math.floor(t); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const pick = (arr, r) => arr[Math.floor(r() * arr.length)];

  // ---------- models (garage) ----------
  const MODELS = [
    { k: 'mini', pay: 1.0, cost: 0 }, { k: 'hatch', pay: 1.0, cost: 0 }, { k: 'sedan', pay: 1.1, cost: 0 },
    { k: 'suv', pay: 1.25, cost: 250 }, { k: 'wagon', pay: 1.35, cost: 450 }, { k: 'pickup', pay: 1.5, cost: 700 },
    { k: 'van', pay: 1.7, cost: 1000 }, { k: 'sport', pay: 2.1, cost: 1500 }
  ];
  const modelOf = (k) => MODELS.find((m) => m.k === k);

  // ---------- save ----------
  const SAVE_KEY = 'mudbuster_save_v1';
  const save = { level: 1, coins: 0, up: { width: 0, power: 0, foam: 0 }, sound: true, models: {}, seen: {}, fresh: null };
  function applySave(raw) {
    try {
      const d = JSON.parse(raw);
      if (!d) return false;
      Object.assign(save, d);
      save.up = Object.assign({ width: 0, power: 0, foam: 0 }, d.up);
      save.models = d.models || {}; save.seen = d.seen || {};
    } catch (e) { return false; }
    MODELS.forEach((m) => { if (!save.models[m.k]) save.models[m.k] = { owned: m.cost === 0, w: 0 }; });
    return true;
  }
  try { applySave(localStorage.getItem(SAVE_KEY)); } catch (e) { /* ignore */ }
  MODELS.forEach((m) => { if (!save.models[m.k]) save.models[m.k] = { owned: m.cost === 0, w: 0 }; });
  function persist() {
    const s = JSON.stringify(save);
    try { localStorage.setItem(SAVE_KEY, s); } catch (e) { /* ignore */ }
    Ads.dataSet(SAVE_KEY, s); // CrazyGames Data Module (synced to the player's account)
  }

  // ---------- levels / orders ----------
  const STAGES = {
    wash:   { layer: 'dirt', mode: 'erase', tool: 'washer', th: 0.95 },
    scrub:  { layer: 'stains', mode: 'erase', tool: 'sponge', th: 0.93 },
    foam:   { layer: 'foam', mode: 'paint', tool: 'foam', th: 0.9 },
    rinse:  { layer: 'foam', mode: 'erase', tool: 'water', th: 0.95 },
    polish: { layer: 'haze', mode: 'erase', tool: 'cloth', th: 0.95 }
  };
  const STAGE_ORDER = ['wash', 'scrub', 'foam', 'rinse', 'polish'];
  const PAR = { wash: 12, scrub: 10, foam: 8, rinse: 9, polish: 9 };
  const ORDERS = [
    ['wash', 'foam', 'rinse'], ['wash', 'scrub'], ['wash', 'scrub', 'polish'], ['wash', 'foam', 'rinse', 'polish'],
    ['wash', 'scrub', 'foam', 'rinse'], ['wash', 'scrub', 'foam', 'rinse', 'polish']
  ];
  const FOAM_TINTS = ['#ffffff', '#ffd1e8', '#cfe8ff', '#fff3b0', '#d9ffd6'];
  const AVATAR = ['#e05591', '#1fa2e0', '#2fbf61', '#ff7a1a', '#8a4fd6', '#16b0c4', '#d93a32', '#c48a00'];
  const MUD = ['#6b4f33', '#7a5a3a', '#5a4029', '#8a6a48', '#4d3824', '#9a7b55'];
  const MUD_RGB = MUD.map((h) => hexRgb(h).join(','));

  function levelConfig(n) {
    const rng = rngFrom(n * 9973 + 17);
    const owned = MODELS.filter((m) => save.models[m.k].owned).map((m) => m.k);
    let type;
    if (n === 1) type = 'hatch'; else if (n === 2) type = 'sedan'; else if (n === 3) type = 'mini';
    else if (save.fresh && owned.includes(save.fresh)) type = save.fresh;
    else type = pick(owned, rng);
    const color = pick(Cars.colors, rng);
    let stages;
    if (n === 1) stages = ['wash'];
    else if (n === 2) stages = ['wash', 'foam', 'rinse'];
    else if (n === 3) stages = ['wash', 'scrub'];
    else if (n === 4) stages = ['wash', 'foam', 'rinse', 'polish'];
    else stages = ORDERS[Math.min(ORDERS.length - 1, Math.floor(rng() * (2 + n * 0.35)))];
    const vip = n >= 5 && rng() < 0.18;
    const amount = Math.min(1, 0.55 + n * 0.08);
    const tough = Math.min(2.4, 1 + (n - 1) * 0.08) * (vip ? 1.25 : 1);
    const stainCount = stages.includes('scrub') ? Math.min(14, 5 + Math.floor(n / 2)) : 0;
    const par = Math.round(stages.reduce((s, k) => s + PAR[k], 0) + tough * 10 + stainCount * 0.6);
    const name = pick(T('names'), rng), avatar = pick(AVATAR, rng);
    return { n, type, color, stages, amount, tough, vip, stainCount, name, avatar, foamTint: FOAM_TINTS[n % FOAM_TINTS.length], par, seed: n * 7919 + 3 };
  }

  const toolRadius = () => 40 + save.up.width * 6;
  const toolPower = (tool) => 0.5 * (1 + 0.2 * (tool === 'washer' || tool === 'water' ? save.up.power : save.up.foam));

  // ---------- state ----------
  const G = {
    state: 'menu', prev: null, cfg: null, def: null, stageIdx: 0, stageKey: null, stage: null,
    progress: 0, lastProg: 0, base: 1, maskCount: 1, maskA: null, sData: null, checkT: 0, finishT: 0, shineT: 0,
    time: 0, t: 0, slide: 0, belt: 0, exitV: 0, earned: 0, hasHaze: false, foamRgb: '255,255,255', hudT: 0,
    completeToken: 0, combo: 0, comboT: 0, maxCombo: 0, milestone: false, shake: 0, gloss: 0.22,
    toughG: new Float32Array(SW * SH), stainT: new Uint8Array(SW * SH), stainCols: [], orderT: 0
  };
  const P = { x: 0, y: 0, down: false, inside: false, mouse: false, lx: null, ly: null };

  // ---------- layer generation ----------
  function clearLayer(l) { l.x.save(); l.x.setTransform(1, 0, 0, 1, 0, 0); l.x.clearRect(0, 0, l.c.width, l.c.height); l.x.restore(); }
  function maskOff(x) { x.globalCompositeOperation = 'destination-in'; x.drawImage(L.mask.c, 0, 0, CW, CH); x.globalCompositeOperation = 'source-over'; }

  function genDirt(x, d, amount, rng) {
    let g = x.createLinearGradient(0, d.roofY, 0, Cars.GROUND);
    g.addColorStop(0, `rgba(122,96,66,${0.5 + 0.35 * amount})`);
    g.addColorStop(0.5, `rgba(105,80,52,${0.75 + 0.2 * amount})`);
    g.addColorStop(1, 'rgba(80,58,38,0.98)');
    x.fillStyle = g; x.fillRect(0, 0, CW, CH);
    for (let i = 0; i < 220; i++) {
      const cx = rng() * CW, cy = d.roofY + rng() * (Cars.GROUND - d.roofY), r = 12 + rng() * 55;
      const col = MUD[Math.floor(rng() * MUD.length)];
      g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, rgba(col, 0.75)); g.addColorStop(1, rgba(col, 0));
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
    }
    for (let i = 0; i < 700; i++) {
      const cx = rng() * CW, cy = Cars.GROUND - Math.pow(rng(), 1.8) * 230, r = 1.5 + rng() * 5;
      x.fillStyle = rgba(MUD[Math.floor(rng() * MUD.length)], 0.9);
      x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
    }
    x.lineCap = 'round';
    for (let i = 0; i < 40; i++) {
      const x0 = rng() * CW, y0 = d.roofY + rng() * 150, len = 30 + rng() * 120;
      x.strokeStyle = rgba(MUD[Math.floor(rng() * MUD.length)], 0.55); x.lineWidth = 3 + rng() * 5;
      x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo(x0 + (rng() - 0.5) * 12, y0 + len / 2, x0 + (rng() - 0.5) * 8, y0 + len); x.stroke();
    }
    x.globalCompositeOperation = 'destination-out';
    const holes = Math.round((1 - amount) * 60);
    for (let i = 0; i < holes; i++) {
      const cx = rng() * CW, cy = d.roofY + rng() * 170, r = 30 + rng() * 50;
      g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, 'rgba(0,0,0,0.75)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
    }
    maskOff(x);
  }

  function genFoamFull(x, tint, rng) {
    x.fillStyle = rgba(tint, 0.94); x.fillRect(0, 0, CW, CH);
    for (let i = 0; i < 1100; i++) {
      const cx = rng() * CW, cy = rng() * CH, r = 3 + rng() * 12;
      x.strokeStyle = 'rgba(0,0,0,0.09)'; x.lineWidth = 1.2;
      x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.stroke();
      x.fillStyle = 'rgba(255,255,255,0.9)';
      x.beginPath(); x.arc(cx - r * 0.35, cy - r * 0.35, r * 0.25, 0, TAU); x.fill();
    }
    const g = x.createLinearGradient(0, 0, 0, Cars.GROUND);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.12)');
    x.fillStyle = g; x.fillRect(0, 0, CW, CH);
    maskOff(x);
  }

  function genHaze(x, rng) {
    x.fillStyle = 'rgba(214,221,228,0.45)'; x.fillRect(0, 0, CW, CH);
    for (let i = 0; i < 520; i++) {
      const cx = rng() * CW, cy = rng() * CH, r = 2 + rng() * 8;
      x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
      x.strokeStyle = 'rgba(150,160,170,0.35)'; x.lineWidth = 1; x.stroke();
    }
    for (let i = 0; i < 60; i++) {
      x.fillStyle = 'rgba(190,198,206,0.18)';
      x.beginPath(); x.ellipse(rng() * CW, rng() * CH, 30 + rng() * 60, 8 + rng() * 12, rng() * Math.PI, 0, TAU); x.fill();
    }
    maskOff(x);
  }

  // Stains: 1 bird dropping, 2 bug splat, 3 tar, 4 sticker. Each kind has its own toughness and debris colour.
  const STAIN = {
    1: { tough: 1.5, rgb: '240,238,228' }, 2: { tough: 1.3, rgb: '95,115,40' },
    3: { tough: 2.4, rgb: '28,28,30' }, 4: { tough: 1.9, rgb: null }
  };
  const STICKER_COLORS = ['#ffd23f', '#ff6fb1', '#3fd0ff', '#7ee06a', '#ff8a3d'];
  function onBody(cx, cy) {
    const sx = Math.floor(cx / SS), sy = Math.floor(cy / SS);
    return sx >= 0 && sy >= 0 && sx < SW && sy < SH && G.maskA[sy * SW + sx] > 220;
  }
  function drawBird(x, cx, cy, s, rng) {
    x.fillStyle = '#f3f1e8';
    for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(cx + (rng() - 0.5) * s, cy + (rng() - 0.5) * s * 0.7, s * (0.25 + rng() * 0.35), 0, TAU); x.fill(); }
    x.beginPath(); x.ellipse(cx + (rng() - 0.5) * s * 0.4, cy + s * 0.7, s * 0.14, s * 0.55, 0, 0, TAU); x.fill();
    x.fillStyle = '#9b988a';
    for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(cx + (rng() - 0.5) * s * 0.5, cy + (rng() - 0.5) * s * 0.4, s * (0.08 + rng() * 0.12), 0, TAU); x.fill(); }
    x.fillStyle = '#3d3b33';
    for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(cx + (rng() - 0.5) * s * 0.7, cy + (rng() - 0.5) * s * 0.5, 1.6, 0, TAU); x.fill(); }
  }
  function drawBug(x, cx, cy, s, rng) {
    x.fillStyle = 'rgba(150,170,60,0.85)';
    x.beginPath(); x.ellipse(cx - s * 0.6, cy, s * 0.9, s * 0.28, (rng() - 0.5) * 0.4, 0, TAU); x.fill();
    x.fillStyle = 'rgba(215,200,90,0.7)';
    x.beginPath(); x.ellipse(cx - s * 1.1, cy + 1, s * 0.4, s * 0.15, 0, 0, TAU); x.fill();
    x.fillStyle = '#26241b'; x.beginPath(); x.arc(cx, cy, s * 0.32, 0, TAU); x.fill();
    x.strokeStyle = '#26241b'; x.lineWidth = 1.4;
    for (let i = 0; i < 5; i++) {
      const a = rng() * TAU; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * s * 0.7, cy + Math.sin(a) * s * 0.7); x.stroke();
    }
  }
  function drawTar(x, cx, cy, s, rng) {
    x.fillStyle = '#141416';
    x.beginPath(); x.ellipse(cx, cy, s * 0.55, s * 0.42, rng() * Math.PI, 0, TAU); x.fill();
    for (let i = 0; i < 5; i++) { x.beginPath(); x.arc(cx + (rng() - 0.5) * s * 1.6, cy + (rng() - 0.5) * s, s * (0.06 + rng() * 0.12), 0, TAU); x.fill(); }
    x.fillStyle = 'rgba(255,255,255,0.45)'; x.beginPath(); x.arc(cx - s * 0.18, cy - s * 0.15, s * 0.1, 0, TAU); x.fill();
  }
  function drawSticker(x, cx, cy, s, rng, col) {
    x.save(); x.translate(cx, cy); x.rotate((rng() - 0.5) * 0.6);
    const w = s * 1.6, h = s * 1.1;
    x.fillStyle = '#ffffff'; rr(x, -w / 2 - 3, -h / 2 - 3, w + 6, h + 6, 8); x.fill();
    x.fillStyle = col; rr(x, -w / 2, -h / 2, w, h, 6); x.fill();
    const kind = Math.floor(rng() * 3);
    x.fillStyle = 'rgba(255,255,255,0.9)';
    if (kind === 0) { // star
      x.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? s * 0.16 : s * 0.38; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      x.closePath(); x.fill();
    } else if (kind === 1) { // stripes
      for (let i = -2; i <= 2; i++) x.fillRect(-w / 2 + 6, i * h * 0.17 - 2, w - 12, 4);
    } else { // heart-ish circle pair
      x.beginPath(); x.arc(-s * 0.13, -s * 0.05, s * 0.18, 0, TAU); x.arc(s * 0.13, -s * 0.05, s * 0.18, 0, TAU); x.fill();
      x.beginPath(); x.moveTo(-s * 0.3, s * 0.02); x.lineTo(0, s * 0.36); x.lineTo(s * 0.3, s * 0.02); x.fill();
    }
    x.fillStyle = 'rgba(0,0,0,0.12)'; x.beginPath(); x.moveTo(w / 2, -h / 2); x.lineTo(w / 2 - 14, -h / 2); x.lineTo(w / 2, -h / 2 + 14); x.fill();
    x.restore();
  }
  function genStains(x, d, count, rng) {
    G.toughG.fill(1); G.stainT.fill(0); G.stainCols = [];
    for (let i = 0, tries = 0; i < count && tries < 400; tries++) {
      const type = 1 + Math.floor(rng() * 4);
      let cx, cy, s;
      if (type === 1) { cx = d.rearX + rng() * (d.frontX - d.rearX); cy = d.roofY + 15 + rng() * (d.beltY + 40 - d.roofY); s = 26 + rng() * 14; }
      else if (type === 2) { cx = d.frontX - 40 - rng() * 230; cy = d.hoodY + rng() * 70; s = 14 + rng() * 6; }
      else if (type === 3) { cx = pick(d.wheels, rng) + (rng() - 0.5) * 260; cy = d.bottom - 60 + rng() * 40; s = 22 + rng() * 12; }
      else { cx = d.wheels[0] + 90 + rng() * (d.wheels[1] - d.wheels[0] - 180); cy = d.beltY + 45 + rng() * Math.max(10, d.bottom - d.beltY - 110); s = 30 + rng() * 12; }
      if (!onBody(cx, cy) || !onBody(cx - s, cy) || !onBody(cx + s, cy)) continue;
      const col = STICKER_COLORS[Math.floor(rng() * STICKER_COLORS.length)];
      if (type === 1) drawBird(x, cx, cy, s, rng); else if (type === 2) drawBug(x, cx, cy, s, rng);
      else if (type === 3) drawTar(x, cx, cy, s, rng); else drawSticker(x, cx, cy, s, rng, col);
      const rad = s * 1.3 + SS;
      for (let gy = Math.floor((cy - rad) / SS); gy <= Math.floor((cy + rad) / SS); gy++) {
        for (let gx = Math.floor((cx - rad) / SS); gx <= Math.floor((cx + rad) / SS); gx++) {
          if (gx < 0 || gy < 0 || gx >= SW || gy >= SH) continue;
          const k = gy * SW + gx;
          if (STAIN[type].tough >= G.toughG[k]) { G.toughG[k] = STAIN[type].tough; G.stainT[k] = type; }
        }
      }
      G.stainCols[type] = type === 4 ? hexRgb(col).join(',') : STAIN[type].rgb;
      i++;
    }
    maskOff(x);
  }

  // ---------- progress sampling ----------
  function sampleLayer(c) {
    sample.x.clearRect(0, 0, SW, SH);
    sample.x.drawImage(c, 0, 0, SW, SH);
    return sample.x.getImageData(0, 0, SW, SH).data;
  }
  function countAbove(data, th) { let n = 0; for (let i = 3; i < data.length; i += 4) if (data[i] > th) n++; return n; }

  function setupLevel(n, over) {
    const cfg = G.cfg = Object.assign(levelConfig(n), over || {});
    const d = G.def = Cars.get(cfg.type);
    const rng = rngFrom(cfg.seed);
    Object.values(L).forEach(clearLayer);
    Cars.draw(L.car.x, d, cfg.color);
    Cars.drawMask(L.mask.x, d);
    const m = sampleLayer(L.mask.c);
    G.maskA = new Uint8Array(SW * SH);
    for (let i = 0; i < SW * SH; i++) G.maskA[i] = m[i * 4 + 3];
    G.maskCount = Math.max(1, countAbove(m, 20));
    genDirt(L.dirt.x, d, cfg.amount, rng);
    genFoamFull(L.foamFull.x, cfg.foamTint, rng);
    G.hasHaze = cfg.stages.includes('polish');
    if (G.hasHaze) genHaze(L.haze.x, rng);
    if (cfg.stainCount) genStains(L.stains.x, d, cfg.stainCount, rng); else { G.toughG.fill(1); G.stainT.fill(0); }
    G.foamRgb = hexRgb(cfg.foamTint).join(',');
    G.stageIdx = -1; G.stage = null; G.stageKey = null; G.time = 0; G.progress = 0; G.sData = null;
    G.combo = 0; G.maxCombo = 0; G.gloss = 0.22;
  }

  function startStage(i) {
    G.stageIdx = i; G.stageKey = G.cfg.stages[i]; G.stage = STAGES[G.stageKey];
    G.progress = 0; G.lastProg = 0; G.finishT = 0; G.checkT = 0; G.milestone = false;
    G.sData = sampleLayer(L[G.stage.layer].c);
    if (G.stage.mode === 'erase') G.base = Math.max(1, countAbove(G.sData, 25));
    G.state = 'play';
    banner(T('st_' + G.stageKey));
    if (!save.seen[G.stageKey]) { $('hint').textContent = T('h_' + G.stageKey); show('hint', true); }
    buildDots(); updateHud(true);
  }

  function measure() {
    const st = G.stage;
    G.sData = sampleLayer(L[st.layer].c);
    if (st.mode === 'erase') G.progress = clamp(1 - countAbove(G.sData, 25) / G.base, 0, 1);
    else G.progress = clamp(countAbove(G.sData, 150) / G.maskCount, 0, 1);
    const gain = G.progress - G.lastProg; G.lastProg = G.progress;
    if (gain > 0.004 && P.down) {
      G.combo = Math.min(30, G.combo + 1); G.comboT = 0.7;
      G.maxCombo = Math.max(G.maxCombo, G.combo);
      Sfx.tone(380 + G.combo * 28, 0.07, 'sine', 0.06);
      if (G.combo % 8 === 0) popText(P.x, P.y - 60, `${T('combo')} x${G.combo}!`, '#ffd23f', 34);
    }
    if (!G.milestone && G.progress / st.th > 0.5) {
      G.milestone = true; popText(P.x, P.y - 40, pick(T('praise'), Math.random), '#ffffff', 40);
    }
  }
  function layerAlphaAt(lx, ly) {
    if (!G.sData) return 0;
    const sx = Math.floor(lx / SS), sy = Math.floor(ly / SS);
    if (sx < 0 || sy < 0 || sx >= SW || sy >= SH) return 0;
    return G.sData[(sy * SW + sx) * 4 + 3];
  }
  function cellAt(lx, ly) {
    const sx = Math.floor(lx / SS), sy = Math.floor(ly / SS);
    return (sx < 0 || sy < 0 || sx >= SW || sy >= SH) ? -1 : sy * SW + sx;
  }

  // ---------- tools ----------
  function eraseStamp(x, px, py, r, a) {
    x.globalCompositeOperation = 'destination-out';
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.6, `rgba(0,0,0,${a * 0.7})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill();
    x.globalCompositeOperation = 'source-over';
  }
  function paintStamp(x, px, py, r, a) {
    x.save(); x.beginPath(); x.arc(px, py, r, 0, TAU); x.clip();
    x.globalAlpha = Math.min(1, a); x.drawImage(L.foamFull.c, 0, 0, CW, CH);
    x.restore();
  }

  function applyTool(dt) {
    const st = G.stage, lc = L[st.layer].x, r = toolRadius();
    let a = toolPower(st.tool);
    if (st.layer === 'dirt') a /= G.cfg.tough;
    if (G.stageKey === 'rinse') a *= 1.5;
    if (G.stageKey === 'scrub') a *= 0.85;
    if (st.mode === 'paint') a *= 1.4;
    const lx = P.x - (CAR_X + G.slide), ly = P.y - CAR_Y;
    const px = P.lx == null ? lx : P.lx, py = P.ly == null ? ly : P.ly;
    // Stamps are spaced evenly from the last stamp, so slow strokes clean as well as fast ones.
    const step = r * 0.35, dist = Math.hypot(lx - px, ly - py);
    const stamp = st.mode === 'erase'
      ? (sx, sy, al) => {
        if (G.stageKey === 'scrub') { const k = cellAt(sx, sy); al /= k < 0 ? 1 : G.toughG[k]; }
        eraseStamp(lc, sx, sy, r, al);
      }
      : (sx, sy, al) => paintStamp(lc, sx, sy, r, al);
    if (P.lx == null) { stamp(lx, ly, a); P.lx = lx; P.ly = ly; }
    else if (dist >= step) {
      const n = Math.min(40, Math.floor(dist / step)), ux = (lx - px) / dist, uy = (ly - py) / dist;
      for (let i = 1; i <= n; i++) stamp(px + ux * step * i, py + uy * step * i, a);
      if (n === 40) { P.lx = lx; P.ly = ly; } else { P.lx = px + ux * step * n; P.ly = py + uy * step * n; }
    }
    stamp(lx, ly, a * Math.min(1, dt * 5));
    sprayFx(lx, ly, dt, r);
  }

  // ---------- particles & floating text ----------
  const parts = [], texts = [];
  function spawn(x, y, vx, vy, life, size, color, g, kind) {
    if (parts.length > 700) return;
    parts.push({ x, y, vx, vy, life, max: life, size, color, g, kind });
  }
  function popText(x, y, text, color, size) {
    texts.push({ x: clamp(x, 150, W - 150), y: clamp(y, 140, H - 60), text, color, size, t: 0 });
  }
  function updateParticles(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (p.kind === 0 && p.y > FLOOR + 6) { p.y = FLOOR + 6; p.vy *= -0.25; p.vx *= 0.5; }
      if (p.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); }
    }
    for (let i = texts.length - 1; i >= 0; i--) { texts[i].t += dt; texts[i].y -= 45 * dt; if (texts[i].t > 1.2) texts.splice(i, 1); }
  }
  function burst(x, y, n) {
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(80, 320); spawn(x, y, Math.cos(a) * v, Math.sin(a) * v, rand(0.4, 0.8), rand(8, 16), '255,255,255', 0, 2); }
  }
  function sprayFx(lx, ly, dt, r) {
    const wx = P.x, wy = P.y, tool = G.stage.tool, under = layerAlphaAt(lx, ly);
    if (tool === 'washer' || tool === 'water') {
      for (let i = 0; i < 3; i++) spawn(wx + rand(-10, 10), wy + rand(-10, 10), rand(-260, 260), rand(-380, -40), rand(0.3, 0.6), rand(1.5, 3.5), '205,232,255', 1200, 0);
      if (under > 40) {
        for (let i = 0; i < 2; i++) {
          const c = G.stageKey === 'wash' ? MUD_RGB[Math.floor(Math.random() * MUD_RGB.length)] : G.foamRgb;
          spawn(wx + rand(-r * 0.6, r * 0.6), wy + rand(-r * 0.6, r * 0.6), rand(-150, 150), rand(-80, 120), rand(0.5, 0.9), rand(3, 6), c, 1000, G.stageKey === 'wash' ? 0 : 1);
        }
      }
    } else if (tool === 'foam') {
      for (let i = 0; i < 2; i++) spawn(wx + rand(-15, 15), wy + rand(-15, 15), rand(-70, 70), rand(-90, 10), rand(0.5, 1), rand(4, 10), G.foamRgb, 80, 1);
    } else if (tool === 'sponge') {
      if (Math.random() < dt * 30) spawn(wx + rand(-25, 25), wy + rand(-20, 20), rand(-40, 40), rand(-40, 0), rand(0.4, 0.8), rand(3, 7), '255,255,255', 60, 1);
      const k = cellAt(lx, ly);
      if (under > 30 && k >= 0 && G.stainT[k] && Math.random() < dt * 35) {
        spawn(wx + rand(-20, 20), wy + rand(-15, 15), rand(-120, 120), rand(-160, -20), rand(0.5, 0.9), rand(2.5, 5), G.stainCols[G.stainT[k]], 900, 0);
      }
    } else if (tool === 'cloth') {
      if (under > 30 && Math.random() < dt * 25) spawn(wx + rand(-30, 30), wy + rand(-30, 30), 0, -20, 0.6, rand(6, 12), '255,255,255', 0, 2);
    }
  }
  function sparkleOnCar() {
    for (let k = 0; k < 20; k++) {
      const i = Math.floor(Math.random() * SW * SH);
      if (G.maskA[i] > 200) {
        const lx = (i % SW) * SS + rand(0, SS), ly = Math.floor(i / SW) * SS + rand(0, SS);
        spawn(CAR_X + G.slide + lx, CAR_Y + ly, 0, 0, rand(0.5, 0.9), rand(8, 16), '255,255,255', 0, 2);
        return;
      }
    }
  }
  function star4(x, y, s) {
    ctx.beginPath(); ctx.moveTo(x, y - s);
    ctx.quadraticCurveTo(x, y, x + s, y); ctx.quadraticCurveTo(x, y, x, y + s);
    ctx.quadraticCurveTo(x, y, x - s, y); ctx.quadraticCurveTo(x, y, x, y - s); ctx.fill();
  }
  function drawParticles() {
    for (const p of parts) {
      const a = clamp(p.life / p.max, 0, 1);
      if (p.kind === 2) {
        ctx.fillStyle = `rgba(${p.color},${a})`;
        star4(p.x, p.y, p.size * Math.sin(Math.PI * (1 - a)));
      } else {
        ctx.fillStyle = `rgba(${p.color},${a * (p.kind === 1 ? 0.9 : 0.85)})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
        if (p.kind === 1) { ctx.strokeStyle = `rgba(0,0,0,${a * 0.12})`; ctx.lineWidth = 1; ctx.stroke(); }
      }
    }
  }
  function drawTexts() {
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    for (const t of texts) {
      const a = t.t < 0.15 ? t.t / 0.15 : t.t > 0.8 ? 1 - (t.t - 0.8) / 0.4 : 1;
      const s = t.t < 0.15 ? 0.6 + 0.4 * (t.t / 0.15) * 1.15 : 1;
      ctx.save(); ctx.globalAlpha = clamp(a, 0, 1); ctx.translate(t.x, t.y); ctx.scale(s, s);
      ctx.font = `900 ${t.size}px "Trebuchet MS","Segoe UI",sans-serif`;
      ctx.strokeStyle = '#0b3a57'; ctx.lineWidth = t.size * 0.22; ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color; ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }
  }

  // ---------- background ----------
  function drawBrush(x, cx) {
    x.fillStyle = '#8c99a3'; x.fillRect(cx - 4, 64, 8, 40);
    const top = 100, bot = FLOOR - 10, w = 64;
    const g = x.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
    g.addColorStop(0, '#0e5f9e'); g.addColorStop(0.5, '#3fb0ff'); g.addColorStop(1, '#0b4c80');
    x.fillStyle = g; rr(x, cx - w / 2, top, w, bot - top, 18); x.fill();
    x.strokeStyle = 'rgba(255,255,255,0.2)'; x.lineWidth = 2;
    for (let yy = top + 12; yy < bot - 8; yy += 14) { x.beginPath(); x.moveTo(cx - w / 2 + 4, yy); x.quadraticCurveTo(cx, yy + 6, cx + w / 2 - 4, yy); x.stroke(); }
  }
  function genBg() {
    const x = bg.x;
    let g = x.createLinearGradient(0, 0, 0, FLOOR);
    g.addColorStop(0, '#24506d'); g.addColorStop(1, '#4b8db3');
    x.fillStyle = g; x.fillRect(0, 0, W, FLOOR);
    x.strokeStyle = 'rgba(255,255,255,0.07)'; x.lineWidth = 2;
    for (let yy = 72, row = 0; yy < FLOOR; yy += 56, row++) {
      x.beginPath(); x.moveTo(0, yy); x.lineTo(W, yy); x.stroke();
      for (let xx = (row % 2) * 56; xx < W; xx += 112) { x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx, Math.min(FLOOR, yy + 56)); x.stroke(); }
    }
    x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(0, FLOOR - 114, W, 114);
    x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(0, FLOOR - 120, W, 6);
    x.fillStyle = '#183447'; x.fillRect(0, 0, W, 64);
    x.fillStyle = '#10242f'; x.fillRect(0, 64, W, 8);
    for (let lx = 160; lx < W; lx += 320) {
      g = x.createRadialGradient(lx, 72, 4, lx, 72, 230);
      g.addColorStop(0, 'rgba(255,250,220,0.32)'); g.addColorStop(1, 'rgba(255,250,220,0)');
      x.fillStyle = g; x.fillRect(lx - 230, 64, 460, 250);
      x.fillStyle = '#e9f6ff'; rr(x, lx - 70, 60, 140, 12, 6); x.fill();
    }
    drawBrush(x, 38); drawBrush(x, W - 38);
    g = x.createLinearGradient(0, FLOOR, 0, H);
    g.addColorStop(0, '#3b444b'); g.addColorStop(1, '#1d2226');
    x.fillStyle = g; x.fillRect(0, FLOOR, W, H - FLOOR);
    [[260, 668], [1020, 668]].forEach(([dx, dy]) => {
      x.fillStyle = '#15191c'; rr(x, dx - 70, dy - 12, 140, 24, 6); x.fill();
      x.fillStyle = '#2b3238'; for (let i = -60; i < 60; i += 14) x.fillRect(dx + i, dy - 8, 7, 16);
    });
    x.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 6; i++) { x.beginPath(); x.ellipse(120 + i * 210, 690, 70, 6, 0, 0, TAU); x.fill(); }
  }
  function drawConveyor() {
    ctx.fillStyle = '#15191c'; ctx.fillRect(0, FLOOR, W, 18);
    ctx.fillStyle = 'rgba(242,182,48,0.6)';
    const ph = ((G.belt % 60) + 60) % 60;
    for (let x = -60 + ph; x < W + 60; x += 60) {
      ctx.beginPath(); ctx.moveTo(x, FLOOR + 4); ctx.lineTo(x + 18, FLOOR + 4); ctx.lineTo(x + 28, FLOOR + 9);
      ctx.lineTo(x + 18, FLOOR + 14); ctx.lineTo(x, FLOOR + 14); ctx.lineTo(x + 10, FLOOR + 9); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(0, FLOOR, W, 2);
  }

  // ---------- tool drawing ----------
  function drawGun(x, y, ang, tool) {
    const back = 40;
    ctx.strokeStyle = '#1c1f23'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * back, y - Math.sin(ang) * back);
    ctx.quadraticCurveTo(x + 40, y + 120, x + 160, H + 40); ctx.stroke();
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    if (Math.cos(ang) < 0) ctx.scale(1, -1);
    const body = tool === 'washer' ? '#f2b630' : tool === 'water' ? '#2fb36a' : '#e05591';
    ctx.fillStyle = '#9aa3ab'; ctx.fillRect(0, -4, 72, 8);
    ctx.fillStyle = '#2a2e33'; ctx.fillRect(66, -6, 14, 12);
    ctx.save(); ctx.translate(-30, 8); ctx.rotate(0.35); ctx.fillStyle = '#2a2e33'; rr(ctx, -9, 0, 18, 44, 6); ctx.fill(); ctx.restore();
    ctx.fillStyle = body; rr(ctx, -46, -13, 56, 26, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(-40, -10, 44, 5);
    if (tool === 'foam') {
      ctx.fillStyle = `rgb(${G.foamRgb})`; rr(ctx, -40, -46, 30, 34, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
  }
  function drawCloth(x, y) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(P.down ? Math.sin(G.t * 14) * 0.35 : 0.2);
    ctx.fillStyle = '#ffcc33'; rr(ctx, -38, -32, 76, 64, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(160,110,0,0.5)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-26, -8); ctx.quadraticCurveTo(0, 2, 26, -12); ctx.moveTo(-24, 12); ctx.quadraticCurveTo(0, 20, 24, 8); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; rr(ctx, -30, -26, 40, 10, 5); ctx.fill();
    ctx.restore();
  }
  function drawSponge(x, y) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(P.down ? Math.sin(G.t * 18) * 0.25 : -0.15);
    ctx.fillStyle = '#2f9e4f'; rr(ctx, -40, 8, 80, 18, 6); ctx.fill();
    ctx.fillStyle = '#ffd23f'; rr(ctx, -40, -28, 80, 40, 10); ctx.fill();
    ctx.fillStyle = 'rgba(190,140,0,0.45)';
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(-30 + (i % 5) * 15, -18 + Math.floor(i / 5) * 16 + (i % 2) * 4, 3, 0, TAU); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; rr(ctx, -34, -24, 46, 7, 4); ctx.fill();
    if (P.down) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-34 + i * 22, 28, 6 + (i % 2) * 3, 0, TAU); ctx.fill(); } }
    ctx.restore();
  }
  function drawTool() {
    if ((G.state !== 'play' && G.state !== 'stageClear') || !G.stage) return;
    if (!P.down && !(P.mouse && P.inside)) return;
    const tool = G.stage.tool, r = toolRadius(), x = P.x, y = P.y;
    if (!P.down || G.state !== 'play') {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
    if (tool === 'cloth') { drawCloth(x, y); return; }
    if (tool === 'sponge') { drawSponge(x, y); return; }
    const gx = x + 120, gy = y + 150, ang = Math.atan2(y - gy, x - gx);
    const tipX = gx + Math.cos(ang) * 80, tipY = gy + Math.sin(ang) * 80;
    if (P.down && G.state === 'play') {
      const col = tool === 'foam' ? `rgba(${G.foamRgb},0.95)` : 'rgba(205,235,255,0.85)';
      ctx.lineCap = 'round'; ctx.strokeStyle = col;
      ctx.lineWidth = tool === 'foam' ? 9 : tool === 'water' ? 7 : 4;
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = 0.45 + 0.2 * i;
        ctx.beginPath(); ctx.moveTo(tipX, tipY);
        ctx.quadraticCurveTo((tipX + x) / 2 + rand(-6, 6), (tipY + y) / 2 + rand(-6, 6), x + rand(-r * 0.4, r * 0.4), y + rand(-r * 0.4, r * 0.4));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
    drawGun(gx, gy, ang, tool);
  }

  function drawShine(cx) {
    const t = clamp(G.shineT / 1.2, 0, 1), sx = shine.x;
    clearLayer(shine);
    const px = -300 + t * (CW + 600);
    const g = sx.createLinearGradient(px - 130, 0, px + 130, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    sx.save(); sx.transform(1, 0, -0.45, 1, 0, 0); sx.fillStyle = g; sx.fillRect(-400, 0, CW + 1200, CH); sx.restore();
    maskOff(sx);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.7;
    ctx.drawImage(shine.c, cx, CAR_Y, CW, CH);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  // Slow moving reflection, visible only where the paint is already clean.
  function drawGloss(cx) {
    const x = gloss.x;
    clearLayer(gloss);
    x.save(); x.transform(1, 0, -0.5, 1, 0, 0);
    [[(G.t * 110) % (CW + 900) - 250, 90, 0.9], [(G.t * 110 + 520) % (CW + 900) - 250, 40, 0.7]].forEach(([px, w, a]) => {
      const g = x.createLinearGradient(px - w, 0, px + w, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(px - w, 0, w * 2, CH);
    });
    x.restore();
    x.globalCompositeOperation = 'destination-in'; x.drawImage(L.mask.c, 0, 0, CW, CH);
    x.globalCompositeOperation = 'destination-out';
    x.drawImage(L.dirt.c, 0, 0, CW, CH); x.drawImage(L.stains.c, 0, 0, CW, CH); x.drawImage(L.foam.c, 0, 0, CW, CH);
    if (G.hasHaze) x.drawImage(L.haze.c, 0, 0, CW, CH);
    x.globalCompositeOperation = 'source-over';
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = G.gloss;
    ctx.drawImage(gloss.c, cx, CAR_Y, CW, CH);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }

  // ---------- render ----------
  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const fy = offY + FLOOR * scale;
    ctx.fillStyle = '#22282d'; ctx.fillRect(0, 0, vw, vh);
    ctx.fillStyle = '#3f7ea3'; ctx.fillRect(0, Math.max(0, offY), vw, fy - Math.max(0, offY));
    if (offY > 0) { ctx.fillStyle = '#183447'; ctx.fillRect(0, 0, vw, offY + 1); } // ceiling above a tall viewport
    const sh = G.shake > 0 ? G.shake : 0;
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (offX + rand(-sh, sh) * scale), dpr * (offY + rand(-sh, sh) * scale));
    ctx.drawImage(bg.c, 0, 0);
    drawConveyor();
    const cx = CAR_X + G.slide;
    if (G.def) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(cx + (G.def.rearX + G.def.frontX) / 2, FLOOR + 2, (G.def.frontX - G.def.rearX) / 2 + 10, 14, 0, 0, TAU); ctx.fill();
      ctx.drawImage(L.car.c, cx, CAR_Y, CW, CH);
      if (G.hasHaze) ctx.drawImage(L.haze.c, cx, CAR_Y, CW, CH);
      ctx.drawImage(L.stains.c, cx, CAR_Y, CW, CH);
      ctx.drawImage(L.dirt.c, cx, CAR_Y, CW, CH);
      ctx.drawImage(L.foam.c, cx, CAR_Y, CW, CH);
      if (G.state === 'shine') drawShine(cx); else if (G.state !== 'menu') drawGloss(cx);
    }
    drawParticles();
    drawTool();
    drawTexts();
  }

  // ---------- update ----------
  function finishFill(dt) {
    const st = G.stage, x = L[st.layer].x;
    if (st.mode === 'erase') {
      x.globalCompositeOperation = 'destination-out'; x.fillStyle = `rgba(0,0,0,${Math.min(1, dt * 8)})`;
      x.fillRect(0, 0, CW, CH); x.globalCompositeOperation = 'source-over';
    } else {
      x.globalAlpha = Math.min(1, dt * 6); x.drawImage(L.foamFull.c, 0, 0, CW, CH); x.globalAlpha = 1;
    }
  }
  function clearStage() {
    G.state = 'stageClear'; G.finishT = 0; G.progress = 1; P.lx = null;
    save.seen[G.stageKey] = true; show('hint', false);
    Sfx.chime(); updateHud(true);
    const last = G.stageIdx === G.cfg.stages.length - 1;
    popText(W / 2, 230, last ? T('perfect') : pick(T('praise'), Math.random), '#ffd23f', last ? 64 : 48);
    burst(P.down ? P.x : W / 2, P.down ? P.y : 380, 18);
    G.shake = 7;
    if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) { try { navigator.vibrate(35); } catch (e) { /* ignore */ } }
  }
  function nextStage() {
    const st = G.stage, l = L[st.layer];
    clearLayer(l);
    if (st.mode === 'paint') l.x.drawImage(L.foamFull.c, 0, 0, CW, CH);
    if (G.stageKey === 'polish') G.gloss = 0.45;
    if (G.stageIdx + 1 < G.cfg.stages.length) startStage(G.stageIdx + 1);
    else { G.state = 'shine'; G.shineT = 0; Sfx.win(); updateHud(true); }
  }

  function update(dt) {
    G.t += dt;
    const s = G.state;
    if (s === 'enter') {
      const prev = G.slide;
      G.slide += (0 - G.slide) * Math.min(1, dt * 3.5);
      if (Math.abs(G.slide) < 1.5) { G.slide = 0; startStage(0); }
      G.belt += G.slide - prev;
    } else if (s === 'exit') {
      G.exitV = Math.min(2600, G.exitV + dt * 3000);
      const d = G.exitV * dt; G.slide += d; G.belt += d;
      if (G.slide > 1500) startLevel(save.level);
    } else if (s === 'play') {
      G.time += dt;
      if (P.down) applyTool(dt);
      G.checkT -= dt;
      if (G.checkT <= 0) {
        G.checkT = 0.1; measure();
        if (G.progress > 0.15) show('hint', false);
        if (G.progress >= G.stage.th) clearStage();
      }
    } else if (s === 'stageClear') {
      G.finishT += dt;
      if (G.finishT < 0.5) finishFill(dt); else if (G.finishT > 0.95) nextStage();
    } else if (s === 'shine') {
      G.shineT += dt;
      if (Math.random() < dt * 30) sparkleOnCar();
      if (G.shineT > 1.8) finishLevel();
    }
    if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; }
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 30);
    if (G.orderT > 0) { G.orderT -= dt; if (G.orderT <= 0) hideOrder(); }
    Sfx.setSpray(G.state === 'play' && P.down ? G.stage.tool : null);
    updateParticles(dt);
    G.hudT -= dt;
    if (G.hudT <= 0) { G.hudT = 0.1; updateHud(); }
    canvas.style.cursor = (G.state === 'play' || G.state === 'stageClear') ? 'none' : 'default';
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!window.__freeze) { update(dt); render(); } // __freeze: tools/video.js drives frames itself
    requestAnimationFrame(frame);
  }

  // ---------- input ----------
  function toWorld(e) {
    const r = canvas.getBoundingClientRect();
    P.x = (e.clientX - r.left - offX) / scale; P.y = (e.clientY - r.top - offY) / scale;
  }
  canvas.addEventListener('pointerdown', (e) => {
    Sfx.init(); toWorld(e);
    P.down = true; P.inside = true; P.mouse = e.pointerType === 'mouse'; P.lx = null;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => { toWorld(e); P.inside = true; P.mouse = e.pointerType === 'mouse'; });
  const pUp = (e) => { P.down = false; P.lx = null; if (e.pointerType !== 'mouse') P.inside = false; };
  canvas.addEventListener('pointerup', pUp);
  canvas.addEventListener('pointercancel', pUp);
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') P.inside = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.key === 'p') { if (G.state === 'paused') resumeGame(); else pauseGame(); }
    if (e.key === ' ' || e.key.startsWith('Arrow')) e.preventDefault(); // keep the portal page from scrolling
  });

  // ---------- UI ----------
  const show = (id, v) => $(id).classList.toggle('hidden', !v);
  const SCREENS = ['menu', 'shop', 'garage', 'complete', 'pause'];
  function only(id) { SCREENS.forEach((s) => show(s, s === id)); }
  function banner(text) {
    const b = $('banner'); b.textContent = text;
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  }
  function buildDots() {
    $('stageDots').innerHTML = G.cfg.stages.map((s, i) => `<b class="${i < G.stageIdx ? 'done' : i === G.stageIdx ? 'cur' : ''}">${i + 1}</b>`).join('');
  }
  function updateHud(force) {
    if ($('hud').classList.contains('hidden') && !force) return;
    if (!G.cfg) return;
    $('hudLevel').textContent = T('level') + ' ' + G.cfg.n + ' · ' + G.cfg.name + (G.cfg.vip ? ' ★' : '');
    $('hudStage').textContent = G.stageKey ? T('st_' + G.stageKey).replace('!', '') : '';
    const th = G.stage ? G.stage.th : 1;
    $('barFill').style.width = (G.stage ? Math.min(1, G.progress / th) * 100 : 0) + '%';
    $('hudTime').textContent = fmt(G.time);
    const par = $('hudPar');
    par.textContent = '★★★ ' + fmt(G.cfg.par);
    par.classList.toggle('miss', G.time > G.cfg.par);
  }
  function showOrder() {
    const c = G.cfg;
    $('oAvatar').textContent = c.name[0]; $('oAvatar').style.background = c.avatar;
    $('oName').textContent = c.name;
    $('oVip').textContent = T('vip'); show('oVip', c.vip);
    $('oCar').textContent = T('m_' + c.type);
    $('oReq').innerHTML = c.stages.map((s) => `<i>${T('s_' + s)}</i>`).join('');
    $('oTip').textContent = T('tipHint');
    const o = $('order'); o.classList.remove('out'); show('order', true);
    G.orderT = 2.6;
  }
  function hideOrder() {
    const o = $('order'); if (o.classList.contains('hidden')) return;
    o.classList.add('out'); setTimeout(() => { show('order', false); o.classList.remove('out'); }, 350);
  }

  function showMenu() {
    G.state = 'menu'; P.down = false;
    Ads.gameplayStop();
    show('hud', false); show('hint', false); show('order', false);
    $('title').innerHTML = T('title');
    $('menuCoins').textContent = save.coins;
    $('btnPlay').textContent = T('play');
    $('menuLevel').textContent = T('level') + ' ' + save.level;
    $('btnShop').textContent = T('shop');
    $('btnGarage').textContent = T('garage');
    $('btnSound').textContent = save.sound ? T('soundOn') : T('soundOff');
    only('menu');
    if (!G.cfg || G.cfg.n !== save.level) { setupLevel(save.level); }
    G.slide = 0;
  }
  function startLevel(n) {
    setupLevel(n);
    if (save.fresh === G.cfg.type) { save.fresh = null; persist(); }
    G.slide = -1500; G.state = 'enter'; parts.length = 0; texts.length = 0;
    only(null); show('hud', true); show('hint', false);
    buildDots(); updateHud(true);
    showOrder();
    Ads.gameplayStart();
  }
  function finishLevel() {
    G.state = 'complete'; P.down = false;
    Ads.gameplayStop();
    const c = G.cfg, t = G.time;
    const stars = t <= c.par ? 3 : t <= c.par * 1.6 ? 2 : 1;
    const base = Math.round((10 + c.n * 2 + c.stages.length * 3) * modelOf(c.type).pay * (c.vip ? 2 : 1));
    const tip = Math.round(base * (stars === 3 ? 0.5 : stars === 2 ? 0.2 : 0));
    const comboBonus = Math.min(20, G.maxCombo);
    const coins = base + tip + comboBonus;
    save.coins += coins; save.level = c.n + 1;
    save.models[c.type].w++;
    persist();
    G.earned = coins;
    if (stars === 3) Ads.happytime();
    $('cTitle').textContent = T('done');
    const token = ++G.completeToken;
    document.querySelectorAll('#stars span').forEach((e, i) => {
      e.className = '';
      if (i < stars) setTimeout(() => {
        if (token !== G.completeToken) return;
        e.className = 'on'; Sfx.tone(700 + i * 160, 0.18, 'triangle', 0.15);
      }, 350 + i * 260);
    });
    $('cTime').textContent = `${T('time')}: ${fmt(t)}`;
    const row = (k, v) => `<div><span>${k}</span><b>+${v}</b></div>`;
    $('cRows').innerHTML = row(T('r_base') + (c.vip ? ' (VIP)' : ''), base) + (tip ? row(T('r_tip'), tip) : '') + (comboBonus ? row(T('r_combo'), comboBonus) : '');
    $('cCoins').textContent = coins;
    const bd = $('btnDouble'); bd.disabled = false; bd.textContent = T('double');
    $('btnNext').textContent = T('next');
    show('hud', false); show('hint', false);
    only('complete');
    setTimeout(() => Sfx.coin(), 350 + stars * 260);
  }
  function pauseGame() {
    if (!['play', 'enter', 'stageClear', 'shine'].includes(G.state)) return;
    G.prev = G.state; G.state = 'paused'; P.down = false;
    $('pTitle').textContent = T('paused');
    $('btnResume').textContent = T('resume'); $('btnRestart').textContent = T('restart'); $('btnMenu').textContent = T('menu');
    only('pause');
    Ads.gameplayStop();
  }
  function resumeGame() {
    if (G.state !== 'paused') return;
    G.state = G.prev; only(null);
    Ads.gameplayStart();
  }

  // ---------- shop ----------
  const UPS = [{ k: 'width', base: 60 }, { k: 'power', base: 80 }, { k: 'foam', base: 70 }];
  const UP_MAX = 8;
  const upCost = (u) => Math.round(u.base * Math.pow(1.6, save.up[u.k]) / 5) * 5;
  function renderShop() {
    $('shopTitle').textContent = T('upgrades');
    $('shopCoins').textContent = save.coins;
    $('btnShopBack').textContent = T('back');
    $('shopList').innerHTML = UPS.map((u) => {
      const lv = save.up[u.k], maxed = lv >= UP_MAX, cost = upCost(u);
      const pips = Array.from({ length: UP_MAX }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
      return `<div class="card up"><div class="up-info"><b>${T('up_' + u.k)}</b><small>${T('up_' + u.k + '_d')}</small><div class="pips">${pips}</div></div>` +
        `<button class="btn buy" data-k="${u.k}" ${maxed || save.coins < cost ? 'disabled' : ''}>${maxed ? T('max') : '<span class="coin"></span>' + cost}</button></div>`;
    }).join('');
  }

  // ---------- garage ----------
  const thumbs = {};
  function carThumb(k, owned) {
    const key = k + (owned ? 1 : 0);
    if (thumbs[key]) return thumbs[key];
    const c = document.createElement('canvas'); c.width = 400; c.height = 168;
    const x = c.getContext('2d'); x.setTransform(0.4, 0, 0, 0.4, 0, 0);
    const d = Cars.get(k);
    if (owned) Cars.draw(x, d, Cars.colors[MODELS.findIndex((m) => m.k === k) % Cars.colors.length]);
    else {
      Cars.drawMask(x, d);
      x.globalCompositeOperation = 'source-in'; x.fillStyle = '#3a4754'; x.fillRect(0, 0, CW, CH);
    }
    return (thumbs[key] = c.toDataURL());
  }
  function renderGarage() {
    $('garageTitle').textContent = T('garageT');
    $('garageSub').textContent = T('garageSub');
    $('garageCoins').textContent = save.coins;
    $('btnGarageBack').textContent = T('back');
    $('garageList').innerHTML = MODELS.map((m) => {
      const s = save.models[m.k], name = T('m_' + m.k);
      const info = `<small>${T('pay')} x${m.pay.toFixed(2).replace(/\.?0+$/, '')}${s.owned ? ' · ' + T('washes') + ': ' + s.w : ''}</small>`;
      const btn = s.owned ? '' : `<button class="btn buy" data-m="${m.k}" ${save.coins < m.cost ? 'disabled' : ''}><span class="coin"></span>${m.cost}</button>`;
      const tag = save.fresh === m.k ? `<span class="tag">${T('isNew')}</span>` : '';
      return `<div class="gcar ${s.owned ? '' : 'locked'}">${tag}<img alt="" src="${carThumb(m.k, s.owned)}"><b>${name}</b>${info}${btn}</div>`;
    }).join('');
  }

  const tap = (id, fn) => $(id).addEventListener('click', (e) => { Sfx.init(); Sfx.click(); fn(e); });
  tap('btnPlay', () => startLevel(save.level));
  tap('btnShop', () => { renderShop(); only('shop'); });
  tap('btnShopBack', () => showMenu());
  tap('btnGarage', () => { renderGarage(); only('garage'); });
  tap('btnGarageBack', () => showMenu());
  tap('btnSound', () => {
    save.sound = !save.sound; persist(); Sfx.setMuted(!save.sound);
    $('btnSound').textContent = save.sound ? T('soundOn') : T('soundOff');
  });
  $('shopList').addEventListener('click', (e) => {
    const b = e.target.closest('.buy'); if (!b || b.disabled) return;
    const u = UPS.find((x) => x.k === b.dataset.k), cost = upCost(u);
    if (save.coins < cost || save.up[u.k] >= UP_MAX) return;
    save.coins -= cost; save.up[u.k]++; persist();
    Sfx.init(); Sfx.coin(); renderShop();
  });
  $('garageList').addEventListener('click', (e) => {
    const b = e.target.closest('.buy'); if (!b || b.disabled) return;
    const m = modelOf(b.dataset.m);
    if (!m || save.models[m.k].owned || save.coins < m.cost) return;
    save.coins -= m.cost; save.models[m.k].owned = true; save.fresh = m.k; persist();
    Sfx.init(); Sfx.win(); renderGarage();
    G.cfg = null; // menu preview should show the new car's level config
  });
  tap('btnPause', () => pauseGame());
  tap('btnResume', () => resumeGame());
  tap('btnRestart', () => startLevel(G.cfg.n));
  tap('btnMenu', () => showMenu());
  tap('btnDouble', async () => {
    const b = $('btnDouble'); b.disabled = true;
    const ok = await Ads.rewarded();
    if (ok) {
      save.coins += G.earned; persist();
      $('cCoins').textContent = G.earned * 2; b.textContent = T('doubled'); Sfx.coin();
    } else b.disabled = false;
  });
  tap('btnNext', async () => {
    only(null);
    if (G.cfg.n >= 2) await Ads.midgame();
    G.state = 'exit'; G.exitV = 200;
  });

  // ---------- boot ----------
  Sfx.setMuted(!save.sound);
  genBg();
  showMenu();
  Ads.init().then(() => {
    // Progress stored in the CrazyGames Data Module wins, so it follows the player across devices.
    const remote = Ads.dataGet(SAVE_KEY);
    if (remote && applySave(remote) && G.state === 'menu') { Sfx.setMuted(!save.sound); showMenu(); }
    Ads.onPlatformMute((m) => Sfx.setPlatformMute(m));
  });
  requestAnimationFrame(frame);

  // Test hook, only on a local dev server.
  if (location.hostname === 'localhost') {
    // setView: render at a fixed pixel size (and optional camera) for video capture.
    const setView = (w, h, sc, ox, oy) => {
      vw = w; vh = h; dpr = 1; canvas.width = w; canvas.height = h;
      scale = sc || Math.min(w / W, h / H);
      offX = ox !== undefined ? ox : (w - W * scale) / 2; offY = oy !== undefined ? oy : (h - H * scale) / 2;
    };
    window.__game = {
      G, P, L, bg, update, render, startLevel, setupLevel, startStage, popText, setView, save, parts, texts,
      genDirt, genFoamFull, clearLayer, rngFrom, CW, CH, CAR_X, CAR_Y, SW, SS
    };
  }
})();
