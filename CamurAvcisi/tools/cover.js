// Builds the CrazyGames cover images from the game's own art and POSTs them to save_server.py.
// Usage: open http://localhost:8124 (save_server.py running), then in the console:
//   const s=document.createElement('script'); s.src='tools/cover.js?'+Date.now(); document.body.appendChild(s);
(async function () {
  'use strict';
  const g = window.__game, TAU = Math.PI * 2, { L, CW, CH } = g;
  const def = Cars.get('sedan'), COLOR = '#d93a32', B = 520; // B: clean/dirty boundary (car-local x)

  function layer() {
    const c = document.createElement('canvas'); c.width = CW * 1.5; c.height = CH * 1.5;
    const x = c.getContext('2d'); x.setTransform(1.5, 0, 0, 1.5, 0, 0); return { c, x };
  }

  // ---- car layers: dirty rear, foam band in the middle, clean shiny front ----
  Object.values(L).forEach(g.clearLayer);
  Cars.draw(L.car.x, def, COLOR); Cars.drawMask(L.mask.x, def);
  const rng = g.rngFrom(4242);
  g.genDirt(L.dirt.x, def, 1, rng);
  g.genFoamFull(L.foamFull.x, '#ffffff', rng);
  {
    const x = L.dirt.x, gr = x.createLinearGradient(B - 20, 0, B + 60, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = gr; x.fillRect(0, 0, CW, CH);
    x.globalCompositeOperation = 'source-over';
  }
  const foam = layer();
  {
    const x = foam.x, r2 = g.rngFrom(77);
    x.fillStyle = '#fff';
    for (let i = 0; i < 80; i++) {
      const cy = def.roofY - 10 + r2() * (Cars.GROUND - def.roofY + 10);
      const cx = 400 + r2() * 150 + (cy - 200) * 0.25, r = 22 + r2() * 45;
      x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
    }
    x.globalCompositeOperation = 'source-in'; x.drawImage(L.foamFull.c, 0, 0, CW, CH);
  }
  const shine = layer();
  {
    const x = shine.x;
    x.save(); x.transform(1, 0, -0.5, 1, 0, 0);
    [[880, 70, 0.6], [1010, 30, 0.45], [780, 22, 0.35]].forEach(([px, w, a]) => {
      const gr = x.createLinearGradient(px - w, 0, px + w, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.fillRect(px - w, 0, 2 * w, CH);
    });
    x.restore();
    x.globalCompositeOperation = 'destination-in'; x.drawImage(L.mask.c, 0, 0, CW, CH);
    const gr = x.createLinearGradient(B + 40, 0, B + 160, 0);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = gr; x.fillRect(0, 0, CW, CH);
  }

  // ---- drawing helpers ----
  function star4(x, cx, cy, s) {
    const gl = x.createRadialGradient(cx, cy, 0, cx, cy, s * 1.3);
    gl.addColorStop(0, 'rgba(255,255,255,0.8)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gl; x.beginPath(); x.arc(cx, cy, s * 1.3, 0, TAU); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(cx, cy - s);
    x.quadraticCurveTo(cx, cy, cx + s * 0.8, cy); x.quadraticCurveTo(cx, cy, cx, cy + s);
    x.quadraticCurveTo(cx, cy, cx - s * 0.8, cy); x.quadraticCurveTo(cx, cy, cx, cy - s); x.fill();
  }
  function bubble(x, cx, cy, r) {
    const gr = x.createRadialGradient(cx, cy, r * 0.6, cx, cy, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.04)'); gr.addColorStop(1, 'rgba(255,255,255,0.32)');
    x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
    x.lineWidth = Math.max(1.5, r * 0.05);
    x.strokeStyle = 'rgba(255,255,255,0.7)'; x.stroke();
    x.strokeStyle = 'rgba(255,150,220,0.45)'; x.beginPath(); x.arc(cx, cy, r * 0.9, 0.2, 1.4); x.stroke();
    x.strokeStyle = 'rgba(120,220,255,0.5)'; x.beginPath(); x.arc(cx, cy, r * 0.9, 2.2, 3.0); x.stroke();
    x.fillStyle = 'rgba(255,255,255,0.9)';
    x.beginPath(); x.ellipse(cx - r * 0.38, cy - r * 0.42, r * 0.2, r * 0.11, -0.7, 0, TAU); x.fill();
  }
  function rr(x, px, py, w, h, r) { Cars.rr(x, px, py, w, h, r); }
  function gun(x, gx, gy, ang, k) {
    x.save(); x.translate(gx, gy); x.rotate(ang); if (Math.cos(ang) < 0) x.scale(1, -1); x.scale(k, k);
    x.fillStyle = '#9aa3ab'; x.fillRect(0, -4, 90, 8);
    x.fillStyle = '#2a2e33'; x.fillRect(84, -7, 16, 14);
    x.save(); x.translate(-30, 8); x.rotate(0.35); x.fillStyle = '#2a2e33'; rr(x, -10, 0, 20, 50, 7); x.fill(); x.restore();
    const gr = x.createLinearGradient(0, -14, 0, 14); gr.addColorStop(0, '#ffd45a'); gr.addColorStop(1, '#e09a10');
    x.fillStyle = gr; rr(x, -50, -14, 62, 28, 9); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(-44, -10, 48, 5);
    x.restore();
  }
  function spray(x, tx, ty, ix, iy, k) {
    x.lineCap = 'round';
    const mx = (tx + ix) / 2, my = (ty + iy) / 2 - 20 * k;
    [[22, 'rgba(180,225,255,0.35)'], [12, 'rgba(215,240,255,0.85)'], [5, 'rgba(255,255,255,0.95)']].forEach(([w, c]) => {
      x.strokeStyle = c; x.lineWidth = w * k; x.beginPath(); x.moveTo(tx, ty); x.quadraticCurveTo(mx, my, ix, iy); x.stroke();
    });
    const gl = x.createRadialGradient(ix, iy, 0, ix, iy, 110 * k);
    gl.addColorStop(0, 'rgba(255,255,255,0.85)'); gl.addColorStop(0.4, 'rgba(220,245,255,0.35)'); gl.addColorStop(1, 'rgba(220,245,255,0)');
    x.fillStyle = gl; x.beginPath(); x.arc(ix, iy, 110 * k, 0, TAU); x.fill();
    const r3 = g.rngFrom(9);
    const MUD = ['#6b4f33', '#7a5a3a', '#5a4029', '#8a6a48'];
    for (let i = 0; i < 70; i++) {
      const a = Math.PI + (r3() - 0.5) * 2.6, d = (40 + r3() * 230) * k, s = (2 + r3() * 7) * k;
      const mud = r3() < 0.45;
      x.fillStyle = mud ? MUD[Math.floor(r3() * MUD.length)] : 'rgba(215,240,255,0.85)';
      x.beginPath(); x.ellipse(ix + Math.cos(a) * d, iy + Math.sin(a) * d * 0.8 - d * 0.25, s, s * 0.8, a, 0, TAU); x.fill();
    }
  }
  function title(x, cx, y, lines, size, maxW) {
    x.save(); x.textAlign = 'center'; x.lineJoin = 'round';
    const font = (s) => `900 ${s}px "Arial Black","Segoe UI Black",Impact,sans-serif`;
    x.font = font(size);
    const widest = Math.max(...lines.map((l) => x.measureText(l).width));
    if (widest > maxW) size *= maxW / widest;
    const s2 = size * 0.5;
    const rows = lines.map((t, i) => ({ t, s: size, y: y + i * size * 0.95 }));
    rows.push({ t: 'CAR WASH', s: s2, y: rows[rows.length - 1].y + size * 0.2 + s2 * 1.05, sub: true });
    x.translate(cx, 0); x.rotate(-0.035);
    rows.forEach((r) => {
      x.font = font(r.s);
      x.shadowColor = 'rgba(0,0,0,0.45)'; x.shadowBlur = r.s * 0.18; x.shadowOffsetY = r.s * 0.09;
      x.strokeStyle = '#0b3a57'; x.lineWidth = r.s * 0.24; x.strokeText(r.t, 0, r.y);
      x.shadowColor = 'transparent';
      const gr = x.createLinearGradient(0, r.y - r.s * 0.75, 0, r.y);
      if (r.sub) { gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#a9e3ff'); }
      else { gr.addColorStop(0, '#fff3a6'); gr.addColorStop(0.5, '#ffc21a'); gr.addColorStop(1, '#ff8a00'); }
      x.fillStyle = gr; x.fillText(r.t, 0, r.y);
      x.strokeStyle = 'rgba(255,255,255,0.45)'; x.lineWidth = r.s * 0.025;
      x.strokeText(r.t, 0, r.y - r.s * 0.02);
    });
    x.restore();
  }

  // ---- scene ----
  function scene(W, H, o) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    const cs = o.cs, carX = W / 2 - 497.5 * cs, carY = o.floorY - Cars.GROUND * cs;
    const P = (lx, ly) => [carX + lx * cs, carY + ly * cs];
    // background
    const s = Math.max(W / 1280, H / 720), bx = (W - 1280 * s) / 2, by = o.floorY - 605 * s;
    x.fillStyle = '#1d2226'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#183447'; x.fillRect(0, 0, W, Math.max(0, by + 70 * s));
    x.drawImage(g.bg.c, bx, by, 1280 * s, 720 * s);
    // conveyor
    x.fillStyle = '#15191c'; x.fillRect(0, o.floorY, W, 18 * cs);
    x.fillStyle = 'rgba(242,182,48,0.6)';
    for (let px = -40; px < W; px += 60 * cs) x.fillRect(px, o.floorY + 5 * cs, 26 * cs, 8 * cs);
    // glow behind car + vignette
    let gr = x.createRadialGradient(W / 2, o.floorY - 180 * cs, 50, W / 2, o.floorY - 180 * cs, Math.max(W, H) * 0.6);
    gr.addColorStop(0, 'rgba(255,245,215,0.35)'); gr.addColorStop(1, 'rgba(255,245,215,0)');
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
    gr = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.8);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,10,20,0.55)');
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
    // car
    x.fillStyle = 'rgba(0,0,0,0.4)';
    x.beginPath(); x.ellipse(W / 2, o.floorY + 2, 440 * cs, 16 * cs, 0, 0, TAU); x.fill();
    x.drawImage(L.car.c, carX, carY, CW * cs, CH * cs);
    x.globalAlpha = 0.86; x.drawImage(L.dirt.c, carX, carY, CW * cs, CH * cs); x.globalAlpha = 1;
    x.drawImage(foam.c, carX, carY, CW * cs, CH * cs);
    x.globalCompositeOperation = 'lighter'; x.drawImage(shine.c, carX, carY, CW * cs, CH * cs); x.globalCompositeOperation = 'source-over';
    [[640, 180, 30], [790, 262, 40], [905, 300, 24], [715, 335, 18], [585, 250, 14]].forEach(([lx, ly, sz]) => {
      const [sx, sy] = P(lx, ly); star4(x, sx, sy, sz * cs * 1.4);
    });
    // water spray from the bottom right
    const [ix, iy] = P(470, 285);
    const gx = o.gun[0], gy = o.gun[1], ang = Math.atan2(iy - gy, ix - gx), k = o.gunK;
    x.strokeStyle = '#1c1f23'; x.lineWidth = 12 * k; x.lineCap = 'round';
    x.beginPath(); x.moveTo(gx - Math.cos(ang) * 45 * k, gy - Math.sin(ang) * 45 * k);
    x.quadraticCurveTo(gx + 60 * k, gy + 120 * k, gx + 200 * k, H + 60); x.stroke();
    spray(x, gx + Math.cos(ang) * 100 * k, gy + Math.sin(ang) * 100 * k, ix, iy, k);
    gun(x, gx, gy, ang, k);
    // bubbles
    const rb = g.rngFrom(o.seed);
    for (let i = 0; i < o.bubbles; i++) {
      const bx2 = rb() * W, by2 = o.bubbleTop + rb() * (o.bubbleBottom - o.bubbleTop), r = (14 + rb() * 46) * o.bubbleK;
      bubble(x, bx2, by2, r);
    }
    title(x, W / 2, o.titleY, o.lines, o.titleSize, W * 0.9);
    return c;
  }

  const LAYOUTS = [
    { name: 'cover-landscape-1920x1080', W: 1920, H: 1080, cs: 1.45, floorY: 1010, gun: [1690, 1060], gunK: 2.2, titleY: 250, lines: ['MUD BUSTER'], titleSize: 200, bubbles: 14, bubbleTop: 40, bubbleBottom: 700, bubbleK: 1.6, seed: 5 },
    { name: 'cover-portrait-800x1200', W: 800, H: 1200, cs: 0.76, floorY: 1020, gun: [700, 1190], gunK: 1.2, titleY: 330, lines: ['MUD', 'BUSTER'], titleSize: 190, bubbles: 14, bubbleTop: 30, bubbleBottom: 1150, bubbleK: 0.9, seed: 8 },
    { name: 'cover-square-800x800', W: 800, H: 800, cs: 0.76, floorY: 735, gun: [710, 785], gunK: 1.1, titleY: 175, lines: ['MUD BUSTER'], titleSize: 110, bubbles: 10, bubbleTop: 20, bubbleBottom: 480, bubbleK: 0.8, seed: 11 }
  ];
  const results = [];
  for (const o of LAYOUTS) {
    const c = scene(o.W, o.H, o);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const res = await fetch('/save/' + o.name + '.png', { method: 'POST', body: blob });
    results.push(o.name + ':' + res.status + ':' + blob.size);
  }
  window.__coverResult = results;
})();
