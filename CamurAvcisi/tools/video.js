// Renders the gameplay preview video frame by frame (deterministic, not real time) and POSTs
// JPEG frames to save_server.py (tools/frames/). ffmpeg then turns them into MP4.
// Usage (page opened at http://localhost:8124/?lang=en):
//   window.__vidMode='land' (or 'port'); load tools/video.js; poll window.__vid.done
(async function () {
  'use strict';
  const g = window.__game, G = g.G, P = g.P, TAU = Math.PI * 2;
  const MODE = window.__vidMode || 'land', land = MODE === 'land';
  const FPS = 30, DUR = window.__vidDur || 19, COVER_T = 1.0, FADE = 0.5;
  const OW = land ? 1920 : 1080, OH = land ? 1080 : 1620;
  window.__freeze = true;
  document.addEventListener('visibilitychange', (e) => e.stopImmediatePropagation(), true);
  window.__vid = { done: false, frame: 0, total: DUR * FPS, log: [] };
  document.getElementById('ui').style.display = 'none';

  const cover = await new Promise((res, rej) => {
    const i = new Image(); i.onload = () => res(i); i.onerror = rej;
    i.src = land ? 'covers/cover-landscape-1920x1080.png' : 'covers/cover-portrait-800x1200.png';
  });

  // ---- scripted customer: every stage, strong tools so it fits in ~18 s ----
  g.save.up = { width: 8, power: 8, foam: 8 };
  g.save.seen = { wash: 1, scrub: 1, foam: 1, rinse: 1, polish: 1 };
  g.setupLevel(12, { type: 'sedan', color: '#d93a32', stages: ['wash', 'scrub', 'foam', 'rinse', 'polish'], stainCount: 9, amount: 1, tough: 1.1, vip: false, foamTint: '#ffd1e8' });
  g.parts.length = 0; g.texts.length = 0;
  G.slide = 0;
  g.startStage(0);
  const d = G.def, X0 = g.CAR_X, Y0 = g.CAR_Y;

  // camera
  if (land) g.setView(OW, OH);
  else {
    const sc = 1.15, cx = X0 + (d.rearX + d.frontX) / 2;
    g.setView(OW, OH, sc, OW / 2 - cx * sc, 1250 - (Y0 + 405) * sc);
  }

  // ---- bot ----
  function rowsPath(offset) {
    const pts = [];
    let row = 0;
    for (let y = Y0 + d.roofY + 22 + offset; y < Y0 + 392; y += 68, row++) {
      const a = X0 + d.rearX + 5, b = X0 + d.frontX - 5;
      if (row % 2) pts.push([b, y], [a, y]); else pts.push([a, y], [b, y]);
    }
    return pts;
  }
  // scrub: always head for the nearest stain pixel that is still there (live sampled layer)
  function stainPath() {
    const s = G.sData; let best = null, bd = 1e9;
    if (!s) return [];
    for (let k = 0; k < g.SW * (g.CH / g.SS); k++) {
      if (s[k * 4 + 3] <= 25) continue;
      const x = X0 + (k % g.SW) * g.SS + 5, y = Y0 + Math.floor(k / g.SW) * g.SS + 5;
      const dd = Math.hypot(x - P.x, y - P.y);
      if (dd < bd) { bd = dd; best = [x, y]; }
    }
    return best ? [best] : [];
  }
  let path = [], pi = 0, lastKey = null, travel = true, wig = 0, pass = 0, stageStart = 0, simT = 0;
  P.mouse = true; P.inside = true; P.x = X0 + d.frontX + 120; P.y = Y0 + 200;
  function botStep(dt) {
    simT += dt;
    if (G.state === 'complete' || G.state === 'shine') {
      P.down = false; P.inside = false;
      if (lastKey !== 'done') { window.__vid.log.push(lastKey + ':' + (simT - stageStart).toFixed(1) + ' done@' + simT.toFixed(1)); lastKey = 'done'; }
      if (Math.random() < dt * 14) {
        const lx = d.rearX + Math.random() * (d.frontX - d.rearX), ly = d.roofY + Math.random() * (Cars.GROUND - d.roofY - 40);
        g.parts.push({ x: X0 + lx, y: Y0 + ly, vx: 0, vy: 0, life: 0.7, max: 0.7, size: 10 + Math.random() * 8, color: '255,255,255', g: 0, kind: 2 });
      }
      return;
    }
    if (G.state === 'paused') G.state = G.prev;
    if (G.state !== 'play') { P.down = false; return; }
    if (G.stageKey !== lastKey) {
      if (lastKey) window.__vid.log.push(lastKey + ':' + (simT - stageStart).toFixed(1));
      lastKey = G.stageKey; stageStart = simT; pass = 0;
      path = G.stageKey === 'scrub' ? stainPath() : rowsPath(0); pi = 0; travel = true;
      g.popText(640, 175, T('st_' + G.stageKey), '#ffffff', 58);
    }
    if (pi >= path.length) { pass++; path = G.stageKey === 'scrub' ? stainPath() : rowsPath(pass % 2 ? 34 : 0); pi = 0; }
    if (!path.length) return;
    const scrub = G.stageKey === 'scrub';
    const speed = travel ? 2400 : scrub ? 900 : 1650;
    let [tx, ty] = path[pi];
    if (scrub && !travel) { wig += dt * 26; tx += Math.cos(wig) * 22; ty += Math.sin(wig * 1.4) * 12; }
    const dx = tx - P.x, dy = ty - P.y, dist = Math.hypot(dx, dy), stepLen = speed * dt;
    if (dist <= stepLen) {
      P.x = tx; P.y = ty;
      if (travel) { travel = false; P.down = true; P.lx = null; }
      else if (!scrub || simT - (path[pi].t0 || (path[pi].t0 = simT)) > 0.2) pi++;
    } else { P.x += dx / dist * stepLen; P.y += dy / dist * stepLen; }
    if (travel) P.down = false;
  }

  // ---- portrait header: title above the gameplay ----
  function title(x, cx, y, size) {
    x.save(); x.textAlign = 'center'; x.lineJoin = 'round';
    const rows = [{ t: 'MUD BUSTER', s: size, y }, { t: 'CAR WASH', s: size * 0.5, y: y + size * 0.78, sub: true }];
    x.translate(cx, 0); x.rotate(-0.035);
    rows.forEach((r) => {
      x.font = `900 ${r.s}px "Arial Black","Segoe UI Black",Impact,sans-serif`;
      x.shadowColor = 'rgba(0,0,0,0.45)'; x.shadowBlur = r.s * 0.18; x.shadowOffsetY = r.s * 0.09;
      x.strokeStyle = '#0b3a57'; x.lineWidth = r.s * 0.24; x.strokeText(r.t, 0, r.y);
      x.shadowColor = 'transparent';
      const gr = x.createLinearGradient(0, r.y - r.s * 0.75, 0, r.y);
      if (r.sub) { gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#a9e3ff'); }
      else { gr.addColorStop(0, '#fff3a6'); gr.addColorStop(0.5, '#ffc21a'); gr.addColorStop(1, '#ff8a00'); }
      x.fillStyle = gr; x.fillText(r.t, 0, r.y);
    });
    x.restore();
  }
  function bubble(x, cx, cy, r) {
    const gr = x.createRadialGradient(cx, cy, r * 0.6, cx, cy, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.04)'); gr.addColorStop(1, 'rgba(255,255,255,0.3)');
    x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(255,255,255,0.65)'; x.lineWidth = 2; x.stroke();
    x.fillStyle = 'rgba(255,255,255,0.9)'; x.beginPath(); x.ellipse(cx - r * 0.38, cy - r * 0.42, r * 0.2, r * 0.11, -0.7, 0, TAU); x.fill();
  }
  const topY = 1250 - (Y0 + 405) * 1.15; // where the world (ceiling) starts in portrait
  const BUB = Array.from({ length: 9 }, (_, i) => ({ x: (i * 137) % 1080, y: 80 + ((i * 211) % 400), r: 14 + (i * 7) % 26, v: 18 + (i % 4) * 9 }));
  function portraitTop(x, t) {
    const gr = x.createLinearGradient(0, 0, 0, topY);
    gr.addColorStop(0, '#0c1e2a'); gr.addColorStop(1, '#183447');
    x.fillStyle = gr; x.fillRect(0, 0, OW, topY);
    BUB.forEach((b) => bubble(x, b.x + Math.sin(t * 1.3 + b.r) * 12, ((b.y - t * b.v) % topY + topY) % topY, b.r));
    title(x, OW / 2, 290, 116);
  }

  // ---- frames ----
  const out = document.createElement('canvas'); out.width = OW; out.height = OH;
  const ox = out.getContext('2d');
  const gc = document.getElementById('game');
  for (let f = 0; f < DUR * FPS; f++) {
    const t = f / FPS;
    if (t >= COVER_T) { for (let s = 0; s < 2; s++) { botStep(1 / 60); g.update(1 / 60); } }
    if (!land) { const cxw = X0 + (d.rearX + d.frontX) / 2; g.texts.forEach((q) => { q.x = Math.max(cxw - 260, Math.min(cxw + 260, q.x)); }); }
    g.render();
    ox.globalAlpha = 1; ox.drawImage(gc, 0, 0, OW, OH);
    if (!land) portraitTop(ox, t);
    if (t < COVER_T + FADE) {
      ox.globalAlpha = t < COVER_T ? 1 : 1 - (t - COVER_T) / FADE;
      ox.drawImage(cover, 0, 0, OW, OH); ox.globalAlpha = 1;
    }
    if (window.__vidDry) { if (f % 30 === 0) await new Promise((r) => setTimeout(r, 0)); window.__vid.frame = f; continue; }
    const blob = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.9));
    for (let tries = 0; ; tries++) {
      try { const r = await fetch(`/frame/${MODE}-${String(f).padStart(4, '0')}.jpg`, { method: 'POST', body: blob }); if (r.ok) break; } catch (e) { if (tries > 8) throw e; }
      await new Promise((r) => setTimeout(r, 500));
    }
    window.__vid.frame = f; window.__vid.state = G.state + ':' + G.stageKey;
  }
  window.__vid.log.push('end:' + G.state + ' t=' + simT.toFixed(1));
  window.__vid.done = true;
})();
