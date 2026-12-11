// Drift Park: top-down drift-and-park game. Plain canvas, procedural art.
(function () {
  'use strict';
  const { CARS, MAPS, PER_MAP, PARKED } = window.DATA;
  const LV = window.LEVELS;
  const PI = Math.PI, TAU = PI * 2;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const wrap = (a) => { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; };
  const canvas = $('game');
  let ctx = canvas.getContext('2d');
  let vw = 0, vh = 0, dpr = 1;
  const dark = document.createElement('canvas'), dctx = dark.getContext('2d');
  const TOUCH = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  // ---------- save ----------
  const SAVE_KEY = 'driftpark_save_v1';
  const save = { level: 1, coins: 0, car: 'compact', owned: ['compact'], stars: {}, sound: true, music: true };
  function applySave(raw) {
    if (!raw) return false;
    try {
      const d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return false;
      Object.assign(save, d);
      save.stars = d.stars || {}; save.owned = Array.isArray(d.owned) && d.owned.length ? d.owned : ['compact'];
      if (!CARS.some((c) => c.id === save.car)) save.car = 'compact';
      return true;
    } catch (e) { return false; }
  }
  try { applySave(localStorage.getItem(SAVE_KEY)); } catch (e) { /* ignore */ }
  function persist() {
    const s = JSON.stringify(save);
    try { localStorage.setItem(SAVE_KEY, s); } catch (e) { /* ignore */ }
    Ads.dataSet(SAVE_KEY, s);
  }
  const carSpec = () => CARS.find((c) => c.id === save.car) || CARS[0];
  const totalStars = () => Object.values(save.stars).reduce((a, b) => a + b, 0);
  const mapStars = (m) => { let s = 0; for (let i = 1; i <= PER_MAP; i++) s += save.stars[m * PER_MAP + i] || 0; return s; };
  const mapUnlocked = (m) => save.level > m * PER_MAP;
  const name = (o) => (LANG === 'tr' ? o.tr : o.en);

  // ---------- state ----------
  const G = {
    state: 'menu', n: 1, L: null, car: null, spec: null, time: 0, hits: 0, cones: 0, coinsGot: 0, damage: 0,
    drift: 0, driftCur: 0, driftT: 0, parkT: 0, bayState: 0, cool: 0, shake: 0, clock: 0, earned: 0, moved: 0,
    cam: { x: 0, y: 0, z: 1 }, tipT: 0, coinStreak: 0, coinStreakT: 0, rev: false, firstInput: false, result: null
  };
  const parts = [], texts = [], skids = [], flakes = [];
  const keys = {};
  const joy = { on: false, id: -1, bx: 0, by: 0, x: 0, y: 0 };

  // ---------- resize ----------
  function resize() {
    vw = window.innerWidth; vh = window.innerHeight; dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
    canvas.style.width = vw + 'px'; canvas.style.height = vh + 'px';
    dark.width = canvas.width; dark.height = canvas.height;
  }
  window.addEventListener('resize', resize);
  const baseZoom = () => Math.max(Math.min(vw, vh) / 540, Math.max(vw, vh) / 1080);

  // ---------- textures ----------
  const patterns = {};
  function noisePattern(base, amt, seed) {
    const k = base + amt + seed;
    if (patterns[k]) return patterns[k];
    const c = document.createElement('canvas'); c.width = c.height = 192;
    const x = c.getContext('2d'), r = LV.rngFrom(seed);
    x.fillStyle = base; x.fillRect(0, 0, 192, 192);
    for (let i = 0; i < 900; i++) {
      x.fillStyle = r() < 0.5 ? `rgba(255,255,255,${amt * r()})` : `rgba(0,0,0,${amt * r()})`;
      const s = 1 + r() * 2.5; x.fillRect(r() * 192, r() * 192, s, s);
    }
    patterns[k] = ctx.createPattern(c, 'repeat');
    return patterns[k];
  }

  // ---------- level setup ----------
  function startLevel(n) {
    const spec = carSpec();
    G.n = n; G.spec = spec;
    G.L = LV.build(n, spec);
    const s = G.L.start;
    G.car = { x: s.x, y: s.y, a: s.a, vx: 0, vy: 0, w: 0, steer: 0, wheel: 0, drifting: false, brake: false, thr: 0, hand: false };
    Object.assign(G, { time: 0, hits: 0, cones: 0, coinsGot: 0, damage: 0, drift: 0, driftCur: 0, driftT: 0, parkT: 0, bayState: 0, cool: 0, shake: 0, moved: 0, rev: false, firstInput: false, coinStreak: 0, result: null });
    G.L.coins.forEach((c) => { c.got = false; });
    G.L.cones.forEach((c) => { c.ox = c.x; c.oy = c.y; c.vx = 0; c.vy = 0; c.hit = false; c.rot = 0; c.vr = 0; });
    parts.length = 0; texts.length = 0; skids.length = 0; lastWheels = null;
    joy.on = false;
    const z = baseZoom();
    G.cam.x = s.x + Math.cos(s.a) * 120; G.cam.y = s.y + Math.sin(s.a) * 120; G.cam.z = z;
    G.state = 'play';
    only(null); $('hud').classList.remove('hidden');
    $('hudLevel').textContent = T('level') + ' ' + n;
    updateHud();
    Music.setKey(G.L.theme.key);
    setTip(null);
    if (n === 1) setTip(TOUCH ? 't_touch' : 't_keys', 99);
    else if (G.L.tip === 'drift') setTip('t_drift', 4);
    else if (n === 3 && TOUCH) setTip('t_reverse', 4);
    if (G.L.theme.id === 'snow') initFlakes();
    Ads.gameplayStart();
  }
  async function playLevel(n, fromNext) {
    if (fromNext && n > 3 && n % 3 === 1) { G.state = 'ad'; Ads.gameplayStop(); await Ads.midgame(); }
    startLevel(n);
  }
  function setTip(k, dur) {
    const el = $('tip');
    if (!k) { el.classList.add('hidden'); G.tipT = 0; G.tipKey = null; return; }
    el.textContent = T(k); el.classList.remove('hidden'); G.tipT = dur || 4; G.tipKey = k;
  }
  let toastT = 0;
  function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.remove('hidden'); toastT = 2; }

  // ---------- input ----------
  function controls() {
    const c = G.car, s = G.spec;
    const f = [Math.cos(c.a), Math.sin(c.a)], vf = c.vx * f[0] + c.vy * f[1];
    let thr = 0, steer = 0, hand = false, hard = false;
    const kUp = keys.ArrowUp || keys.KeyW, kDn = keys.ArrowDown || keys.KeyS;
    const kL = keys.ArrowLeft || keys.KeyA, kR = keys.ArrowRight || keys.KeyD;
    if (kUp || kDn || kL || kR || keys.Space) {
      thr = (kUp ? 1 : 0) - (kDn ? 1 : 0); steer = (kR ? 1 : 0) - (kL ? 1 : 0); hand = !!keys.Space;
    } else if (joy.on) {
      const dx = joy.x - joy.bx, dy = joy.y - joy.by, m = Math.hypot(dx, dy);
      if (m < 10) hard = true;
      else {
        const mag = clamp((m - 10) / 50, 0.25, 1), th = Math.atan2(dy, dx), diff = wrap(th - c.a);
        if (!G.rev && Math.abs(diff) > 2.15 && vf < 70) G.rev = true;
        else if (G.rev && Math.abs(diff) < 1.35) G.rev = false;
        if (G.rev) {
          const dr = wrap(th - c.a - PI);
          steer = clamp(-dr * 2.2, -1, 1); thr = -mag;
        } else {
          if (Math.abs(diff) > 2.15) { thr = -mag; steer = 0; } // pulled back while still rolling forward: brake first
          else {
            steer = clamp(diff * 2.2, -1, 1);
            thr = mag * (Math.abs(diff) > 1.3 ? 0.55 : 1);
            hand = Math.abs(diff) > 1.05 && vf > s.spd * 0.45;
          }
        }
      }
    } else hard = G.firstInput;
    return { thr, steer, hand, hard };
  }
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    keys[e.code] = true;
    audioOn();
    if (G.state === 'play' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) G.firstInput = true;
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) { if (G.state === 'play') pauseGame(); else if (G.state === 'paused') resumeGame(); }
    if (e.code === 'KeyR' && !e.repeat && (G.state === 'play' || G.state === 'over')) startLevel(G.n);
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; joy.on = false; });
  canvas.addEventListener('pointerdown', (e) => {
    audioOn();
    if (G.state !== 'play' || joy.on) return;
    joy.on = true; joy.id = e.pointerId; joy.bx = joy.x = e.clientX; joy.by = joy.y = e.clientY; G.firstInput = true;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!joy.on || e.pointerId !== joy.id) return;
    joy.x = e.clientX; joy.y = e.clientY;
    // the base follows a finger that drags far away, so direction changes stay quick
    const dx = joy.x - joy.bx, dy = joy.y - joy.by, m = Math.hypot(dx, dy);
    if (m > 70) { joy.bx = joy.x - dx / m * 70; joy.by = joy.y - dy / m * 70; }
  });
  const joyEnd = (e) => { if (e.pointerId === joy.id) joy.on = false; };
  canvas.addEventListener('pointerup', joyEnd);
  canvas.addEventListener('pointercancel', joyEnd);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  let audioStarted = false;
  function audioOn() {
    Sfx.init();
    if (!audioStarted && Sfx.ac) { audioStarted = true; Music.start(); }
  }

  // ---------- geometry ----------
  function corners(x, y, hl, hw, a) {
    const c = Math.cos(a), s = Math.sin(a);
    return [[x + c * hl - s * hw, y + s * hl + c * hw], [x - c * hl - s * hw, y - s * hl + c * hw], [x - c * hl + s * hw, y - s * hl - c * hw], [x + c * hl + s * hw, y + s * hl - c * hw]];
  }
  function sat(A, ax, ay, aa, b) {
    const B = corners(b.x, b.y, b.w / 2, b.h / 2, b.a);
    const axes = [[Math.cos(aa), Math.sin(aa)], [-Math.sin(aa), Math.cos(aa)], [Math.cos(b.a), Math.sin(b.a)], [-Math.sin(b.a), Math.cos(b.a)]];
    let best = 1e9, n = null;
    for (const ax2 of axes) {
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (const p of A) { const d = p[0] * ax2[0] + p[1] * ax2[1]; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
      for (const p of B) { const d = p[0] * ax2[0] + p[1] * ax2[1]; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
      const o = Math.min(a1, b1) - Math.max(a0, b0);
      if (o <= 0) return null;
      if (o < best) { best = o; n = ax2; }
    }
    let nx = n[0], ny = n[1];
    if ((ax - b.x) * nx + (ay - b.y) * ny < 0) { nx = -nx; ny = -ny; }
    return { nx, ny, d: best };
  }

  // ---------- physics ----------
  let lastWheels = null;
  function stepCar(dt, inp) {
    const c = G.car, s = G.spec, grip = G.L.theme.grip;
    const ca = Math.cos(c.a), sa = Math.sin(c.a);
    let vf = c.vx * ca + c.vy * sa, vr = -c.vx * sa + c.vy * ca;
    const af = Math.abs(vf);
    // longitudinal
    c.brake = false;
    if (inp.thr > 0) {
      if (vf < -8) { vf += 900 * dt; c.brake = true; } else vf += s.acc * inp.thr * Math.max(0, 1 - Math.pow(Math.max(0, vf) / s.spd, 2)) * dt;
    } else if (inp.thr < 0) {
      if (vf > 8) { vf -= 900 * dt * -inp.thr; c.brake = true; } else vf -= 320 * -inp.thr * Math.max(0, 1 - Math.pow(Math.max(0, -vf) / 150, 2)) * dt;
    } else {
      const dec = inp.hard ? 520 : 170;
      vf -= Math.sign(vf) * Math.min(af, dec * dt);
      if (inp.hard && af > 5) c.brake = true;
    }
    if (inp.hand) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 200 * dt);
    vf -= vf * 0.25 * dt;
    // steering
    c.steer += (inp.steer - c.steer) * Math.min(1, 9 * dt);
    c.wheel = s.steer * c.steer * (1 - 0.5 * Math.min(1, af / s.spd));
    const wb = s.len * 0.62;
    let yaw = vf / wb * Math.tan(c.wheel);
    // drift state
    const slide = Math.abs(vr);
    if (inp.hand && af > 70) c.drifting = true;
    else if (Math.abs(c.steer) > 0.75 && vf > s.spd * 0.55) c.drifting = true;
    else if (c.drifting && slide < 28 && !inp.hand) c.drifting = false;
    if (c.drifting) yaw *= 1.45 + (inp.hand ? 0.35 : 0);
    // drifting yaw follows the wheels a bit faster (was 3.5) so a slide settles instead of fishtailing
    c.w += (yaw - c.w) * Math.min(1, (c.drifting ? 6 : 11) * (0.5 + grip * 0.5) * dt);
    // lateral grip
    const g = (c.drifting ? s.drift : s.grip) * grip;
    const nvr = vr * Math.exp(-g * dt);
    if (c.drifting && vf > 0) vf += (Math.abs(vr) - Math.abs(nvr)) * 0.3;
    vr = nvr;
    c.vx = ca * vf - sa * vr; c.vy = sa * vf + ca * vr;
    c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.w * dt;
    c.vf = vf; c.vr = vr; c.thr = inp.thr;
  }

  function collide() {
    const c = G.car, s = G.spec, hl = s.len / 2, hw = s.wid / 2, R = Math.hypot(hl, hw);
    for (const b of G.L.boxes) {
      const br = Math.hypot(b.w, b.h) / 2;
      if (Math.abs(b.x - c.x) > br + R || Math.abs(b.y - c.y) > br + R) continue;
      const A = corners(c.x, c.y, hl, hw, c.a);
      const r = sat(A, c.x, c.y, c.a, b);
      if (!r) continue;
      c.x += r.nx * r.d; c.y += r.ny * r.d;
      const vn = c.vx * r.nx + c.vy * r.ny;
      if (vn >= 0) continue;
      // contact = deepest car corner
      let cp = A[0], md = 1e9;
      for (const p of A) { const dd = p[0] * r.nx + p[1] * r.ny; if (dd < md) { md = dd; cp = p; } }
      const jx = -1.3 * vn * r.nx, jy = -1.3 * vn * r.ny;
      c.vx += jx; c.vy += jy;
      c.vx *= 0.92; c.vy *= 0.92;
      const rx = cp[0] - c.x, ry = cp[1] - c.y;
      c.w = clamp(c.w + (rx * jy - ry * jx) / (s.len * s.len * 1.1), -6, 6);
      impact(-vn, cp[0], cp[1]);
    }
    // cones
    for (const k of G.L.cones) {
      const dx = k.x - c.x, dy = k.y - c.y;
      if (dx * dx + dy * dy > (R + 12) * (R + 12)) continue;
      const ca = Math.cos(c.a), sa = Math.sin(c.a);
      const lx = dx * ca + dy * sa, ly = -dx * sa + dy * ca;
      const qx = clamp(lx, -hl, hl), qy = clamp(ly, -hw, hw);
      let ex = lx - qx, ey = ly - qy, dist = Math.hypot(ex, ey);
      if (dist >= k.r) continue;
      if (dist < 0.01) { if (hl - Math.abs(lx) < hw - Math.abs(ly)) { ex = Math.sign(lx) || 1; ey = 0; } else { ex = 0; ey = Math.sign(ly) || 1; } dist = 0; } else { ex /= dist; ey /= dist; }
      const nx = ex * ca - ey * sa, ny = ex * sa + ey * ca;
      k.x += nx * (k.r - dist + 1); k.y += ny * (k.r - dist + 1);
      const sp = Math.hypot(c.vx, c.vy);
      k.vx = c.vx * 1.15 + nx * (60 + sp * 0.3); k.vy = c.vy * 1.15 + ny * (60 + sp * 0.3); k.vr = rand(-12, 12);
      c.vx *= 0.97; c.vy *= 0.97;
      if (!k.hit && sp > 15) {
        k.hit = true; G.cones++; Sfx.cone();
        popText(T('cone'), k.x, k.y - 14, '#ff9a3c', 18);
      }
    }
  }
  function impact(v, x, y) {
    if (v > 22 && G.cool <= 0) Sfx.crash(Math.min(1, v / 320) * 0.7);
    if (v < 45 || G.cool > 0) return;
    G.cool = 0.35;
    G.hits++;
    G.damage = Math.min(100, G.damage + (v - 35) * 0.15);
    G.shake = Math.min(14, v / 18);
    for (let i = 0; i < 14; i++) parts.push({ x, y, vx: rand(-160, 160), vy: rand(-160, 160), life: 0.35, max: 0.35, size: rand(1.5, 3), color: '255,214,90', kind: 'spark' });
    popText(T('crash'), x, y - 16, '#ff5a4a', 20);
    if (G.driftCur > 0) { G.driftCur = 0; G.driftT = 0; }
    if (G.damage >= 100) wreck();
  }

  function updateCones(dt) {
    for (const k of G.L.cones) {
      if (!k.vx && !k.vy) continue;
      k.x += k.vx * dt; k.y += k.vy * dt; k.rot += k.vr * dt;
      const fr = Math.exp(-3.2 * dt); k.vx *= fr; k.vy *= fr; k.vr *= fr;
      if (Math.hypot(k.vx, k.vy) < 4) { k.vx = 0; k.vy = 0; }
      for (const b of G.L.boxes) {
        if (LV.insideBox(b, k.x, k.y, k.r)) { k.x -= k.vx * dt * 1.5; k.y -= k.vy * dt * 1.5; k.vx *= -0.4; k.vy *= -0.4; break; }
      }
    }
  }

  function wheelsPos() {
    const c = G.car, s = G.spec, ca = Math.cos(c.a), sa = Math.sin(c.a);
    const bx = c.x - ca * s.len * 0.3, by = c.y - sa * s.len * 0.3, o = s.wid * 0.4;
    return [[bx - sa * o, by + ca * o], [bx + sa * o, by - ca * o]];
  }

  function updatePlay(dt) {
    const c = G.car, L = G.L;
    G.time += dt;
    G.cool = Math.max(0, G.cool - dt);
    const inp = controls();
    const steps = 4, h = dt / steps;
    for (let i = 0; i < steps; i++) { stepCar(h, inp); collide(); }
    if (G.state !== 'play') return;
    updateCones(dt);
    const sp = Math.hypot(c.vx, c.vy);
    G.moved += sp * dt;
    if (G.n === 1 && G.tipKey === 't_touch' && G.moved > 120) setTip('t_park', 5);
    if (G.n === 1 && G.tipKey === 't_keys' && G.moved > 120) setTip('t_park', 5);
    // skid marks and smoke
    const skidding = (c.drifting && sp > 60) || Math.abs(c.vr) > 45 || (c.brake && sp > 160 && inp.hard);
    const wp = wheelsPos();
    if (skidding && lastWheels) {
      for (let i = 0; i < 2; i++) skids.push([lastWheels[i][0], lastWheels[i][1], wp[i][0], wp[i][1]]);
      if (skids.length > 3000) skids.splice(0, skids.length - 3000);
      if (Math.random() < 0.7) {
        const p = wp[Math.random() < 0.5 ? 0 : 1], th = G.L.theme.id;
        const col = th === 'desert' ? '214,170,110' : th === 'snow' ? '255,255,255' : th === 'beach' ? '240,225,190' : '215,218,224';
        parts.push({ x: p[0], y: p[1], vx: rand(-20, 20) - c.vx * 0.1, vy: rand(-20, 20) - c.vy * 0.1, life: 0.9, max: 0.9, size: rand(5, 8), grow: 18, color: col, kind: 'smoke' });
      }
    }
    lastWheels = skidding ? wp : null;
    Sfx.screech(skidding ? clamp(sp / 250, 0.3, 1) : 0);
    const rpmBase = Math.abs(c.vf) / G.spec.spd;
    Sfx.engine(clamp(rpmBase * 0.65 + ((rpmBase * 3.2) % 1) * 0.35, 0, 1), Math.abs(inp.thr), true);
    // drift score
    if (c.drifting && sp > 110 && Math.abs(c.vr) > 30) { G.driftCur += Math.abs(c.vr) * dt * 0.6; G.driftT += dt; }
    else if (G.driftCur > 0) {
      if (G.driftCur >= 20) { const pts = Math.round(G.driftCur); G.drift += pts; popText(T('driftTxt') + ' +' + pts, c.x, c.y - 30, '#7df0ff', 22); }
      G.driftCur = 0; G.driftT = 0;
    }
    // coins
    G.coinStreakT -= dt; if (G.coinStreakT <= 0) G.coinStreak = 0;
    for (const k of L.coins) {
      if (k.got) continue;
      if (Math.hypot(k.x - c.x, k.y - c.y) < 28) {
        k.got = true; G.coinsGot++; Sfx.coin(G.coinStreak++); G.coinStreakT = 0.8;
        for (let i = 0; i < 8; i++) parts.push({ x: k.x, y: k.y, vx: rand(-90, 90), vy: rand(-90, 90), life: 0.4, max: 0.4, size: rand(2, 3.5), color: '255,214,60', kind: 'spark' });
        if (G.coinsGot === L.coins.length && L.coins.length > 3) popText(T('allCoins'), c.x, c.y - 40, '#ffd23f', 22);
      }
    }
    // parking
    const b = L.bay, A = corners(c.x, c.y, G.spec.len / 2, G.spec.wid / 2, c.a);
    const cb = Math.cos(-b.a), sb = Math.sin(-b.a);
    let inside = 0;
    for (const p of A) {
      const dx = p[0] - b.x, dy = p[1] - b.y, lx = dx * cb - dy * sb, ly = dx * sb + dy * cb;
      if (Math.abs(lx) <= b.l / 2 && Math.abs(ly) <= b.w / 2) inside++;
    }
    let ad = wrap(c.a - b.a); if (ad > PI / 2) ad -= PI; if (ad < -PI / 2) ad += PI;
    const aligned = Math.abs(ad) < 0.24;
    if (inside === 4 && aligned && sp < 16) { G.parkT += dt; G.bayState = 3; if (G.parkT === dt) Sfx.lock(); }
    else { G.parkT = Math.max(0, G.parkT - dt * 2); G.bayState = inside === 4 ? 2 : inside > 0 ? 1 : 0; }
    if (G.parkT >= 0.55) win();
  }

  function updateCamera(dt) {
    const c = G.car;
    if (!c) return;
    let lx = c.vx * 0.38, ly = c.vy * 0.38;
    const m = Math.hypot(lx, ly); if (m > 150) { lx *= 150 / m; ly *= 150 / m; }
    const k = Math.min(1, 3.5 * dt);
    G.cam.x += (c.x + lx - G.cam.x) * k; G.cam.y += (c.y + ly - G.cam.y) * k;
    const sp = Math.hypot(c.vx, c.vy), zt = baseZoom() * (1 - Math.min(0.14, sp / 2600));
    G.cam.z += (zt - G.cam.z) * Math.min(1, 2 * dt);
  }

  function update(dt) {
    G.clock += dt;
    if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.add('hidden');
    if (G.tipT > 0 && G.tipT < 90 && (G.tipT -= dt) <= 0) setTip(null);
    if (G.state === 'play') updatePlay(dt);
    else if (G.state === 'won' || G.state === 'wreck') {
      if (G.car) {
        const inp = { thr: 0, steer: 0, hand: false, hard: true };
        for (let i = 0; i < 4; i++) { stepCar(dt / 4, inp); collide(); }
        updateCones(dt);
      }
      Sfx.engine(0, 0, G.state === 'won'); Sfx.screech(0);
      if ((G.endT -= dt) <= 0) { if (G.state === 'won') showComplete(); else showOver(); }
    } else { Sfx.engine(0, 0, false); Sfx.screech(0); }
    if (G.L) updateCamera(dt);
    G.shake = Math.max(0, G.shake - dt * 40);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'smoke') { p.size += p.grow * dt; p.vx *= 0.96; p.vy *= 0.96; }
      if (p.kind === 'conf') { p.vy += 380 * dt; p.vx *= 0.98; p.rot += p.vr * dt; }
    }
    if (parts.length > 500) parts.splice(0, parts.length - 500);
    for (let i = texts.length - 1; i >= 0; i--) { const t = texts[i]; t.life -= dt; t.y -= 30 * dt; if (t.life <= 0) texts.splice(i, 1); }
    if (G.state === 'play') updateHud();
  }
  function popText(text, x, y, color, size) { texts.push({ text, x, y, color, size: size || 18, life: 1.1, max: 1.1 }); }

  // ---------- results ----------
  function win() {
    G.state = 'won'; G.endT = 1.1;
    setTip(null);
    if (G.driftCur >= 20) G.drift += Math.round(G.driftCur);
    G.driftCur = 0;
    const L = G.L, n = G.n;
    let stars = 3;
    if (G.hits + G.cones > 0) stars--;
    if (G.time > L.par) stars--;
    stars = Math.max(1, stars);
    const driftCoins = Math.floor(G.drift / 30);
    const earned = G.coinsGot + 10 + stars * 5 + driftCoins;
    const prevLevel = save.level;
    save.stars[n] = Math.max(save.stars[n] || 0, stars);
    save.level = Math.max(save.level, n + 1);
    save.coins += earned;
    persist();
    G.result = { stars, earned, driftCoins, newMap: n % PER_MAP === 0 && n < LV.TOTAL && prevLevel <= n, doubled: false };
    Sfx.win();
    const c = G.car;
    const cols = ['255,210,63', '229,72,77', '59,130,246', '34,200,120', '168,85,247'];
    for (let i = 0; i < 80; i++) {
      const a = rand(0, TAU), sp = rand(80, 320);
      parts.push({ x: c.x, y: c.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, life: rand(1, 1.8), max: 1.8, size: rand(3, 6), color: cols[i % 5], kind: 'conf', rot: rand(0, TAU), vr: rand(-10, 10) });
    }
    popText(stars === 3 ? T('perfect') : T('parked'), c.x, c.y - 40, '#7dff9a', 28);
    Ads.gameplayStop();
    if (stars === 3) Ads.happytime();
  }
  function wreck() {
    if (G.state !== 'play') return;
    G.state = 'wreck'; G.endT = 1.0;
    setTip(null); Sfx.fail(); Ads.gameplayStop();
    for (let i = 0; i < 30; i++) parts.push({ x: G.car.x, y: G.car.y, vx: rand(-40, 40), vy: rand(-40, 40), life: 1.4, max: 1.4, size: rand(8, 14), grow: 20, color: '70,70,75', kind: 'smoke' });
  }
  function showComplete() {
    G.state = 'complete';
    const r = G.result;
    $('hud').classList.add('hidden');
    $('cTitle').textContent = r.stars === 3 ? T('perfect') : T('parked');
    [...$('stars').children].forEach((s, i) => s.classList.toggle('on', i < r.stars));
    $('cInfo').textContent = `${T('time')}: ${G.time.toFixed(1)}s / ${G.L.par}s · ${T('hits')}: ${G.hits + G.cones}` + (r.driftCoins ? ` · ${T('driftBonus')}: +${r.driftCoins}` : '');
    $('cCoins').textContent = Tf('coinsEarned', { n: r.earned });
    $('btnDouble').textContent = T('double'); $('btnDouble').disabled = false; $('btnDouble').classList.toggle('hidden', !Ads.canReward());
    $('btnNext').textContent = T('next');
    $('btnReplay').textContent = T('replay'); $('btnMapsC').textContent = T('maps');
    only('complete');
    if (r.newMap) setTimeout(() => toast(Tf('newMap', { m: name(MAPS[LV.mapOf(G.n + 1)]) })), 400);
  }
  function showOver() {
    G.state = 'over';
    $('hud').classList.add('hidden');
    $('oTitle').textContent = T('wrecked'); $('oText').textContent = T('wreckedText');
    $('btnRetry').textContent = T('retry'); $('btnSkip').textContent = T('skip'); $('btnSkip').classList.toggle('hidden', !Ads.canReward()); $('btnOverMenu').textContent = T('menu');
    only('over');
  }

  // ---------- drawing: cars ----------
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    if (f > 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; } else { r *= 1 + f; g *= 1 + f; b *= 1 + f; }
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }
  // body styles: cabin = [rear, front] as fraction of length from centre; r = corner radius as fraction of width
  const STYLE = {
    compact: { r: 0.42, cab: [-0.3, 0.16] }, hatch: { r: 0.3, cab: [-0.4, 0.12] }, coupe: { r: 0.36, cab: [-0.3, 0.04] },
    muscle: { r: 0.18, cab: [-0.26, 0.04], stripes: true }, rally: { r: 0.26, cab: [-0.32, 0.1], rally: true },
    super: { r: 0.3, cab: [-0.18, 0.14], wedge: true },
    p0: { r: 0.3, cab: [-0.3, 0.12] }, p1: { r: 0.36, cab: [-0.4, 0.1] }, p2: { r: 0.16, cab: [-0.45, 0.28] }
  };
  function drawCarShape(x, y, a, len, wid, color, style, o) {
    o = o || {};
    const S = STYLE[style] || STYLE.p0, L = len, W = wid, hl = L / 2, hw = W / 2;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    // wheels
    ctx.fillStyle = '#16181c';
    const wl = L * 0.2, ww = W * 0.24, wx = L * 0.3;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      ctx.save(); ctx.translate(sx * wx, sy * (hw - ww * 0.2));
      if (sx > 0 && o.wheel) ctx.rotate(o.wheel);
      rr(-wl / 2, -ww / 2, wl, ww, 2); ctx.fill(); ctx.restore();
    }
    // body
    const r = W * S.r;
    if (S.wedge) {
      ctx.beginPath();
      ctx.moveTo(-hl, -hw + 2); ctx.quadraticCurveTo(-hl, -hw, -hl + 4, -hw);
      ctx.lineTo(hl * 0.35, -hw); ctx.quadraticCurveTo(hl, -hw * 0.75, hl, -hw * 0.3);
      ctx.lineTo(hl, hw * 0.3); ctx.quadraticCurveTo(hl, hw * 0.75, hl * 0.35, hw);
      ctx.lineTo(-hl + 4, hw); ctx.quadraticCurveTo(-hl, hw, -hl, hw - 2); ctx.closePath();
    } else rr(-hl, -hw, L, W, r);
    const gr = ctx.createLinearGradient(0, -hw, 0, hw);
    gr.addColorStop(0, shade(color, 0.28)); gr.addColorStop(0.45, color); gr.addColorStop(1, shade(color, -0.3));
    ctx.fillStyle = gr; ctx.fill();
    ctx.strokeStyle = shade(color, -0.45); ctx.lineWidth = 1.2; ctx.stroke();
    // stripes / livery
    if (S.stripes) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(-hl + 2, -4, L - 4, 2.6); ctx.fillRect(-hl + 2, 1.4, L - 4, 2.6); }
    if (S.rally) {
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(hl * 0.55, -hw); ctx.lineTo(hl * 0.75, -hw); ctx.lineTo(hl * 0.35, hw); ctx.lineTo(hl * 0.15, hw); ctx.closePath(); ctx.fill();
    }
    // cabin: glass + roof
    const c0 = S.cab[0] * L, c1 = S.cab[1] * L, ci = W * 0.14;
    ctx.fillStyle = '#1d2733';
    rr(c0, -hw + ci, c1 - c0, W - ci * 2, W * 0.2); ctx.fill();
    const roofIn = Math.min(6, (c1 - c0) * 0.18);
    ctx.fillStyle = shade(color, 0.12);
    rr(c0 + roofIn * 0.9, -hw + ci + 2, c1 - c0 - roofIn * 2.1, W - ci * 2 - 4, W * 0.15); ctx.fill();
    if (S.rally) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc((c0 + c1) / 2, 0, W * 0.17, 0, TAU); ctx.fill(); ctx.fillStyle = '#16181c'; ctx.font = `900 ${W * 0.24}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('7', (c0 + c1) / 2, 0.5); }
    // windshield glint
    ctx.fillStyle = 'rgba(160,210,255,0.35)';
    ctx.fillRect(c1 - roofIn * 1.1, -hw + ci + 2, roofIn * 0.6, (W - ci * 2) * 0.4);
    // mirrors
    ctx.fillStyle = shade(color, -0.25);
    ctx.fillRect(c1 - 4, -hw - 2, 4, 3); ctx.fillRect(c1 - 4, hw - 1, 4, 3);
    // lights
    ctx.fillStyle = o.lights ? '#ffffff' : '#fff6c8';
    rr(hl - 3, -hw + 2, 3, W * 0.22, 1); ctx.fill(); rr(hl - 3, hw - 2 - W * 0.22, 3, W * 0.22, 1); ctx.fill();
    ctx.fillStyle = o.brake ? '#ff2b2b' : '#a3161a';
    rr(-hl, -hw + 2, 2.5, W * 0.22, 1); ctx.fill(); rr(-hl, hw - 2 - W * 0.22, 2.5, W * 0.22, 1); ctx.fill();
    if (o.brake) { ctx.fillStyle = 'rgba(255,40,40,0.35)'; ctx.beginPath(); ctx.arc(-hl, -hw + 4, 6, 0, TAU); ctx.arc(-hl, hw - 4, 6, 0, TAU); ctx.fill(); }
    if (o.damage > 30) { ctx.strokeStyle = 'rgba(30,30,30,0.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(hl - 6, -hw + 3); ctx.lineTo(hl - 11, -2); ctx.lineTo(hl - 7, 4); if (o.damage > 65) { ctx.moveTo(-hl + 5, hw - 3); ctx.lineTo(-hl + 10, 2); } ctx.stroke(); }
    ctx.restore();
  }

  // ---------- drawing: world ----------
  function drawDecor(d, night) {
    const s = d.s;
    ctx.save(); ctx.translate(d.x, d.y);
    switch (d.kind) {
      case 'tree': case 'pine': {
        ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.arc(6, 8, 26 * s, 0, TAU); ctx.fill();
        if (d.kind === 'pine') {
          const snow = G.L && G.L.theme.id === 'snow';
          for (let k = 0; k < 3; k++) {
            const rr2 = (26 - k * 7) * s;
            ctx.fillStyle = k % 2 ? '#2f6b4a' : '#245a3c';
            ctx.beginPath(); for (let i = 0; i < 8; i++) { const an = i / 8 * TAU + d.r + k, rad = i % 2 ? rr2 * 0.6 : rr2; ctx.lineTo(Math.cos(an) * rad, Math.sin(an) * rad); } ctx.closePath(); ctx.fill();
            if (snow) { ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.arc(-rr2 * 0.25, -rr2 * 0.25, rr2 * 0.35, 0, TAU); ctx.fill(); }
          }
        } else {
          ctx.fillStyle = night ? '#1f4a2c' : '#3f8f3a'; ctx.beginPath(); ctx.arc(0, 0, 26 * s, 0, TAU); ctx.fill();
          ctx.fillStyle = night ? '#28603a' : '#56aa48';
          for (let i = 0; i < 4; i++) { const an = d.r + i * 1.6; ctx.beginPath(); ctx.arc(Math.cos(an) * 10 * s, Math.sin(an) * 10 * s, 13 * s, 0, TAU); ctx.fill(); }
          ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.arc(-8 * s, -8 * s, 9 * s, 0, TAU); ctx.fill();
        }
        break;
      }
      case 'bush':
        ctx.fillStyle = night ? '#24502f' : '#4c9c43';
        for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc((i - 1) * 11 * s, Math.sin(d.r + i) * 4, 10 * s, 0, TAU); ctx.fill(); }
        break;
      case 'lamp':
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(3, 4, 7, 0, TAU); ctx.fill();
        ctx.fillStyle = '#4b5360'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff4c0'; ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, TAU); ctx.fill();
        break;
      case 'palm':
        ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.arc(8, 10, 24 * s, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#3c9a46'; ctx.lineCap = 'round'; ctx.lineWidth = 7 * s;
        for (let i = 0; i < 6; i++) { const an = d.r + i / 6 * TAU; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(Math.cos(an + 0.3) * 18 * s, Math.sin(an + 0.3) * 18 * s, Math.cos(an) * 30 * s, Math.sin(an) * 30 * s); ctx.stroke(); }
        ctx.fillStyle = '#8a6237'; ctx.beginPath(); ctx.arc(0, 0, 5 * s, 0, TAU); ctx.fill();
        break;
      case 'umbrella': {
        const cols = ['#ff5a4a', '#ffffff', '#2f8fe0', '#ffd23f'];
        for (let i = 0; i < 8; i++) { ctx.fillStyle = cols[(i + Math.floor(d.r * 3)) % 2 ? 1 : Math.floor(d.r) % 4 === 1 ? 2 : 0]; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 22 * s, i / 8 * TAU, (i + 1) / 8 * TAU); ctx.fill(); }
        ctx.fillStyle = '#333'; ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, TAU); ctx.fill();
        ctx.fillStyle = '#f7f1e6'; rr(18 * s, -6, 26, 12, 3); ctx.fill();
        break;
      }
      case 'cactus':
        ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.arc(5, 6, 15 * s, 0, TAU); ctx.fill();
        ctx.fillStyle = '#4f8f43'; ctx.beginPath(); ctx.arc(0, 0, 11 * s, 0, TAU); ctx.fill();
        ctx.fillStyle = '#5ea94f'; ctx.beginPath(); ctx.arc(Math.cos(d.r) * 13 * s, Math.sin(d.r) * 13 * s, 6 * s, 0, TAU); ctx.arc(-Math.cos(d.r) * 12 * s, -Math.sin(d.r) * 12 * s, 5 * s, 0, TAU); ctx.fill();
        ctx.fillStyle = '#e86a8f'; ctx.beginPath(); ctx.arc(0, 0, 3 * s, 0, TAU); ctx.fill();
        break;
      case 'rock':
        ctx.fillStyle = '#a07650'; ctx.beginPath();
        for (let i = 0; i < 7; i++) { const an = i / 7 * TAU + d.r, rad = (12 + ((i * 37) % 7)) * s; ctx.lineTo(Math.cos(an) * rad, Math.sin(an) * rad); }
        ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(-4 * s, -4 * s, 5 * s, 0, TAU); ctx.fill();
        break;
      case 'snowman':
        ctx.fillStyle = 'rgba(80,110,140,0.25)'; ctx.beginPath(); ctx.arc(4, 5, 17 * s, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, 15 * s, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(0, 0, 9 * s, 0, TAU); ctx.strokeStyle = '#d5e2ee'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(9 * s, 0); ctx.lineTo(0, 2); ctx.fill();
        break;
      case 'bollard':
        ctx.fillStyle = '#20262d'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill();
        break;
      case 'crate':
        ctx.rotate(d.r); ctx.fillStyle = '#9a6a3c'; ctx.fillRect(-14 * s, -14 * s, 28 * s, 28 * s); ctx.strokeStyle = '#6d4724'; ctx.lineWidth = 2.5;
        ctx.strokeRect(-14 * s, -14 * s, 28 * s, 28 * s); ctx.beginPath(); ctx.moveTo(-14 * s, -14 * s); ctx.lineTo(14 * s, 14 * s); ctx.stroke();
        break;
    }
    ctx.restore();
  }

  function drawBox(b, th) {
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
    const w = b.w, h = b.h;
    if (b.kind === 'car') {
      ctx.restore();
      drawCarShape(b.x, b.y, b.a, b.w, b.h, b.color, 'p' + b.style, {});
      return;
    }
    if (b.kind === 'pillar') {
      ctx.fillStyle = '#c3c8ce'; ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.save(); ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w, h); ctx.clip();
      ctx.strokeStyle = '#ffc21a'; ctx.lineWidth = 4;
      for (let i = -w; i < w; i += 10) { ctx.beginPath(); ctx.moveTo(i, -h / 2); ctx.lineTo(i + h, h / 2); ctx.stroke(); }
      ctx.restore();
      ctx.strokeStyle = '#30363d'; ctx.lineWidth = 2; ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.restore(); return;
    }
    // walls and borders
    const col = th.wall;
    ctx.fillStyle = shade(col, -0.28); ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = col; ctx.fillRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6);
    if (th.id === 'harbor' || th.id === 'night' || b.kind === 'wall') {
      // hazard stripes along the long side
      ctx.save(); ctx.beginPath(); ctx.rect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6); ctx.clip();
      const long = w > h;
      ctx.strokeStyle = th.id === 'harbor' ? 'rgba(255,255,255,0.75)' : th.id === 'night' ? 'rgba(80,220,255,0.6)' : 'rgba(255,194,26,0.8)';
      ctx.lineWidth = long ? Math.min(6, h * 0.25) : Math.min(6, w * 0.25);
      ctx.setLineDash([16, 14]);
      ctx.beginPath();
      if (long) { ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); } else { ctx.moveTo(0, -h / 2); ctx.lineTo(0, h / 2); }
      ctx.stroke(); ctx.setLineDash([]);
      ctx.restore();
    }
    if (th.id === 'snow') { ctx.fillStyle = 'rgba(180,205,230,0.6)'; ctx.fillRect(-w / 2 + 3, h / 2 - 8, w - 6, 5); }
    ctx.restore();
  }

  function drawCone(k) {
    ctx.save(); ctx.translate(k.x, k.y);
    if (k.hit) {
      ctx.rotate(k.rot + Math.atan2(k.vy || 0.01, k.vx || 0.01));
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-9, -4, 20, 10);
      ctx.fillStyle = '#ff7a1a'; ctx.beginPath(); ctx.moveTo(-9, -6); ctx.lineTo(9, -2); ctx.lineTo(9, 2); ctx.lineTo(-9, 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-2, -4.5, 3, 9);
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(3, 4, 9, 0, TAU); ctx.fill();
      ctx.fillStyle = '#d9611a'; ctx.fillRect(-8, -8, 16, 16);
      ctx.fillStyle = '#ff7a1a'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 4.3, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#ffb070'; ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawCoin(k, i) {
    const t = G.clock * 4 + i * 0.7, sx = Math.abs(Math.cos(t)) * 0.75 + 0.25;
    ctx.save(); ctx.translate(k.x, k.y);
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(3, 5, 9 * sx, 9, 0, 0, TAU); ctx.fill();
    ctx.scale(sx, 1);
    ctx.fillStyle = '#c98a00'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(0, -0.6, 8.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff3a6'; ctx.beginPath(); ctx.arc(-2.5, -3, 2.8, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#d9a000'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, -0.6, 5.2, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  function drawBay(b) {
    const pulse = 0.5 + 0.5 * Math.sin(G.clock * 5);
    const st = G.state === 'won' ? 3 : G.bayState;
    const col = st === 3 ? '60,230,110' : st === 2 ? '255,160,40' : st === 1 ? '255,200,60' : '255,210,63';
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
    ctx.fillStyle = `rgba(${col},${(0.22 + pulse * 0.16) * (G.bayBoost || 1)})`;
    ctx.fillRect(-b.l / 2, -b.w / 2, b.l, b.w);
    ctx.strokeStyle = `rgba(${col},${0.75 + pulse * 0.25})`; ctx.lineWidth = 3; ctx.setLineDash([10, 7]); ctx.lineDashOffset = -G.clock * 20;
    ctx.strokeRect(-b.l / 2 + 1.5, -b.w / 2 + 1.5, b.l - 3, b.w - 3); ctx.setLineDash([]);
    // big P
    ctx.rotate(-b.a);
    ctx.fillStyle = `rgba(255,255,255,${0.35 + pulse * 0.2})`;
    ctx.font = `900 ${Math.min(b.w, b.l) * 0.62}px "Trebuchet MS",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('P', 0, 1);
    // lock ring
    if (G.parkT > 0 && G.state === 'play') {
      ctx.strokeStyle = '#3ce66e'; ctx.lineWidth = 5; ctx.beginPath();
      ctx.arc(0, 0, Math.min(b.w, b.l) * 0.42, -PI / 2, -PI / 2 + TAU * Math.min(1, G.parkT / 0.55)); ctx.stroke();
    }
    ctx.restore();
  }

  function drawGround(th, x0, y0, x1, y1) {
    const L = G.L;
    ctx.fillStyle = noisePattern(th.out, th.id === 'snow' ? 0.05 : 0.12, 3 + th.key);
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    if (th.id === 'beach') {
      // sea along the top
      ctx.fillStyle = '#3aa0d8'; ctx.fillRect(x0, y0, x1 - x0, Math.max(0, -210 - y0));
      ctx.fillStyle = '#8fd8f0'; ctx.fillRect(x0, -230, x1 - x0, 20);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3;
      for (let yy = -260; yy > y0; yy -= 46) { ctx.beginPath(); for (let xx = Math.floor(x0 / 60) * 60; xx < x1; xx += 60) { ctx.moveTo(xx + ((yy / 46) % 2) * 30 + Math.sin(G.clock + yy) * 8, yy); ctx.lineTo(xx + 22 + ((yy / 46) % 2) * 30 + Math.sin(G.clock + yy) * 8, yy); } ctx.stroke(); }
    }
    if (th.id === 'harbor') {
      ctx.fillStyle = noisePattern('#8d969e', 0.1, 9); ctx.fillRect(-140, -140, L.w + 280, L.h + 280);
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 5; ctx.strokeRect(-138, -138, L.w + 276, L.h + 276);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2;
      for (let yy = Math.floor(y0 / 40) * 40; yy < y1; yy += 40) {
        if (yy > -150 && yy < L.h + 150) continue;
        ctx.beginPath(); ctx.moveTo(x0, yy + Math.sin(G.clock * 1.5 + yy) * 4); ctx.lineTo(x1, yy + Math.sin(G.clock * 1.5 + yy) * 4); ctx.stroke();
      }
    }
    if (th.id === 'city' || th.id === 'night') {
      ctx.fillStyle = th.id === 'night' ? '#3a4049' : '#c7ccd2'; ctx.fillRect(-90, -90, L.w + 180, L.h + 180);
    }
    // the lot
    ctx.fillStyle = noisePattern(th.ground, th.id === 'snow' ? 0.08 : 0.14, 7 + th.key);
    ctx.fillRect(0, 0, L.w, L.h);
  }

  function initFlakes() {
    flakes.length = 0;
    for (let i = 0; i < 90; i++) flakes.push({ x: Math.random(), y: Math.random(), s: rand(1.5, 3.5), v: rand(0.04, 0.1), o: rand(0, TAU) });
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!G.L) { ctx.fillStyle = '#2b3340'; ctx.fillRect(0, 0, canvas.width, canvas.height); return; }
    const L = G.L, th = L.theme, z = G.cam.z, night = th.id === 'night';
    const shx = (Math.random() - 0.5) * G.shake, shy = (Math.random() - 0.5) * G.shake;
    const ox = vw / 2 - G.cam.x * z + shx, oy = vh / 2 - G.cam.y * z + shy;
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * ox, dpr * oy);
    const x0 = -ox / z - 20, y0 = -oy / z - 20, x1 = x0 + vw / z + 40, y1 = y0 + vh / z + 40;
    drawGround(th, x0, y0, x1, y1);
    // paint
    ctx.strokeStyle = th.line; ctx.globalAlpha = 0.85; ctx.lineCap = 'butt';
    for (const l of L.lines) { ctx.lineWidth = l.w; ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke(); }
    ctx.globalAlpha = 1;
    drawBay(L.bay);
    // skid marks
    if (skids.length) {
      ctx.strokeStyle = th.id === 'snow' ? 'rgba(70,95,125,0.3)' : th.id === 'desert' ? 'rgba(90,60,30,0.3)' : `rgba(18,18,20,${G.skidA || 0.32})`;
      ctx.lineWidth = G.spec.wid * 0.2; ctx.lineCap = 'round';
      ctx.beginPath();
      for (const s of skids) { ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); }
      ctx.stroke();
    }
    L.coins.forEach((k, i) => { if (!k.got) drawCoin(k, i); });
    // shadows then boxes
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (const b of L.boxes) {
      if (b.kind === 'border') continue;
      ctx.save(); ctx.translate(b.x + 4, b.y + 6); ctx.rotate(b.a); rr(-b.w / 2, -b.h / 2, b.w, b.h, 5); ctx.fill(); ctx.restore();
    }
    for (const b of L.boxes) {
      const br = Math.max(b.w, b.h);
      if (b.x + br < x0 || b.x - br > x1 || b.y + br < y0 || b.y - br > y1) continue;
      drawBox(b, th);
    }
    L.cones.forEach(drawCone);
    // player
    const c = G.car, s = G.spec;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.save(); ctx.translate(c.x + 4, c.y + 6); ctx.rotate(c.a); rr(-s.len / 2, -s.wid / 2, s.len, s.wid, 6); ctx.fill(); ctx.restore();
    if (G.state !== 'wreck' && G.state !== 'over') drawCarShape(c.x, c.y, c.a, s.len, s.wid, s.color, s.shape, { wheel: c.wheel, brake: c.brake || c.thr < 0, lights: night, damage: G.damage });
    else drawCarShape(c.x, c.y, c.a, s.len, s.wid, '#3b3d42', s.shape, { damage: 100 });
    // particles
    for (const p of parts) {
      const a = p.life / p.max;
      if (p.kind === 'smoke') { ctx.fillStyle = `rgba(${p.color},${a * 0.35})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill(); }
      else if (p.kind === 'conf') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = `rgba(${p.color},${Math.min(1, a * 2)})`; ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); ctx.restore(); }
      else { ctx.fillStyle = `rgba(${p.color},${a})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill(); }
    }
    for (const d of L.decor) { if (d.x > x0 - 60 && d.x < x1 + 60 && d.y > y0 - 60 && d.y < y1 + 60) drawDecor(d, night); }
    // night lighting
    if (night) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      dctx.setTransform(1, 0, 0, 1, 0, 0); dctx.globalCompositeOperation = 'source-over';
      dctx.clearRect(0, 0, dark.width, dark.height);
      dctx.fillStyle = 'rgba(6,10,28,0.74)'; dctx.fillRect(0, 0, dark.width, dark.height);
      dctx.globalCompositeOperation = 'destination-out';
      const sc = (x, y) => [dpr * (ox + x * z), dpr * (oy + y * z)];
      const hole = (x, y, r, a) => { const [sx, sy] = sc(x, y), R = r * z * dpr, g = dctx.createRadialGradient(sx, sy, 0, sx, sy, R); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); dctx.fillStyle = g; dctx.fillRect(sx - R, sy - R, R * 2, R * 2); };
      for (const d of L.decor) if (d.kind === 'lamp') hole(d.x, d.y, 230, 0.85);
      hole(L.bay.x, L.bay.y, 70, 0.7);
      const ca = Math.cos(c.a), sa = Math.sin(c.a);
      hole(c.x, c.y, 60, 0.6);
      hole(c.x + ca * 70, c.y + sa * 70, 85, 0.95); hole(c.x + ca * 140, c.y + sa * 140, 75, 0.7);
      L.coins.forEach((k) => { if (!k.got) hole(k.x, k.y, 22, 0.6); });
      ctx.drawImage(dark, 0, 0);
      ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * ox, dpr * oy);
    }
    // world texts
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const t of texts) {
      const a = Math.min(1, t.life / t.max * 2.5), sc2 = 1 + Math.max(0, (t.life / t.max - 0.85)) * 2;
      ctx.font = `900 ${t.size * sc2 / Math.max(0.8, z) * 1.15}px "Trebuchet MS",sans-serif`;
      ctx.lineWidth = 4 / Math.max(0.8, z); ctx.strokeStyle = `rgba(0,0,0,${a * 0.7})`; ctx.strokeText(t.text, t.x, t.y);
      ctx.globalAlpha = a; ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y); ctx.globalAlpha = 1;
    }
    // screen space overlays
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (th.id === 'snow') {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (const f of flakes) {
        f.y += f.v / 60; if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
        ctx.beginPath(); ctx.arc((f.x + Math.sin(G.clock + f.o) * 0.01) * vw, f.y * vh, f.s, 0, TAU); ctx.fill();
      }
    }
    if (G.state === 'play') {
      // live drift counter
      if (G.driftCur > 15) {
        const t = T('driftTxt') + ' ' + Math.round(G.driftCur);
        ctx.font = `900 italic ${clamp(vw * 0.05, 26, 44)}px "Trebuchet MS",sans-serif`; ctx.textAlign = 'center';
        ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.strokeText(t, vw / 2, vh * 0.2);
        ctx.fillStyle = '#7df0ff'; ctx.fillText(t, vw / 2, vh * 0.2);
      }
      // arrow to the spot when it is off screen
      const bx = ox + L.bay.x * z, by = oy + L.bay.y * z, m = 46;
      if (bx < m || bx > vw - m || by < m + 60 || by > vh - m) {
        const cx = vw / 2, cy = vh / 2, ang = Math.atan2(by - cy, bx - cx);
        const tx = Math.cos(ang), ty = Math.sin(ang);
        const k = Math.min((vw / 2 - m) / Math.max(0.001, Math.abs(tx)), (vh / 2 - m - 30) / Math.max(0.001, Math.abs(ty)));
        const px = cx + tx * k, py = cy + ty * k + 15;
        ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
        const pulse = 1 + Math.sin(G.clock * 6) * 0.1; ctx.scale(pulse, pulse);
        ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-10, -15); ctx.lineTo(-4, 0); ctx.lineTo(-10, 15); ctx.closePath(); ctx.stroke(); ctx.fill();
        ctx.restore();
        ctx.font = '900 16px "Trebuchet MS",sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd23f';
        ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 4;
        ctx.strokeText('P', px - tx * 30, py - ty * 30); ctx.fillText('P', px - tx * 30, py - ty * 30);
      }
      // joystick
      if (joy.on) {
        ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(joy.bx, joy.by, 60, 0, TAU); ctx.fill(); ctx.stroke();
        let dx = joy.x - joy.bx, dy = joy.y - joy.by; const mm = Math.hypot(dx, dy); if (mm > 60) { dx *= 60 / mm; dy *= 60 / mm; }
        ctx.fillStyle = G.rev ? 'rgba(255,120,90,0.85)' : 'rgba(255,255,255,0.8)';
        ctx.beginPath(); ctx.arc(joy.bx + dx, joy.by + dy, 26, 0, TAU); ctx.fill();
      } else if (G.n === 1 && !G.firstInput && TOUCH) drawHandHint();
    }
  }
  function drawHandHint() {
    const t = (G.clock % 1.6) / 1.6, x = vw / 2, y = vh * 0.78 - Math.min(1, t * 1.6) * 70;
    ctx.save(); ctx.globalAlpha = t > 0.85 ? (1 - t) / 0.15 : 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, vh * 0.78, 30, 0, TAU); ctx.stroke();
    ctx.translate(x, y); ctx.rotate(-0.35);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#1d2a36'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.quadraticCurveTo(-6, -6, 0, -6); ctx.quadraticCurveTo(6, -6, 6, 0);
    ctx.lineTo(6, 26); ctx.quadraticCurveTo(12, 22, 16, 27); ctx.quadraticCurveTo(22, 24, 26, 30); ctx.lineTo(26, 52);
    ctx.quadraticCurveTo(24, 66, 14, 70); ctx.lineTo(0, 70); ctx.quadraticCurveTo(-10, 60, -16, 46); ctx.quadraticCurveTo(-20, 38, -12, 36); ctx.lineTo(-6, 42); ctx.closePath();
    ctx.fill(); ctx.stroke(); ctx.restore();
  }

  // ---------- HUD ----------
  function updateHud() {
    $('hudTime').textContent = G.time.toFixed(1);
    $('hudTime').style.color = G.L && G.time > G.L.par ? '#ff9a8a' : '';
    $('hudCoins').textContent = G.coinsGot + '/' + (G.L ? G.L.coins.length : 0);
    $('hudDmg').style.width = G.damage + '%';
  }

  // ---------- screens ----------
  const SCREENS = ['menu', 'maps', 'garage', 'complete', 'over', 'pause'];
  function only(id) { SCREENS.forEach((s) => $(s).classList.toggle('hidden', s !== id)); }
  function showMenu() {
    G.state = 'menu';
    $('hud').classList.add('hidden'); setTip(null);
    $('title').innerHTML = T('title');
    $('menuLevel').textContent = save.level > LV.TOTAL ? Tf('endless', { n: save.level }) : T('level') + ' ' + save.level;
    $('menuCoins').textContent = save.coins;
    $('btnPlay').textContent = T('play');
    $('btnMaps').textContent = T('maps'); $('btnGarage').textContent = T('garage');
    $('btnSound').textContent = save.sound ? T('soundOn') : T('soundOff');
    $('btnMusic').textContent = save.music ? T('musicOn') : T('musicOff');
    only('menu');
    menuBackdrop();
    Ads.gameplayStop();
  }
  // menu background: the current map with the car idling, slowly orbiting camera
  function menuBackdrop() {
    const n = Math.min(save.level, LV.TOTAL);
    G.spec = carSpec(); G.L = LV.build(n, G.spec); G.n = n;
    const s = G.L.start;
    G.car = { x: s.x, y: s.y, a: s.a, vx: 0, vy: 0, w: 0, steer: 0, wheel: 0, drifting: false, brake: false, thr: 0 };
    G.cam.x = s.x; G.cam.y = s.y; G.cam.z = baseZoom() * 1.1;
    parts.length = 0; texts.length = 0; skids.length = 0;
    G.bayState = 0; G.parkT = 0;
    if (G.L.theme.id === 'snow') initFlakes();
  }

  function thumb(cv, map, carDef) {
    const x = cv.getContext('2d'), W = cv.width, H = cv.height;
    x.fillStyle = map.out; x.fillRect(0, 0, W, H);
    if (map.id === 'beach') { x.fillStyle = '#3aa0d8'; x.fillRect(0, 0, W, H * 0.2); }
    x.fillStyle = map.ground; x.fillRect(W * 0.08, H * 0.26, W * 0.84, H * 0.64);
    x.strokeStyle = map.line; x.lineWidth = 3;
    for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(W * (0.14 + i * 0.14), H * 0.26); x.lineTo(W * (0.14 + i * 0.14), H * 0.52); x.stroke(); }
    x.fillStyle = 'rgba(255,210,63,0.55)'; x.fillRect(W * 0.42 + 2, H * 0.27, W * 0.14 - 4, H * 0.24);
    withCtx(x, () => {
      [0, 1, 3, 4].forEach((i, j) => drawCarShape(W * (0.21 + i * 0.14), H * 0.39, PI / 2, H * 0.22, H * 0.11, PARKED[(j * 3 + map.key + 10) % PARKED.length], 'p' + (j % 3), {}));
      drawCarShape(W * 0.5, H * 0.72, -0.4, H * 0.26, H * 0.13, carDef.color, carDef.shape, {});
    });
    if (map.id === 'night') { x.fillStyle = 'rgba(6,10,28,0.45)'; x.fillRect(0, 0, W, H); }
    if (map.id === 'snow') { x.fillStyle = '#fff'; for (let i = 0; i < 20; i++) { x.beginPath(); x.arc((i * 53) % W, (i * 37) % H, 1.8, 0, TAU); x.fill(); } }
  }
  // draw helpers use the module-level ctx; temporarily point it at another canvas
  function withCtx(c2, fn) { const keep = ctx; ctx = c2; try { fn(); } finally { ctx = keep; } }

  function openMaps() {
    G.state = 'maps'; $('hud').classList.add('hidden'); setTip(null); Ads.gameplayStop();
    $('mapsTitle').textContent = T('mapsTitle');
    $('mapsStars').textContent = '★ ' + totalStars();
    const list = $('mapList'); list.innerHTML = '';
    MAPS.forEach((m, mi) => {
      const open = mapUnlocked(mi);
      const card = document.createElement('div'); card.className = 'chap' + (open ? '' : ' locked');
      const cv = document.createElement('canvas'); cv.width = 340; cv.height = 200;
      thumb(cv, m, carSpec());
      const info = document.createElement('div'); info.className = 'chap-info';
      info.innerHTML = `<b>${name(m)}</b><span>★ ${mapStars(mi)} / ${PER_MAP * 3}</span>` + (open ? '' : `<span class="lock">🔒 ${Tf('lockedMap', { m: name(MAPS[mi - 1]) })}</span>`);
      card.append(cv, info);
      if (open) {
        const grid = document.createElement('div'); grid.className = 'lvls';
        for (let i = 1; i <= PER_MAP; i++) {
          const n = mi * PER_MAP + i, st = save.stars[n] || 0, can = n <= save.level;
          const b = document.createElement('button');
          b.className = 'lv' + (!can ? ' lock' : n === save.level ? ' cur' : '');
          b.innerHTML = `${n}<i>${can ? '★'.repeat(st) : '🔒'}</i>`;
          if (can) b.addEventListener('click', () => { Sfx.click(); playLevel(n); });
          grid.append(b);
        }
        card.append(grid);
      }
      list.append(card);
    });
    if (save.level > LV.TOTAL) {
      const b = document.createElement('button'); b.className = 'btn big endless';
      b.textContent = Tf('endless', { n: save.level });
      b.addEventListener('click', () => { Sfx.click(); playLevel(save.level); });
      list.append(b);
    }
    only('maps');
    $('maps').scrollTop = 0;
  }

  function openGarage() {
    G.state = 'garage'; $('hud').classList.add('hidden'); setTip(null); Ads.gameplayStop();
    $('garageTitle').textContent = T('garageTitle');
    $('garageCoins').textContent = save.coins;
    $('btnFreeCoins').textContent = Tf('free', { n: 150 }); $('btnFreeCoins').classList.toggle('hidden', !Ads.canReward());
    const list = $('carList'); list.innerHTML = '';
    CARS.forEach((c) => {
      const own = save.owned.includes(c.id), sel = save.car === c.id;
      const card = document.createElement('div'); card.className = 'car' + (sel ? ' sel' : '');
      const cv = document.createElement('canvas'); cv.width = 400; cv.height = 220;
      const x = cv.getContext('2d');
      const gr = x.createLinearGradient(0, 0, 0, 220); gr.addColorStop(0, '#3a4452'); gr.addColorStop(1, '#232a33');
      x.fillStyle = gr; x.fillRect(0, 0, 400, 220);
      x.strokeStyle = 'rgba(255,255,255,0.25)'; x.lineWidth = 4; x.setLineDash([18, 12]); x.strokeRect(40, 22, 320, 176); x.setLineDash([]);
      withCtx(x, () => {
        ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.roundRect(200 - c.len * 2.9 + 10, 110 - c.wid * 2.9 + 14, c.len * 5.8, c.wid * 5.8, 24); ctx.fill();
        drawCarShape(200, 110, 0, c.len * 5.8, c.wid * 5.8, c.color, c.shape, { lights: true, wheel: 0.3 });
      });
      if (!own) { x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, 0, 400, 220); }
      const nm = document.createElement('b'); nm.textContent = name(c);
      const stat = (label, v) => { const d = document.createElement('div'); d.className = 'stat'; d.innerHTML = `<span>${label}</span><div><i style="width:${Math.round(clamp(v, 0.08, 1) * 100)}%"></i></div>`; return d; };
      const btn = document.createElement('button');
      if (sel) { btn.className = 'btn ghost dark'; btn.textContent = T('selected'); btn.disabled = true; }
      else if (own) { btn.className = 'btn'; btn.textContent = T('select'); }
      else { btn.className = 'btn big coin-txt'; btn.textContent = Tf('buy', { n: c.price }); }
      btn.addEventListener('click', () => {
        if (own) { save.car = c.id; persist(); Sfx.click(); openGarage(); return; }
        if (save.coins < c.price) { Sfx.bad(); toast(T('notEnough')); return; }
        save.coins -= c.price; save.owned.push(c.id); save.car = c.id; persist();
        Sfx.buy(); Ads.happytime(); toast(Tf('newCar', { v: name(c) })); openGarage();
      });
      card.append(cv, nm, stat(T('speed'), (c.spd - 230) / 190), stat(T('grip'), (c.grip - 7) / 5), stat(T('drift'), (3.2 - c.drift) / 1.7), btn);
      list.append(card);
    });
    only('garage');
  }

  function pauseGame() {
    if (G.state !== 'play') return;
    G.state = 'paused'; joy.on = false;
    $('pTitle').textContent = T('paused'); $('pHelp').textContent = TOUCH ? T('help') : T('helpKeys');
    only('pause'); Ads.gameplayStop();
  }
  function resumeGame() { if (G.state !== 'paused') return; G.state = 'play'; only(null); Ads.gameplayStart(); }

  // ---------- buttons ----------
  const tap = (id, fn) => $(id).addEventListener('click', (e) => { audioOn(); fn(e); });
  tap('btnPlay', () => { Sfx.click(); playLevel(save.level); });
  tap('btnMaps', () => { Sfx.click(); openMaps(); });
  tap('btnGarage', () => { Sfx.click(); openGarage(); });
  document.querySelectorAll('.back').forEach((b) => b.addEventListener('click', () => { Sfx.click(); showMenu(); }));
  tap('btnSound', () => { save.sound = !save.sound; persist(); Sfx.setMuted(!save.sound); $('btnSound').textContent = save.sound ? T('soundOn') : T('soundOff'); Sfx.click(); });
  tap('btnMusic', () => { save.music = !save.music; persist(); Music.setOn(save.music); $('btnMusic').textContent = save.music ? T('musicOn') : T('musicOff'); Sfx.click(); });
  tap('btnPause', () => { Sfx.click(); pauseGame(); });
  tap('btnReset', () => { Sfx.click(); if (G.state === 'play') startLevel(G.n); });
  tap('btnResume', () => { Sfx.click(); resumeGame(); });
  tap('btnRestart', () => { Sfx.click(); startLevel(G.n); });
  tap('btnMenu', () => { Sfx.click(); showMenu(); });
  tap('btnNext', () => { Sfx.click(); playLevel(G.n + 1, true); });
  tap('btnReplay', () => { Sfx.click(); startLevel(G.n); });
  tap('btnMapsC', () => { Sfx.click(); openMaps(); });
  tap('btnRetry', () => { Sfx.click(); startLevel(G.n); });
  tap('btnOverMenu', () => { Sfx.click(); showMenu(); });
  tap('btnDouble', async () => {
    const r = G.result; if (!r || r.doubled) return;
    Sfx.click(); $('btnDouble').disabled = true;
    const ok = await Ads.rewarded();
    if (!ok) { toast(T('noAd')); $('btnDouble').disabled = false; return; }
    r.doubled = true; save.coins += r.earned; persist();
    $('cCoins').textContent = Tf('coinsEarned', { n: r.earned * 2 }); $('btnDouble').classList.add('hidden');
    Sfx.buy(); toast(T('doubled'));
  });
  tap('btnSkip', async () => {
    Sfx.click();
    const ok = await Ads.rewarded();
    if (!ok) { toast(T('noAd')); return; }
    save.level = Math.max(save.level, G.n + 1); persist(); startLevel(G.n + 1);
  });
  tap('btnFreeCoins', async () => {
    Sfx.click();
    const ok = await Ads.rewarded();
    if (!ok) { toast(T('noAd')); return; }
    save.coins += 150; persist(); Sfx.buy(); openGarage();
  });
  $('btnResume').textContent = T('resume'); $('btnRestart').textContent = T('restart'); $('btnMenu').textContent = T('menu');
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { pauseGame(); if (Sfx.ac) Sfx.ac.suspend(); } else if (Sfx.ac && audioStarted) Sfx.ac.resume();
  });

  // ---------- loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    // some embeds report a 0x0 window at load and never fire resize
    if (!window.__freeze && (window.innerWidth !== vw || window.innerHeight !== vh)) resize();
    if (!window.__freeze) {
      if (G.state === 'menu' && G.car) { G.clock += dt; G.cam.x += Math.cos(G.clock * 0.15) * 12 * dt; G.cam.y += Math.sin(G.clock * 0.15) * 12 * dt; }
      else update(dt);
      render();
    }
    requestAnimationFrame(frame);
  }

  if (location.hostname === 'localhost') {
    const setView = (w, h) => {
      vw = w; vh = h; dpr = 1; canvas.width = w; canvas.height = h; dark.width = w; dark.height = h;
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    };
    window.__game = { G, save, keys, joy, parts, texts, skids, update, render, startLevel, playLevel, showMenu, openMaps, openGarage, persist,
      setView, win, build: LV.build, drawCarShape, popText, baseZoom, get ctx() { return ctx; } };
  }

  resize();
  Sfx.setMuted(!save.sound);
  Music.setOn(save.music);
  showMenu();
  Ads.init().then(() => {
    const remote = Ads.dataGet(SAVE_KEY);
    if (remote && applySave(remote) && G.state === 'menu') { Sfx.setMuted(!save.sound); Music.setOn(save.music); showMenu(); }
    Ads.onPlatformMute((m) => Sfx.setPlatformMute(m));
  });
  requestAnimationFrame(frame);
})();
