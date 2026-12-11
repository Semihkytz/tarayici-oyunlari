// Builds the three CrazyGames covers from the real game art and POSTs them to the capture server.
// Usage: open http://localhost:8126/?lang=en and load this file. Result: window.__cover = 'done'.
(async function () {
  'use strict';
  const g = window.__game, G = g.G, L = g.L, TAU = Math.PI * 2;
  window.__freeze = true;
  document.getElementById('ui').style.display = 'none';

  function title(x, cx, y, size) {
    x.save(); x.textAlign = 'center'; x.lineJoin = 'round';
    const rows = [{ t: 'TRUNK PACK', s: size, y }, { t: 'MASTER', s: size * 0.62, y: y + size * 0.8, sub: true }];
    x.translate(cx, 0); x.rotate(-0.04);
    rows.forEach((r) => {
      x.font = `900 ${r.s}px "Arial Black","Segoe UI Black",Impact,sans-serif`;
      x.shadowColor = 'rgba(0,0,0,0.4)'; x.shadowBlur = r.s * 0.2; x.shadowOffsetY = r.s * 0.1;
      x.strokeStyle = '#7a2e10'; x.lineWidth = r.s * 0.26; x.strokeText(r.t, 0, r.y);
      x.shadowColor = 'transparent';
      const gr = x.createLinearGradient(0, r.y - r.s * 0.75, 0, r.y);
      if (r.sub) { gr.addColorStop(0, '#fff3a6'); gr.addColorStop(0.5, '#ffc21a'); gr.addColorStop(1, '#ff8a00'); }
      else { gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#ffe2c4'); }
      x.fillStyle = gr; x.fillText(r.t, 0, r.y);
    });
    x.restore();
  }
  function sparkle(x, cx, cy, r) {
    x.save(); x.translate(cx, cy); x.fillStyle = 'rgba(255,255,255,0.95)';
    x.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * 0.25 : r; x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    x.closePath(); x.fill(); x.restore();
  }

  // spec: canvas size, cell size, grid origin, where the flying pieces go, title position
  function make(W, H, spec) {
    g.setupLevel(11);
    g.setView(W, H);
    G.carColor = spec.car || '#d93a32';
    L.tray = { x: -9999, y: -9999, w: 1, h: 1 };
    L.cs = spec.cs; L.gx = spec.gx; L.gy = spec.gy;
    G.lid = 0; G.state = 'cover'; g.parts.length = 0; g.texts.length = 0;
    // leave three different-looking pieces out of the trunk, place the rest where they belong
    const kinds = new Set(), fly = [];
    // small, different-looking bags fly in; the rest is already packed
    G.pieces.slice().sort((a, b) => Math.abs(a.base.length - 3.5) - Math.abs(b.base.length - 3.5)).forEach((p) => {
      if (fly.length < 3 && !kinds.has(p.kind) && p.base.length >= 3) { kinds.add(p.kind); fly.push(p); }
    });
    G.pieces.forEach((p) => {
      if (fly.includes(p)) return;
      g.setRot(p, 0); g.place(p, p.sx, p.sy);
      p.pop = 0; p.x = L.gx + p.gx * L.cs; p.y = L.gy + p.gy * L.cs; p.s = L.cs;
    });
    g.parts.length = 0;
    fly.forEach((p, i) => {
      const f = spec.fly[i];
      g.setRot(p, f.r || 0);
      p.s = L.cs * 1.08; p.x = f.x - p.w * p.s / 2; p.y = f.y - p.h * p.s / 2; p.spin = f.tilt || 0; p.pop = 0;
    });
    // scene without the flying bags
    const all = G.pieces;
    G.pieces = all.filter((p) => !fly.includes(p));
    g.render();
    G.pieces = all;
    const gc = document.getElementById('game');
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const x = out.getContext('2d');
    x.drawImage(gc, 0, 0);
    // speed streaks behind the flying bags, then the bags again on top of the streaks
    fly.forEach((p, i) => {
      const f = spec.fly[i], cx = p.x + p.w * p.s / 2, cy = p.y + p.h * p.s / 2;
      const ang = Math.atan2(f.from[1], f.from[0]);
      x.save(); x.translate(cx, cy); x.rotate(ang); x.lineCap = 'round';
      for (let k = -1; k <= 1; k++) {
        const gr = x.createLinearGradient(p.s * 0.8, 0, p.s * 3.2, 0);
        gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        x.strokeStyle = gr; x.lineWidth = p.s * 0.13;
        x.beginPath(); x.moveTo(p.s * (0.9 + Math.abs(k) * 0.25), k * p.s * 0.42); x.lineTo(p.s * (3 - Math.abs(k) * 0.6), k * p.s * 0.42); x.stroke();
      }
      x.restore();
    });
    // flying bags on a clear layer, on top of the streaks
    g.ctx.setTransform(1, 0, 0, 1, 0, 0); g.ctx.clearRect(0, 0, W, H);
    fly.forEach((p) => g.drawPiece(p, p.x, p.y, p.s, true));
    x.drawImage(gc, 0, 0);
    spec.sparkles.forEach(([sx, sy, r]) => sparkle(x, sx, sy, r));
    title(x, spec.title[0], spec.title[1], spec.title[2]);
    return out;
  }

  const SPECS = {
    'cover-landscape-1920x1080': [1920, 1080, {
      cs: 92, gx: 250, gy: 468,
      fly: [{ x: 1180, y: 640, tilt: -0.5, from: [1, 0.2] }, { x: 1520, y: 800, tilt: 0.5, r: 1, from: [1, 0.3] }, { x: 1230, y: 900, tilt: -0.25, from: [1, 0.9] }],
      sparkles: [[180, 420, 26], [1060, 520, 20], [1800, 620, 22], [1650, 980, 18]],
      title: [1440, 300, 112]
    }],
    'cover-portrait-800x1200': [800, 1200, {
      cs: 76, gx: 134, gy: 720, car: '#2f7fd8',
      fly: [{ x: 160, y: 520, tilt: 0.5, from: [-0.7, -1] }, { x: 640, y: 500, tilt: -0.6, r: 1, from: [0.7, -1] }, { x: 400, y: 440, tilt: 0.2, from: [0, -1] }],
      sparkles: [[80, 380, 20], [720, 360, 18], [400, 600, 14]],
      title: [400, 220, 86]
    }],
    'cover-square-800x800': [800, 800, {
      cs: 52, gx: 218, gy: 446, car: '#f2a81d',
      fly: [{ x: 100, y: 400, tilt: 0.5, from: [-1, -0.4] }, { x: 712, y: 360, tilt: -0.5, r: 1, from: [1, -0.4] }, { x: 400, y: 300, tilt: 0.15, from: [0, -1] }],
      sparkles: [[60, 600, 16], [740, 600, 16]],
      title: [400, 150, 76]
    }]
  };
  for (const [name, [W, H, spec]] of Object.entries(SPECS)) {
    const c = make(W, H, spec);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    await fetch('/save/' + name + '.png', { method: 'POST', body: blob });
  }
  window.__cover = 'done';
})();
