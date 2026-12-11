// Builds the three CrazyGames covers from the game's own renderer and POSTs them to the capture server.
// Usage: python _ortak/save_server.py DriftPark 8128, open http://localhost:8128/?lang=en, load this file.
// Result: window.__cover = 'done'. window.__coverOnly = 'name' renders one cover without saving (for previews).
(async function () {
  'use strict';
  const g = window.__game, G = g.G, PI = Math.PI;
  const { CARS, MAPS, PARKED } = window.DATA;
  window.__freeze = true;
  document.getElementById('ui').style.display = 'none';

  // ---------- the scene: a lot with one free bay, the player drifting towards it ----------
  const P = 46, D = 88, SLOTS = 24, TARGET = 9, AISLE = 150;
  function scene(spec) {
    const L = { w: P * SLOTS + 260, h: spec.four ? D * 4 + AISLE * 2 : D * 2 + AISLE, boxes: [], cones: [], coins: [], lines: [], decor: [], theme: MAPS[0] };
    const x0 = 130, rng = window.LEVELS.rngFrom(spec.seed || 5);
    const rows = [{ top: 0, open: 'down' }, { top: D + AISLE, open: 'up' }];
    if (spec.four) rows.push({ top: D * 2 + AISLE, open: 'down' }, { top: D * 3 + AISLE * 2, open: 'up' });
    rows.forEach((r, ri) => {
      for (let i = 0; i <= SLOTS; i++) L.lines.push({ x1: x0 + i * P, y1: r.top + 2, x2: x0 + i * P, y2: r.top + D - 2, w: 3 });
      const back = r.open === 'down' ? r.top + 2 : r.top + D - 2;
      L.lines.push({ x1: x0, y1: back, x2: x0 + SLOTS * P, y2: back, w: 3 });
      for (let i = 0; i < SLOTS; i++) {
        if (ri === 0 && i === TARGET) continue;
        if (ri === 1 && rng() < 0.25) continue;
        const off = (D - 46) / 2 - 4, cy = r.top + D / 2 + (r.open === 'down' ? -off : off);
        L.boxes.push({ x: x0 + (i + 0.5) * P + (rng() - 0.5) * 3, y: cy, w: 46, h: 23, a: (rng() < 0.5 ? PI / 2 : -PI / 2) + (rng() - 0.5) * 0.06, kind: 'car', color: PARKED[Math.floor(rng() * PARKED.length)], style: Math.floor(rng() * 3) });
      }
    });
    L.bay = { x: x0 + (TARGET + 0.5) * P, y: D / 2, a: PI / 2, w: P - 2, l: D - 4 };
    return L;
  }

  // player car mid-drift: travelling right, body swung towards the free bay; skid marks traced backwards
  function drift(L, spec) {
    const base = CARS.find((c) => c.id === spec.car), car = Object.assign({}, base, { len: base.len * 1.2, wid: base.wid * 1.2 });
    G.spec = car;
    const cx = L.bay.x - spec.back, cy = D + 62, a = spec.angle;
    G.car = { x: cx, y: cy, a, vx: 250, vy: -40, w: 0, steer: 0, wheel: 0.45, drifting: true, brake: false, thr: 1, vf: 200, vr: 120 };
    g.skids.length = 0; g.parts.length = 0; g.texts.length = 0;
    // path behind the car: comes in straight along the aisle, body angle eases from 0 to a
    let last = null;
    for (let i = 60; i >= 0; i--) {
      const t = i / 60, px = cx - t * 420, py = cy + Math.sin(t * PI) * 10 + t * 22;
      const ang = a * Math.pow(1 - t, 1.6);
      const ca = Math.cos(ang), sa = Math.sin(ang), bx = px - ca * car.len * 0.3, by = py - sa * car.len * 0.3, o = car.wid * 0.4;
      const w = [[bx - sa * o, by + ca * o], [bx + sa * o, by - ca * o]];
      if (last && t < 0.85) for (let k = 0; k < 2; k++) g.skids.push([last[k][0], last[k][1], w[k][0], w[k][1]]);
      last = w;
      // tyre smoke, thicker near the car
      if (t < 0.5) {
        for (let k = 0; k < 2; k++) for (let m = 0; m < 3; m++) {
          const sz = 5 + t * 34 + Math.random() * 6;
          g.parts.push({ x: w[k][0] + (Math.random() - 0.5) * sz, y: w[k][1] + (Math.random() - 0.5) * sz, vx: 0, vy: 0, life: 0.9 * 0.32 * (1 - t * 1.4), max: 0.9, size: sz, grow: 0, color: '235,237,242', kind: 'smoke' });
        }
      }
    }
    // coins ahead and a pair of knocked cones behind
    L.coins = [[60, -20], [110, -28], [160, -30]].map(([dx, dy]) => ({ x: cx + dx, y: cy + dy, got: false }));
    L.coins.push({ x: cx - 260, y: cy + 18, got: false });
    L.cones = [{ x: cx - 150, y: cy + 52, r: 7, hit: true, rot: 0.6, vx: 0, vy: 0 }, { x: cx - 205, y: cy - 58, r: 7, hit: false, rot: 0, vx: 0, vy: 0 }];
    g.popText('DRIFT +240', cx - 20, cy - 50, '#7df0ff', 46);
    g.texts[g.texts.length - 1].life = 0.9;
  }

  function title(x, cx, y, size) {
    x.save(); x.textAlign = 'center'; x.lineJoin = 'round';
    x.translate(cx, y); x.rotate(-0.06);
    const rows = [{ t: 'DRIFT', s: size, y: 0, cols: ['#ffffff', '#ffe0d6'], stroke: '#8d1f10' }, { t: 'PARK', s: size * 0.78, y: size * 0.86, cols: ['#fff3a6', '#ffb31a'], stroke: '#7a4300' }];
    rows.forEach((r) => {
      x.font = `italic 900 ${r.s}px "Arial Black","Segoe UI Black",Impact,sans-serif`;
      x.shadowColor = 'rgba(0,0,0,0.45)'; x.shadowBlur = r.s * 0.22; x.shadowOffsetY = r.s * 0.1;
      x.strokeStyle = r.stroke; x.lineWidth = r.s * 0.26; x.strokeText(r.t, 0, r.y);
      x.shadowColor = 'transparent';
      const gr = x.createLinearGradient(0, r.y - r.s * 0.75, 0, r.y);
      gr.addColorStop(0, r.cols[0]); gr.addColorStop(1, r.cols[1]);
      x.fillStyle = gr; x.fillText(r.t, 0, r.y);
    });
    // speed streaks left of the title
    x.strokeStyle = 'rgba(255,255,255,0.85)'; x.lineCap = 'round';
    [[-0.95, -0.55, 0.5], [-1.05, -0.25, 0.7], [-0.9, 0.05, 0.4]].forEach(([fx, fy, l]) => {
      x.lineWidth = size * 0.07; x.beginPath(); x.moveTo(size * (fx - 1.05), size * fy); x.lineTo(size * (fx - 1.05 + l), size * fy); x.stroke();
    });
    x.restore();
  }

  function make(W, H, spec) {
    g.setView(W, H);
    const L = scene(spec);
    G.L = L; G.state = 'cover'; G.bayBoost = 1.7; G.skidA = 0.55; G.clock = 0.35; G.bayState = 0; G.parkT = 0; G.shake = 0; G.damage = 0;
    drift(L, spec);
    G.cam.x = spec.cam[0]; G.cam.y = spec.cam[1]; G.cam.z = spec.z;
    g.render();
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const x = out.getContext('2d');
    x.drawImage(document.getElementById('game'), 0, 0);
    // soft vignette so the title reads
    const vg = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.35)');
    x.fillStyle = vg; x.fillRect(0, 0, W, H);
    title(x, spec.title[0], spec.title[1], spec.title[2]);
    return out;
  }

  const SPECS = {
    'cover-landscape-1920x1080': [1920, 1080, { car: 'super', angle: -1.15, back: 110, cam: [L0x() + 75, 140], z: 3.2, title: [1470, 640, 150] }],
    'cover-portrait-800x1200': [800, 1200, { car: 'super', angle: -1.1, back: 95, cam: [L0x() - 30, 300], z: 1.85, four: true, title: [420, 960, 120] }],
    'cover-square-800x800': [800, 800, { car: 'super', angle: -0.95, back: 120, cam: [L0x() - 70, 180], z: 1.85, title: [440, 600, 96] }]
  };
  function L0x() { return 130 + (TARGET + 0.5) * P; }
  const only = window.__coverOnly;
  for (const [name, [W, H, spec]] of Object.entries(SPECS)) {
    if (only && only !== name) continue;
    const c = make(W, H, spec);
    if (only) { const gc = document.getElementById('game'); gc.getContext('2d').drawImage(c, 0, 0); break; }
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    await fetch('/save/' + name + '.png', { method: 'POST', body: blob });
  }
  window.__cover = 'done';
})();
