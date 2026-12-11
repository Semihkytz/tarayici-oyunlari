// Trunk Pack Master / Bagaj Ustası: drag luggage pieces (polyominoes) into a vehicle until it is full.
// Story: 7 vehicles x 12 levels (then endless), plus a daily puzzle and a time-rush mode.
(function () {
  'use strict';
  const canvas = document.getElementById('game');
  let ctx = canvas.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const rand = (a, b) => a + Math.random() * (b - a);
  function rngFrom(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  const { CH, VEHICLES: V, BODY, ITEM_COLOR } = window.DATA;
  const vName = (v) => v[window.LANG] || v.en;

  // ---------- save ----------
  const SAVE_KEY = 'trunkpack_save_v1';
  const save = { level: 1, sound: true, music: true, stars: {}, seen: {}, daily: { last: '', streak: 0 }, rushBest: 0, hints: 3 };
  function applySave(raw) {
    try {
      const d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return false;
      Object.assign(save, d);
      save.stars = d.stars || {}; save.seen = d.seen || {};
      save.daily = d.daily || { last: '', streak: 0 }; save.rushBest = d.rushBest || 0;
      save.hints = typeof d.hints === 'number' ? d.hints : 3;
      if (save.music === undefined) save.music = true;
      return true;
    } catch (e) { return false; }
  }
  try { applySave(localStorage.getItem(SAVE_KEY)); } catch (e) { /* ignore */ }
  function persist() {
    const s = JSON.stringify(save);
    try { localStorage.setItem(SAVE_KEY, s); } catch (e) { /* ignore */ }
    Ads.dataSet(SAVE_KEY, s);
  }
  const totalStars = () => Object.values(save.stars).reduce((a, b) => a + b, 0);
  const chapterOf = (n) => Math.min(Math.floor((n - 1) / CH), V.length - 1);
  const chapterStars = (ch) => { let s = 0; for (let i = 1; i <= CH; i++) s += save.stars[ch * CH + i] || 0; return s; };
  const unlocked = (ch) => ch === 0 || (save.level > ch * CH && totalStars() >= V[ch].need);

  // ---------- state ----------
  const G = {
    state: 'menu', mode: 'story', cfg: null, level: 0, cols: 0, rows: 0, occ: null, pieces: [], time: 0, par: 0,
    hintsFree: 1, hintsUsed: 0, winT: 0, lid: 0, shake: 0, combo: 0, carColor: '#d93a32', body: 'hatch', theme: 'city',
    tipStep: 0, clock: 0, bob: 0, bobV: 0, puffT: 0, hist: [], rush: null, unlockedNow: -1
  };
  const L = { cs: 60, gx: 0, gy: 0, tray: { x: 0, y: 0, w: 0, h: 0 }, trunk: { x: 0, y: 0, w: 0, h: 0 } };
  const drag = { p: null, ox: 0, oy: 0, sx: 0, sy: 0, px: 0, py: 0, moved: false, touch: false, id: null, snap: null };
  const parts = [], texts = [];
  let dpr = 1, vw = 0, vh = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    vw = window.innerWidth; vh = window.innerHeight;
    canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
    canvas.style.width = vw + 'px'; canvas.style.height = vh + 'px';
    if (G.cfg) layout();
  }
  window.addEventListener('resize', resize);

  // ---------- level configs ----------
  const PIECE_COLORS = ['#e5484d', '#3b82f6', '#f59e0b', '#22a06b', '#a855f7', '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#84cc16'];
  function buildConfig(o) {
    const blocked = [];
    if (o.wells) blocked.push([0, o.rows - 1], [o.cols - 1, o.rows - 1]); // wheel wells
    if (o.spare && o.cols >= 4) { // spare-wheel box somewhere inside
      const r = rngFrom(o.seed ^ 0x5bd1);
      blocked.push([1 + Math.floor(r() * (o.cols - 2)), Math.floor(r() * (o.rows - 1))]);
    }
    return Object.assign({ blocked }, o);
  }
  // story level n: vehicle = chapter, the grid grows through the chapter
  function levelConfig(n) {
    const ch = chapterOf(n), v = V[ch], i = n - 1 - ch * CH, endless = i >= CH;
    const rng = rngFrom(n * 7919 + 13);
    const t = endless ? 0.5 + rng() * 0.5 : i / (CH - 1);
    const ii = endless ? 6 + Math.floor(rng() * 6) : i;
    const newItem = v.items.find((k) => !V.slice(0, ch).some((w) => w.items.includes(k)));
    return buildConfig({
      n, ch, v, seed: n * 104729 + 7,
      cols: Math.round(lerp(v.cols[0], v.cols[1], t)), rows: Math.round(lerp(v.rows[0], v.rows[1], t)),
      wells: !!v.wells && ii % 2 === 0, spare: !!v.spare && ii % 3 === 2,
      minS: n === 1 ? 3 : 2, maxS: n === 1 ? 3 : Math.min(6, 3 + Math.floor(ii / 4) + (ch >= 2 ? 1 : 0)),
      rotate: n >= 2, items: v.items, nItems: !v.items.length ? 0 : ii < 6 ? 1 : 2, prefer: ii < 3 ? newItem : null
    });
  }
  function dayKey(off) {
    const d = new Date(Date.now() - (off || 0) * 86400000);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function dailyConfig() {
    const seed = hashStr('daily' + dayKey()), r = rngFrom(seed), ch = Math.floor(r() * V.length), v = V[ch];
    return buildConfig({
      n: 0, ch, v, seed, cols: Math.round(lerp(v.cols[0], v.cols[1], 0.8)), rows: Math.round(lerp(v.rows[0], v.rows[1], 0.8)),
      wells: !!v.wells, spare: !!v.spare, minS: 2, maxS: 5, rotate: true, items: v.items, nItems: v.items.length ? 2 : 0, prefer: null
    });
  }
  function rushConfig(k) {
    const ch = k % V.length, v = V[ch];
    return buildConfig({
      n: 0, ch, v, seed: (G.rush.seed + k * 7907) >>> 0,
      cols: Math.min(v.cols[0] + Math.floor(k / 4), v.cols[1]), rows: Math.min(v.rows[0] + Math.floor(k / 5), v.rows[1]),
      wells: !!v.wells && k % 2 === 0, spare: false, minS: 2, maxS: Math.min(5, 3 + Math.floor(k / 4)), rotate: true,
      items: k >= 3 ? v.items : [], nItems: k >= 3 && v.items.length ? 1 : 0, prefer: null
    });
  }

  function partition(cfg, rng) {
    const { cols, rows } = cfg, own = new Int16Array(cols * rows).fill(-1);
    cfg.blocked.forEach(([x, y]) => { own[y * cols + x] = -2; });
    const nb = (i) => {
      const x = i % cols, y = (i / cols) | 0, r = [];
      if (x > 0) r.push(i - 1); if (x < cols - 1) r.push(i + 1);
      if (y > 0) r.push(i - cols); if (y < rows - 1) r.push(i + cols);
      return r;
    };
    const groups = [];
    for (let i = 0; i < own.length; i++) {
      if (own[i] !== -1) continue;
      const id = groups.length, target = cfg.minS + Math.floor(rng() * (cfg.maxS - cfg.minS + 1));
      const cells = [i]; own[i] = id;
      while (cells.length < target) {
        const fr = [];
        cells.forEach((c) => nb(c).forEach((m) => { if (own[m] === -1 && !fr.includes(m)) fr.push(m); }));
        if (!fr.length) break;
        const m = fr[Math.floor(rng() * fr.length)]; own[m] = id; cells.push(m);
      }
      groups.push(cells);
    }
    // fold most single cells into a neighbour so the puzzle is not full of 1x1 boxes
    groups.forEach((cells, id) => {
      if (!cells || cells.length > 1 || rng() < 0.3) return;
      let best = -1, bs = 99;
      nb(cells[0]).forEach((m) => { const o = own[m]; if (o >= 0 && o !== id && groups[o] && groups[o].length < bs && groups[o].length < 6) { bs = groups[o].length; best = o; } });
      if (best >= 0) { groups[best].push(cells[0]); own[cells[0]] = best; groups[id] = null; }
    });
    return groups.filter(Boolean).map((cells) => cells.map((i) => [i % cols, (i / cols) | 0]));
  }

  function normalize(cells) {
    let mx = 1e9, my = 1e9;
    cells.forEach(([x, y]) => { mx = Math.min(mx, x); my = Math.min(my, y); });
    return cells.map(([x, y]) => [x - mx, y - my]);
  }
  function rotCells(cells, r) {
    let c = cells;
    for (let i = 0; i < ((r % 4) + 4) % 4; i++) c = normalize(c.map(([x, y]) => [-y, x]));
    return c;
  }
  function dims(cells) {
    let w = 0, h = 0;
    cells.forEach(([x, y]) => { w = Math.max(w, x + 1); h = Math.max(h, y + 1); });
    return [w, h];
  }
  function kindOf(base) {
    const n = base.length, [w, h] = dims(base), straight = w === 1 || h === 1;
    if (n === 1) return 'box';
    if (n === 2) return 'duffel';
    if (n === 3) return straight ? 'golf' : 'backpack';
    if (n === 4 && w === 2 && h === 2) return 'cooler';
    if (n === 4 && straight) return 'ski';
    return 'suitcase';
  }
  function setRot(p, r) { p.r = ((r % 4) + 4) % 4; p.cells = rotCells(p.base, p.r); [p.w, p.h] = dims(p.cells); }
  const cellKey = (c) => c.map(([x, y]) => x + ',' + y).sort().join(';');
  const rotOk = (p) => cellKey(p.cells) === cellKey(p.base); // already turned the way its slot needs

  // special item rules; G.occ holds -2 for blocked cells
  function ruleFailFor(item, cells, gx, gy) {
    if (item === 'fragile') { // nothing may sit above a fragile bag
      const own = new Set(cells.map(([x, y]) => (gx + x) + ',' + (gy + y)));
      for (const [x, y] of cells) {
        const cx = gx + x;
        for (let yy = gy + y - 1; yy >= 0; yy--) {
          if (own.has(cx + ',' + yy)) continue;
          if (G.occ[yy * G.cols + cx] === -2) break;
          return 'fragile';
        }
      }
    } else if (item === 'heavy') { // every column rests on the floor (or a wheel well)
      const low = {};
      cells.forEach(([x, y]) => { if (low[x] === undefined || y > low[x]) low[x] = y; });
      for (const k in low) {
        const cx = gx + Number(k), cy = gy + low[k];
        if (cy < G.rows - 1 && G.occ[(cy + 1) * G.cols + cx] !== -2) return 'heavy';
      }
    }
    return null;
  }
  const ruleFail = (p, gx, gy) => (p.item ? ruleFailFor(p.item, p.cells, gx, gy) : null);

  function assignItems(cfg, rng) {
    if (!cfg.nItems || !cfg.items.length) return;
    const want = [];
    if (cfg.prefer) want.push(cfg.prefer);
    while (want.length < cfg.nItems) want.push(cfg.items[Math.floor(rng() * cfg.items.length)]);
    want.forEach((item) => {
      let cands = G.pieces.filter((p) => !p.item && p.base.length >= 2 && p.base.length <= 5 && !ruleFailFor(item, p.base, p.sx, p.sy));
      if (item === 'upright' && cands.some((p) => !p.sym)) cands = cands.filter((p) => !p.sym);
      if (!cands.length) return;
      const p = cands[Math.floor(rng() * cands.length)];
      p.item = item; p.kind = item; p.color = ITEM_COLOR[item];
      if (item === 'upright') setRot(p, 0);
    });
  }

  function setupFromCfg(cfg) {
    G.cfg = cfg;
    const rng = rngFrom(cfg.seed);
    G.level = cfg.n; G.cols = cfg.cols; G.rows = cfg.rows;
    G.body = cfg.v.body; G.theme = cfg.v.theme; G.carColor = cfg.v.color;
    G.occ = new Int16Array(cfg.cols * cfg.rows).fill(-1);
    cfg.blocked.forEach(([x, y]) => { G.occ[y * cfg.cols + x] = -2; });
    const groups = partition(cfg, rng);
    G.pieces = groups.map((cells, i) => {
      let sx = 1e9, sy = 1e9;
      cells.forEach(([x, y]) => { sx = Math.min(sx, x); sy = Math.min(sy, y); });
      const base = normalize(cells), kind = kindOf(base);
      const r = cfg.rotate ? Math.floor(rng() * 4) : 0;
      const p = { id: i, base, sx, sy, r, kind, item: null, placed: false, gx: 0, gy: 0, x: 0, y: 0, s: 0, pop: 0, flash: 0, spin: 0,
        color: kind === 'box' ? '#c8955a' : PIECE_COLORS[(i * 3 + cfg.seed) % PIECE_COLORS.length] };
      setRot(p, r);
      p.sym = cellKey(rotCells(base, 1)) === cellKey(base); // looks the same when turned: no rotate badge
      return p;
    });
    assignItems(cfg, rng);
    // with rotation on, make sure at least one bag starts turned the wrong way so the player has to learn it
    if (cfg.rotate && G.pieces.every(rotOk)) {
      const p = G.pieces.find((q) => !q.sym && q.item !== 'upright');
      if (p) setRot(p, p.r + 1);
    }
    // tray order: shuffled, biggest first so the tray packs nicely
    G.pieces.sort((a, b) => b.base.length - a.base.length || rng() - 0.5);
    G.pieces.forEach((p, i) => { p.order = i; });
    G.par = Math.round(6 + G.pieces.length * (cfg.n && cfg.n < 4 ? 3 : 4.5) + (cfg.nItems || 0) * 4);
    G.time = 0; G.hintsFree = G.mode === 'rush' ? 0 : 1; G.hintsUsed = 0; G.winT = 0; G.lid = 0; G.combo = 0;
    G.bob = 0; G.bobV = 0; G.hist = [];
    parts.length = 0; texts.length = 0; drag.p = null;
    layout();
    G.pieces.forEach((p) => { p.x = p.tx; p.y = p.ty + vh * 0.25; p.s = p.ts; });
    Music.setKey([0, 2, -3, 5, -2, 3, -5][cfg.ch] || 0);
  }
  const setupLevel = (n) => setupFromCfg(levelConfig(n));

  // ---------- layout ----------
  function layout() {
    const land = vw >= vh * 1.05, top = vh < 500 ? 62 : 74, pad = 12, B = BODY[G.body];
    if (land) {
      L.trunk = { x: pad, y: top, w: vw * 0.58 - pad, h: vh - top - pad };
      L.tray = { x: vw * 0.58 + pad, y: top + 4, w: vw * 0.42 - pad * 2, h: vh - top - pad * 2 };
    } else {
      const th = (vh - top) * 0.52;
      L.trunk = { x: pad, y: top, w: vw - pad * 2, h: th };
      L.tray = { x: pad, y: top + th + 6, w: vw - pad * 2, h: vh - top - th - pad - 6 };
    }
    L.cs = Math.min(L.trunk.w / (G.cols + B.side * 2), L.trunk.h / (G.rows + B.top + B.bot), 96);
    L.gx = L.trunk.x + (L.trunk.w - G.cols * L.cs) / 2;
    L.gy = L.trunk.y + (L.trunk.h - (G.rows + B.top + B.bot) * L.cs) / 2 + B.top * L.cs;
    trayLayout();
  }
  function trayLayout() {
    const list = G.pieces.filter((p) => !p.placed && p !== drag.p).sort((a, b) => a.order - b.order);
    let ts = Math.min(L.cs * 0.8, 70);
    for (let i = 0; i < 16 && !flow(list, ts, false); i++) ts *= 0.9;
    flow(list, ts, true);
  }
  function flow(list, ts, apply) {
    const A = L.tray, gap = Math.max(8, ts * 0.4), rows = [];
    let row = [], x = 0, rowH = 0, rowsH = 0;
    for (const p of list) {
      const pw = p.w * ts, ph = p.h * ts;
      if (row.length && x + pw > A.w - gap * 2) { rows.push({ row, w: x - gap, h: rowH }); rowsH += rowH + gap; row = []; x = 0; rowH = 0; }
      row.push(p); x += pw + gap; rowH = Math.max(rowH, ph);
    }
    if (row.length) { rows.push({ row, w: x - gap, h: rowH }); rowsH += rowH; }
    if (!apply) return rowsH <= A.h - gap * 2;
    let y = A.y + Math.max(gap, (A.h - rowsH) / 2);
    rows.forEach((r) => {
      let xx = A.x + (A.w - r.w) / 2;
      r.row.forEach((p) => { p.tx = xx; p.ty = y + (r.h - p.h * ts) / 2; p.ts = ts; xx += p.w * ts + gap; });
      y += r.h + gap;
    });
    return true;
  }

  // ---------- grid logic ----------
  function fits(p, gx, gy, cells) {
    return (cells || p.cells).every(([x, y]) => {
      const cx = gx + x, cy = gy + y;
      if (cx < 0 || cy < 0 || cx >= G.cols || cy >= G.rows) return false;
      const o = G.occ[cy * G.cols + cx];
      return o === -1 || o === p.id;
    });
  }
  function setOcc(p, v) { p.cells.forEach(([x, y]) => { G.occ[(p.gy + y) * G.cols + p.gx + x] = v; }); }
  function place(p, gx, gy) {
    p.placed = true; p.gx = gx; p.gy = gy; setOcc(p, p.id); p.pop = 1;
    G.combo++;
    Sfx.drop(Math.min(G.combo, 8));
    G.bobV += L.cs * (0.5 + Math.min(p.base.length, 5) * 0.12); // suspension dips under the weight
    const cs = L.cs;
    p.cells.forEach(([x, y]) => dust(L.gx + (gx + x + 0.5) * cs, L.gy + (gy + y + 0.5) * cs, 3));
    hideTip(1);
    if (G.pieces.every((q) => q.placed)) win();
  }
  function unplace(p) { if (p.placed) { setOcc(p, -1); p.placed = false; } }
  function gridTarget(x, y) { return [Math.round((x - L.gx) / L.cs), Math.round((y - L.gy) / L.cs)]; }

  // ---------- undo ----------
  const snapshot = () => G.pieces.map((p) => [p.placed ? 1 : 0, p.gx, p.gy, p.r]);
  function commit(snap) {
    if (snap && JSON.stringify(snap) !== JSON.stringify(snapshot())) { G.hist.push(snap); if (G.hist.length > 60) G.hist.shift(); }
    updateUndo();
  }
  function restore(snap) {
    for (let i = 0; i < G.occ.length; i++) if (G.occ[i] !== -2) G.occ[i] = -1;
    G.pieces.forEach((p, i) => { const [pl, gx, gy, r] = snap[i]; setRot(p, r); p.placed = !!pl; p.gx = gx; p.gy = gy; });
    G.pieces.forEach((p) => { if (p.placed) setOcc(p, p.id); });
    G.combo = 0;
    trayLayout();
  }
  function undo() {
    if (G.state !== 'play' || !G.hist.length) return;
    Sfx.click();
    restore(G.hist.pop());
    updateUndo();
  }
  function updateUndo() { $('btnUndo').classList.toggle('off', !G.hist.length); }

  // ---------- input ----------
  function toLocal(e) { return [e.clientX, e.clientY]; }
  function hitPiece(x, y) {
    const order = drawOrder().reverse();
    for (const p of order) {
      const cx = (x - p.x) / p.s, cy = (y - p.y) / p.s, pad = p.placed ? 0 : 0.25;
      if (p.cells.some(([a, b]) => cx >= a - pad && cx < a + 1 + pad && cy >= b - pad && cy < b + 1 + pad)) return p;
    }
    return null;
  }
  canvas.addEventListener('pointerdown', (e) => {
    audioOn();
    if (G.state !== 'play' || drag.p) return;
    const [x, y] = toLocal(e), p = hitPiece(x, y);
    if (!p) return;
    if (e.button === 2) { tapRotate(p); return; } // right click rotates on desktop
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
    Object.assign(drag, { p, id: e.pointerId, ox: (x - p.x) / p.s, oy: (y - p.y) / p.s, sx: x, sy: y, px: x, py: y,
      moved: false, touch: e.pointerType !== 'mouse', snap: null });
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag.p || e.pointerId !== drag.id) return;
    const [x, y] = toLocal(e);
    drag.px = x; drag.py = y;
    if (!drag.moved && Math.hypot(x - drag.sx, y - drag.sy) > 7) {
      drag.moved = true;
      drag.snap = snapshot();
      unplace(drag.p);
      G.combo = 0;
      Sfx.pick();
      trayLayout();
    }
  });
  function endDrag(e) {
    if (!drag.p || (e && e.pointerId !== drag.id)) return;
    const p = drag.p;
    drag.p = null;
    if (G.state !== 'play') { trayLayout(); return; }
    if (!drag.moved) { tapRotate(p); return; }
    const [gx, gy] = gridTarget(p.x, p.y);
    if (fits(p, gx, gy)) {
      const why = ruleFail(p, gx, gy);
      if (!why) place(p, gx, gy);
      else { Sfx.bad(); toast(T('r_' + why)); p.flash = 0.7; }
    } else {
      const over = drag.px > L.gx - L.cs && drag.px < L.gx + (G.cols + 1) * L.cs && drag.py > L.gy - L.cs && drag.py < L.gy + (G.rows + 1) * L.cs;
      if (over) Sfx.bad();
    }
    trayLayout();
    commit(drag.snap);
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { if (drag.p && drag.moved) { e.preventDefault(); rotateDragged(); } }, { passive: false });
  window.addEventListener('keydown', (e) => {
    if ((e.key === 'r' || e.key === 'R' || e.key === ' ') && drag.p && drag.moved) { e.preventDefault(); rotateDragged(); }
    if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); undo(); }
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') { if (G.state === 'play') pauseGame(); else if (G.state === 'paused') resumeGame(); }
  });
  function noRotate(p) { p.pop = 0.6; Sfx.bad(); toast(T('r_upright')); }
  function rotateDragged() {
    const p = drag.p;
    if (p.item === 'upright') { noRotate(p); return; }
    const h = p.h;
    setRot(p, p.r + 1);
    [drag.ox, drag.oy] = [h - drag.oy, drag.ox]; // keep the grabbed point under the finger
    Sfx.rotate();
  }
  function tapRotate(p) {
    if (!G.cfg.rotate) { p.pop = 0.6; return; }
    if (p.item === 'upright') { noRotate(p); return; }
    const snap = snapshot();
    Sfx.rotate();
    hideTip(2);
    if (!p.placed) { setRot(p, p.r + 1); p.spin = 1; trayLayout(); commit(snap); return; }
    // rotate in place; nudge it around if it does not fit, otherwise send it back to the tray
    unplace(p);
    const old = p.r, ox = p.gx, oy = p.gy;
    setRot(p, old + 1);
    const tries = [[0, 0], [0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (const [dx, dy] of tries) {
      if (fits(p, ox + dx, oy + dy) && !ruleFail(p, ox + dx, oy + dy)) {
        p.placed = true; p.gx = ox + dx; p.gy = oy + dy; setOcc(p, p.id); p.spin = 1; commit(snap);
        if (G.pieces.every((q) => q.placed)) win();
        return;
      }
    }
    p.spin = 1; trayLayout(); commit(snap);
  }

  // ---------- hints ----------
  function correct(p) {
    if (!p.placed) return false;
    const want = p.base.map(([x, y]) => (p.sy + y) * G.cols + p.sx + x).sort((a, b) => a - b).join();
    const have = p.cells.map(([x, y]) => (p.gy + y) * G.cols + p.gx + x).sort((a, b) => a - b).join();
    return want === have;
  }
  function useHint() {
    const p = G.pieces.slice().sort((a, b) => (b.item ? 1 : 0) - (a.item ? 1 : 0) || b.base.length - a.base.length).find((q) => !correct(q));
    if (!p) return;
    G.hist.push(snapshot());
    unplace(p); setRot(p, 0);
    p.base.forEach(([x, y]) => {
      const o = G.occ[(p.sy + y) * G.cols + p.sx + x];
      if (o >= 0) { const q = G.pieces.find((t) => t.id === o); unplace(q); }
    });
    G.hintsUsed++;
    p.flash = 1.4;
    place(p, p.sx, p.sy);
    trayLayout();
    updateHud();
  }
  async function onHint() {
    if (G.state !== 'play') return;
    Sfx.click();
    if (G.hintsFree > 0) { G.hintsFree--; useHint(); return; }
    if (save.hints > 0) { save.hints--; persist(); useHint(); return; }
    if (!Ads.canReward()) { Sfx.bad(); toast(T('noHints')); return; }
    G.state = 'ad'; Ads.gameplayStop();
    const ok = await Ads.rewarded();
    if (G.state === 'ad') { G.state = 'play'; Ads.gameplayStart(); }
    if (ok) useHint(); else toast(T('noAd'));
  }
  function resetPieces() {
    if (G.state !== 'play') return;
    Sfx.click();
    const snap = snapshot();
    G.pieces.forEach(unplace);
    G.combo = 0;
    trayLayout();
    commit(snap);
  }

  // ---------- screens ----------
  const SCREENS = ['menu', 'map', 'complete', 'over', 'intro', 'pause'];
  function show(id, on) { $(id).classList.toggle('hidden', !on); }
  function only(id) { SCREENS.forEach((s) => show(s, s === id)); }
  function fmt(t) { t = Math.max(0, Math.floor(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }
  function updateHud() {
    if (G.mode === 'rush') {
      $('hudLevel').textContent = T('trunks') + ' ' + G.rush.score;
      $('hudPar').textContent = '';
    } else {
      $('hudLevel').textContent = G.mode === 'daily' ? '📅' : T('level') + ' ' + G.level;
      $('hudPar').textContent = '★★★ ' + fmt(G.par);
    }
    const b = $('hintBadge');
    const have = G.hintsFree + save.hints;
    b.textContent = have > 0 ? String(Math.min(99, have)) : Ads.canReward() ? '▶' : '0';
    b.classList.toggle('ad', have <= 0 && Ads.canReward());
    $('btnHint').classList.toggle('off', have <= 0 && !Ads.canReward());
    updateUndo();
  }
  function showTip() {
    const n = G.mode === 'story' ? G.level : 0;
    G.tipStep = n === 1 ? 1 : n === 2 ? 2 : n === 3 ? 3 : 0;
    const key = { 1: 't_drag', 2: 't_rotate', 3: 't_fill' }[G.tipStep];
    if (key) { $('tip').textContent = T(key); show('tip', true); } else show('tip', false);
  }
  function hideTip(step) { if (G.tipStep === step || (G.tipStep === 3 && step === 1)) { G.tipStep = 0; show('tip', false); } }
  let toastT = 0;
  function toast(msg) { $('toast').textContent = msg; show('toast', true); toastT = 2.4; }

  function begin(cfg, mode) {
    G.mode = mode;
    setupFromCfg(cfg);
    G.state = 'play';
    only(null);
    show('hud', true);
    updateHud(); showTip();
    // first time a special item shows up: explain it before the clock starts
    const fresh = G.pieces.find((p) => p.item && !save.seen[p.item]);
    if (fresh) { save.seen[fresh.item] = 1; persist(); showIntro(fresh.item); return; }
    Ads.gameplayStart();
  }
  function startLevel(n) { begin(levelConfig(n), 'story'); }
  async function playLevel(n) {
    if (!unlocked(chapterOf(n))) { openMap(); toast(Tf('lockedCar', { n: Math.max(0, V[chapterOf(n)].need - totalStars()) })); return; }
    // short midgame ad between levels, never before level 4
    if (n > 3 && n % 3 === 1) { Ads.gameplayStop(); await Ads.midgame(); }
    startLevel(n);
  }
  function startDaily() { begin(dailyConfig(), 'daily'); }
  function startRush() {
    G.rush = { time: 60, score: 0, k: 0, revived: false, seed: (Math.random() * 1e9) >>> 0 };
    begin(rushConfig(0), 'rush');
  }
  function nextRush() {
    G.rush.k++;
    setupFromCfg(rushConfig(G.rush.k));
    G.state = 'play';
    updateHud();
  }

  function win() {
    G.state = 'win'; G.winT = 0;
    show('tip', false);
    const t = G.time;
    if (G.mode === 'rush') {
      const add = 6 + Math.min(6, G.pieces.length);
      G.rush.score++; G.rush.time += add;
      popText(L.gx + G.cols * L.cs / 2, L.gy - L.cs * 0.6, Tf('plusTime', { n: add }), '#ffe066', Math.max(30, L.cs * 0.6));
      updateHud();
      return;
    }
    Ads.gameplayStop();
    const stars = G.hintsUsed > 1 ? 1 : G.hintsUsed === 1 ? (t <= G.par * 1.5 ? 2 : 1) : (t <= G.par ? 3 : t <= G.par * 2 ? 2 : 1);
    G.stars = stars;
    G.unlockedNow = -1; G.earned = 0;
    if (G.mode === 'story') {
      const before = V.map((v, i) => unlocked(i));
      if (stars === 3 && (save.stars[G.level] || 0) < 3) G.earned = 1;
      save.stars[G.level] = Math.max(save.stars[G.level] || 0, stars);
      save.level = Math.max(save.level, G.level + 1);
      const after = V.map((v, i) => unlocked(i));
      G.unlockedNow = after.findIndex((u, i) => u && !before[i]);
    } else if (G.mode === 'daily') {
      const today = dayKey();
      if (save.daily.last !== today) {
        G.earned = 1;
        save.daily.streak = save.daily.last === dayKey(1) ? save.daily.streak + 1 : 1;
        save.daily.last = today;
      }
    }
    if (G.earned) save.hints = Math.min(99, save.hints + G.earned);
    persist();
    if (stars === 3 || G.unlockedNow >= 0) Ads.happytime();
    const pr = T('praise');
    popText(L.gx + G.cols * L.cs / 2, L.gy - L.cs * 0.6, pr[Math.floor(Math.random() * pr.length)], '#ffffff', Math.max(30, L.cs * 0.6));
  }
  function showComplete() {
    G.state = 'complete';
    const daily = G.mode === 'daily';
    $('cTitle').textContent = daily ? T('dailyDone') : T('done');
    $('cTime').textContent = T('time') + ': ' + fmt(G.time);
    const ex = $('cExtra');
    let extra = '', nextOk = true;
    if (daily) extra = Tf('streak', { n: save.daily.streak });
    else if (G.unlockedNow >= 0) extra = '🎉 ' + Tf('newCar', { v: vName(V[G.unlockedNow]) });
    else if (!unlocked(chapterOf(G.level + 1))) {
      nextOk = false;
      if (save.level > chapterOf(G.level + 1) * CH) extra = Tf('needMore', { n: V[chapterOf(G.level + 1)].need - totalStars() });
    }
    if (G.earned) extra = (extra ? extra + '\n' : '') + '💡 ' + T('hintEarned');
    ex.textContent = extra; show('cExtra', !!extra);
    $('btnNext').textContent = daily ? T('menu') : nextOk ? T('next') : T('chapters');
    $('btnNext').dataset.act = daily ? 'menu' : nextOk ? 'next' : 'map';
    $('btnReplay').textContent = T('replay'); $('btnMapC').textContent = T('chapters');
    show('btnMapC', !daily);
    const st = $('stars').children;
    for (let i = 0; i < 3; i++) st[i].classList.remove('on');
    only('complete');
    const tok = G.level + G.mode;
    for (let i = 0; i < G.stars; i++) setTimeout(() => { if (G.state === 'complete' && G.level + G.mode === tok) { st[i].classList.add('on'); Sfx.tone(700 + i * 160, 0.18, 'triangle', 0.12); } }, 250 + i * 260);
  }
  function rushOver() {
    G.state = 'over'; drag.p = null;
    Ads.gameplayStop();
    const s = G.rush.score;
    if (s > save.rushBest) { save.rushBest = s; persist(); }
    $('oTitle').textContent = T('timeUp');
    $('oScore').textContent = s;
    $('oBest').textContent = Tf('score', { n: s }) + ' · ' + T('best') + ': ' + save.rushBest;
    $('btnRevive').textContent = T('revive'); show('btnRevive', !G.rush.revived && Ads.canReward());
    $('btnAgain').textContent = T('again'); $('btnOverMenu').textContent = T('menu');
    only('over');
    Sfx.bad();
  }

  function showIntro(item) {
    G.state = 'intro';
    $('iTitle').textContent = T('i_' + item + '_t'); $('iText').textContent = T('i_' + item); $('btnIntroOk').textContent = T('ok');
    const c = $('introCv'), x = c.getContext('2d');
    const shapes = { fragile: [[0, 0], [1, 0], [0, 1]], heavy: [[0, 0], [1, 0], [2, 0]], upright: [[0, 0], [0, 1], [1, 1]] };
    const cells = shapes[item], [w, h] = dims(cells), cs = Math.min(c.width / (w + 1), c.height / (h + 0.8));
    const p = { cells, w, h, kind: item, item, color: ITEM_COLOR[item], pop: 0, spin: 0, flash: 0 };
    withCtx(x, () => { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); drawPiece(p, (c.width - w * cs) / 2, (c.height - h * cs) / 2 - cs * 0.1, cs, false); });
    only('intro');
  }
  function withCtx(c2d, fn) { const old = ctx; ctx = c2d; try { fn(); } finally { ctx = old; } }

  function showMenu() {
    G.state = 'menu'; G.mode = 'story';
    ['hud', 'tip'].forEach((s) => show(s, false));
    only('menu');
    $('title').innerHTML = T('title');
    const ch = chapterOf(save.level);
    $('btnPlay').textContent = T('play');
    $('menuLevel').textContent = T('level') + ' ' + save.level + ' · ' + vName(V[ch]) + ' · ★ ' + totalStars();
    $('btnChapters').textContent = '🚗 ' + T('chapters');
    const doneToday = save.daily.last === dayKey();
    $('btnDaily').innerHTML = '📅 ' + T('daily') + '<small>' + (doneToday ? T('dailyToday') + ' · ' : '') + (save.daily.streak && (doneToday || save.daily.last === dayKey(1)) ? Tf('streak', { n: save.daily.streak }) : '') + '</small>';
    $('btnRush').innerHTML = '⏱ ' + T('rush') + '<small>' + T('best') + ': ' + save.rushBest + '</small>';
    $('btnSound').textContent = save.sound ? T('soundOn') : T('soundOff');
    $('btnMusic').textContent = save.music ? T('musicOn') : T('musicOff');
    const lv = Math.min(save.level, V.length * CH);
    if (!G.cfg || G.level !== lv) { G.mode = 'story'; setupLevel(unlocked(chapterOf(lv)) ? lv : 1); }
  }

  // garage: one card per vehicle with its 12 levels
  function openMap() {
    G.state = 'map';
    ['hud', 'tip'].forEach((s) => show(s, false));
    only('map');
    $('mapTitle').textContent = T('garage');
    $('mapStars').textContent = '★ ' + totalStars();
    const list = $('mapList');
    list.innerHTML = '';
    let curCard = null;
    V.forEach((v, ch) => {
      const open = unlocked(ch), card = document.createElement('div');
      card.className = 'chap' + (open ? '' : ' locked');
      const cv = document.createElement('canvas'); cv.width = 320; cv.height = 200;
      drawVehicleThumb(cv, v);
      const info = document.createElement('div'); info.className = 'chap-info';
      let lock = '';
      if (!open) lock = save.level > ch * CH ? Tf('need', { n: v.need }) : (v.need ? Tf('need', { n: v.need }) + ' · ' : '') + T('finishPrev');
      info.innerHTML = '<b>' + vName(v) + '</b><span>★ ' + chapterStars(ch) + ' / ' + CH * 3 + '</span>' + (lock ? '<span class="lock">🔒 ' + lock + '</span>' : '');
      const lv = document.createElement('div'); lv.className = 'lvls';
      for (let i = 1; i <= CH; i++) {
        const n = ch * CH + i, st = save.stars[n] || 0, playable = open && n <= save.level;
        const b = document.createElement('button');
        b.className = 'lv' + (!playable ? ' lock' : n === save.level ? ' cur' : '');
        b.innerHTML = n + '<i>' + (st ? '★'.repeat(st) + '☆'.repeat(3 - st) : '') + '</i>';
        if (playable) b.addEventListener('click', () => { audioOn(); Sfx.click(); playLevel(n); });
        lv.appendChild(b);
        if (n === save.level && open) curCard = card;
      }
      card.append(cv, info, lv);
      if (ch === V.length - 1 && save.level > V.length * CH && open) {
        const b = document.createElement('button'); b.className = 'btn green endless';
        b.textContent = Tf('continueEndless', { n: save.level });
        b.addEventListener('click', () => { audioOn(); Sfx.click(); playLevel(save.level); });
        card.appendChild(b);
        curCard = card;
      }
      list.appendChild(card);
    });
    if (curCard) setTimeout(() => curCard.scrollIntoView({ block: 'center' }), 30);
  }
  function drawVehicleThumb(cv, v) {
    const s = { L: JSON.parse(JSON.stringify(L)), cols: G.cols, rows: G.rows, occ: G.occ, body: G.body, carColor: G.carColor, lid: G.lid, bob: G.bob };
    const B = BODY[v.body];
    G.cols = v.cols[0]; G.rows = v.rows[0] + 1; G.body = v.body; G.carColor = v.color; G.lid = 0; G.bob = 0;
    G.occ = new Int16Array(G.cols * G.rows).fill(-1);
    if (v.wells) { G.occ[(G.rows - 1) * G.cols] = -2; G.occ[G.rows * G.cols - 1] = -2; }
    L.cs = Math.min(cv.width / (G.cols + B.side * 2 + 0.4), cv.height / (G.rows + B.top + B.bot));
    L.gx = (cv.width - G.cols * L.cs) / 2; L.gy = (cv.height - (G.rows + B.top + B.bot) * L.cs) / 2 + B.top * L.cs;
    withCtx(cv.getContext('2d'), () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
      drawBehind();
      if (B.lid === 'hatch') drawLid();
      drawCar();
      if (B.lid !== 'hatch') drawLid();
    });
    Object.assign(L, s.L); G.cols = s.cols; G.rows = s.rows; G.occ = s.occ; G.body = s.body; G.carColor = s.carColor; G.lid = s.lid; G.bob = s.bob;
  }

  function pauseGame() { if (G.state !== 'play') return; G.state = 'paused'; drag.p = null; trayLayout(); $('pTitle').textContent = T('paused'); only('pause'); Ads.gameplayStop(); }
  function resumeGame() { if (G.state !== 'paused') return; G.state = 'play'; only(null); Ads.gameplayStart(); }
  function restartCurrent() {
    if (G.mode === 'rush') startRush(); else if (G.mode === 'daily') startDaily(); else startLevel(G.level);
  }

  let audioStarted = false;
  function audioOn() {
    Sfx.init();
    if (!audioStarted && Sfx.ac) { audioStarted = true; Music.setOn(save.music); Music.start(); }
  }
  const tap = (id, fn) => $(id).addEventListener('click', () => { audioOn(); fn(); });
  tap('btnPlay', () => { Sfx.click(); playLevel(save.level); });
  tap('btnChapters', () => { Sfx.click(); openMap(); });
  tap('btnDaily', () => { Sfx.click(); startDaily(); });
  tap('btnRush', () => { Sfx.click(); startRush(); });
  tap('btnMapBack', () => { Sfx.click(); showMenu(); });
  tap('btnNext', () => {
    Sfx.click();
    const act = $('btnNext').dataset.act;
    if (act === 'menu') showMenu(); else if (act === 'map') openMap(); else playLevel(G.level + 1);
  });
  tap('btnReplay', () => { Sfx.click(); restartCurrent(); });
  tap('btnMapC', () => { Sfx.click(); openMap(); });
  tap('btnSound', () => { save.sound = !save.sound; persist(); Sfx.setMuted(!save.sound); $('btnSound').textContent = save.sound ? T('soundOn') : T('soundOff'); Sfx.click(); });
  tap('btnMusic', () => { save.music = !save.music; persist(); Music.setOn(save.music); $('btnMusic').textContent = save.music ? T('musicOn') : T('musicOff'); Sfx.click(); });
  tap('btnPause', () => { Sfx.click(); pauseGame(); });
  tap('btnResume', () => { Sfx.click(); resumeGame(); });
  tap('btnRestart', () => { Sfx.click(); restartCurrent(); });
  tap('btnMenu', () => { Sfx.click(); showMenu(); });
  tap('btnHint', onHint);
  tap('btnReset', resetPieces);
  tap('btnUndo', undo);
  tap('btnIntroOk', () => { Sfx.click(); G.state = 'play'; only(null); Ads.gameplayStart(); });
  tap('btnRevive', async () => {
    Sfx.click();
    const ok = await Ads.rewarded();
    if (!ok) { toast(T('noAd')); return; }
    G.rush.revived = true; G.rush.time = 15; G.state = 'play'; only(null); Ads.gameplayStart();
  });
  tap('btnAgain', async () => { Sfx.click(); Ads.gameplayStop(); await Ads.midgame(); startRush(); });
  tap('btnOverMenu', () => { Sfx.click(); showMenu(); });
  $('btnResume').textContent = T('resume'); $('btnRestart').textContent = T('restart'); $('btnMenu').textContent = T('menu');
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { pauseGame(); if (Sfx.ac) Sfx.ac.suspend(); } else if (Sfx.ac && audioStarted) Sfx.ac.resume();
  });

  // ---------- effects ----------
  function dust(x, y, n) {
    for (let i = 0; i < n; i++) parts.push({ x, y, vx: rand(-60, 60), vy: rand(-90, -20), life: 0.5, max: 0.5, size: rand(4, 8), color: '255,255,255', g: 120, kind: 0 });
  }
  function puff(n, big) {
    const B = BODY[G.body], x = L.gx - L.cs * B.m + L.cs * 0.7, y = L.gy + G.rows * L.cs + L.cs * 1.05 + G.bob;
    for (let i = 0; i < n; i++) parts.push({ x: x + rand(-4, 4), y, vx: rand(-50, -15), vy: rand(-30, -5), life: big ? 1.1 : 0.8, max: big ? 1.1 : 0.8, size: rand(5, 9) * (big ? 1.5 : 1) * L.cs / 60, color: '205,208,214', g: -25, kind: 0 });
  }
  function confetti(x, y) {
    const cols = ['255,210,63', '229,72,77', '59,130,246', '34,160,107', '168,85,247'];
    for (let i = 0; i < 70; i++) {
      const a = rand(-Math.PI, 0), sp = rand(250, 620);
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(1.2, 2), max: 2, size: rand(5, 9), color: cols[i % cols.length], g: 700, kind: 1, rot: rand(0, TAU), vr: rand(-10, 10) });
    }
  }
  function popText(x, y, text, color, size) { texts.push({ x, y, text, color, size, t: 0 }); }

  // ---------- update ----------
  function update(dt) {
    G.clock += dt;
    if (toastT > 0 && (toastT -= dt) <= 0) show('toast', false);
    if (G.state === 'play') {
      if (G.mode === 'rush') {
        G.rush.time -= dt;
        $('hudTime').textContent = fmt(Math.ceil(G.rush.time));
        $('hudTime').classList.toggle('low', G.rush.time < 10);
        if (G.rush.time <= 0) rushOver();
      } else {
        G.time += dt;
        $('hudTime').textContent = fmt(G.time);
        $('hudTime').classList.remove('low');
      }
      if ((G.puffT -= dt) <= 0) { G.puffT = 2.6; puff(1, false); }
    }
    if (G.state === 'win') {
      G.winT += dt;
      const before = G.lid, fast = G.mode === 'rush';
      G.lid = ease((G.winT - (fast ? 0.2 : 0.35)) / (fast ? 0.35 : 0.45));
      if (before < 1 && G.lid >= 0.999) { Sfx.slam(); G.shake = 9; G.bobV += L.cs * 2; confetti(L.gx + G.cols * L.cs / 2, L.gy); Sfx.win(); puff(6, true); }
      if (fast && G.winT > 1.25) nextRush();
      else if (!fast && G.winT > 1.9) showComplete();
    }
    G.shake = Math.max(0, G.shake - dt * 30);
    // car suspension spring
    const acc = -160 * G.bob - 9 * G.bobV;
    G.bobV += acc * dt; G.bob = clamp(G.bob + G.bobV * dt, -L.cs * 0.25, L.cs * 0.25);
    const k = 1 - Math.exp(-dt * 18);
    G.pieces.forEach((p) => {
      let tx, ty, ts;
      if (p === drag.p && drag.moved) {
        ts = L.cs;
        tx = drag.px - drag.ox * ts; ty = drag.py - drag.oy * ts - (drag.touch ? L.cs * 0.7 : 0);
        p.x = lerp(p.x, tx, 0.6); p.y = lerp(p.y, ty, 0.6); p.s = lerp(p.s, ts, k);
      } else {
        if (p.placed) { tx = L.gx + p.gx * L.cs; ty = L.gy + p.gy * L.cs; ts = L.cs; } else { tx = p.tx; ty = p.ty; ts = p.ts; }
        p.x = lerp(p.x, tx, k); p.y = lerp(p.y, ty, k); p.s = lerp(p.s, ts, k);
      }
      p.pop = Math.max(0, p.pop - dt * 4); p.flash = Math.max(0, p.flash - dt); p.spin = Math.max(0, (p.spin || 0) - dt * 6);
    });
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i];
      q.life -= dt; if (q.life <= 0) { parts.splice(i, 1); continue; }
      q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.vr) q.rot += q.vr * dt;
    }
    for (let i = texts.length - 1; i >= 0; i--) { texts[i].t += dt; if (texts[i].t > 1.4) texts.splice(i, 1); }
  }

  // ---------- drawing helpers ----------
  function rr(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    if (f >= 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; } else { r *= 1 + f; g *= 1 + f; b *= 1 + f; }
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }
  // union of cells as one rounded blob (overlapping sub-paths fill as a union with nonzero winding)
  function blob(cells, cs, ins) {
    const has = (x, y) => cells.some(([a, b]) => a === x && b === y);
    ctx.beginPath();
    cells.forEach(([x, y]) => {
      rr(x * cs + ins, y * cs + ins, cs - ins * 2, cs - ins * 2, cs * 0.2);
      if (has(x + 1, y)) ctx.rect(x * cs + cs - ins - 1, y * cs + ins, ins * 2 + 2, cs - ins * 2);
      if (has(x, y + 1)) ctx.rect(x * cs + ins, y * cs + cs - ins - 1, cs - ins * 2, ins * 2 + 2);
      if (has(x + 1, y) && has(x, y + 1) && has(x + 1, y + 1)) ctx.rect(x * cs + cs - ins - 1, y * cs + cs - ins - 1, ins * 2 + 2, ins * 2 + 2);
    });
  }

  function drawPiece(p, x, y, cs, lift) {
    const cells = p.cells, ins = cs * 0.07;
    ctx.save();
    const sc = 1 + p.pop * 0.08 + (lift ? 0.05 : 0);
    const [w, h] = [p.w * cs, p.h * cs];
    ctx.translate(x + w / 2, y + h / 2); ctx.scale(sc, sc);
    if (p.spin) ctx.rotate(-p.spin * Math.PI / 2 * 0.35);
    ctx.translate(-w / 2, -h / 2);
    // shadow
    ctx.save(); ctx.translate(cs * 0.04, cs * (lift ? 0.16 : 0.07));
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; blob(cells, cs, ins); ctx.fill(); ctx.restore();
    // outline + body
    ctx.fillStyle = shade(p.color, -0.45); blob(cells, cs, ins * 0.45); ctx.fill();
    const gr = ctx.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, shade(p.color, 0.18)); gr.addColorStop(1, shade(p.color, -0.12));
    ctx.fillStyle = gr; blob(cells, cs, ins); ctx.fill();
    ctx.save(); blob(cells, cs, ins); ctx.clip();
    decor(p, cs, ins);
    ctx.restore();
    if (p.item) itemMark(p, cs, ins);
    if (p.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${0.5 * Math.abs(Math.sin(p.flash * 9))})`; blob(cells, cs, ins); ctx.fill(); }
    ctx.restore();
  }

  // the cell where an icon goes: the one closest to the piece centre
  function midCell(p) {
    let best = p.cells[0], bd = 1e9;
    p.cells.forEach((c) => { const d = Math.hypot(c[0] + 0.5 - p.w / 2, c[1] + 0.5 - p.h / 2); if (d < bd) { bd = d; best = c; } });
    return best;
  }
  function itemMark(p, cs) {
    const [mx, my] = midCell(p), cx = (mx + 0.5) * cs, cy = (my + 0.5) * cs, r = cs * 0.3;
    ctx.save(); ctx.translate(cx, cy); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (p.item === 'fragile') { // red wine glass on a white disc
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.beginPath(); ctx.arc(0, 0, r * 1.15, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#d6333a'; ctx.lineWidth = r * 0.16;
      ctx.beginPath(); ctx.moveTo(-r * 0.45, -r * 0.7); ctx.lineTo(r * 0.45, -r * 0.7); ctx.quadraticCurveTo(r * 0.5, r * 0.05, 0, r * 0.15); ctx.quadraticCurveTo(-r * 0.5, r * 0.05, -r * 0.45, -r * 0.7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, r * 0.15); ctx.lineTo(0, r * 0.65); ctx.moveTo(-r * 0.32, r * 0.68); ctx.lineTo(r * 0.32, r * 0.68); ctx.stroke();
      ctx.strokeStyle = 'rgba(214,51,58,0.8)'; ctx.lineWidth = r * 0.08;
      ctx.beginPath(); ctx.moveTo(r * 0.05, -r * 0.6); ctx.lineTo(-r * 0.1, -r * 0.35); ctx.lineTo(r * 0.1, -r * 0.2); ctx.stroke();
    } else if (p.item === 'heavy') { // kettlebell weight with KG
      ctx.fillStyle = '#1f2937'; ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = r * 0.12;
      ctx.beginPath(); ctx.moveTo(-r * 0.55, -r * 0.35); ctx.lineTo(r * 0.55, -r * 0.35); ctx.lineTo(r * 0.85, r * 0.75); ctx.lineTo(-r * 0.85, r * 0.75); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -r * 0.45, r * 0.32, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = '#ffd23f'; ctx.font = `900 ${r * 0.62}px "Trebuchet MS",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('KG', 0, r * 0.25);
    } else if (p.item === 'upright') { // two "this side up" arrows
      ctx.strokeStyle = '#2b1a0a'; ctx.fillStyle = '#2b1a0a'; ctx.lineWidth = r * 0.16;
      [-0.38, 0.38].forEach((ox) => {
        ctx.beginPath(); ctx.moveTo(ox * r, r * 0.75); ctx.lineTo(ox * r, -r * 0.2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ox * r - r * 0.3, -r * 0.15); ctx.lineTo(ox * r, -r * 0.7); ctx.lineTo(ox * r + r * 0.3, -r * 0.15); ctx.closePath(); ctx.fill();
      });
    }
    ctx.restore();
  }

  function decor(p, cs, ins) {
    const dark = shade(p.color, -0.3), light = shade(p.color, 0.45);
    const has = (x, y) => p.cells.some(([a, b]) => a === x && b === y);
    const horiz = p.w >= p.h;
    // handle goes on the cell nearest the middle of the top row
    const topY = Math.min(...p.cells.map((c) => c[1]));
    const topRow = p.cells.filter((c) => c[1] === topY), hc = topRow[Math.floor(topRow.length / 2)];
    ctx.lineWidth = Math.max(1.5, cs * 0.05);
    switch (p.kind) {
      case 'box':
        p.cells.forEach(([x, y]) => {
          ctx.fillStyle = '#e3c08e'; ctx.fillRect(x * cs, y * cs + cs * 0.42, cs, cs * 0.16);
          ctx.strokeStyle = 'rgba(90,50,10,0.35)'; ctx.beginPath(); ctx.moveTo(x * cs + cs * 0.25, y * cs + cs * 0.72); ctx.lineTo(x * cs + cs * 0.55, y * cs + cs * 0.72); ctx.stroke();
        });
        break;
      case 'duffel':
        ctx.strokeStyle = light; ctx.setLineDash([cs * 0.06, cs * 0.05]);
        ctx.beginPath();
        if (horiz) { ctx.moveTo(cs * 0.2, cs * 0.35); ctx.lineTo(p.w * cs - cs * 0.2, cs * 0.35); } else { ctx.moveTo(cs * 0.35, cs * 0.2); ctx.lineTo(cs * 0.35, p.h * cs - cs * 0.2); }
        ctx.stroke(); ctx.setLineDash([]);
        ctx.strokeStyle = dark; ctx.lineWidth = cs * 0.08; ctx.beginPath();
        ctx.arc(p.w * cs / 2, p.h * cs / 2, cs * 0.28, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
        break;
      case 'golf': {
        const ex = cs * 0.5, ey = cs * 0.5;
        ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(ex, ey, cs * 0.3, 0, TAU); ctx.fill();
        ctx.fillStyle = '#d7dde3';
        for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(ex + Math.cos(i * 2.1) * cs * 0.14, ey + Math.sin(i * 2.1) * cs * 0.14, cs * 0.08, 0, TAU); ctx.fill(); }
        ctx.fillStyle = light;
        if (horiz) ctx.fillRect(cs * 1.1, cs * 0.18, p.w * cs - cs * 1.3, cs * 0.1); else ctx.fillRect(cs * 0.18, cs * 1.1, cs * 0.1, p.h * cs - cs * 1.3);
        break;
      }
      case 'ski':
        ctx.strokeStyle = light; ctx.lineWidth = cs * 0.07;
        for (let i = -2; i < (horiz ? p.w : p.h) * 2 + 2; i++) {
          ctx.beginPath();
          if (horiz) { ctx.moveTo(i * cs * 0.5, cs); ctx.lineTo(i * cs * 0.5 + cs * 0.5, 0); } else { ctx.moveTo(0, i * cs * 0.5 + cs * 0.5); ctx.lineTo(cs, i * cs * 0.5); }
          ctx.stroke();
        }
        break;
      case 'cooler':
        ctx.fillStyle = '#f4f8fb'; ctx.fillRect(0, cs * 0.55, cs * 2, cs * 1.45);
        ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(0, cs * 0.55, cs * 2, cs * 0.06);
        ctx.fillStyle = dark; ctx.beginPath(); rr(cs * 0.7, cs * 0.18, cs * 0.6, cs * 0.18, cs * 0.08); ctx.fill();
        break;
      case 'backpack':
        p.cells.forEach(([x, y]) => {
          ctx.fillStyle = dark; ctx.beginPath(); rr(x * cs + cs * 0.22, y * cs + cs * 0.48, cs * 0.56, cs * 0.34, cs * 0.1); ctx.fill();
          ctx.fillStyle = light; ctx.fillRect(x * cs + cs * 0.3, y * cs + cs * 0.55, cs * 0.4, cs * 0.04);
        });
        break;
      case 'fragile': // glass panel box: shine streaks and tape
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = cs * 0.06;
        p.cells.forEach(([x, y]) => { ctx.beginPath(); ctx.moveTo(x * cs + cs * 0.15, y * cs + cs * 0.5); ctx.lineTo(x * cs + cs * 0.5, y * cs + cs * 0.15); ctx.stroke(); });
        ctx.fillStyle = 'rgba(214,51,58,0.75)';
        p.cells.forEach(([x, y]) => ctx.fillRect(x * cs, y * cs + cs * 0.82, cs, cs * 0.1));
        break;
      case 'heavy': // metal case: ribs and rivets
        ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = cs * 0.05;
        p.cells.forEach(([x, y]) => {
          ctx.beginPath(); ctx.moveTo(x * cs, y * cs + cs * 0.2); ctx.lineTo(x * cs + cs, y * cs + cs * 0.2); ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          [[0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]].forEach(([a, b]) => { ctx.beginPath(); ctx.arc(x * cs + a * cs, y * cs + b * cs, cs * 0.04, 0, TAU); ctx.fill(); });
        });
        break;
      case 'upright': // wooden crate planks
        ctx.strokeStyle = 'rgba(70,40,10,0.35)'; ctx.lineWidth = cs * 0.04;
        p.cells.forEach(([x, y]) => {
          for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x * cs, y * cs + i * cs / 3); ctx.lineTo(x * cs + cs, y * cs + i * cs / 3); ctx.stroke(); }
        });
        break;
      default: { // suitcase
        ctx.strokeStyle = 'rgba(0,0,0,0.16)'; ctx.lineWidth = cs * 0.05;
        p.cells.forEach(([x, y]) => {
          for (let i = 1; i <= 2; i++) {
            ctx.beginPath();
            if (horiz) { ctx.moveTo(x * cs + i * cs / 3, y * cs); ctx.lineTo(x * cs + i * cs / 3, y * cs + cs); } else { ctx.moveTo(x * cs, y * cs + i * cs / 3); ctx.lineTo(x * cs + cs, y * cs + i * cs / 3); }
            ctx.stroke();
          }
        });
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        const st = p.cells[p.cells.length - 1];
        ctx.beginPath(); ctx.arc(st[0] * cs + cs * 0.68, st[1] * cs + cs * 0.68, cs * 0.13, 0, TAU); ctx.fill();
      }
    }
    if (['suitcase', 'cooler', 'box', 'fragile', 'heavy', 'upright'].includes(p.kind)) return;
    // small grab handle on top
    if (hc && !has(hc[0], hc[1] - 1)) {
      ctx.strokeStyle = dark; ctx.lineWidth = cs * 0.07; ctx.beginPath();
      ctx.moveTo(hc[0] * cs + cs * 0.35, hc[1] * cs + ins + cs * 0.12); ctx.lineTo(hc[0] * cs + cs * 0.65, hc[1] * cs + ins + cs * 0.12); ctx.stroke();
    }
  }

  // ---------- scenery ----------
  function sky(stops) {
    const g = ctx.createLinearGradient(0, 0, 0, vh * 0.56);
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, vw, vh * 0.56 + 1);
  }
  function ground(c1, c2) {
    const g = ctx.createLinearGradient(0, vh * 0.56, 0, vh);
    g.addColorStop(0, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g; ctx.fillRect(0, vh * 0.56, vw, vh * 0.44);
  }
  function pine(x, y, h, c) {
    ctx.fillStyle = c; ctx.beginPath();
    for (let i = 0; i < 3; i++) { const yy = y - h * (0.25 + i * 0.25), w = h * (0.32 - i * 0.07); ctx.moveTo(x - w, yy + h * 0.25); ctx.lineTo(x, yy - h * 0.15); ctx.lineTo(x + w, yy + h * 0.25); }
    ctx.fill(); ctx.fillRect(x - h * 0.03, y - h * 0.1, h * 0.06, h * 0.1);
  }
  function mountains(base, hgt, col, seed, n) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, base);
    for (let i = 0; i <= n; i++) { const x = i * vw / n, h = hgt * (0.5 + ((i * seed * 37) % 10) / 20); ctx.lineTo(x - vw / n / 2, base - h); ctx.lineTo(x, base - h * 0.55); }
    ctx.lineTo(vw, base); ctx.closePath(); ctx.fill();
  }
  function drawBackground() {
    const H = vh * 0.56, t = G.clock;
    switch (G.theme) {
      case 'beach': {
        sky([[0, '#6cc6f2'], [1, '#e9f8fc']]);
        ctx.fillStyle = 'rgba(255,240,170,0.9)'; ctx.beginPath(); ctx.arc(vw * 0.82, H * 0.3, vh * 0.06, 0, TAU); ctx.fill();
        ctx.fillStyle = '#2ea3d6'; ctx.fillRect(0, H * 0.8, vw, H * 0.2 + 1);
        ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 3;
        for (let i = 0; i < 12; i++) { const x = ((i * 173 + t * 25) % (vw + 80)) - 40, y = H * (0.84 + (i % 3) * 0.05); ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 15, y - 5, x + 30, y); ctx.stroke(); }
        ground('#f3dc9f', '#ddb86e');
        [[vw * 0.04, 1], [vw * 0.96, -1]].forEach(([x, d]) => {
          ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = vh * 0.018; ctx.beginPath(); ctx.moveTo(x, H * 1.02); ctx.quadraticCurveTo(x + d * vh * 0.05, H * 0.7, x + d * vh * 0.02, H * 0.45); ctx.stroke();
          ctx.fillStyle = '#2f9a4f';
          for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * 0.6; ctx.beginPath(); ctx.ellipse(x + d * vh * 0.02 + Math.cos(a) * vh * 0.05, H * 0.45 + Math.sin(a) * vh * 0.03 + vh * 0.02, vh * 0.06, vh * 0.016, a, 0, TAU); ctx.fill(); }
        });
        break;
      }
      case 'forest': {
        sky([[0, '#9fd6ef'], [1, '#e6f5ea']]);
        mountains(H, vh * 0.22, '#9cc9a6', 3, 6);
        for (let i = 0; i < 16; i++) pine((i + 0.5) * vw / 16, H + 2, vh * (0.12 + (i * 7 % 5) * 0.012), i % 2 ? '#2f7d4f' : '#286b44');
        ground('#86b85f', '#5f9142');
        ctx.fillStyle = 'rgba(70,110,40,0.35)';
        for (let i = 0; i < 30; i++) { ctx.beginPath(); ctx.ellipse((i * 211) % vw, H + ((i * 97) % (vh - H)), 14, 4, 0, 0, TAU); ctx.fill(); }
        break;
      }
      case 'desert': {
        sky([[0, '#f6b46e'], [1, '#fde6c4']]);
        ctx.fillStyle = 'rgba(255,250,220,0.95)'; ctx.beginPath(); ctx.arc(vw * 0.2, H * 0.35, vh * 0.07, 0, TAU); ctx.fill();
        ctx.fillStyle = '#c4673c';
        [[0.12, 0.2, 0.16], [0.55, 0.14, 0.2], [0.85, 0.24, 0.12]].forEach(([x, h, w]) => { ctx.beginPath(); ctx.moveTo(vw * (x - w / 2), H); ctx.lineTo(vw * (x - w / 2 + 0.02), H - vh * h); ctx.lineTo(vw * (x + w / 2 - 0.02), H - vh * h); ctx.lineTo(vw * (x + w / 2), H); ctx.fill(); });
        ground('#ebb57a', '#d49a5c');
        ctx.fillStyle = '#3f8a4a';
        [vw * 0.03, vw * 0.94].forEach((x) => { const h = vh * 0.12; ctx.beginPath(); rr(x, H + vh * 0.04 - h, h * 0.2, h, h * 0.1); rr(x - h * 0.18, H + vh * 0.04 - h * 0.7, h * 0.14, h * 0.35, h * 0.07); rr(x + h * 0.24, H + vh * 0.04 - h * 0.8, h * 0.14, h * 0.3, h * 0.07); ctx.fill(); });
        break;
      }
      case 'snow': {
        sky([[0, '#b7d6ec'], [1, '#eef6fb']]);
        mountains(H, vh * 0.28, '#c9d6e2', 5, 5);
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i <= 5; i++) { const x = i * vw / 5 - vw / 10, h = vh * 0.28 * (0.5 + ((i * 5 * 37) % 10) / 20); ctx.beginPath(); ctx.moveTo(x - h * 0.22, H - h * 0.72); ctx.lineTo(x, H - h); ctx.lineTo(x + h * 0.22, H - h * 0.72); ctx.fill(); }
        for (let i = 0; i < 10; i++) pine((i + 0.5) * vw / 10, H + 2, vh * 0.1, '#3d6b5a');
        ground('#f6f9fc', '#d9e5ef');
        break;
      }
      case 'camp': {
        sky([[0, '#5a4a8c'], [0.55, '#e8836b'], [1, '#ffd49a']]);
        ctx.fillStyle = 'rgba(255,220,150,0.9)'; ctx.beginPath(); ctx.arc(vw * 0.5, H * 0.95, vh * 0.08, Math.PI, 0); ctx.fill();
        mountains(H, vh * 0.2, '#4b3d70', 7, 7);
        for (let i = 0; i < 14; i++) pine((i + 0.3) * vw / 14, H + 2, vh * (0.1 + (i * 3 % 4) * 0.015), '#2a2848');
        ground('#6f8f52', '#4d6b38');
        ctx.fillStyle = '#ff8a3d'; const tx = vw * 0.9, ty = H + vh * 0.05, ts = vh * 0.06;
        ctx.beginPath(); ctx.moveTo(tx - ts, ty); ctx.lineTo(tx, ty - ts); ctx.lineTo(tx + ts, ty); ctx.fill();
        ctx.fillStyle = '#7a3a10'; ctx.beginPath(); ctx.moveTo(tx - ts * 0.25, ty); ctx.lineTo(tx, ty - ts * 0.55); ctx.lineTo(tx + ts * 0.25, ty); ctx.fill();
        break;
      }
      case 'night': {
        sky([[0, '#0d1630'], [1, '#2c3b6b']]);
        for (let i = 0; i < 50; i++) { const a = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + i)); ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fillRect((i * 197) % vw, (i * 89) % (H * 0.7), 2, 2); }
        ctx.fillStyle = 'rgba(255,245,210,0.95)'; ctx.beginPath(); ctx.arc(vw * 0.85, H * 0.22, vh * 0.045, 0, TAU); ctx.fill();
        for (let i = 0; i < 9; i++) {
          const bw = vw / 8, bh = vh * (0.14 + ((i * 37) % 10) / 45), bx = i * bw - 10;
          ctx.fillStyle = '#1b2442'; ctx.fillRect(bx, H - bh, bw * 0.8, bh);
          ctx.fillStyle = 'rgba(255,214,110,0.85)';
          for (let wy = H - bh + 10; wy < H - 10; wy += 18) for (let wx = bx + 8; wx < bx + bw * 0.8 - 10; wx += 16) if (((wx * 7 + wy * 3 + i) | 0) % 3 === 0) ctx.fillRect(wx, wy, 7, 9);
        }
        ground('#3a3f4a', '#262a33');
        const lg = ctx.createRadialGradient(vw * 0.5, vh * 0.8, 10, vw * 0.5, vh * 0.8, vh * 0.5);
        lg.addColorStop(0, 'rgba(255,220,140,0.18)'); lg.addColorStop(1, 'rgba(255,220,140,0)');
        ctx.fillStyle = lg; ctx.fillRect(0, H, vw, vh - H);
        ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 4;
        for (let i = -1; i < 8; i++) { ctx.beginPath(); ctx.moveTo(i * vw / 6, vh * 0.6); ctx.lineTo(i * vw / 6 - vh * 0.1, vh); ctx.stroke(); }
        break;
      }
      default: { // city parking lot
        const g = ctx.createLinearGradient(0, 0, 0, vh);
        g.addColorStop(0, '#9fd3f0'); g.addColorStop(0.55, '#d7eef9'); g.addColorStop(0.56, '#8d939b'); g.addColorStop(1, '#6f757d');
        ctx.fillStyle = g; ctx.fillRect(0, 0, vw, vh);
        ctx.fillStyle = 'rgba(120,160,190,0.35)';
        for (let i = 0; i < 9; i++) { const bw = vw / 8, bh = vh * (0.12 + ((i * 37) % 10) / 50); ctx.fillRect(i * bw - 10, vh * 0.56 - bh, bw * 0.8, bh); }
        ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 4;
        for (let i = -1; i < 8; i++) { ctx.beginPath(); ctx.moveTo(i * vw / 6, vh * 0.6); ctx.lineTo(i * vw / 6 - vh * 0.1, vh); ctx.stroke(); }
      }
    }
    if (G.theme === 'snow') { // falling snow
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 70; i++) { const x = (i * 137 + Math.sin(t + i) * 20 + t * 15) % vw, y = (i * 91 + t * (30 + (i % 4) * 12)) % vh; ctx.beginPath(); ctx.arc(x, y, 1.5 + (i % 3), 0, TAU); ctx.fill(); }
    }
    // tray panel (the pile next to the car)
    const A = L.tray, dark = G.theme === 'night' || G.theme === 'camp';
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.22)'; ctx.beginPath(); rr(A.x, A.y, A.w, A.h, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.beginPath(); rr(A.x, A.y, A.w, A.h, 18); ctx.stroke(); ctx.setLineDash([]);
  }

  // ---------- vehicles ----------
  function carBox() {
    const B = BODY[G.body], cs = L.cs, gw = G.cols * cs, gh = G.rows * cs, m = cs * B.m;
    const tall = B.lid === 'doors' ? 0.62 : B.lid === 'shutter' ? 0.5 : 0.45;
    return { B, cs, gx: L.gx, gy: L.gy, gw, gh, m, bl: L.gx - m, br: L.gx + gw + m, bt: L.gy - cs * tall, bb: L.gy + gh + cs * 1.15 };
  }
  // what sits behind the open lid: shadow, tyres, the cab of a sedan or pickup, a camper's roof box
  function drawBehind() {
    const { B, cs, gx, gw, bl, br, bt, bb } = carBox(), col = G.carColor;
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse((bl + br) / 2, bb + cs * 0.3, (br - bl) * 0.56, cs * 0.35, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#22262b';
    const tw = cs * (G.body === 'truck' ? 1.6 : 1.1);
    [bl + cs * 0.15, br - cs * 0.15 - tw].forEach((x) => { ctx.beginPath(); rr(x, bb - cs * 0.4, tw, cs * 0.75, cs * 0.18); ctx.fill(); });
    if (B.cabin) {
      const ct = bt - cs * 1.2, ins = cs * 0.45, slope = cs * 0.45;
      ctx.fillStyle = shade(col, -0.08); ctx.beginPath();
      ctx.moveTo(bl + ins, bt + 4); ctx.lineTo(bl + ins + slope, ct); ctx.lineTo(br - ins - slope, ct); ctx.lineTo(br - ins, bt + 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(30,45,60,0.85)'; ctx.beginPath();
      ctx.moveTo(bl + ins + cs * 0.25, bt); ctx.lineTo(bl + ins + slope + cs * 0.12, ct + cs * 0.18); ctx.lineTo(br - ins - slope - cs * 0.12, ct + cs * 0.18); ctx.lineTo(br - ins - cs * 0.25, bt); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(bl + ins + slope + cs * 0.3, ct + cs * 0.3, cs * 0.6, cs * 0.08);
    }
    if (B.roofBox) { ctx.fillStyle = '#eef2f5'; ctx.beginPath(); rr(gx + gw * 0.3, bt - cs * 0.38, gw * 0.4, cs * 0.45, cs * 0.12); ctx.fill(); }
  }
  function drawCar() {
    const { B, cs, gx, gy, gw, gh, m, bl, br, bt, bb } = carBox(), col = G.carColor;
    // body
    const bg = ctx.createLinearGradient(0, bt, 0, bb);
    bg.addColorStop(0, shade(col, 0.15)); bg.addColorStop(1, shade(col, -0.22));
    ctx.fillStyle = bg; ctx.beginPath(); rr(bl, bt, br - bl, bb - bt, cs * B.r); ctx.fill();
    if (B.cladding) { ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(bl, bb - cs * 0.95, br - bl, cs * 0.45); }
    if (B.stripe) { ctx.fillStyle = '#ffd23f'; ctx.fillRect(bl, bt + (bb - bt) * 0.66, br - bl, cs * 0.12); ctx.fillStyle = '#e5484d'; ctx.fillRect(bl, bt + (bb - bt) * 0.66 + cs * 0.16, br - bl, cs * 0.08); }
    if (B.ribs) {
      ctx.strokeStyle = 'rgba(0,0,0,0.15)'; ctx.lineWidth = 2;
      [bl + m * 0.35, bl + m * 0.7, br - m * 0.35, br - m * 0.7].forEach((x) => { ctx.beginPath(); ctx.moveTo(x, bt + cs * 0.2); ctx.lineTo(x, bb - cs * 1.05); ctx.stroke(); });
      for (let x = bl, i = 0; x < br; x += cs * 0.4, i++) { ctx.fillStyle = i % 2 ? '#ffffff' : '#e5484d'; ctx.fillRect(x, bb - cs * 0.68, Math.min(cs * 0.4, br - x), cs * 0.1); }
    }
    // tail lights: on the sides for cars, low corners for vans and trucks
    ctx.fillStyle = '#ff3b3b';
    if (B.lid === 'doors' || B.lid === 'shutter') {
      [bl + cs * 0.12, br - cs * 0.62].forEach((x) => { ctx.beginPath(); rr(x, bb - cs * 0.98, cs * 0.5, cs * 0.3, cs * 0.1); ctx.fill(); });
    } else {
      [bl + cs * 0.14, br - m + cs * 0.24].forEach((x) => { ctx.beginPath(); rr(x, gy + cs * 0.05, m - cs * 0.38, Math.min(gh * 0.5, cs * 1.1), cs * 0.16); ctx.fill(); });
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      [bl + cs * 0.2, br - m + cs * 0.3].forEach((x) => { ctx.fillRect(x, gy + cs * 0.12, (m - cs * 0.5) * 0.5, cs * 0.08); });
    }
    // bumper + blank plate
    ctx.fillStyle = '#2d3238'; ctx.beginPath(); rr(bl - cs * 0.08, bb - cs * 0.5, br - bl + cs * 0.16, cs * 0.5, cs * 0.2); ctx.fill();
    ctx.fillStyle = '#f2f4f6'; ctx.beginPath(); rr((bl + br) / 2 - cs * 0.75, gy + gh + cs * 0.12, cs * 1.5, cs * 0.42, cs * 0.06); ctx.fill();
    ctx.fillStyle = '#9aa3ab'; ctx.fillRect((bl + br) / 2 - cs * 0.55, gy + gh + cs * 0.3, cs * 1.1, cs * 0.06);
    // trunk opening
    ctx.fillStyle = '#1f2328'; ctx.beginPath(); rr(gx - cs * 0.14, gy - cs * 0.14, gw + cs * 0.28, gh + cs * 0.28, cs * 0.22); ctx.fill();
    if (B.lid === 'tarp') { ctx.fillStyle = shade(col, -0.3); ctx.beginPath(); rr(gx - cs * 0.24, gy - cs * 0.32, gw + cs * 0.48, cs * 0.2, cs * 0.08); ctx.fill(); }
    for (let y = 0; y < G.rows; y++) for (let x = 0; x < G.cols; x++) {
      const o = G.occ[y * G.cols + x];
      if (o === -2) { // wheel well / spare-wheel box: a raised bump
        ctx.fillStyle = shade(col, -0.35); ctx.beginPath(); rr(gx + x * cs + 2, gy + y * cs + 2, cs - 4, cs - 4, cs * 0.3); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); rr(gx + x * cs + cs * 0.15, gy + y * cs + cs * 0.12, cs * 0.7, cs * 0.18, cs * 0.09); ctx.fill();
        continue;
      }
      ctx.fillStyle = (x + y) % 2 ? '#3b414a' : '#373d45';
      ctx.fillRect(gx + x * cs + 1, gy + y * cs + 1, cs - 2, cs - 2);
    }
  }

  function drawLid() {
    const { B, cs, gx, gy, gw, gh } = carBox(), e = G.lid, col = G.carColor;
    if (B.lid === 'hatch') {
      const hingeY = gy - cs * 0.3;
      const freeY = lerp(gy - cs * B.lidUp, gy + gh + cs * 0.12, e);
      const hw = gw / 2 + cs * 0.3, fw = lerp(gw / 2 - cs * 0.1, gw / 2 + cs * 0.22, e), cx = gx + gw / 2;
      ctx.beginPath();
      ctx.moveTo(cx - hw, hingeY); ctx.lineTo(cx + hw, hingeY); ctx.lineTo(cx + fw, freeY); ctx.lineTo(cx - fw, freeY); ctx.closePath();
      if (freeY < hingeY) { // open: we see the lid from below
        ctx.fillStyle = '#4a5059'; ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(cx - fw * 0.8, freeY + cs * 0.15, fw * 1.6, cs * 0.12);
        ctx.fillStyle = shade(col, -0.1); ctx.beginPath(); rr(cx - fw - cs * 0.05, freeY - cs * 0.18, fw * 2 + cs * 0.1, cs * 0.24, cs * 0.1); ctx.fill();
      } else { // closing: painted outside with a rear window strip
        const lg = ctx.createLinearGradient(0, hingeY, 0, freeY);
        lg.addColorStop(0, shade(col, 0.2)); lg.addColorStop(1, shade(col, -0.1));
        ctx.fillStyle = lg; ctx.fill();
        if (G.body !== 'sedan') {
          const wh = (freeY - hingeY) * 0.3;
          ctx.fillStyle = 'rgba(30,45,60,0.75)'; ctx.beginPath(); rr(cx - hw * 0.8, hingeY + cs * 0.1, hw * 1.6, wh, cs * 0.15); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(cx - hw * 0.7, hingeY + cs * 0.18, hw * 0.5, cs * 0.06);
        }
      }
      return;
    }
    if (B.lid === 'tarp') { // canvas cover unrolls over the bed
      const top = gy - cs * 0.22, h = e * (gh + cs * 0.36);
      if (h > 1) {
        ctx.fillStyle = '#2f6b4f'; ctx.beginPath(); rr(gx - cs * 0.18, top, gw + cs * 0.36, h, cs * 0.1); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        for (let x = 1; x < G.cols; x += 2) ctx.fillRect(gx + x * cs - cs * 0.06, top, cs * 0.12, h);
        ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(gx, top + cs * 0.1, gw, Math.min(h, cs * 0.12));
      }
      ctx.fillStyle = '#24573f'; ctx.beginPath(); rr(gx - cs * 0.26, top + h - cs * 0.16, gw + cs * 0.52, cs * 0.32, cs * 0.16); ctx.fill();
      return;
    }
    if (B.lid === 'doors') { // two rear doors swing shut from the sides
      const ins = cs * 0.14, half = gw / 2 + ins, y0 = gy - ins, H = gh + ins * 2;
      [-1, 1].forEach((side) => {
        const hx = side < 0 ? gx - ins : gx + gw + ins;
        const far = hx + side * lerp(cs * 0.8, -half, e); // open: sticks out sideways; closed: reaches the middle
        const closed = side < 0 ? far > hx : far < hx, k = closed ? (1 - e) * cs * 0.25 : cs * 0.2;
        ctx.beginPath(); ctx.moveTo(hx, y0); ctx.lineTo(far, y0 + k); ctx.lineTo(far, y0 + H - k); ctx.lineTo(hx, y0 + H); ctx.closePath();
        if (closed) {
          const dg = ctx.createLinearGradient(0, y0, 0, y0 + H);
          dg.addColorStop(0, shade(col, 0.18)); dg.addColorStop(1, shade(col, -0.15));
          ctx.fillStyle = dg; ctx.fill();
          const wx = Math.min(hx, far) + Math.abs(far - hx) * 0.15, ww = Math.abs(far - hx) * 0.7;
          if (ww > 4) { ctx.fillStyle = 'rgba(30,45,60,0.75)'; ctx.beginPath(); rr(wx, y0 + k + H * 0.08, ww, H * 0.28, cs * 0.1); ctx.fill(); }
          if (e > 0.95) { ctx.fillStyle = '#d0d5da'; ctx.fillRect(far - side * cs * 0.3 - cs * 0.08, y0 + H * 0.55, cs * 0.16, cs * 0.06); }
        } else {
          ctx.fillStyle = '#4a5059'; ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(Math.min(hx, far) + 2, y0 + H * 0.3, Math.abs(far - hx) - 4, cs * 0.1);
        }
      });
      if (e > 0.99) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(gx + gw / 2 - 1, y0, 2, H); }
      return;
    }
    // shutter: a slatted roller door comes down from the housing
    const h = e * (gh + cs * 0.14);
    if (h > 1) {
      ctx.fillStyle = '#d9dde2'; ctx.fillRect(gx - cs * 0.14, gy - cs * 0.12, gw + cs * 0.28, h);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      for (let y = gy - cs * 0.12 + cs * 0.28; y < gy - cs * 0.12 + h; y += cs * 0.3) ctx.fillRect(gx - cs * 0.14, y, gw + cs * 0.28, 2);
      ctx.fillStyle = '#7b848e'; ctx.fillRect(gx - cs * 0.14, gy - cs * 0.12 + h - cs * 0.1, gw + cs * 0.28, cs * 0.1);
    }
    ctx.fillStyle = '#3a4048'; ctx.beginPath(); rr(gx - cs * 0.24, gy - cs * 0.42, gw + cs * 0.48, cs * 0.3, cs * 0.08); ctx.fill();
  }

  function drawOrder() {
    const placed = G.pieces.filter((p) => p.placed && p !== drag.p);
    const tray = G.pieces.filter((p) => !p.placed && p !== drag.p);
    const out = placed.concat(tray);
    if (drag.p) out.push(drag.p);
    return out;
  }

  function drawGhost() {
    const p = drag.p;
    if (!p || !drag.moved) return;
    const [gx, gy] = gridTarget(p.x, p.y), cs = L.cs;
    const inside = p.cells.some(([x, y]) => gx + x >= 0 && gy + y >= 0 && gx + x < G.cols && gy + y < G.rows);
    if (!inside) return;
    const ok = fits(p, gx, gy) && !ruleFail(p, gx, gy);
    ctx.save(); ctx.translate(L.gx + gx * cs, L.gy + gy * cs);
    ctx.fillStyle = ok ? 'rgba(80,230,120,0.35)' : 'rgba(255,70,70,0.3)';
    blob(p.cells, cs, cs * 0.05); ctx.fill();
    ctx.restore();
  }

  // small round "turn me" arrow on the top-right cell of each bag waiting in the tray
  function drawRotBadge(p) {
    const topY = Math.min(...p.cells.map((c) => c[1]));
    const c = p.cells.filter((q) => q[1] === topY).reduce((a, b) => (b[0] > a[0] ? b : a));
    const r = Math.max(11, p.s * 0.25), cx = p.x + (c[0] + 1) * p.s - r * 0.5, cy = p.y + c[1] * p.s + r * 0.5;
    ctx.save(); ctx.translate(cx, cy);
    if (p.spin) ctx.rotate(p.spin * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.strokeStyle = 'rgba(20,40,60,0.55)'; ctx.lineWidth = Math.max(1.5, r * 0.12);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#1f6fa8'; ctx.lineWidth = r * 0.22; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.5, -Math.PI * 0.35, Math.PI * 1.25); ctx.stroke();
    const a = -Math.PI * 0.35, ax = Math.cos(a) * r * 0.5, ay = Math.sin(a) * r * 0.5;
    ctx.fillStyle = '#1f6fa8'; ctx.beginPath();
    ctx.moveTo(ax + r * 0.32, ay - r * 0.05); ctx.lineTo(ax - r * 0.12, ay - r * 0.3); ctx.lineTo(ax - r * 0.05, ay + r * 0.22); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawHand(x, y, down, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s * (down ? 0.9 : 1), s * (down ? 0.9 : 1)); ctx.rotate(-0.35);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, 0); ctx.quadraticCurveTo(-6, -6, 0, -6); ctx.quadraticCurveTo(6, -6, 6, 0);
    ctx.lineTo(6, 26); ctx.quadraticCurveTo(12, 22, 16, 27); ctx.quadraticCurveTo(22, 24, 26, 30); ctx.quadraticCurveTo(32, 28, 34, 35);
    ctx.lineTo(34, 52); ctx.quadraticCurveTo(32, 66, 22, 72); ctx.lineTo(2, 72);
    ctx.quadraticCurveTo(-8, 64, -16, 48); ctx.quadraticCurveTo(-22, 38, -14, 36); ctx.lineTo(-6, 44); ctx.closePath();
    ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#fff'; ctx.fill(); ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#1d2a36'; ctx.lineWidth = 4; ctx.stroke();
    ctx.restore();
  }
  function grabCell(p) { const c = midCell(p); return [c[0] + 0.5, c[1] + 0.5]; }
  // animated hand for the first levels: drag demo on level 1, tap-to-rotate demo when rotation unlocks
  function drawTutorial() {
    if (G.state !== 'play' || drag.p || !G.tipStep || G.tipStep === 3) return;
    const tray = G.pieces.filter((p) => !p.placed).sort((a, b) => a.order - b.order);
    if (!tray.length) return;
    const t = G.clock, hs = clamp(L.cs / 70, 0.7, 1.2);
    if (G.tipStep === 2) {
      const p = tray.find((q) => !rotOk(q)) || tray[0], [cx, cy] = grabCell(p);
      const hx = p.x + cx * p.s, hy = p.y + cy * p.s, ph = (t % 1.3) / 1.3, down = ph > 0.35 && ph < 0.55;
      if (ph > 0.45) { // tap ripple
        const k = (ph - 0.45) / 0.55;
        ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - k)})`; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(hx, hy, 12 + k * L.cs * 0.6, 0, TAU); ctx.stroke();
      }
      drawHand(hx, hy + (down ? 0 : -10 * Math.sin(ph * Math.PI / 0.35 * 0.5)), down, hs);
    } else if (G.tipStep === 1) {
      const p = tray[0], [cx, cy] = grabCell(p), ph = (t % 2.2) / 2.2;
      const sx = p.x + cx * p.s, sy = p.y + cy * p.s;
      const ex = L.gx + (p.sx + cx) * L.cs, ey = L.gy + (p.sy + cy) * L.cs;
      const k = ease(clamp((ph - 0.15) / 0.55, 0, 1)), hx = lerp(sx, ex, k), hy = lerp(sy, ey, k) - Math.sin(k * Math.PI) * L.cs * 0.6;
      const down = ph > 0.1 && ph < 0.78, a = ph > 0.85 ? (1 - ph) / 0.15 : ph < 0.06 ? ph / 0.06 : 1;
      ctx.save(); ctx.globalAlpha = a;
      if (down && k > 0) { // faint copy of the bag travelling with the hand
        ctx.globalAlpha = a * 0.55;
        const s = lerp(p.s, L.cs, k);
        drawPiece(p, hx - cx * s, hy - cy * s, s, true);
        ctx.globalAlpha = a;
      }
      drawHand(hx, hy, down, hs);
      ctx.restore();
    }
  }

  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBackground();
    if (!G.cfg) return;
    const hatch = BODY[G.body].lid === 'hatch', sh = G.shake, sx = rand(-sh, sh), sy = rand(-sh, sh);
    // the car, its lid and what is packed inside bounce together on the suspension
    ctx.save(); ctx.translate(sx, sy + G.bob);
    drawBehind();
    if (hatch && G.lid < 0.5) drawLid();
    drawCar();
    drawGhost();
    if (!(hatch && G.lid >= 0.5)) G.pieces.forEach((p) => { if (p.placed && p !== drag.p) drawPiece(p, p.x, p.y, p.s, false); });
    if (!hatch || G.lid >= 0.5) drawLid();
    ctx.restore();
    ctx.save(); ctx.translate(sx, sy);
    G.pieces.forEach((p) => { if (!p.placed && p !== drag.p) drawPiece(p, p.x, p.y, p.s, false); });
    if (drag.p) drawPiece(drag.p, drag.p.x, drag.p.y, drag.p.s, drag.moved);
    if (G.state === 'play' && G.cfg.rotate) G.pieces.forEach((p) => { if (!p.placed && p !== drag.p && !p.sym && p.item !== 'upright') drawRotBadge(p); });
    drawTutorial();
    ctx.restore();
    parts.forEach((q) => {
      const a = clamp(q.life / q.max, 0, 1);
      ctx.fillStyle = `rgba(${q.color},${q.kind ? 1 : a * 0.8})`;
      if (q.kind === 1) { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.fillRect(-q.size / 2, -q.size / 4, q.size, q.size / 2); ctx.restore(); } else { ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (1.4 - a * 0.4), 0, TAU); ctx.fill(); }
    });
    texts.forEach((t) => {
      const a = t.t < 0.15 ? t.t / 0.15 : clamp((1.4 - t.t) / 0.5, 0, 1), s = t.t < 0.15 ? 0.6 + t.t / 0.15 * 0.4 : 1;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(t.x, t.y - t.t * 30); ctx.scale(s, s);
      ctx.font = `900 ${t.size}px "Trebuchet MS","Segoe UI",sans-serif`; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
      ctx.lineWidth = t.size * 0.2; ctx.strokeStyle = '#b3471b'; ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color; ctx.fillText(t.text, 0, 0); ctx.restore();
    });
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!window.__freeze) { update(dt); render(); }
    requestAnimationFrame(frame);
  }

  if (location.hostname === 'localhost') {
    // fixed-size view for cover/video capture (tools/cover.js, tools/video.js)
    const setView = (w, h) => {
      vw = w; vh = h; dpr = 1; canvas.width = w; canvas.height = h;
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      layout();
    };
    window.__game = { G, L, drag, parts, texts, update, render, startLevel, setupLevel, levelConfig, partition, rngFrom,
      place, fits, setRot, useHint, save, correct, layout, setView, confetti, popText, drawPiece, startDaily, startRush, openMap,
      showMenu, dailyConfig, ruleFail, undo, unlocked, totalStars, persist, get ctx() { return ctx; } };
  }

  resize();
  Sfx.setMuted(!save.sound);
  Music.setOn(save.music);
  showMenu();
  if (save.level === 1 && !totalStars()) { G.firstRun = true; startLevel(1); }
  Ads.init().then(() => {
    const remote = Ads.dataGet(SAVE_KEY);
    if (remote && applySave(remote) && (G.state === 'menu' || (G.firstRun && G.state === 'play' && G.level === 1 && save.level > 1))) { Sfx.setMuted(!save.sound); Music.setOn(save.music); showMenu(); }
    Ads.onPlatformMute((m) => Sfx.setPlatformMute(m));
  });
  requestAnimationFrame(frame);
})();
