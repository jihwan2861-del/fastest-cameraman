'use strict';
/*
  도시 코스.
  d는 출발점에서 앞으로 간 거리(m)입니다. 화면 좌표로는 z = -d.
  x는 왼쪽이 -, 오른쪽이 +, y는 높이입니다.
*/
const City = (() => {
  const solids = [];   // 부딪히는 상자
  const look = [];     // 그릴 상자
  const ramps = [];    // 비탈길
  const mats = [];     // 에어매트 (밟으면 튕겨 오름)
  const props = [];    // 부딪히지 않는 장식

  const ROOF = 9.5;
  const BOUND = { x: 56, d0: -17, d1: 608 };

  /** 상자 하나. tone: 색, win: 창문, los: 촬영을 가리는지 */
  function box(x0, x1, y0, y1, d0, d1, o = {}) {
    const b = { x0, x1, y0, y1, z0: -d1, z1: -d0, los: o.los !== false };
    if (o.solid !== false) solids.push(b);
    if (o.draw !== false) {
      look.push({ x0, x1, y0, y1, z0: b.z0, z1: b.z1, tone: o.tone || 'wall', win: !!o.win, line: o.line !== false, group: o.group || null });
    }
    return b;
  }

  const small = { los: false, tone: 'prop' };

  function aircon(x, d, y) {
    box(x - 1.2, x + 1.2, y, y + 1.25, d - 0.9, d + 0.9, small);
    props.push({ type: 'fan', x, y: y + 1.26, d });
  }
  function tank(x, d, y) {
    box(x - 1.6, x + 1.6, y, y + 4.2, d - 1.6, d + 1.6, { draw: false, los: false });
    props.push({ type: 'tank', x, y, d });
  }
  function car(x, d, color, side = false) {
    const w = side ? 2.2 : 1, l = side ? 1 : 2.2;
    box(x - w, x + w, 0, 1.4, d - l, d + l, { draw: false, los: false });
    props.push({ type: 'car', x, d, color, side });
  }
  /** 가로로 놓인 배관: 밑으로 미끄러지거나 뛰어넘는다 */
  function pipes(d, y) {
    box(-13, 13, y + 1.12, y + 2.2, d, d + 1.2, { tone: 'go', los: false });
    for (const x of [-12.6, -4.4, 4.4, 12.6]) box(x - 0.2, x + 0.2, y, y + 1.12, d + 0.4, d + 0.8, { solid: false, tone: 'steel' });
  }
  function mat(x, d) {
    mats.push({ x0: x - 2.6, x1: x + 2.6, z0: -(d + 2.6), z1: -(d - 2.6), y: 1.1 });
    box(x - 2.6, x + 2.6, 0, 1.1, d - 2.6, d + 2.6, { tone: 'mat', los: false });
  }
  function side(sign, list) {
    for (const [d0, d1, h, depth = 24] of list) {
      const a = 13 * sign, b = (13 + depth) * sign;
      box(Math.min(a, b), Math.max(a, b), 0, h, d0, d1, { win: true });
    }
  }
  const sign = (text, x, y, d, w, h, face, o = {}) => props.push({ type: 'sign', text, x, y, d, w, h, face, ...o });

  // ── A. 출발 도로 ─────────────────────────────────────────────
  box(-13, 13, 0, 9, -22, -20, { tone: 'set' });
  sign('촬영 중\n절대 정숙', 0, 5.4, -19.9, 15, 5, 'front', { bg: '#ffffff', fg: '#17203a' });
  side(-1, [[-22, 6, 14], [6, 34, 22], [34, 60, 16], [60, 86, 27], [86, 116, 13]]);
  side(+1, [[-22, 4, 18], [4, 40, 13], [40, 66, 25], [66, 92, 15], [92, 116, 20]]);
  car(-5, 22, 'white'); car(4, 32, 'blue'); car(-1, 45, 'yellow'); car(6.5, 54, 'white'); car(-7, 57, 'blue'); car(1.5, 67, 'white', true);
  pipes(79, 0);
  ramps.push({ x0: -4.5, x1: 4.5, z0: -116, z1: -92, y0: 0, y1: 8 });      // z1(d=92)에서 y0, z0(d=116)에서 y1
  for (let i = 0; i < 24; i++) box(-4.5, 4.5, 0, Math.max(0.01, (i * 8) / 24 - 0.02), 92 + i, 93 + i, { draw: false, los: false });
  box(-12, -7, 0, 2.7, 109, 116, { tone: 'crate', los: false });
  box(7, 12, 0, 2.7, 109, 116, { tone: 'crate', los: false });
  sign('이 벽은\n달리기용입니다', -12.95, 7.5, 73, 13, 6, 'right', { bg: '#ff5a3c', fg: '#ffffff' });
  sign('발 빠른 스태프 구함', 12.95, 8, 53, 16, 4, 'left', { bg: '#ffd02e', fg: '#17203a' });

  // ── B. 옥상 ─────────────────────────────────────────────────
  box(-13, 13, 0, 8, 116, 150, { win: true, tone: 'roof' });
  side(-1, [[116, 150, 14]]); side(+1, [[116, 150, 18]]);
  aircon(-7, 124, 8); aircon(4.5, 128, 8); aircon(-1.5, 139, 8); tank(9.5, 141, 8);
  mat(0, 154.2);

  box(-13, 13, 0, ROOF, 158, 188, { win: true, tone: 'roof' });
  side(-1, [[158, 188, 17]]); side(+1, [[158, 188, 13.5]]);
  aircon(5.5, 164, ROOF); pipes(172, ROOF); aircon(-6, 181, ROOF);

  // 넓은 틈: 양쪽 광고판을 타고 달리거나 가운데 발판을 밟는다
  box(-8.7, -8, 6.5, 19.5, 186, 216, { tone: 'go' });
  box(8, 8.7, 6.5, 19.5, 186, 216, { tone: 'go' });
  sign('벽 타기 좋은 벽', -7.95, 13.6, 201, 24, 6, 'right', { bg: '#ff5a3c', fg: '#ffffff' });
  sign('무릎 파스 협찬', 7.95, 13.6, 201, 24, 6, 'left', { bg: '#ff5a3c', fg: '#ffffff' });
  for (const x of [-8.35, 8.35]) for (const d of [190, 201, 212]) box(x - 0.25, x + 0.25, 0, 6.5, d - 0.25, d + 0.25, { tone: 'steel', los: false, solid: false });
  box(-2.4, 2.4, 9, ROOF, 198.6, 203.4, { tone: 'go', los: false });
  props.push({ type: 'cable', x: 0, y: ROOF, d: 201, w: 2.2, h: 40 });
  mat(-4.6, 209.5); mat(4.6, 209.5);

  box(-13, 13, 0, ROOF, 214, 246, { win: true, tone: 'roof' });
  side(-1, [[214, 246, 19]]); side(+1, [[214, 246, 15]]);
  aircon(-6, 221, ROOF); tank(9, 226, ROOF); aircon(2.5, 230, ROOF);

  // ── C. 큰길과 뚫리는 건물 ────────────────────────────────────
  box(-2.1, 2.1, 9, ROOF, 246, 290, { tone: 'go', los: false });
  for (const d of [258, 278]) box(-0.7, 0.7, 0, 9, d - 0.7, d + 0.7, { tone: 'steel', los: false });
  mat(-5.5, 284); mat(5.5, 284);
  car(-9, 256, 'yellow', true); car(9, 266, 'white', true); car(-10, 270, 'blue', true);

  box(-16, 16, 0, ROOF, 290, 330, { win: true });
  box(-16, -6, ROOF, 15.5, 290, 330, { win: true });
  box(6, 16, ROOF, 15.5, 290, 330, { win: true });
  box(-16, 16, 15.5, 17, 290, 330, { tone: 'band' });
  box(-16, -15, 17, 44, 290, 330, { win: true });
  box(15, 16, 17, 44, 290, 330, { win: true });
  box(-16, 16, 44, 45.5, 290, 330, { tone: 'band' });
  // 앞벽: 구멍 자리 x ±5, y 21~31
  box(-15, 15, 17, 21, 290, 291, { win: true, line: false }); box(-15, 15, 31, 44, 290, 291, { win: true, line: false });
  box(-15, -5, 21, 31, 290, 291, { win: true, line: false }); box(5, 15, 21, 31, 290, 291, { win: true, line: false });
  box(-5, 5, 21, 31, 290, 291, { win: true, line: false, group: 'plugFront', los: false });
  // 뒷벽: 구멍 자리 x ±5, y 17~26.5
  box(-15, 15, 26.5, 44, 329, 330, { win: true, line: false });
  box(-15, -5, 17, 26.5, 329, 330, { win: true, line: false }); box(5, 15, 17, 26.5, 329, 330, { win: true, line: false });
  box(-5, 5, 17, 26.5, 329, 330, { win: true, line: false, group: 'plugBack', los: false });
  box(-3.6, -1.2, ROOF, ROOF + 0.95, 300, 303.4, small);
  box(1.4, 3.8, ROOF, ROOF + 0.95, 309, 312.4, small);
  box(-3.2, -0.8, ROOF, ROOF + 0.95, 319, 322.4, small);
  sign('촬영 스태프 통로', 0, 14.4, 289.9, 10, 1.7, 'front', { bg: '#17203a', fg: '#ffd02e' });
  side(-1, [[292, 374, 21, 28]]); side(+1, [[292, 374, 18, 28]]);

  box(-13, 13, 0, ROOF, 330, 374, { win: true, tone: 'roof' });
  aircon(-9, 338, ROOF); aircon(9, 343, ROOF); aircon(-8.5, 366, ROOF);
  mat(0, 377);

  // ── D. 추락 지점 (회상) ──────────────────────────────────────
  box(-13, 13, 0, ROOF, 380, 414, { win: true, tone: 'roof' });
  side(-1, [[380, 414, 13]]); side(+1, [[380, 414, 17]]);

  // ── E. 협곡 ─────────────────────────────────────────────────
  box(-34, -8, 0, 32, 414, 480, { win: true });
  box(8, 34, 0, 27, 414, 480, { win: true });
  box(-8.01, -7.96, 8, 15, 415, 479, { solid: false, tone: 'go' });
  box(7.96, 8.01, 8, 15, 415, 479, { solid: false, tone: 'go' });
  box(-5.4, -1, 7.5, 8, 433, 439.5, { tone: 'go', los: false });
  box(1, 5.4, 6.5, 7, 455, 461.5, { tone: 'go', los: false });
  props.push({ type: 'cable', x: -3.2, y: 8, d: 436.2, w: 2, h: 34 }, { type: 'cable', x: 3.2, y: 7, d: 458.2, w: 2, h: 34 });
  car(2.5, 428, 'white'); car(-3, 447, 'yellow'); car(3, 470, 'blue');

  // ── F. 결전 광장 ────────────────────────────────────────────
  box(-90, -34, 0, 24, 468, 480, { win: true }); box(34, 90, 0, 20, 468, 480, { win: true });
  box(-92, -58, 0, 28, 480, 620, { win: true }); box(58, 92, 0, 33, 480, 620, { win: true });
  box(-58, 58, 0, 42, 612, 640, { win: true });
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2, x = Math.sin(a) * 28, d = 550 + Math.cos(a) * 28;
    box(x - 1.1, x + 1.1, 0, 10, d - 1.1, d + 1.1, { tone: 'pillar' });
    box(x - 1.6, x + 1.6, 10, 10.8, d - 1.6, d + 1.6, { tone: 'band', solid: false });
  }
  box(-4.5, 4.5, 0, 0.35, 545.5, 554.5, { tone: 'band', los: false });
  props.push({ type: 'screen', x: 0, y: 24, d: 611.8, w: 44, h: 24.75 });

  // 가로수, 가로등
  for (let i = 0; i < 9; i++) {
    const d = -8 + i * 11.5;
    if (d < 88) { props.push({ type: 'tree', x: -11.4, d, s: 1 + U.hash(i) * 0.5 }); props.push({ type: 'lamp', x: 11.6, d: d + 5 }); }
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    if (Math.cos(a) < -0.85) continue;
    props.push({ type: 'tree', x: Math.sin(a) * 47, d: 550 + Math.cos(a) * 47, s: 1.3 + U.hash(i + 40) * 0.6 });
  }
  props.push({ type: 'director', x: 5.4, d: 5.5 }, { type: 'light', x: -6.2, d: 8 }, { type: 'light', x: 7.8, d: 9 });

  // 멀리 보이는 건물 (닿을 수 없음)
  for (let i = 0; i < 90; i++) {
    const s = i % 2 ? 1 : -1, d = -60 + U.hash(i) * 760;
    const x = s * (72 + U.hash(i + 200) * 190), w = 10 + U.hash(i + 400) * 16;
    if (d > 440 && Math.abs(x) - w < 96) continue;
    box(x - w, x + w, 0, 20 + Math.pow(U.hash(i + 600), 2) * 78, d - w, d + w, { win: true, solid: false, tone: 'far' });
  }
  for (let i = 0; i < 26; i++) {
    const x = -250 + i * 20 + U.hash(i + 70) * 8, w = 9 + U.hash(i + 90) * 5;
    box(x - w, x + w, 0, 46 + U.hash(i + 110) * 74, 690 + U.hash(i + 130) * 60, 730 + U.hash(i + 130) * 60, { win: true, solid: false, tone: 'far' });
    box(x - w, x + w, 0, 26 + U.hash(i + 150) * 50, -130, -96, { win: true, solid: false, tone: 'far' });
  }

  // ── 충돌 검사 ───────────────────────────────────────────────
  const CELL = 12, cells = new Map();
  for (const b of solids) {
    for (let c = Math.floor(b.z0 / CELL); c <= Math.floor(b.z1 / CELL); c++) {
      if (!cells.has(c)) cells.set(c, []);
      cells.get(c).push(b);
    }
  }
  const NONE = [];
  const cellAt = (c) => cells.get(c) || NONE;

  /** 범위와 겹치는 상자마다 fn을 부른다. fn이 true를 돌려주면 멈춘다. */
  function hit(x0, x1, y0, y1, z0, z1, fn) {
    const a = Math.floor(z0 / CELL), e = Math.floor(z1 / CELL);
    for (let c = a; c <= e; c++) {
      const list = cellAt(c);
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (x1 > b.x0 && x0 < b.x1 && y1 > b.y0 && y0 < b.y1 && z1 > b.z0 && z0 < b.z1) {
          if (c > a && Math.floor(b.z0 / CELL) < c) continue;   // 앞 칸에서 이미 본 상자
          if (fn(b)) return b;
        }
      }
    }
    return null;
  }
  const yes = () => true;
  const free = (x, y, z, r, h) => !hit(x - r, x + r, y + 0.02, y + h, z - r, z + r, yes);

  function rampAt(x, z) {
    for (const r of ramps) {
      if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return U.lerp(r.y1, r.y0, (z - r.z0) / (r.z1 - r.z0));
    }
    return -1;
  }

  /** (x, z)에서 top보다 낮은 바닥 가운데 가장 높은 곳 */
  function groundAt(x, z, top) {
    let y = 0;
    const list = cellAt(Math.floor(z / CELL));
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 <= top && b.y1 > y) y = b.y1;
    }
    const r = rampAt(x, z);
    return r <= top && r > y ? r : y;
  }

  /** 광선이 처음 부딪히는 거리. losOnly면 촬영을 가리는 큰 물체만 본다. */
  function ray(ox, oy, oz, dx, dy, dz, max, losOnly) {
    let best = max;
    const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
    const zEnd = oz + dz * max;
    const a = Math.floor(Math.min(oz, zEnd) / CELL), e = Math.floor(Math.max(oz, zEnd) / CELL);
    for (let c = a; c <= e; c++) {
      const list = cellAt(c);
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (losOnly && !b.los) continue;
        let t0 = (b.x0 - ox) * ix, t1 = (b.x1 - ox) * ix;
        let lo = Math.min(t0, t1), hi = Math.max(t0, t1);
        t0 = (b.y0 - oy) * iy; t1 = (b.y1 - oy) * iy;
        lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1));
        t0 = (b.z0 - oz) * iz; t1 = (b.z1 - oz) * iz;
        lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1));
        if (hi >= lo && hi > 0 && lo < best) best = Math.max(0, lo);
      }
    }
    return best;
  }

  /** 두 점 사이가 뚫려 있는지 */
  function clear(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz) || 1;
    return ray(ax, ay, az, dx / len, dy / len, dz / len, len, true) >= len - 0.05;
  }

  const matAt = (x, z, y) => mats.find((m) => x > m.x0 && x < m.x1 && z > m.z0 && z < m.z1 && Math.abs(y - m.y) < 0.4);

  // 벽 타는 구간: x는 벽 표면, n은 벽이 바라보는 쪽
  const runWalls = [[184, 215, 6.5, 19], [412, 479, 2, 15]].flatMap(([d0, d1, y0, y1]) => [{ x: -8, n: 1, d0, d1, y0, y1 }, { x: 8, n: -1, d0, d1, y0, y1 }]);

  return { ROOF, BOUND, solids, look, ramps, mats, props, runWalls, hit, free, rampAt, groundAt, ray, clear, matAt };
})();
