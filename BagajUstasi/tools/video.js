// Renders the gameplay video frame by frame and POSTs JPEG frames to the capture server.
// Usage: open http://localhost:8126/?lang=en, set window.__vidMode = 'land' | 'port', load this file.
// window.__vidDry = true only counts frames. Result: window.__vid = { done, frames, placedOk, ... }.
(async function () {
  'use strict';
  const g = window.__game, G = g.G, L = g.L, drag = g.drag;
  const MODE = window.__vidMode || 'land';
  const DRY = !!window.__vidDry;
  const LEVELS = window.__vidLevels || [20, 57];
  const [W, H] = MODE === 'land' ? [1920, 1080] : [1080, 1620];
  const TOTAL = 597, FPS = 30, DT = 1 / FPS;
  const INTRO = 30, FADE = 15, OUTRO = 30;
  const st = window.__vid = { done: false, frame: 0, placedOk: 0, placedBad: 0 };

  window.__freeze = true;
  g.save.seen = { fragile: 1, heavy: 1, upright: 1 }; // no intro cards in the trailer
  document.getElementById('ui').style.display = 'none';
  // the game pauses on visibilitychange; the capture tab may be in the background
  window.addEventListener('visibilitychange', (e) => e.stopImmediatePropagation(), true);
  try { Sfx.setMuted(true); } catch (e) { /* ignore */ }

  const cover = new Image();
  cover.src = MODE === 'land' ? '/covers/cover-landscape-1920x1080.png' : '/covers/cover-portrait-800x1200.png';
  await cover.decode();

  g.setView(W, H);
  const gc = document.getElementById('game');
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const x = out.getContext('2d');

  // ---------- helpers ----------
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const norm = (c) => { let mx = 1e9, my = 1e9; c.forEach(([a, b]) => { mx = Math.min(mx, a); my = Math.min(my, b); }); return c.map(([a, b]) => [a - mx, b - my]); };
  const rot = (c, r) => { for (let i = 0; i < r; i++) c = norm(c.map(([a, b]) => [-b, a])); return c; };
  const key = (c) => c.map(([a, b]) => a + ',' + b).sort().join(';');
  // fewest taps that bring the piece to a rotation matching its slot
  function tapsFor(p) {
    const want = key(p.base);
    for (let k = 0; k < 4; k++) if (key(rot(p.base, (p.r + k) % 4)) === want) return k;
    return 0;
  }
  // grab point: centre of the piece cell closest to the piece centre
  function grabPoint(p) {
    const cx = p.w / 2, cy = p.h / 2;
    let best = p.cells[0], bd = 1e9;
    p.cells.forEach((c) => { const d = Math.hypot(c[0] + 0.5 - cx, c[1] + 0.5 - cy); if (d < bd) { bd = d; best = c; } });
    return [p.x + (best[0] + 0.5) * p.s, p.y + (best[1] + 0.5) * p.s];
  }
  function ptr(type, px, py) {
    gc.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: px, clientY: py, bubbles: true, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
  }

  // ---------- timing: fit the bot into the frame budget ----------
  const WIN_WAIT = 50, A0 = 11, D0 = 20, TW0 = 8, HOLD = 3, GAP = 2;
  let pieces = 0, taps = 0;
  LEVELS.forEach((n) => { g.setupLevel(n); G.pieces.forEach((p) => { pieces++; taps += tapsFor(p); }); });
  const budget = TOTAL - OUTRO - 6 - (INTRO + 6) - LEVELS.length * WIN_WAIT - pieces * (HOLD + GAP + 1) - taps * 2;
  const f = budget / (pieces * (A0 + D0) + taps * TW0);
  const A = Math.max(5, Math.round(A0 * f)), D = Math.max(8, Math.round(D0 * f)), TW = Math.max(4, Math.round(TW0 * f));
  Object.assign(st, { pieces, taps, f: +f.toFixed(2), A, D, TW });

  // ---------- bot ----------
  const cur = { x: W * 0.8, y: H * 0.9, down: false };
  function* moveTo(getT, n) {
    const sx = cur.x, sy = cur.y;
    for (let i = 1; i <= n; i++) {
      const [tx, ty] = getT(), e = ease(i / n);
      cur.x = sx + (tx - sx) * e; cur.y = sy + (ty - sy) * e - Math.sin(e * Math.PI) * 30;
      if (cur.down) ptr('pointermove', cur.x, cur.y);
      yield;
    }
  }
  function* bot() {
    for (let i = 0; i < INTRO + 6; i++) yield;
    for (let li = 0; li < LEVELS.length; li++) {
      if (li > 0) g.startLevel(LEVELS[li]);
      if (li > 0) for (let i = 0; i < 8; i++) yield;
      const order = G.pieces.slice().sort((a, b) => a.order - b.order);
      for (const p of order) {
        yield* moveTo(() => grabPoint(p), A);
        let k = tapsFor(p);
        while (k-- > 0) {
          const [gx, gy] = grabPoint(p); cur.x = gx; cur.y = gy;
          cur.down = true; ptr('pointerdown', cur.x, cur.y); yield;
          cur.down = false; ptr('pointerup', cur.x, cur.y); yield;
          // follow the piece while it spins and the tray reflows
          for (let i = 0; i < TW; i++) { const [tx, ty] = grabPoint(p); cur.x += (tx - cur.x) * 0.4; cur.y += (ty - cur.y) * 0.4; yield; }
        }
        const [gx, gy] = grabPoint(p); cur.x = gx; cur.y = gy;
        cur.down = true; ptr('pointerdown', cur.x, cur.y); yield;
        const ox = drag.ox, oy = drag.oy;
        yield* moveTo(() => [L.gx + (p.sx + ox) * L.cs, L.gy + (p.sy + oy) * L.cs], D);
        for (let i = 0; i < HOLD; i++) { ptr('pointermove', cur.x, cur.y); yield; }
        cur.down = false; ptr('pointerup', cur.x, cur.y);
        if (p.placed && p.gx === p.sx && p.gy === p.sy) st.placedOk++; else st.placedBad++;
        for (let i = 0; i < GAP; i++) yield;
      }
      // watch the lid slam, cursor drifts off to the side
      const rest = MODE === 'land' ? [W * 0.78, H * 0.82] : [W * 0.82, H * 0.86];
      yield* moveTo(() => rest, WIN_WAIT);
    }
    for (;;) yield;
  }

  // ---------- drawing ----------
  function hand(px, py, down) {
    const s = (MODE === 'land' ? 1.25 : 1.45) * (down ? 0.9 : 1);
    x.save(); x.translate(px, py); x.scale(s, s); x.rotate(-0.35);
    if (down) { x.strokeStyle = 'rgba(255,255,255,0.85)'; x.lineWidth = 4; x.beginPath(); x.arc(0, 0, 22, 0, Math.PI * 2); x.stroke(); }
    x.lineJoin = 'round'; x.lineCap = 'round';
    const path = () => {
      x.beginPath();
      x.moveTo(-6, 0); x.quadraticCurveTo(-6, -6, 0, -6); x.quadraticCurveTo(6, -6, 6, 0); // fingertip
      x.lineTo(6, 26); x.quadraticCurveTo(12, 22, 16, 27); x.quadraticCurveTo(22, 24, 26, 30); x.quadraticCurveTo(32, 28, 34, 35);
      x.lineTo(34, 52); x.quadraticCurveTo(32, 66, 22, 72); x.lineTo(2, 72);
      x.quadraticCurveTo(-8, 64, -16, 48); x.quadraticCurveTo(-22, 38, -14, 36); x.lineTo(-6, 44); x.closePath();
    };
    x.shadowColor = 'rgba(0,0,0,0.35)'; x.shadowBlur = 10; x.shadowOffsetY = 4;
    path(); x.fillStyle = '#ffffff'; x.fill(); x.shadowColor = 'transparent';
    x.strokeStyle = '#1d2a36'; x.lineWidth = 4; x.stroke();
    x.lineWidth = 2.5; x.beginPath(); x.moveTo(16, 28); x.lineTo(16, 40); x.moveTo(26, 31); x.lineTo(26, 42); x.stroke();
    x.restore();
  }
  function hud() {
    const t = 'LEVEL ' + G.level, fs = MODE === 'land' ? 40 : 46;
    x.save(); x.font = `900 ${fs}px "Trebuchet MS","Segoe UI",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    const w = x.measureText(t).width + fs * 1.2, cx = MODE === 'land' ? L.trunk.x + L.trunk.w / 2 : W / 2, cy = fs * 1.1;
    x.fillStyle = 'rgba(20,40,60,0.6)'; x.beginPath(); x.roundRect(cx - w / 2, cy - fs * 0.75, w, fs * 1.5, fs * 0.75); x.fill();
    x.fillStyle = '#ffd23f'; x.fillText(t, cx, cy + 2); x.restore();
  }
  function coverAt(a) {
    if (a <= 0) return;
    x.save(); x.globalAlpha = a; x.drawImage(cover, 0, 0, W, H); x.restore();
  }

  // ---------- main loop ----------
  g.startLevel(LEVELS[0]);
  for (let i = 0; i < 20; i++) g.update(DT); // pieces already slid into the tray
  const it = bot();
  for (let fr = 0; fr < TOTAL; fr++) {
    it.next();
    if (G.state === 'paused') G.state = 'play';
    g.update(DT);
    st.frame = fr;
    if (DRY) continue;
    g.render();
    x.drawImage(gc, 0, 0);
    hud();
    hand(cur.x, cur.y, cur.down);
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
  Object.assign(st, { done: true, state: G.state, level: G.level, lid: G.lid });
})();
