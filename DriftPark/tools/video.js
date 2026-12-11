// Renders the gameplay video frame by frame and POSTs JPEG frames to the capture server.
// A bot drives through the on-screen joystick, following each level's route and parking in the bay.
// Usage: python _ortak/save_server.py DriftPark 8128, open http://localhost:8128/?lang=en,
//   set window.__vidMode = 'land' | 'port', load this file. Result: window.__vid = { done, ... }.
// window.__vidEval = [levels] only simulates those levels and reports how the bot did (no frames).
(async function () {
  'use strict';
  const g = window.__game, G = g.G, joy = g.joy, save = g.save, PI = Math.PI;
  const MODE = window.__vidMode || 'land';
  const EVAL = window.__vidEval || null;
  const LEVELS = window.__vidLevels || [15, 51]; // beach maze with drifts, then a night-lot park
  const [W, H] = MODE === 'land' ? [1920, 1080] : [1080, 1620];
  const TOTAL = 597, FPS = 30, DT = 1 / FPS;
  const INTRO = 30, FADE = 15, OUTRO = 30, WIN_HOLD = 34;
  const st = window.__vid = { done: false, frame: 0, levels: [] };

  window.__freeze = true;
  save.car = window.__vidCar || 'super';
  document.getElementById('ui').style.display = 'none';
  // the game pauses on visibilitychange; the capture tab may be in the background
  window.addEventListener('visibilitychange', (e) => e.stopImmediatePropagation(), true);
  try { Sfx.setMuted(true); } catch (e) { /* ignore */ }
  g.setView(W, H);

  // ---------- bot ----------
  const wrap = (a) => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
  const BR = 380; // braking used for planning speeds
  let R = null;
  function plan() {
    const L = G.L, pts = L.route.map(([x, y]) => [x, y]);
    // the last leg runs along the bay axis; extend it past the bay so the aim point never runs out
    const b = L.bay, n = pts.length, [ax, ay] = pts[n - 2], [bx, by] = pts[n - 1];
    let dx = bx - ax, dy = by - ay; const m = Math.hypot(dx, dy); dx /= m; dy /= m;
    // snap the end to the bay centre, coming in along its axis
    const ux = Math.cos(b.a), uy = Math.sin(b.a), s = Math.sign(dx * ux + dy * uy) || 1;
    pts[n - 1] = [b.x, b.y];
    pts.push([b.x + ux * s * 400, b.y + uy * s * 400]);
    // swing wide before the turn into the bay: come in on the far side of the lane
    const C = pts[n - 2], [px, py] = pts[n - 3];
    let ex = C[0] - px, ey = C[1] - py; const em = Math.hypot(ex, ey); ex /= em; ey /= em;
    const fx = ux * s, fy = uy * s, off = window.__vidSwing == null ? 34 : window.__vidSwing, pre = window.__vidPre == null ? 70 : window.__vidPre;
    if (Math.abs(ex * fx + ey * fy) < 0.3 && em > pre + 40) {
      pts.splice(n - 2, 1, [C[0] - ex * pre - fx * off, C[1] - ey * pre - fy * off], [C[0] - fx * off * 0.3, C[1] - fy * off * 0.3]);
    }
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    // corner speeds: the last corner (into the bay) is taken slowly, the rest flat out with a drift
    const corners = [], nn = pts.length - 1;
    for (let i = 1; i < nn - 1; i++) {
      const a1 = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]), a2 = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
      const turn = Math.abs(wrap(a2 - a1));
      const v = i >= nn - 3 && turn > 0.5 ? (window.__vidLastV || 120) : turn > 1.2 ? (window.__vidCornerV || 230) : turn > 0.5 ? 300 : 999;
      corners.push({ s: cum[i], v });
    }
    R = { pts, cum, end: cum[nn - 1], corners, si: 0, phase: 'drive', t: 0 };
  }
  function pointAt(s) {
    const { pts, cum } = R;
    let i = 1; while (i < pts.length - 1 && cum[i] < s) i++;
    const t = Math.max(0, Math.min(1, (s - cum[i - 1]) / (cum[i] - cum[i - 1])));
    return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
  }
  function project(c) {
    let best = null;
    for (let i = R.si; i < Math.min(R.pts.length - 1, R.si + 2); i++) {
      const [ax, ay] = R.pts[i], [bx, by] = R.pts[i + 1], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      const t = Math.max(0, Math.min(1, ((c.x - ax) * dx + (c.y - ay) * dy) / l2));
      const d = Math.hypot(ax + dx * t - c.x, ay + dy * t - c.y);
      if (!best || d < best.d - 1) best = { i, d, s: R.cum[i] + Math.sqrt(l2) * t };
    }
    R.si = best.i;
    return best.s;
  }
  // joystick: base fixed on screen, knob pushed towards the aim direction (screen = world rotation 0)
  const base = MODE === 'land' ? [W * 0.84, H * 0.72] : [W * 0.5, H * 0.8];
  function stick(th, len) {
    joy.on = true; joy.bx = base[0]; joy.by = base[1];
    joy.x = base[0] + Math.cos(th) * len; joy.y = base[1] + Math.sin(th) * len;
  }
  function drive() {
    const c = G.car, sp = Math.hypot(c.vx, c.vy);
    const s = project(c), remain = R.end - s;
    if (R.phase === 'stop' || (remain < 6 && sp < 40)) {
      R.phase = 'stop';
      stick(0, 0); // centred stick = brake
      return;
    }
    const la = Math.max(26, Math.min((window.__vidLa0 || 45) + sp * (window.__vidLaK || 0.2), remain * 0.8 + 30));
    const [tx, ty] = pointAt(s + la);
    // steer on the direction of travel (not the nose), so it stays stable while sliding.
    // The game turns stick angle into steer = (stick - nose) * 2.2, so aim the stick accordingly.
    const hv = sp > 40 ? Math.atan2(c.vy, c.vx) : c.a, slip = wrap(c.a - hv);
    const e = wrap(Math.atan2(ty - c.y, tx - c.x) - hv);
    const de = R.eprev == null ? 0 : wrap(e - R.eprev) / DT; R.eprev = e;
    const smax = sp > G.spec.spd * 0.5 ? (window.__vidSmax || 0.7) : 1;
    let steer = Math.max(-smax, Math.min(smax, e * (window.__vidKp || 2.4) + de * (window.__vidKd || 0) - slip * (window.__vidKs || 0.6)));
    let vdes = Math.min(window.__vidVmax || G.spec.spd, Math.sqrt(2 * BR * Math.max(0, remain - 4)) + 10);
    for (const k of R.corners) if (k.s > s - 10) vdes = Math.min(vdes, Math.sqrt(k.v * k.v + 2 * BR * Math.max(0, k.s - s)));
    // a sharp swipe at speed: the game pulls the handbrake and the car drifts
    const kick = window.__vidKick == null ? 0.7 : window.__vidKick;
    if (kick && Math.abs(e) > kick && sp > 200 && remain > 220) { stick(c.a + Math.sign(e) * 1.2, 55); R.kick = (R.kick || 0) + 1; return; }
    if (sp > vdes + 25 && Math.abs(steer) < 0.5) stick(0, 0);
    else stick(c.a + steer / 2.2, 10 + 50 * Math.max(0, Math.min(1, (vdes - sp) / 90 + 0.25)));
  }

  // per-level bot settings (found with __vidEval runs), applied through the window.__vid* knobs
  const PARAMS = window.__vidParams || {
    15: { __vidCornerV: 180, __vidLa0: 80, __vidLaK: 0.45, __vidKick: 0, __vidKp: 1.5, __vidSmax: 1, __vidKd: 0.2, __vidVmax: 260, __vidLastV: 140, __vidSwing: 0, __vidPre: 90, __vidKs: 1 },
    51: { __vidCornerV: 210, __vidLa0: 45, __vidLaK: 0.45, __vidKick: 0, __vidKp: 2.6, __vidSmax: 0.65, __vidKd: 0.3, __vidVmax: 260, __vidLastV: 140, __vidSwing: 34, __vidPre: 90, __vidKs: 0.3 }
  };
  function startLevel(n) {
    Object.assign(window, PARAMS[n] || {});
    g.startLevel(n);
    plan();
  }
  function stepBot() {
    if (G.state === 'play') drive();
    else joy.on = false;
    if (G.state === 'paused') G.state = 'play';
    g.update(DT);
    st.maxDmg = Math.max(st.maxDmg || 0, G.damage);
  }

  // ---------- evaluation: how does the bot do on these levels? ----------
  if (EVAL) {
    const res = [];
    for (const n of EVAL) {
      startLevel(n);
      let f = 0;
      const tr = [];
      while (G.state === 'play' && f < 30 * 20) {
        stepBot(); f++;
        if (f % 10 === 0) { const c = G.car; tr.push([f / 30, c.x | 0, c.y | 0, +c.a.toFixed(2), Math.hypot(c.vx, c.vy) | 0, Math.round(R.end - project(c)), R.phase[0], joy.x === joy.bx && joy.y === joy.by ? 'B' : '']); }
      }
      st.trace = st.trace || {}; st.trace[n] = { tr, pts: R.pts.map(([a, b]) => [a | 0, b | 0]), bay: G.L.bay };
      res.push({ n, type: G.L.type, map: G.L.theme.id, state: G.state, t: +(f / 30).toFixed(1), hits: G.hits, cones: G.cones, dmg: Math.round(G.damage), drift: G.drift + Math.round(G.driftCur), coins: G.coinsGot + '/' + G.L.coins.length, stars: G.result && G.result.stars, parkT: +G.parkT.toFixed(2), bay: G.bayState });
    }
    st.eval = res; st.done = true;
    return;
  }

  // ---------- drawing ----------
  const cover = new Image();
  cover.src = MODE === 'land' ? '/covers/cover-landscape-1920x1080.png' : '/covers/cover-portrait-800x1200.png';
  await cover.decode();
  const gc = document.getElementById('game');
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const x = out.getContext('2d');
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  function hand(px, py) {
    const s = MODE === 'land' ? 1.3 : 1.5;
    x.save(); x.translate(px, py); x.scale(s, s); x.rotate(-0.35);
    x.lineJoin = 'round'; x.lineCap = 'round';
    x.beginPath();
    x.moveTo(-6, 0); x.quadraticCurveTo(-6, -6, 0, -6); x.quadraticCurveTo(6, -6, 6, 0);
    x.lineTo(6, 26); x.quadraticCurveTo(12, 22, 16, 27); x.quadraticCurveTo(22, 24, 26, 30); x.quadraticCurveTo(32, 28, 34, 35);
    x.lineTo(34, 52); x.quadraticCurveTo(32, 66, 22, 72); x.lineTo(2, 72);
    x.quadraticCurveTo(-8, 64, -16, 48); x.quadraticCurveTo(-22, 38, -14, 36); x.lineTo(-6, 44); x.closePath();
    x.shadowColor = 'rgba(0,0,0,0.35)'; x.shadowBlur = 10; x.shadowOffsetY = 4;
    x.fillStyle = '#ffffff'; x.fill(); x.shadowColor = 'transparent';
    x.strokeStyle = '#1d2a36'; x.lineWidth = 4; x.stroke();
    x.lineWidth = 2.5; x.beginPath(); x.moveTo(16, 28); x.lineTo(16, 40); x.moveTo(26, 31); x.lineTo(26, 42); x.stroke();
    x.restore();
  }
  function hud() {
    const t = 'LEVEL ' + G.n, fs = MODE === 'land' ? 40 : 50;
    x.save(); x.font = `900 ${fs}px "Trebuchet MS","Segoe UI",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    const w = x.measureText(t).width + fs * 1.2, cx = W / 2, cy = fs * 1.2;
    x.fillStyle = 'rgba(15,20,30,0.6)'; x.beginPath(); x.roundRect(cx - w / 2, cy - fs * 0.75, w, fs * 1.5, fs * 0.75); x.fill();
    x.fillStyle = '#ffd23f'; x.fillText(t, cx, cy + 2); x.restore();
  }
  function coverAt(a) {
    if (a <= 0) return;
    x.save(); x.globalAlpha = a; x.drawImage(cover, 0, 0, W, H); x.restore();
  }

  // ---------- main loop ----------
  let li = 0, hold = 0, lastKnob = [base[0], base[1]];
  startLevel(LEVELS[0]);
  for (let fr = 0; fr < TOTAL; fr++) {
    if (fr >= INTRO) {
      if (G.state === 'play') stepBot();
      else {
        stepBot();
        if (++hold >= WIN_HOLD && li < LEVELS.length - 1) {
          st.levels.push({ n: G.n, state: G.state, t: +G.time.toFixed(1), hits: G.hits + G.cones });
          hold = 0; li++; startLevel(LEVELS[li]);
          for (let i = 0; i < 4; i++) { stepBot(); } // camera settles
        }
      }
    } else g.update(0);
    st.frame = fr;
    g.render();
    x.drawImage(gc, 0, 0);
    if (G.state === 'play' || G.state === 'won') hud();
    if (joy.on) lastKnob = (() => { let dx = joy.x - joy.bx, dy = joy.y - joy.by; const m = Math.hypot(dx, dy); if (m > 60) { dx *= 60 / m; dy *= 60 / m; } return [joy.bx + dx, joy.by + dy]; })();
    if (G.state === 'play') hand(lastKnob[0], lastKnob[1]);
    if (fr < INTRO) coverAt(1);
    else if (fr < INTRO + FADE) coverAt(1 - (fr - INTRO) / FADE);
    else if (fr >= TOTAL - OUTRO) coverAt(ease((fr - (TOTAL - OUTRO)) / (OUTRO - 6)));
    const blob = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.92));
    const name = '/frame/' + MODE + '-' + String(fr).padStart(4, '0') + '.jpg';
    for (let tries = 0; ; tries++) {
      try { const res = await fetch(name, { method: 'POST', body: blob }); if (res.ok) break; } catch (e) { /* retry */ }
      if (tries > 5) { st.error = 'post failed ' + name; return; }
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  st.levels.push({ n: G.n, state: G.state, t: +G.time.toFixed(1), hits: G.hits + G.cones });
  Object.assign(st, { done: true });
})();
