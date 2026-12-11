// Level generator: every level is built from its number with a seeded RNG, so the same number is always the same layout.
// World units: x right, y down, angle 0 = facing +x. Boxes are oriented rectangles {x,y,w,h,a} (w along local x).
(function () {
  'use strict';
  const { MAPS, PER_MAP, PARKED } = window.DATA;
  const PI = Math.PI;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function rngFrom(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const PARK_L = 46, PARK_W = 23; // parked car size

  function mapOf(n) { return n <= MAPS.length * PER_MAP ? Math.floor((n - 1) / PER_MAP) : (n * 7) % MAPS.length; }

  function newLevel(W, H) {
    return { w: W, h: H, boxes: [], cones: [], coins: [], lines: [], decor: [], route: [], start: null, bay: null };
  }
  const wall = (L, x, y, w, h, kind) => L.boxes.push({ x, y, w, h, a: 0, kind: kind || 'wall' });
  function border(L) {
    const T = 36, W = L.w, H = L.h;
    wall(L, W / 2, -T / 2, W + T * 2, T, 'border'); wall(L, W / 2, H + T / 2, W + T * 2, T, 'border');
    wall(L, -T / 2, H / 2, T, H, 'border'); wall(L, W + T / 2, H / 2, T, H, 'border');
  }
  function parked(L, rng, x, y, a) {
    L.boxes.push({ x: x + (rng() - 0.5) * 3, y: y + (rng() - 0.5) * 3, w: PARK_L, h: PARK_W, a: a + (rng() - 0.5) * 0.06, kind: 'car', color: PARKED[Math.floor(rng() * PARKED.length)], style: Math.floor(rng() * 3) });
  }
  const cone = (L, x, y) => L.cones.push({ x, y, r: 7 });
  const line = (L, x1, y1, x2, y2, w) => L.lines.push({ x1, y1, x2, y2, w: w || 3 });
  // painted outline of a bay: three sides (the open side faces `open`, angle in world space) or all four
  function bayLines(L, b, openEnd) {
    const ca = Math.cos(b.a), sa = Math.sin(b.a), hl = b.l / 2, hw = b.w / 2;
    const P = (lx, ly) => [b.x + lx * ca - ly * sa, b.y + lx * sa + ly * ca];
    const c = [P(-hl, -hw), P(hl, -hw), P(hl, hw), P(-hl, hw)];
    line(L, ...c[0], ...c[1]); line(L, ...c[3], ...c[2]);
    if (openEnd !== 1) line(L, ...c[1], ...c[2]);
    if (openEnd !== -1) line(L, ...c[0], ...c[3]);
  }

  // ---------- generators ----------
  function tutorial(n, car) {
    if (n === 1) {
      const L = newLevel(620, 760);
      L.start = { x: 310, y: 650, a: -PI / 2 };
      L.bay = { x: 310, y: 130, a: PI / 2, w: car.wid + 30, l: car.len + 36 };
      bayLines(L, L.bay, 1);
      const rng = rngFrom(11);
      parked(L, rng, 310 - L.bay.w / 2 - 22, 130, PI / 2); parked(L, rng, 310 + L.bay.w / 2 + 22, 130, -PI / 2);
      L.route = [[310, 650], [310, 130]];
      L.tip = 'park';
      return L;
    }
    const L = newLevel(900, 680), rng = rngFrom(22);
    L.start = { x: 110, y: 560, a: 0 };
    L.bay = { x: 740, y: 120, a: PI / 2, w: car.wid + 26, l: car.len + 32 };
    bayLines(L, L.bay, 1);
    parked(L, rng, 740 - L.bay.w / 2 - 20, 120, PI / 2); parked(L, rng, 740 + L.bay.w / 2 + 20, 120, PI / 2);
    for (let i = 0; i < 4; i++) cone(L, 380 + i * 40, 330);
    L.route = [[110, 560], [740, 560], [740, 120]];
    L.tip = 'drift';
    return L;
  }

  function lot(rng, d, car) {
    const p = car.wid + lerp(26, 13, d), D = Math.max(66, car.len + lerp(30, 18, d));
    const nb = 6 + Math.floor(rng() * 3 + d * 3), lane = 130, aisle = lerp(135, 100, d);
    const four = d > 0.3 && rng() < 0.75;
    // bands from the top: rows face their aisle ('down' opens below, 'up' opens above)
    const bands = four ? ['down', 'aisle', 'up', 'down', 'aisle', 'up', 'aisle'] : ['down', 'aisle', 'up', 'aisle'];
    let y = 0; const rows = [], aisles = [];
    bands.forEach((b) => { if (b === 'aisle') { aisles.push(y + aisle / 2); y += aisle; } else { rows.push({ top: y, open: b }); y += D; } });
    const W = lane * 2 + nb * p, H = y, L = newLevel(W, H), x0 = lane;
    rows.forEach((r) => { r.aisle = r.open === 'down' ? aisles.find((a) => a > r.top) : aisles.filter((a) => a < r.top).pop(); });
    // target: deeper rows are more likely on harder levels
    const ri = clamp(Math.floor(Math.pow(rng(), 1 - d * 0.7) * rows.length), 0, rows.length - 1);
    const tr = rows[rows.length - 1 - ri] || rows[0], ti = Math.floor(rng() * nb);
    const fill = lerp(0.55, 0.95, d);
    rows.forEach((r) => {
      for (let i = 0; i <= nb; i++) line(L, x0 + i * p, r.top + 2, x0 + i * p, r.top + D - 2);
      const back = r.open === 'down' ? r.top + 2 : r.top + D - 2;
      line(L, x0, back, x0 + nb * p, back);
      for (let i = 0; i < nb; i++) {
        const cx = x0 + (i + 0.5) * p, cy = r.top + D / 2;
        if (r === tr && i === ti) continue;
        const near = r === tr && Math.abs(i - ti) === 1;
        if ((near && d > 0.2) || rng() < fill) {
          const nose = rng() < 0.5 ? PI / 2 : -PI / 2;
          const off = (D - PARK_L) / 2 - 4;
          parked(L, rng, cx, cy + (r.open === 'down' ? -off : off), nose);
        }
      }
    });
    L.bay = { x: x0 + (ti + 0.5) * p, y: tr.top + D / 2, a: PI / 2, w: p - 2, l: D - 4 };
    const yb = aisles[aisles.length - 1];
    L.start = { x: lane / 2, y: yb, a: -PI / 2 };
    if (tr.aisle === yb) L.start = { x: lane / 2, y: H - 40, a: -PI / 2 };
    L.route = [[L.start.x, L.start.y], [lane / 2, tr.aisle], [L.bay.x, tr.aisle], [L.bay.x, L.bay.y]];
    // a few cones in the aisles on harder levels
    if (d > 0.35) {
      const k = 1 + Math.floor(d * 3);
      for (let i = 0; i < k; i++) {
        const a = aisles[Math.floor(rng() * aisles.length)];
        cone(L, x0 + 60 + rng() * (nb * p - 120), a + (rng() < 0.5 ? -1 : 1) * aisle * 0.22);
      }
    }
    border(L);
    if (rng() < 0.5) flipX(L);
    return L;
  }

  function parallel(rng, d, car) {
    const gapL = car.len + lerp(50, 24, d), gapW = car.wid + lerp(16, 10, d), PL = gapW + 4;
    const both = d > 0.4;
    const street = lerp(180, 125, d);
    const W = Math.round(lerp(1000, 1450, d) + rng() * 200), H = PL + street + (both ? PL : 0);
    const L = newLevel(W, H);
    const tx = Math.round(W * lerp(0.6, 0.82, rng()));
    L.bay = { x: tx, y: PL / 2, a: 0, w: gapW, l: gapL };
    // top lane: cars bumper to bumper, leaving the target gap
    const fillLane = (y, skip) => {
      let x = 40 + rng() * 30;
      while (x + PARK_L / 2 < W - 20) {
        const cx = x + PARK_L / 2;
        if (skip && cx + PARK_L / 2 > tx - gapL / 2 - 2 && cx - PARK_L / 2 < tx + gapL / 2 + 2) { x = tx + gapL / 2 + 2; continue; }
        if (!skip || rng() < 0.93 || Math.abs(cx - tx) < 200) parked(L, rng, cx, y, rng() < 0.85 ? 0 : PI);
        x += PARK_L + lerp(26, 8, d) + rng() * 14;
      }
    };
    fillLane(PL / 2, true);
    if (both) fillLane(H - PL / 2, false);
    line(L, 0, PL + 1, W, PL + 1, 2);
    if (both) line(L, 0, H - PL - 1, W, H - PL - 1, 2);
    line(L, tx - gapL / 2, 2, tx - gapL / 2, PL, 3); line(L, tx + gapL / 2, 2, tx + gapL / 2, PL, 3);
    const cy = PL + street / 2;
    // centre dashes
    for (let x = 30; x < W; x += 70) line(L, x, cy, x + 34, cy, 3);
    L.dash = true;
    if (d > 0.15) {
      const k = 2 + Math.floor(d * 5);
      for (let i = 0; i < k; i++) {
        const x = 260 + (tx - 420) * (i + 0.5) / k;
        cone(L, x, cy + (i % 2 ? 1 : -1) * street * 0.18);
      }
    }
    L.start = { x: 60, y: cy, a: 0 };
    L.route = [[60, cy], [tx - 140, cy], [tx, L.bay.y]];
    border(L);
    return L;
  }

  function slalom(rng, d, car) {
    const W = Math.round(lerp(950, 1350, d)), H = Math.round(lerp(560, 720, rng()));
    const L = newLevel(W, H), cy = H / 2;
    const k = 3 + Math.floor(d * 4), gate = lerp(130, 78, d);
    L.start = { x: 70, y: cy, a: 0 };
    L.route = [[70, cy]];
    for (let i = 0; i < k; i++) {
      const x = 220 + (W - 520) * i / Math.max(1, k - 1), y = cy + (i % 2 ? 1 : -1) * H * 0.2;
      cone(L, x, y - gate / 2); cone(L, x, y + gate / 2);
      if (d > 0.5) { cone(L, x, y - gate / 2 - 16); cone(L, x, y + gate / 2 + 16); }
      L.route.push([x, y]);
    }
    const bw = car.wid + lerp(26, 11, d), bl = car.len + lerp(32, 15, d);
    if (rng() < 0.5) {
      // pocket against the right wall
      const by = H * lerp(0.3, 0.7, rng());
      L.bay = { x: W - bl / 2 - 8, y: by, a: 0, w: bw, l: bl };
      parked(L, rng, W - PARK_L / 2 - 8, by - bw / 2 - 15, 0); parked(L, rng, W - PARK_L / 2 - 8, by + bw / 2 + 15, PI);
      bayLines(L, L.bay, -1);
      L.route.push([W - 200, by], [L.bay.x, by]);
    } else {
      // spot against the top or bottom wall
      const top = rng() < 0.5, bx = W - 150 - rng() * 60;
      const by = top ? bl / 2 + 8 : H - bl / 2 - 8;
      L.bay = { x: bx, y: by, a: PI / 2, w: bw, l: bl };
      parked(L, rng, bx - bw / 2 - 15, top ? PARK_L / 2 + 8 : H - PARK_L / 2 - 8, PI / 2);
      parked(L, rng, bx + bw / 2 + 15, top ? PARK_L / 2 + 8 : H - PARK_L / 2 - 8, -PI / 2);
      bayLines(L, L.bay, top ? 1 : -1);
      L.route.push([bx, top ? by + 150 : by - 150], [bx, by]);
    }
    border(L);
    if (rng() < 0.5) flipX(L);
    return L;
  }

  function maze(rng, d, car) {
    const c = Math.round(lerp(175, 118, d)), k = 2 + Math.floor(d * 2.6), T = 22;
    const W = Math.round(lerp(720, 920, rng())), H = (k + 1) * c + k * T;
    const L = newLevel(W, H), gap = Math.round(c * 1.15);
    const cyOf = (j) => j * (c + T) + c / 2; // corridor j centre (0 = top)
    for (let i = 0; i < k; i++) {
      const y = (i + 1) * c + i * T + T / 2, openRight = i % 2 === 0;
      const x1 = openRight ? 0 : gap, x2 = openRight ? W - gap : W;
      wall(L, (x1 + x2) / 2, y, x2 - x1, T);
    }
    // start at the bottom corridor, at the end away from its opening
    const lastOpenRight = (k - 1) % 2 === 0;
    L.start = { x: lastOpenRight ? 70 : W - 70, y: cyOf(k), a: lastOpenRight ? 0 : PI };
    L.route = [[L.start.x, L.start.y]];
    for (let j = k; j >= 1; j--) {
      const openRight = (j - 1) % 2 === 0, ox = openRight ? W - gap / 2 : gap / 2;
      L.route.push([ox, cyOf(j)], [ox, cyOf(j - 1)]);
      if (d > 0.3 && j < k) { const cx = W * (0.35 + rng() * 0.3); cone(L, cx, cyOf(j) + (j % 2 ? -1 : 1) * c * 0.25); }
    }
    // pocket at the far end of the top corridor
    const topOpenRight = true, bw = car.wid + lerp(24, 10, d), bl = car.len + lerp(30, 14, d);
    const bx = topOpenRight ? bl / 2 + 8 : W - bl / 2 - 8;
    L.bay = { x: bx, y: cyOf(0), a: 0, w: bw, l: bl };
    if (c / 2 - bw / 2 > 30) {
      parked(L, rng, PARK_L / 2 + 8, cyOf(0) - bw / 2 - 14, 0);
      parked(L, rng, PARK_L / 2 + 8, cyOf(0) + bw / 2 + 14, 0);
    }
    bayLines(L, L.bay, 1);
    L.route.push([bx, cyOf(0)]);
    for (let i = 0; i < k; i++) {
      // pillars at the wall ends
      const y = (i + 1) * c + i * T + T / 2, openRight = i % 2 === 0;
      L.boxes.push({ x: openRight ? W - gap : gap, y, w: 28, h: 28, a: 0, kind: 'pillar' });
    }
    border(L);
    if (rng() < 0.5) flipX(L);
    return L;
  }

  function flipX(L) {
    const W = L.w, fa = (a) => PI - a;
    L.boxes.forEach((b) => { b.x = W - b.x; b.a = -b.a; });
    L.cones.forEach((c) => { c.x = W - c.x; });
    L.lines.forEach((l) => { l.x1 = W - l.x1; l.x2 = W - l.x2; });
    L.route = L.route.map(([x, y]) => [W - x, y]);
    L.start.x = W - L.start.x; L.start.a = fa(L.start.a);
    L.bay.x = W - L.bay.x; L.bay.a = fa(L.bay.a);
  }

  // ---------- coins along the route ----------
  function insideBox(b, x, y, pad) {
    const dx = x - b.x, dy = y - b.y, c = Math.cos(-b.a), s = Math.sin(-b.a);
    const lx = dx * c - dy * s, ly = dx * s + dy * c;
    return Math.abs(lx) < b.w / 2 + pad && Math.abs(ly) < b.h / 2 + pad;
  }
  function placeCoins(L) {
    let len = 0;
    for (let i = 1; i < L.route.length; i++) len += Math.hypot(L.route[i][0] - L.route[i - 1][0], L.route[i][1] - L.route[i - 1][1]);
    L.routeLen = len;
    const step = 58, end = len - 70;
    let s = 110;
    while (s < end) {
      let acc = 0, x = 0, y = 0;
      for (let i = 1; i < L.route.length; i++) {
        const [ax, ay] = L.route[i - 1], [bx, by] = L.route[i], seg = Math.hypot(bx - ax, by - ay);
        if (acc + seg >= s) { const t = (s - acc) / seg; x = ax + (bx - ax) * t; y = ay + (by - ay) * t; break; }
        acc += seg;
      }
      const blocked = L.boxes.some((b) => insideBox(b, x, y, 14)) || L.cones.some((c) => Math.hypot(c.x - x, c.y - y) < 22);
      if (!blocked && x > 15 && y > 15 && x < L.w - 15 && y < L.h - 15) L.coins.push({ x, y });
      s += step;
    }
  }

  // ---------- scenery outside the walls ----------
  function decorate(L, rng, map) {
    const kinds = {
      city: ['tree', 'tree', 'bush', 'lamp'], beach: ['palm', 'palm', 'umbrella', 'bush'], desert: ['cactus', 'rock', 'cactus', 'rock'],
      snow: ['pine', 'pine', 'snowman', 'pine'], harbor: ['bollard', 'crate', 'bollard', 'crate'], night: ['tree', 'lamp', 'lamp', 'bush']
    }[map.id];
    const M = 250, W = L.w, H = L.h, per = 2 * (W + H);
    const n = Math.floor(per / 80);
    for (let i = 0; i < n; i++) {
      let t = (i + rng() * 0.6) / n * per, x, y;
      const off = map.id === 'harbor' ? 45 + rng() * 75 : 60 + rng() * (M - 80);
      if (t < W) { x = t; y = -off; } else if ((t -= W) < H) { x = W + off; y = t; } else if ((t -= H) < W) { x = W - t; y = H + off; } else { t -= W; x = -off; y = H - t; }
      L.decor.push({ x, y, kind: kinds[Math.floor(rng() * kinds.length)], s: 0.8 + rng() * 0.5, r: rng() * PI * 2 });
    }
    // lamps along the walls light up the night map
    if (map.id === 'night' || map.id === 'city') {
      for (let x = 120; x < W; x += 320) { L.decor.push({ x, y: -50, kind: 'lamp', s: 1, r: 0 }); L.decor.push({ x: x + 160, y: H + 50, kind: 'lamp', s: 1, r: 0 }); }
    }
  }

  const PATTERN = ['lot', 'slalom', 'parallel', 'lot', 'maze', 'parallel', 'slalom', 'lot', 'maze', 'parallel'];
  function build(n, car) {
    const mi = mapOf(n), map = MAPS[mi], i = (n - 1) % PER_MAP;
    const rng = rngFrom(n * 9973 + 17);
    const g = clamp((n - 3) / 55, 0, 1);
    const d = n > MAPS.length * PER_MAP ? 0.85 + rng() * 0.15 : clamp(0.75 * g + 0.25 * (i / 9), 0, 1);
    let L, type = n > MAPS.length * PER_MAP ? PATTERN[Math.floor(rng() * PATTERN.length)] : PATTERN[i];
    if (n <= 2) { L = tutorial(n, car); type = 'tutorial'; border(L); } else if (type === 'lot') L = lot(rng, d, car);
    else if (type === 'parallel') L = parallel(rng, d, car);
    else if (type === 'slalom') L = slalom(rng, d, car);
    else L = maze(rng, d, car);
    if (type !== 'lot' && type !== 'tutorial' && !L.lines.some(() => true)) bayLines(L, L.bay);
    if (type === 'parallel' || type === 'lot') { /* bays already painted */ }
    placeCoins(L);
    decorate(L, rng, map);
    Object.assign(L, { n, type, d, map: mi, theme: map, par: Math.round(L.routeLen / 125 + 6 + (type === 'parallel' ? 4 : 0) + (type === 'maze' ? 3 : 0)) });
    return L;
  }

  window.LEVELS = { build, mapOf, rngFrom, insideBox, TOTAL: MAPS.length * PER_MAP };
})();
