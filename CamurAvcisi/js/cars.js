// Procedural side-view cars (no real brands). All coordinates are car-local in a 1000x420 box,
// car faces right, wheels touch y = GROUND.
(function () {
  'use strict';
  const TAU = Math.PI * 2, GROUND = 405;

  const DEFS = {
    hatch:  { rearX: 110, deckY: 225, cPillarX: 125, roofRearX: 195, roofY: 118, roofFrontX: 515, aPillarX: 650, hoodY: 212, frontX: 885, beltY: 205, wheels: [245, 735], wr: 60, pillars: [420], doors: [325, 420, 622], handles: [338, 436] },
    sedan:  { rearX: 70, deckY: 212, cPillarX: 235, roofRearX: 335, roofY: 122, roofFrontX: 565, aPillarX: 690, hoodY: 222, frontX: 925, beltY: 207, wheels: [225, 760], wr: 60, pillars: [455], doors: [300, 455, 662], handles: [312, 470] },
    suv:    { rearX: 85, deckY: 150, cPillarX: 95, roofRearX: 120, roofY: 92, roofFrontX: 610, aPillarX: 720, hoodY: 192, frontX: 915, beltY: 185, wheels: [230, 770], wr: 70, pillars: [315, 505], doors: [315, 505, 690], handles: [328, 520] },
    pickup: { rearX: 60, deckY: 195, cPillarX: 408, roofRearX: 420, roofY: 100, roofFrontX: 610, aPillarX: 715, hoodY: 208, frontX: 930, beltY: 198, wheels: [215, 785], wr: 68, pillars: [], doors: [428, 690], handles: [442], bed: true },
    van:    { rearX: 60, deckY: 100, cPillarX: 66, roofRearX: 82, roofY: 62, roofFrontX: 690, aPillarX: 815, hoodY: 205, frontX: 945, beltY: 188, wheels: [205, 800], wr: 60, pillars: [250, 450, 640], doors: [450, 640, 795], handles: [600, 655] },
    mini:   { rearX: 170, deckY: 215, cPillarX: 180, roofRearX: 232, roofY: 125, roofFrontX: 520, aPillarX: 620, hoodY: 220, frontX: 800, beltY: 208, wheels: [285, 690], wr: 56, pillars: [], doors: [372, 598], handles: [384] },
    wagon:  { rearX: 60, deckY: 150, cPillarX: 70, roofRearX: 95, roofY: 120, roofFrontX: 560, aPillarX: 690, hoodY: 222, frontX: 930, beltY: 207, wheels: [225, 770], wr: 60, pillars: [300, 470], doors: [300, 470, 665], handles: [312, 485] },
    sport:  { rearX: 85, deckY: 238, cPillarX: 215, roofRearX: 395, roofY: 168, roofFrontX: 520, aPillarX: 650, hoodY: 252, frontX: 935, beltY: 236, wheels: [240, 775], wr: 56, pillars: [], doors: [420, 640], handles: [432] }
  };
  const order = ['mini', 'hatch', 'sedan', 'suv', 'wagon', 'pickup', 'van', 'sport'];
  const colors = ['#d93a32', '#2f6fd6', '#f2b630', '#2fa060', '#eef1f4', '#2a2f38', '#ff7a1a', '#8a4fd6', '#16b0c4', '#a9b0b8', '#e05591', '#6b7d2f'];

  function get(k) {
    const d = Object.assign({}, DEFS[k]);
    d.bottom = GROUND - d.wr * 0.72;
    d.wy = GROUND - d.wr;
    return d;
  }

  function shade(hex, amt) {
    const h = hex.replace('#', '');
    let r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
    r = Math.round(r + (t - r) * p); g = Math.round(g + (t - g) * p); b = Math.round(b + (t - b) * p);
    return `rgb(${r},${g},${b})`;
  }

  function rr(x, px, py, w, h, r) {
    x.beginPath();
    x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r);
    x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath();
  }

  // Polygon with per-vertex corner radius (third element), radius clamped to half of each edge.
  function roundPoly(x, pts) {
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], r = p1[2] || 0;
      const d1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1e-3, d2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) || 1e-3;
      const r1 = Math.min(r, d1 / 2), r2 = Math.min(r, d2 / 2);
      const ax = p1[0] + (p0[0] - p1[0]) * r1 / d1, ay = p1[1] + (p0[1] - p1[1]) * r1 / d1;
      const bx = p1[0] + (p2[0] - p1[0]) * r2 / d2, by = p1[1] + (p2[1] - p1[1]) * r2 / d2;
      if (i === 0) x.moveTo(ax, ay); else x.lineTo(ax, ay);
      x.quadraticCurveTo(p1[0], p1[1], bx, by);
    }
    x.closePath();
  }

  function outline(d) {
    const b = d.bottom;
    return [
      [d.rearX + 18, b, 12], [d.rearX, b - 18, 14], [d.rearX - 4, d.deckY + 30, 20], [d.rearX + 6, d.deckY, 16],
      [d.cPillarX, d.deckY - 4, 18], [d.roofRearX, d.roofY, 30], [d.roofFrontX, d.roofY, 40], [d.aPillarX, d.hoodY - 6, 24],
      [d.frontX - 40, d.hoodY + 6, 30], [d.frontX, d.hoodY + 46, 22], [d.frontX + 4, b - 18, 14], [d.frontX - 14, b, 12]
    ];
  }

  function windowPoly(d) {
    const t = 13, yt = d.roofY + t, yb = d.beltY;
    const rx = (y) => Math.max(d.rearX + 14, d.cPillarX + (d.roofRearX - d.cPillarX) * ((d.deckY - y) / (d.deckY - d.roofY)));
    const fx = (y) => d.roofFrontX + (d.aPillarX - d.roofFrontX) * ((y - d.roofY) / (d.hoodY - d.roofY));
    return { pts: [[rx(yt) + t, yt, 10], [fx(yt) - t * 1.3, yt, 10], [fx(yb) - t * 2, yb, 4], [rx(yb) + t, yb, 4]], yt, yb };
  }

  function drawWheel(x, cx, cy, r) {
    x.fillStyle = '#1b1c1f'; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
    x.strokeStyle = '#2d3035'; x.lineWidth = 6; x.beginPath(); x.arc(cx, cy, r - 7, 0, TAU); x.stroke();
    const g = x.createRadialGradient(cx - r * 0.2, cy - r * 0.2, 2, cx, cy, r * 0.62);
    g.addColorStop(0, '#5a6068'); g.addColorStop(1, '#2a2e33');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r * 0.6, 0, TAU); x.fill();
    x.strokeStyle = '#cfd5db'; x.lineWidth = r * 0.13; x.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + i * TAU / 5;
      x.beginPath(); x.moveTo(cx + Math.cos(a) * r * 0.16, cy + Math.sin(a) * r * 0.16);
      x.lineTo(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5); x.stroke();
    }
    x.strokeStyle = '#b7bec6'; x.lineWidth = 4; x.beginPath(); x.arc(cx, cy, r * 0.6, 0, TAU); x.stroke();
    x.fillStyle = '#e1e5e9'; x.beginPath(); x.arc(cx, cy, r * 0.14, 0, TAU); x.fill();
    x.lineCap = 'butt';
  }

  function draw(x, d, color) {
    const b = d.bottom;
    x.save();
    x.beginPath(); roundPoly(x, outline(d));
    x.fillStyle = color; x.fill();
    x.clip();

    // Body shading
    let g = x.createLinearGradient(0, d.roofY, 0, b);
    g.addColorStop(0, 'rgba(255,255,255,0.30)'); g.addColorStop(0.35, 'rgba(255,255,255,0.06)');
    g.addColorStop(0.55, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.38)');
    x.fillStyle = g; x.fillRect(0, 0, 1000, 420);
    const sy = Math.max(d.beltY, d.hoodY) + 20;
    x.fillStyle = 'rgba(255,255,255,0.24)'; x.fillRect(0, sy, 1000, 5);
    x.fillStyle = 'rgba(0,0,0,0.13)'; x.fillRect(0, sy + 5, 1000, 3);
    x.fillStyle = 'rgba(0,0,0,0.10)'; x.fillRect(0, b - 50, 1000, 3);

    // Pickup bed
    if (d.bed) {
      x.fillStyle = shade(color, -0.35); x.fillRect(d.rearX, d.deckY - 2, d.cPillarX - d.rearX, 9);
      x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 2.5;
      x.beginPath(); x.moveTo(d.rearX + 22, d.deckY + 8); x.lineTo(d.rearX + 22, b - 20); x.stroke();
    }

    // Door seams and handles
    x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 2.5;
    d.doors.forEach((sx) => { x.beginPath(); x.moveTo(sx, d.beltY - 2); x.lineTo(sx + 2, b - 18); x.stroke(); });
    d.handles.forEach((hx) => {
      rr(x, hx, d.beltY + 18, 34, 9, 4); x.fillStyle = shade(color, -0.3); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(hx + 4, d.beltY + 19, 26, 2);
    });

    // Lights
    rr(x, d.frontX - 52, d.hoodY + 20, 48, 20, 9); x.fillStyle = '#fdf6d8'; x.fill();
    x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 2; x.stroke();
    x.fillStyle = 'rgba(255,220,120,0.7)'; x.beginPath(); x.arc(d.frontX - 18, d.hoodY + 30, 6, 0, TAU); x.fill();
    const ty = Math.max(d.deckY + 12, d.beltY - 6);
    rr(x, d.rearX - 6, ty, 20, 34, 6); x.fillStyle = '#c8161d'; x.fill();
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(d.rearX, ty + 5, 4, 22);

    // Bumpers and skirt
    x.fillStyle = '#23262b';
    rr(x, d.rearX - 10, b - 40, 75, 34, 10); x.fill();
    rr(x, d.frontX - 75, b - 40, 85, 34, 10); x.fill();
    x.fillStyle = 'rgba(20,20,24,0.85)';
    x.fillRect(d.wheels[0] + d.wr + 12, b - 16, d.wheels[1] - d.wheels[0] - 2 * d.wr - 24, 16);

    // Wheel arches
    x.fillStyle = '#15171a';
    d.wheels.forEach((wx) => { x.beginPath(); x.arc(wx, d.wy, d.wr + 10, 0, TAU); x.fill(); });
    x.strokeStyle = shade(color, -0.4); x.lineWidth = 5;
    d.wheels.forEach((wx) => { x.beginPath(); x.arc(wx, d.wy, d.wr + 12, Math.PI, TAU); x.stroke(); });
    x.restore();

    // Windows
    const w = windowPoly(d);
    x.save();
    x.beginPath(); roundPoly(x, w.pts);
    g = x.createLinearGradient(0, w.yt, 0, w.yb);
    g.addColorStop(0, '#26394a'); g.addColorStop(1, '#5f8199');
    x.fillStyle = g; x.fill();
    x.lineWidth = 6; x.strokeStyle = '#141619'; x.stroke();
    x.clip();
    x.fillStyle = 'rgba(255,255,255,0.22)';
    const x0 = w.pts[0][0];
    x.beginPath(); x.moveTo(x0 + 80, w.yt - 5); x.lineTo(x0 + 150, w.yt - 5); x.lineTo(x0 + 70, w.yb + 5); x.lineTo(x0, w.yb + 5); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(x0 + 175, w.yt - 5); x.lineTo(x0 + 200, w.yt - 5); x.lineTo(x0 + 120, w.yb + 5); x.lineTo(x0 + 95, w.yb + 5); x.closePath(); x.fill();
    x.fillStyle = '#141619';
    d.pillars.forEach((px) => x.fillRect(px - 8, w.yt - 4, 16, w.yb - w.yt + 8));
    x.restore();

    d.wheels.forEach((wx) => drawWheel(x, wx, d.wy, d.wr));
  }

  function drawMask(x, d) {
    x.fillStyle = '#000';
    x.beginPath(); roundPoly(x, outline(d)); x.fill();
    d.wheels.forEach((wx) => { x.beginPath(); x.arc(wx, d.wy, d.wr, 0, TAU); x.fill(); });
  }

  window.Cars = { get, order, colors, draw, drawMask, rr, GROUND };
})();
