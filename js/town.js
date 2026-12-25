'use strict';
/*
  도시 모형.
  city.js의 상자(부딪히는 모양)에 창, 간판, 난간, 실외기, 전깃줄, 나무, 자동차를 입힙니다.
  여기서 만드는 것은 모두 눈에만 보이고 부딪히지 않습니다. 그래서 달리는 길 위에는 튀어나온 것을 두지 않습니다.
*/
const Town = (() => {
  const K = TownPaint.KIND, H = U.hash, { sin, cos, PI, max, min, round, floor, abs, hypot } = Math;
  const cache = new Map();
  const tone = (c) => { if (typeof c !== 'string') return c; let v = cache.get(c); if (!v) { const n = parseInt(c.slice(1), 16); cache.set(c, (v = [n >> 16, (n >> 8) & 255, n & 255])); } return v; };
  const blend = (a, b, u) => { a = tone(a); b = tone(b); return a.map((v, i) => v + (b[i] - v) * u); };
  const pick = (list, seed) => list[floor(H(seed) * list.length) % list.length];

  // ── 면 자루: 같은 재질의 면을 한 덩어리로 모은다 ─────────────────────────
  class Bag {
    constructor() { this.P = []; this.N = []; this.C = []; this.G = []; this.K = []; this.I = []; }
    vert(p, n, c, ao, u, v, w, h, k, s, a, b) { this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]); this.C.push(c[0], c[1], c[2], ao * 255); this.G.push(u, v, w, h); this.K.push(k, s, a, b); }
    /** a 왼쪽 아래, b 오른쪽 아래, c 오른쪽 위, d 왼쪽 위 (바깥에서 볼 때) */
    quad(a, b, c, d, n, col, o = {}) {
      const { kind = 0, seed = 0, uv, size, ao = 1, win } = o, i = this.P.length / 3, C = tone(col), [u0, v0, u1, v1] = uv || [0, 0, 1, 1], [w, h] = size || [1, 1], lo = ao.length ? ao[0] : ao, hi = ao.length ? ao[1] : ao, s = floor(seed * 13) & 255, x = win ? win[0] * 255 : 0, y = win ? win[1] * 255 : 0;
      this.vert(a, n, C, lo, u0, v0, w, h, kind, s, x, y); this.vert(b, n, C, lo, u1, v0, w, h, kind, s, x, y); this.vert(c, n, C, hi, u1, v1, w, h, kind, s, x, y); this.vert(d, n, C, hi, u0, v1, w, h, kind, s, x, y);
      this.I.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
    /** skip: 그리지 않을 면 (f 앞 +z, k 뒤 -z, r 오른쪽 +x, l 왼쪽 -x, t 위, b 아래) */
    box(x0, x1, y0, y1, z0, z1, col, o = {}) {
      const { kind = 0, seed = 0, ao = 1, low = ao, top = col, topKind = kind, skip = '', win } = o, X = x1 - x0, Y = y1 - y0, Z = z1 - z0;
      const f = (a, b, c, d, n, w, h, c2, k, s) => this.quad(a, b, c, d, n, c2, { kind: k, seed, uv: [0, 0, w, h], size: [w, h], ao: s, win });
      if (!skip.includes('f')) f([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], X, Y, col, kind, [low, ao]);
      if (!skip.includes('k')) f([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], X, Y, col, kind, [low, ao]);
      if (!skip.includes('r')) f([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], Z, Y, col, kind, [low, ao]);
      if (!skip.includes('l')) f([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], Z, Y, col, kind, [low, ao]);
      if (!skip.includes('t')) f([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], X, Z, top, topKind, ao);
      if (!skip.includes('b')) f([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], X, Z, col, kind, low * 0.8);
    }
    /** 두 점을 잇는 원통 */
    cyl(a, b, r0, r1, sides, col, o = {}) {
      const { kind = 0, seed = 0, ao = 1, low = ao, cap = true } = o, C = tone(col), A = new THREE.Vector3(...a), T = new THREE.Vector3(...b).sub(A), L = T.length() || 1; T.divideScalar(L);
      const S = new THREE.Vector3(abs(T.y) > 0.9 ? 1 : 0, abs(T.y) > 0.9 ? 0 : 1, 0).cross(T).normalize(), N = T.clone().cross(S), i0 = this.P.length / 3, s = floor(seed * 13) & 255, W = U.TAU * max(r0, r1);
      for (let i = 0; i <= sides; i++) { const q = (i / sides) * U.TAU, x = S.x * cos(q) + N.x * sin(q), y = S.y * cos(q) + N.y * sin(q), z = S.z * cos(q) + N.z * sin(q), n = [x, y, z]; this.vert([a[0] + x * r0, a[1] + y * r0, a[2] + z * r0], n, C, low, (i / sides) * W, 0, W, L, kind, s, 0, 0); this.vert([b[0] + x * r1, b[1] + y * r1, b[2] + z * r1], n, C, ao, (i / sides) * W, L, W, L, kind, s, 0, 0); }
      for (let i = 0; i < sides; i++) { const q = i0 + i * 2; this.I.push(q, q + 2, q + 3, q, q + 3, q + 1); }
      if (cap) for (const [p, r, d] of [[b, r1, 1], [a, r0, -1]]) { if (r < 0.02) continue; const c0 = this.P.length / 3, n = [T.x * d, T.y * d, T.z * d]; for (let i = 0; i < sides; i++) { const q = (i / sides) * U.TAU * d; this.vert([p[0] + (S.x * cos(q) + N.x * sin(q)) * r, p[1] + (S.y * cos(q) + N.y * sin(q)) * r, p[2] + (S.z * cos(q) + N.z * sin(q)) * r], n, C, ao, r + cos(q) * r, r + sin(q) * r, 2 * r, 2 * r, o.capKind ?? kind, s, 0, 0); } for (let i = 1; i < sides - 1; i++) this.I.push(c0, c0 + i, c0 + i + 1); }
    }
    raw(m, col, o = {}) { const { kind = 0, seed = 0, ao = 1 } = o, C = tone(col), i0 = this.P.length / 3, s = floor(seed * 13) & 255; for (let k = 0; k < m.p.length; k += 3) this.vert([m.p[k], m.p[k + 1], m.p[k + 2]], [m.n[k], m.n[k + 1], m.n[k + 2]], C, ao, 0, 0, 1, 1, kind, s, 0, 0); for (let k = 0; k < m.i.length; k++) this.I.push(i0 + m.i[k]); }
    geometry() {
      const g = new THREE.BufferGeometry(), A = (T, a, n, norm) => new THREE.BufferAttribute(new T(a), n, norm);
      g.setAttribute('position', A(Float32Array, this.P, 3)); g.setAttribute('normal', A(Float32Array, this.N, 3)); g.setAttribute('aC', A(Uint8Array, this.C, 4, true)); g.setAttribute('aG', A(Float32Array, this.G, 4)); g.setAttribute('aK', A(Uint8Array, this.K, 4)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.I), 1)); g.computeBoundingSphere();
      return g;
    }
  }
  /** 벽 한 면. u는 오른쪽, v는 위, d는 바깥쪽 (모두 m) */
  class Wall {
    constructor(O, N, W, Hh) { this.O = O; this.N = N; this.T = [N[2], 0, -N[0]]; this.W = W; this.H = Hh; }
    at(u, v, d = 0) { const { O, T, N } = this; return [O[0] + T[0] * u + N[0] * d, O[1] + v, O[2] + T[2] * u + N[2] * d]; }
    q(b, u0, u1, v0, v1, d, col, o = {}) { b.quad(this.at(u0, v0, d), this.at(u1, v0, d), this.at(u1, v1, d), this.at(u0, v1, d), this.N, col, { uv: [0, 0, u1 - u0, v1 - v0], size: [u1 - u0, v1 - v0], ...o }); }
    b(b, u0, u1, v0, v1, d0, d1, col, o = {}) {
      const { T, N } = this, side = [-T[0], 0, -T[2]], s = { ...o, uv: [0, 0, d1 - d0, v1 - v0], size: [d1 - d0, v1 - v0] }, t = { ...o, kind: o.topKind ?? o.kind, uv: [0, 0, u1 - u0, d1 - d0], size: [u1 - u0, d1 - d0] };
      this.q(b, u0, u1, v0, v1, d1, col, o);
      b.quad(this.at(u0, v0, d0), this.at(u0, v0, d1), this.at(u0, v1, d1), this.at(u0, v1, d0), side, col, s); b.quad(this.at(u1, v0, d1), this.at(u1, v0, d0), this.at(u1, v1, d0), this.at(u1, v1, d1), T, col, s);
      b.quad(this.at(u0, v1, d1), this.at(u1, v1, d1), this.at(u1, v1, d0), this.at(u0, v1, d0), [0, 1, 0], o.top || col, t); b.quad(this.at(u0, v0, d0), this.at(u1, v0, d0), this.at(u1, v0, d1), this.at(u0, v0, d1), [0, -1, 0], col, { ...t, ao: 0.6 });
    }
  }
  const sideOf = (b, s) => (s === 'f' ? new Wall([b.x0, b.y0, b.z1], [0, 0, 1], b.x1 - b.x0, b.y1 - b.y0) : s === 'k' ? new Wall([b.x1, b.y0, b.z0], [0, 0, -1], b.x1 - b.x0, b.y1 - b.y0) : s === 'r' ? new Wall([b.x1, b.y0, b.z1], [1, 0, 0], b.z1 - b.z0, b.y1 - b.y0) : new Wall([b.x0, b.y0, b.z0], [-1, 0, 0], b.z1 - b.z0, b.y1 - b.y0));

  // ── 간판 그림 한 장 ──────────────────────────────────────────
  const Art = (() => {
    const W = 2048, HH = 4096, cells = new Map(), jobs = []; let cv, g, tex, x = 0, y = 0, row = 0;
    const big = '"Black Han Sans","Malgun Gothic",sans-serif', soft = '"IBM Plex Sans KR","Malgun Gothic",sans-serif', pen = '"Nanum Pen Script","Malgun Gothic",cursive';
    const fit = (text, w, px, font) => { g.font = `${px}px ${font}`; const m = g.measureText(text).width; if (m > w) px *= w / m; g.font = `${px}px ${font}`; return px; };
    /** 칸을 잡고 그림을 그린다. 글꼴이 늦게 오면 다시 그릴 수 있게 그리는 법을 남겨 둔다 */
    function add(key, w, h, draw) {
      if (cells.has(key)) return cells.get(key);
      if (x + w + 8 > W) { x = 0; y += row + 8; row = 0; }
      const r = { x: x + 4, y: y + 4, w, h }; x += w + 8; row = max(row, h); if (y + h > HH) console.warn('간판 그림이 넘칩니다', key);
      cells.set(key, r); jobs.push([r, draw]); return r;
    }
    function paint() { g.clearRect(0, 0, W, HH); for (const [r, draw] of jobs) { g.save(); g.beginPath(); g.rect(r.x - 2, r.y - 2, r.w + 4, r.h + 4); g.clip(); g.translate(r.x, r.y); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; draw(g, r.w, r.h); g.restore(); } tex.needsUpdate = true; }
    function init(aniso) { cv = document.createElement('canvas'); cv.width = W; cv.height = HH; g = cv.getContext('2d'); tex = new THREE.CanvasTexture(cv); tex.premultiplyAlpha = true; tex.anisotropy = aniso; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; return tex; }
    const uv = (r) => [r.x / W, 1 - (r.y + r.h) / HH, (r.x + r.w) / W, 1 - r.y / HH];
    return { add, paint, init, uv, fit, big, soft, pen, get tex() { return tex; } };
  })();
  class Board {
    constructor() { this.P = []; this.N = []; this.T = []; this.G = []; this.I = []; }
    quad(a, b, c, d, n, r, glow = 0) { const i = this.P.length / 3, [u0, v0, u1, v1] = Art.uv(r); this.P.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) { this.N.push(...n); this.G.push(glow); } this.T.push(u0, v0, u1, v0, u1, v1, u0, v1); this.I.push(i, i + 1, i + 2, i, i + 2, i + 3); }
    on(w, u0, u1, v0, v1, d, r, glow) { this.quad(w.at(u0, v0, d), w.at(u1, v0, d), w.at(u1, v1, d), w.at(u0, v1, d), w.N, r, glow); }
    geometry() { const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', F(this.P, 3)); g.setAttribute('normal', F(this.N, 3)); g.setAttribute('uv', F(this.T, 2)); g.setAttribute('aGlow', F(this.G, 1)); g.setIndex(this.I); return g; }
  }

  // ── 간판 도안 ───────────────────────────────────────────────
  const SHOPS = [
    ['컷 카페', '커피 · 콘티 상담', '#2b2320', '#ffd9a0'], ['떡밥 분식', '회수는 3기에', '#e8432b', '#ffffff'], ['슬로모션 세탁소', '천천히 말려 드립니다', '#2f7fd6', '#ffffff'], ['회상 사진관', '눈물 자동 보정', '#f4e8cf', '#6b3f1f'],
    ['필살기 학원', '이름 외치기 기초반', '#1c2340', '#ffd02e'], ['기모아 헬스', '3개월 기 모으기', '#111318', '#ff5a3c'], ['다음 화 서점', '예고편 있음', '#1f6b52', '#fff6dd'], ['시간 정지 시계방', '9초까지 무료', '#3a2a5e', '#ffe9a8'],
    ['순간이동 택배', '이미 도착했습니다', '#ffcf1f', '#1a1f33'], ['3분 변신 카레', '기다려 주는 집', '#f07b12', '#ffffff'], ['배경음악 노래방', '전투곡 전문', '#7a2bd6', '#ffffff'], ['작화 치과', '무너진 얼굴 교정', '#eaf6ff', '#1b6fb8'],
    ['복선 부동산', '이 집, 뭔가 있다', '#16335c', '#ffffff'], ['각성 PC방', '분노하면 1시간 더', '#0f1530', '#5ff0ff'], ['속도선 문구', '자 대고 긋습니다', '#ffffff', '#e8432b'], ['오프닝 꽃집', '바람에 날려 드려요', '#ffe3ea', '#c23a6b'],
    ['주인공 안경', '벗으면 강해집니다', '#f7f7f2', '#20252f'], ['기절 직전 약국', '한마디는 하고 쓰러짐', '#0f8f57', '#ffffff'],
  ];
  const BLADES = [['필살기', '#1c2340', '#ffd02e'], ['노래방', '#7a2bd6', '#ffffff'], ['분식', '#e8432b', '#ffffff'], ['헬스', '#111318', '#ff5a3c'], ['치과', '#eaf6ff', '#1b6fb8'], ['약', '#0f8f57', '#ffffff'], ['PC방', '#0f1530', '#5ff0ff'], ['사진', '#f4e8cf', '#6b3f1f'], ['카레', '#f07b12', '#ffffff'], ['서점', '#1f6b52', '#fff6dd'], ['시계', '#3a2a5e', '#ffe9a8'], ['꽃', '#ffe3ea', '#c23a6b']];
  const lum = (h) => { const [r, g, b] = tone(h); return (r * 0.3 + g * 0.59 + b * 0.11) / 255; };
  const shopArt = (i) => { const [name, sub, bg, fg] = SHOPS[i % SHOPS.length]; return Art.add('shop' + (i % SHOPS.length), 500, 76, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(-4, -4, w + 8, h + 8); g.fillStyle = fg; const k = i % 3, A = k === 1 ? w * 0.36 : w * 0.38;
    Art.fit(name, w * 0.60, 52, Art.big); g.fillText(name, A, h * 0.53); Art.fit(sub, w * 0.30, 24, Art.soft); g.globalAlpha = 0.92; g.fillText(sub, w * 0.83, h * 0.54); g.globalAlpha = 1;
    if (k === 0) { g.fillRect(0, h - 6, w, 6); } else if (k === 1) { g.lineWidth = 4; g.strokeStyle = fg; g.strokeRect(6, 6, w - 12, h - 12); } else { g.globalAlpha = 0.9; g.fillRect(w * 0.68, 14, 3, h - 28); }
  }); };
  const bladeArt = (i) => { const [name, bg, fg] = BLADES[i % BLADES.length]; return Art.add('blade' + (i % BLADES.length), 92, 268, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(-4, -4, w + 8, h + 8); g.lineWidth = 5; g.strokeStyle = fg; g.strokeRect(7, 7, w - 14, h - 14); g.fillStyle = fg; const L = [...name], s = min(74, (h - 40) / L.length); g.font = `${s}px ${Art.big}`; L.forEach((c, k) => g.fillText(c, w / 2, h / 2 + (k - (L.length - 1) / 2) * s * 1.06 + 3));
  }); };
  /** 큰 광고판 */
  const adArt = (p, i) => { const s = min(980 / p.w, 300 / p.h), w = round(p.w * s), h = round(p.h * s); return Art.add('ad' + i, w, h, (g, w, h) => {
    g.fillStyle = p.bg; g.fillRect(-4, -4, w + 8, h + 8); const rows = p.text.split('\n'), px = min((h * 0.78) / rows.length, 150);
    if (p.bg === '#ff5a3c') { g.save(); g.globalAlpha = 0.16; g.fillStyle = '#ffffff'; for (let k = -2; k < 14; k++) { g.beginPath(); g.moveTo(k * 90, h); g.lineTo(k * 90 + 44, h); g.lineTo(k * 90 + 44 + h * 0.6, 0); g.lineTo(k * 90 + h * 0.6, 0); g.fill(); } g.restore(); }
    g.fillStyle = p.fg; g.strokeStyle = p.fg; g.lineWidth = max(3, h * 0.022); g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h * 0.9);
    let size = 999; for (const r of rows) size = min(size, Art.fit(r, w * 0.84, px * 0.92, Art.big)); g.font = `${size}px ${Art.big}`; rows.forEach((r, k) => g.fillText(r, w / 2, h / 2 + (k - (rows.length - 1) / 2) * size * 1.12 + size * 0.05));
  }); };
  const roadArt = (key, text, w = 300, h = 300) => Art.add('road-' + key, w, h, (g) => { g.fillStyle = '#f2f3f2'; const L = text.split('\n'); let s = 999; for (const r of L) s = min(s, Art.fit(r, w * 0.92, (h / L.length) * 0.98, Art.big)); g.font = `${s}px ${Art.big}`; L.forEach((r, k) => g.fillText(r, w / 2, h / 2 + (k - (L.length - 1) / 2) * s)); });
  const arrowArt = () => Art.add('arrow', 180, 260, (g, w, h) => { g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(w / 2, 6); g.lineTo(w - 8, h * 0.42); g.lineTo(w * 0.66, h * 0.42); g.lineTo(w * 0.66, h - 8); g.lineTo(w * 0.34, h - 8); g.lineTo(w * 0.34, h * 0.42); g.lineTo(8, h * 0.42); g.fill(); });
  const vendArt = (k) => Art.add('vend' + k, 150, 270, (g, w, h) => {
    g.fillStyle = k ? '#e6302a' : '#f4f7fb'; g.fillRect(-4, -4, w + 8, h + 8); g.fillStyle = '#dfeefa'; g.fillRect(12, 16, w - 24, 150); const C = ['#ff5a3c', '#2f7fd6', '#1f9e6b', '#ffc21a', '#7a2bd6', '#20252f'];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) { g.fillStyle = C[(r * 5 + c * 2 + k) % 6]; g.fillRect(20 + c * 19, 28 + r * 47, 13, 28); g.fillStyle = '#9fb2c8'; g.fillRect(16 + c * 19, 58 + r * 47, 18, 3); }
    g.fillStyle = k ? '#ffffff' : '#e6302a'; g.font = `22px ${Art.big}`; g.fillText('기력 충전', w / 2, 188); g.fillStyle = '#1a2030'; g.fillRect(28, 214, w - 56, 34);
  });
  const posterArt = (k) => Art.add('poster' + k, 150, 210, (g, w, h) => {
    const [bg, fg, a, b] = [['#ffd02e', '#1a1f33', '급구', '발 빠른 분'], ['#1f3fa8', '#ffffff', '최종화', '진짜 최종화'], ['#e8432b', '#ffffff', '실종', '3화 조연'], ['#f3efe4', '#23304d', '모집', '엑스트라 40명']][k % 4];
    g.fillStyle = bg; g.fillRect(-4, -4, w + 8, h + 8); g.fillStyle = fg; g.font = `52px ${Art.big}`; g.fillText(a, w / 2, 54); g.fillRect(20, 92, w - 40, 62); g.fillStyle = bg; g.beginPath(); g.arc(w / 2, 114, 12, 0, 7); g.fill(); g.fillRect(w / 2 - 20, 130, 40, 24); g.fillStyle = fg; Art.fit(b, w * 0.86, 26, Art.soft); g.fillText(b, w / 2, 182);
  });

  // ── 자루 나누기 ──────────────────────────────────────────────
  let bags, boards, leaves, wires, blobs, far, softs;
  const bag = (d, small) => { const key = max(0, min(10, floor((d + 40) / 64))) * 2 + (small ? 1 : 0); let b = bags.get(key); if (!b) bags.set(key, (b = new Bag())); return b; };

  // ── 부품 ───────────────────────────────────────────────────
  const METAL = { kind: K.metal };
  function unit(w, b, u, v, seed) {                               // 벽에 매단 실외기
    w.b(b, u - 0.43, u + 0.43, v, v + 0.64, 0.10, 0.42, '#e3e6ea', { kind: K.metal, seed }); w.q(b, u - 0.37, u + 0.19, v + 0.04, v + 0.60, 0.428, '#d3d9e0', { kind: K.fan, seed });
    for (const s of [-0.34, 0.30]) w.b(b, u + s, u + s + 0.05, v - 0.22, v, 0, 0.38, '#66707f'); b.cyl(w.at(u + 0.40, v + 0.1, 0.05), w.at(u + 0.40, v - 1.5, 0.05), 0.025, 0.025, 5, '#d8dbe0', { cap: false });
  }
  function balcony(w, b, u0, u1, v, out, trim, seed) {
    const kind = floor(H(seed) * 3), col = kind === 0 ? trim : kind === 1 ? '#9fb7c9' : pick(['#e9edf0', '#c7ccd3', '#d9a98c', '#a9bfae'], seed + 3), o = kind === 1 ? { kind: K.dark, seed } : { seed };
    w.b(b, u0, u1, v - 0.18, v, 0, out, trim, { ao: 0.95 });
    w.b(b, u0 + 0.03, u1 - 0.03, v + 0.10, v + 0.98, out - 0.09, out - 0.03, col, o); w.b(b, u0 + 0.03, u0 + 0.09, v + 0.10, v + 0.98, 0, out - 0.09, col, o); w.b(b, u1 - 0.09, u1 - 0.03, v + 0.10, v + 0.98, 0, out - 0.09, col, o);
    w.b(b, u0, u1, v + 0.98, v + 1.05, out - 0.12, out, '#f3f5f7', METAL);
    const r = H(seed + 7); if (r < 0.45) for (let i = 0; i < 4; i++) { const x = u0 + 0.35 + i * 0.52; if (x + 0.4 < u1) w.b(b, x, x + 0.40, v + 1.25 - H(seed + i) * 0.1, v + 2.0, out - 0.42, out - 0.40, pick(['#ffffff', '#ff8f6b', '#7fb2e5', '#ffd66e', '#e9b8c6', '#8fc9a6'], seed + i * 3)); }   // 널어 둔 빨래
    if (r < 0.45) b.cyl(w.at(u0, v + 2.0, out - 0.41), w.at(u1, v + 2.0, out - 0.41), 0.018, 0.018, 4, '#dfe3e8', { cap: false }); else if (r < 0.75) for (let i = 0; i < 3; i++) { const p = w.at(u0 + 0.4 + i * 0.6, v + 1.08, out - 0.2); bush(p[0], p[1], p[2], 0.30, seed + i, 5); }
    if (r > 0.6) unit2(b, w.at((u0 + u1) / 2, v + 0.02, out * 0.45), w.N, seed);
  }
  function unit2(b, p, n, seed) { const x = abs(n[0]) > 0.5; b.box(p[0] - (x ? 0.16 : 0.42), p[0] + (x ? 0.16 : 0.42), p[1], p[1] + 0.62, p[2] - (x ? 0.42 : 0.16), p[2] + (x ? 0.42 : 0.16), '#dfe3e8', { kind: K.metal, seed }); }
  function awning(w, b, u0, u1, v, out, col) {
    const h = 0.62, L = hypot(out, h), n = [w.N[0] * (h / L), out / L, w.N[2] * (h / L)], o = { kind: K.stripe, uv: [u0, 0, u1, L], size: [u1 - u0, L] };
    b.quad(w.at(u0, v, out), w.at(u1, v, out), w.at(u1, v + h, 0.03), w.at(u0, v + h, 0.03), n, col, o); b.quad(w.at(u1, v, out), w.at(u0, v, out), w.at(u0, v + h, 0.03), w.at(u1, v + h, 0.03), n.map((q) => -q), blend(col, '#000000', 0.35), { ...o, ao: 0.7 });
    b.quad(w.at(u0, v - 0.24, out), w.at(u1, v - 0.24, out), w.at(u1, v, out), w.at(u0, v, out), w.N, col, o);
    for (const [u, s] of [[u0, -1], [u1, 1]]) b.quad(...(s < 0 ? [w.at(u, v, 0.03), w.at(u, v, out), w.at(u, v + 0.02, out), w.at(u, v + h, 0.03)] : [w.at(u, v, out), w.at(u, v, 0.03), w.at(u, v + h, 0.03), w.at(u, v + 0.02, out)]), w.T.map((q) => q * s), col);
  }
  let shopNo = 0, bladeNo = 0;
  function shopRow(w, b, sm, G, trim, seed, o = {}) {
    const n = max(1, round(w.W / (o.each || 6.6))), W = w.W / n; w.b(sm, 0, w.W, G - 0.16, G + 0.10, 0, 0.26, trim);
    for (let i = 0; i < n; i++) {
      const a = i * W + 0.24, e = (i + 1) * W - 0.24, r = H(seed + i * 7), S = shopArt(shopNo++), sh = min(1.02, (e - a) * 0.152), closed = r > 0.86; w.b(sm, i * W - 0.24, i * W + 0.24, 0, G - 0.16, 0, 0.14, trim, { ao: 1 });
      if (closed) w.q(b, a, e, 0, 3.12, 0, pick(['#8f9aa8', '#b9b4a6', '#7d94a8'], seed + i), { kind: K.shutter, seed: seed + i, uv: [0, 0, e - a, 3.12] }); else { const cells = max(1, round((e - a) / 2.9)), cw = (e - a) / cells; w.q(b, a, e, 0, 3.12, 0, blend(trim, '#8a8f99', 0.45), { kind: K.shop, seed: seed + i * 3, uv: [0, 0, e - a, 3.12], size: [cw, 3.12], win: [0.94, 0.72] }); }
      w.q(b, a, e, 3.12, G - 0.16, 0, blend(trim, '#5b6270', 0.55), { ao: 0.8 }); w.b(sm, a + 0.1, e - 0.1, 3.16, 3.24 + sh, 0.02, 0.24, '#2a3040', METAL); boards.on(w, a + 0.14, e - 0.14, 3.20, 3.20 + sh, 0.247, S, 1);
      if (!closed && r < 0.62) awning(w, sm, a + 0.15, e - 0.15, 2.50, 1.05, pick(['#e8432b', '#2f7fd6', '#1f8f63', '#f0a01e', '#8a3fd0'], seed + i * 5));
      if (o.props !== false && H(seed + i * 11) < 0.55) { const p = w.at(a + 0.5, 0, 0.42); planter(sm, p[0], p[2], 0.62, 0.42, seed + i); }
      if (o.props !== false && H(seed + i * 13) > 0.62) vending(w, sm, e - 0.75, floor(H(seed + i) * 2));
    }
    w.b(sm, w.W - 0.24, w.W, 0, G - 0.16, 0, 0.14, trim);
  }
  function vending(w, b, u, k) { w.b(b, u - 0.5, u + 0.5, 0.06, 1.9, 0.12, 0.84, k ? '#d92d27' : '#eef2f6', { kind: K.metal, ao: 1, low: 0.7 }); boards.on(w, u - 0.46, u + 0.46, 0.12, 1.84, 0.848, vendArt(k), 1.4); }
  function planter(b, x, z, w, l, seed, y = 0) { b.box(x - w / 2, x + w / 2, y, y + 0.46, z - l / 2, z + l / 2, pick(['#c9cdd2', '#a96f4f', '#6b7686', '#e8e4d8'], seed), { low: 0.7 }); for (let i = 0; i < 2; i++) bush(x + (H(seed + i) - 0.5) * w * 0.5, y + 0.62, z + (H(seed + i + 9) - 0.5) * l * 0.5, 0.42, seed + i, 6); }
  function blade(w, b, u, v, k, out = 1.0) {                       // 벽에서 튀어나온 세로 간판
    const S = bladeArt(k), hh = out * 2.9, d0 = 0.28, d1 = d0 + out; w.b(b, u - 0.13, u + 0.13, v, v + hh, d0, d1, '#3a4254', METAL); w.b(b, u - 0.04, u + 0.04, v + hh * 0.15, v + hh * 0.2, 0, d0, '#3a4254'); w.b(b, u - 0.04, u + 0.04, v + hh * 0.8, v + hh * 0.85, 0, d0, '#3a4254');
    const L = w.T.map((q) => -q), a = 0.04; boards.quad(w.at(u - 0.137, v + a, d0 + a), w.at(u - 0.137, v + a, d1 - a), w.at(u - 0.137, v + hh - a, d1 - a), w.at(u - 0.137, v + hh - a, d0 + a), L, S, 1.2); boards.quad(w.at(u + 0.137, v + a, d1 - a), w.at(u + 0.137, v + a, d0 + a), w.at(u + 0.137, v + hh - a, d0 + a), w.at(u + 0.137, v + hh - a, d1 - a), w.T, S, 1.2);
  }

  // ── 건물 ───────────────────────────────────────────────────
  const STYLE = {
    white: { kind: K.punch, col: '#e9ecf0', trim: '#ffffff', cell: [3.1, 3.3], win: [0.58, 0.54] }, brick: { kind: K.punch, col: '#c58468', trim: '#efe4d3', cell: [2.9, 3.3], win: [0.50, 0.58] },
    cream: { kind: K.home, col: '#ecdfc6', trim: '#fbf6ea', cell: [4.2, 3.2], win: [0.56, 0.66] }, sage: { kind: K.home, col: '#b4c6b3', trim: '#eef3ea', cell: [4.4, 3.2], win: [0.56, 0.66] },
    rose: { kind: K.punch, col: '#dcb4a6', trim: '#f8ebe4', cell: [3.3, 3.3], win: [0.55, 0.55] }, sky: { kind: K.punch, col: '#b3c9dc', trim: '#f2f7fb', cell: [2.9, 3.4], win: [0.60, 0.56] },
    ribbon: { kind: K.ribbon, col: '#d9dee5', trim: '#f5f7fa', cell: [2.1, 3.5], win: [1, 0.54] }, slate: { kind: K.ribbon, col: '#8e9aab', trim: '#dfe5ec', cell: [2.4, 3.5], win: [1, 0.56] },
    glass: { kind: K.glass, col: '#8fa6bf', trim: '#dfe8f2', cell: [1.75, 3.6], win: [1, 1] }, tan: { kind: K.punch, col: '#cbb395', trim: '#efe6d5', cell: [3.0, 3.3], win: [0.52, 0.55] },
  };
  /** 창이 있는 벽 하나. near: 실외기, 창턱, 난간을 실제로 붙인다 (v가 from 이상인 곳만) */
  function facade(w, b, sm, st, seed, o = {}) {
    const G = o.ground || 0, hh = w.H - G, nx = max(1, round(w.W / st.cell[0])), ny = max(1, round(hh / st.cell[1])), cw = w.W / nx, ch = hh / ny, home = st.kind === K.home;
    if (G) shopRow(w, b, sm, G, st.trim, seed, o);
    w.q(b, 0, w.W, G, w.H, 0, st.col, { kind: st.kind, seed, uv: [0, 0, w.W, hh], size: [cw, ch], win: st.win, ao: o.ao ?? [0.45, 0.45] });
    if (!o.near) return;
    const from = o.from || 0, hw = (st.win[0] * cw) / 2, hv = (st.win[1] * ch) / 2;
    if (st.kind === K.punch || home) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const u = (i + 0.5) * cw, v = G + (j + 0.5) * ch, r = H(seed * 1.7 + i * 3.1 + j * 7.9); if (v - hv < from) continue;
      if (home && o.balcony !== false && v - hv > from + 2.4 && (i + j * 2 + floor(seed)) % 3 !== 0) { balcony(w, sm, u - cw * 0.44, u + cw * 0.44, v - hv - 0.02, 0.95, st.trim, seed + i * 5 + j * 11); continue; }
      w.b(sm, u - hw - 0.08, u + hw + 0.08, v - hv - 0.11, v - hv, 0, 0.11, st.trim); if (r < 0.25 && v - hv > from + 2.6 && i > 0) unit(w, sm, i * cw, v - hv - 0.1, seed + i + j);
    }
    if (st.kind === K.ribbon) for (let j = 0; j < ny; j++) { const v = G + (j + 0.5) * ch - hv; if (v > from) w.b(sm, 0, w.W, v - 0.09, v, 0, 0.14, st.trim); if (v > from + 2.6) for (let i = 0; i < nx; i += 5) if (H(seed + i + j * 9) < 0.5) unit(w, sm, (i + 0.7) * cw, v - 0.95, seed + i + j); }
    if (st.kind === K.glass) for (let i = 0; i <= nx; i += 4) w.b(sm, i * cw - 0.05, i * cw + 0.05, G, w.H, 0, 0.16, '#dfe8f2', METAL);
    for (const u of [0.35, w.W - 0.35]) if (w.H > from + 1) sm.cyl(w.at(u, max(from, 0.1), 0.12), w.at(u, w.H - 0.2, 0.12), 0.07, 0.07, 7, blend(st.trim, '#9aa3b0', 0.35), { cap: false });   // 빗물관
  }
  function parapet(b, x0, x1, y, z0, z1, col, h = 0.95) {
    const t = 0.28; b.box(x0, x1, y, y + h, z1 - t, z1, col, { ao: 1, skip: 'b' }); b.box(x0, x1, y, y + h, z0, z0 + t, col, { skip: 'b' }); b.box(x0, x0 + t, y, y + h, z0 + t, z1 - t, col, { skip: 'bfk' }); b.box(x1 - t, x1, y, y + h, z0 + t, z1 - t, col, { skip: 'bfk' });
    const c = blend(col, '#ffffff', 0.55), e = 0.07; b.box(x0 - e, x1 + e, y + h, y + h + 0.1, z1 - t - e, z1 + e, c); b.box(x0 - e, x1 + e, y + h, y + h + 0.1, z0 - e, z0 + t + e, c); b.box(x0 - e, x0 + t + e, y + h, y + h + 0.1, z0 + t, z1 - t, c); b.box(x1 - t - e, x1 + e, y + h, y + h + 0.1, z0 + t, z1 - t, c);
  }
  function waterTank(b, x, y, z, seed, big = 1) {                    // 옥상 물탱크
    const c = H(seed) < 0.55 ? '#f0b21c' : '#3f8fd8', r = 1.05 * big; for (const [i, k] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) b.box(x + i * r * 0.62 - 0.06, x + i * r * 0.62 + 0.06, y, y + 0.7, z + k * r * 0.62 - 0.06, z + k * r * 0.62 + 0.06, '#8a93a1', METAL);
    b.cyl([x, y + 0.7, z], [x, y + 0.78, z], r * 1.05, r * 1.05, 14, '#7f8896', METAL); for (let i = 0; i < 3; i++) { b.cyl([x, y + 0.78 + i * 0.6 * big, z], [x, y + 1.30 + i * 0.6 * big, z], r, r, 16, c, { kind: K.metal, cap: false }); b.cyl([x, y + 1.30 + i * 0.6 * big, z], [x, y + 1.38 + i * 0.6 * big, z], r * 1.05, r * 1.05, 16, blend(c, '#ffffff', 0.15), { kind: K.metal }); } b.cyl([x, y + 0.78 + 1.8 * big, z], [x, y + 1.15 + 1.8 * big, z], r, r * 0.35, 16, c, METAL);
  }
  function antenna(b, x, y, z, h, seed) { b.cyl([x, y, z], [x, y + h, z], 0.05, 0.03, 5, '#8f98a6', { cap: false }); for (let i = 0; i < 5; i++) { const l = 0.75 - i * 0.1, yy = y + h - 0.25 - i * 0.28; b.box(x - l, x + l, yy, yy + 0.035, z - 0.02, z + 0.02, '#a7afbb'); } if (H(seed) > 0.6) b.box(x - 0.09, x + 0.09, y + h, y + h + 0.16, z - 0.09, z + 0.09, '#ff3a24', { kind: K.light }); }
  function dish(b, x, y, z, r, yaw) { const g = new THREE.SphereGeometry(r, 14, 6, 0, U.TAU, 0, 0.95), m = Sculpt.place(Sculpt.geo(g), { p: [x + sin(yaw) * r * 0.5, y + 1.0, z + cos(yaw) * r * 0.5], r: [-PI / 2 + 0.5, yaw, 0, 'YXZ'] }), f = { p: m.p, n: m.n.map((v) => -v), i: m.i.slice().reverse() }; b.raw(m, '#e4e8ec', METAL); b.raw(f, '#f4f6f8', METAL); b.cyl([x, y, z], [x, y + 1.0, z], 0.05, 0.05, 6, '#8f98a6'); }
  function roofStuff(b, B, seed, trim) {
    const { x0, x1, y1: y, z0, z1 } = B, X = x1 - x0, Z = z1 - z0; parapet(b, x0, x1, y, z0, z1, trim);
    const at = (a, c) => [x0 + 2 + (X - 4) * a, z0 + 2 + (Z - 4) * c];
    if (X > 9 && Z > 9) { const [sx, sz] = at(0.35 + H(seed) * 0.3, 0.2 + H(seed + 1) * 0.6); b.box(sx - 2, sx + 2, y, y + 2.9, sz - 1.7, sz + 1.7, blend(trim, '#cfd4db', 0.4), { kind: K.wall, seed, low: 0.7, win: [0.5, 0] }); b.box(sx - 2.25, sx + 2.25, y + 2.9, y + 3.1, sz - 1.95, sz + 1.95, trim); b.box(sx - 0.5, sx + 0.5, y, y + 2.1, sz + 1.7, sz + 1.74, '#5f7f8f', METAL); if (H(seed + 2) < 0.7) waterTank(b, sx + (H(seed) - 0.5), y + 3.1, sz, seed); }
    for (let i = 0; i < 4; i++) { const [ax, az] = at(H(seed + 10 + i), H(seed + 20 + i)), k = H(seed + 30 + i); if (k < 0.4) { for (let j = 0; j < 3; j++) { b.box(ax - 0.45, ax + 0.45, y, y + 0.85, az + j * 1.1 - 0.42, az + j * 1.1 + 0.42, '#d7dce2', { kind: K.metal, low: 0.6 }); b.cyl([ax, y + 0.85, az + j * 1.1], [ax, y + 0.89, az + j * 1.1], 0.36, 0.36, 12, '#c3cad3', { capKind: K.fan }); } } else if (k < 0.7) antenna(b, ax, y, az, 4 + H(seed + i) * 4, seed + i); else if (k < 0.85) dish(b, ax, y, az, 0.8 + H(seed + i) * 0.5, 2.6 + H(seed + i) * 1.2); else waterTank(b, ax, y, az, seed + i, 0.9); }
  }
  const ROOFS = ['#8fb8a4', '#b9c3cb', '#9db7ad', '#c4bfb2', '#a3b4c4', '#7fae98'];
  function roofTop(b, B, col) { b.quad([B.x0, B.y1, B.z1], [B.x1, B.y1, B.z1], [B.x1, B.y1, B.z0], [B.x0, B.y1, B.z0], [0, 1, 0], col, { kind: K.roof, uv: [0, 0, B.x1 - B.x0, B.z1 - B.z0], size: [B.x1 - B.x0, B.z1 - B.z0], ao: 1 }); }
  /** 길가 건물: 길 쪽 벽은 자세히, 나머지는 간단히 */
  function building(B, style, seed, o = {}) {
    const st = typeof style === 'string' ? STYLE[style] : style, d = -(B.z0 + B.z1) / 2, b = bag(d), sm = bag(d, true), main = o.main || (B.x0 >= 0 ? 'l' : 'r');
    for (const s of ['f', 'k', 'l', 'r']) { const w = sideOf(B, s), hot = s === main || (o.also || '').includes(s); if ((o.hide || '').includes(s)) continue; facade(w, b, sm, st, seed + s.charCodeAt(0), { near: hot, from: o.from, ground: hot ? o.ground : 0, balcony: o.balcony, props: o.props, each: o.each }); }
    roofTop(b, B, o.roof || pick(ROOFS, seed)); if (o.top !== false) roofStuff(sm, B, seed, st.trim);
  }

  // ── 나무 ───────────────────────────────────────────────────
  function leaf(x, y, z, cx, cy, cz, s, seed, col) {
    let nx = x - cx, ny = (y - cy) * 1.15 + 0.12, nz = z - cz; const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const a = H(seed) * U.TAU, b = (H(seed + 0.5) - 0.5) * 1.5, X = [cos(a), sin(b) * 0.5, sin(a)], r = H(seed + 0.7) * U.TAU, n = new THREE.Vector3(nx + X[0] * 0.55, ny + X[1] * 0.55 + 0.1, nz + X[2] * 0.55).normalize(), t = new THREE.Vector3(0, 1, 0.01).cross(n).normalize(), q = n.clone().cross(t), i = leaves.P.length / 3;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = (u * cos(r) - v * sin(r)) * s, w = (u * sin(r) + v * cos(r)) * s; leaves.P.push(x + t.x * p + q.x * w, y + t.y * p + q.y * w, z + t.z * p + q.z * w); leaves.N.push(nx, ny, nz); leaves.C.push(...col); leaves.T.push((u + 1) / 2, (v + 1) / 2); }
    leaves.I.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  const GREEN = [[0.075, 0.235, 0.085], [0.115, 0.300, 0.070], [0.055, 0.205, 0.110], [0.165, 0.330, 0.060]];
  function bush(x, y, z, r, seed, n = 14) { const g = GREEN[floor(H(seed + 2) * 3)]; for (let i = 0; i < n; i++) { const a = H(seed + i * 1.3) * U.TAU, b = H(seed + i * 2.1) * 1.2, q = r * 0.62; leaf(x + cos(a) * cos(b) * q, y + sin(b) * q * 0.9, z + sin(a) * cos(b) * q, x, y - r * 0.3, z, r * (0.55 + H(seed + i) * 0.25), seed * 3 + i, g); } }
  function tree(b, x, z, s, seed, y0 = 0) {
    const th = 2.5 * (0.9 + H(seed) * 0.3), lean = (H(seed + 1) - 0.5) * 0.3, tx = x + lean, bark = '#6d5647', g = GREEN[floor(H(seed + 3) * 4)], C = [[0, th + 1.35, 0, 1.45], [0.85, th + 0.75, 0.35, 1.05], [-0.95, th + 0.95, -0.2, 1.10], [0.15, th + 0.70, -0.95, 1.0], [-0.25, th + 0.75, 0.95, 1.0], [0.25, th + 2.25, 0.1, 0.95]];
    b.cyl([x, y0, z], [tx, y0 + th * 0.6, z], 0.17 * s, 0.12 * s, 8, bark, { low: 0.6, cap: false }); b.cyl([tx, y0 + th * 0.6, z], [tx, y0 + th + 1.1 * s, z], 0.12 * s, 0.05, 7, bark, { cap: false });
    for (let i = 1; i < 5; i++) b.cyl([tx, y0 + th * (0.62 + i * 0.05), z], [tx + C[i][0] * s * 0.8, y0 + C[i][1] * (0.9 + s * 0.1), z + C[i][2] * s * 0.8], 0.07 * s, 0.03, 5, bark, { cap: false });
    b.box(x - 0.62, x + 0.62, y0, y0 + 0.05, z - 0.62, z + 0.62, '#55483c', { skip: 'b' });
    C.forEach(([a, h, c, r], k) => {
      const X = tx + a * s, Y = y0 + th + (h - th) * s, Z = z + c * s, R = r * s; blobs.push([X, Y - R * 0.10, Z, R * 0.80]);
      for (let i = 0; i < 26; i++) { const q = (i + 0.5) / 26, p = Math.acos(1 - 2 * q) - 0.12, t = i * 2.39996 + seed + k; leaf(X + sin(p) * cos(t) * R * 0.86, Y + cos(p) * R * 0.80, Z + sin(p) * sin(t) * R * 0.86, tx, y0 + th + 0.55 * s, z, R * (0.40 + H(seed + k * 40 + i) * 0.20), seed * 7 + k * 31 + i, g.map((v) => v * (0.86 + H(seed + i + k) * 0.3))); }
    });
  }
  function leafArt() {
    const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true });
    for (let i = 0; i < 46; i++) { const a = i * 2.39996, r = Math.sqrt((46 - i) / 46) * 88, x = n / 2 + cos(a) * r, y = n / 2 + sin(a) * r, L = 24 + H(i) * 12, k = 120 + H(i + 9) * 135; g.save(); g.translate(x, y); g.rotate(a + (H(i + 5) - 0.5) * 1.6); g.fillStyle = `rgb(${k},${k},${k})`; g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(-L * 0.2, -L * 0.62, L, 0); g.quadraticCurveTo(-L * 0.2, L * 0.62, -L, 0); g.fill(); g.strokeStyle = `rgba(60,60,60,.35)`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L * 0.8, 0); g.stroke(); g.restore(); }
    const d = g.getImageData(0, 0, n, n), t = new THREE.DataTexture(new Uint8Array(n * n * 4), n, n); for (let i = 0; i < n * n * 4; i += 4) { const a = d.data[i + 3]; t.image.data[i] = t.image.data[i + 1] = t.image.data[i + 2] = a > 8 ? d.data[i] : 170; t.image.data[i + 3] = a; }
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
  }

  // ── 자동차: 찰흙처럼 빚는다 ─────────────────────────────────────
  let carParts;
  function carModel() {
    if (carParts) return carParts; const S = Sculpt, L = 2.1, sm = U.smooth, lerp = U.lerp;
    const smax = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return max(a, b) + h * h * k * 0.25; }, smin = (a, b, k) => -smax(-a, -b, k);
    const body = (x, y, z) => { const top = lerp(lerp(0.70, 0.93, sm(-2.15, -0.7, z)), 0.98, sm(-0.6, 1.2, z)) - 0.10 * sm(1.7, 2.15, z), w = 0.88 - 0.10 * sm(1.2, 2.2, abs(z)) - 0.05 * abs(y - 0.62), end = L - 0.10 * (x * x) - 0.10 * abs(y - 0.55); return smax(smax(abs(x) - w, max(y - top, 0.24 - y), 0.14), abs(z) - end, 0.20); };
    const cabin = (x, y, z) => { const h = (y - 0.90) / 0.54, f = lerp(-1.02, -0.18, h), r = lerp(1.98, 1.42, h), w = lerp(0.80, 0.61, h) + 0.02; return smax(smax(abs(x) - w, y - 1.44 + 0.05 * x * x + 0.03 * (z - 0.6) ** 2, 0.12), max(smax(f - z, z - r, 0.10) * 0.8, 0.86 - y), 0.10); };
    const wells = S.join(0, ...[-1.32, 1.30].flatMap((z) => [-1, 1].map((s) => (x, y, zz) => max(hypot(y - 0.34, zz - z) - 0.385, abs(x - s * 0.80) - 0.24))));
    const hole = (x, y, z) => { const h = (y - 0.90) / 0.54, a = max(max(1.00 - y, y - 1.335), max(lerp(-0.80, -0.06, h) - z, z - 0.50)), b = max(max(1.00 - y, y - 1.335), max(0.60 - z, z - lerp(1.72, 1.22, h))), side = max(min(a, b), 0.45 - abs(x)), g = max(max(0.985 - y, y - 1.36), max(abs(x) - lerp(0.68, 0.54, h), abs(z - 0.5) < 0.95 ? 1 : -1)); return min(side, g); };
    const shell = (x, y, z) => max(smin(body(x, y, z), cabin(x, y, z), 0.05), -wells(x, y, z)), paint = (x, y, z) => max(shell(x, y, z), -max(hole(x, y, z), -(cabin(x, y, z) + 0.045))), glass = (x, y, z) => max(cabin(x, y, z) + 0.028, 0.95 - y), box = [-1.05, 0.1, -2.3, 1.05, 1.6, 2.3];
    const wheel = (x, z) => [[S.place(S.geo(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 20)), { p: [x, 0.33, z], r: [0, 0, PI / 2] }), '#1b1e26', K.plain], [S.place(S.geo(new THREE.CylinderGeometry(0.20, 0.20, 0.235, 14)), { p: [x, 0.33, z], r: [0, 0, PI / 2] }), '#c4cad2', K.metal]];
    const lump = (f, c, k) => [S.auto(f, 0.03, box), c, k];
    carParts = [
      [S.auto(paint, 0.052, box), null, K.metal], [S.auto(glass, 0.07, box), '#1b2433', K.dark], ...[-1.32, 1.30].flatMap((z) => [-0.77, 0.77].flatMap((x) => wheel(x, z))),
      lump(S.mirror(S.egg(0.60, 0.66, -1.93, 0.21, 0.085, 0.16)), '#fff4d6', K.light), lump(S.mirror(S.slab(0.66, 0.78, 2.0, 0.15, 0.10, 0.07, 0.03)), '#ff2a1c', K.light), lump(S.join(0.02, S.slab(0, 0.40, -2.02, 0.62, 0.09, 0.07, 0.03), S.slab(0, 0.33, 0, 0.80, 0.07, 1.8, 0.03)), '#23272f', K.plain),
      lump(S.mirror(S.egg(0.96, 1.0, -0.72, 0.10, 0.07, 0.07)), null, K.metal), [S.geo(new THREE.BoxGeometry(0.46, 0.13, 0.02).translate(0, 0.56, -2.08)), '#ffffff', K.plain], [S.geo(new THREE.BoxGeometry(0.46, 0.13, 0.02).translate(0, 0.60, 2.075)), '#ffffff', K.plain],
    ];
    return carParts;
  }
  function car(p) {
    const b = bag(p.d, true), z = -p.d, col = { white: '#eef1f4', blue: '#2f6fd6', yellow: '#f6a81c' }[p.color], yaw = (p.side ? PI / 2 : 0) + (H(p.d) - 0.5) * 0.08 + (H(p.d + 3) > 0.5 ? PI : 0);
    for (const [m, c, k] of carModel()) b.raw(Sculpt.place(m, { p: [p.x, 0, z], r: [0, yaw, 0] }), c || col, { kind: k, ao: 1 });
    if (p.color === 'yellow') { b.raw(Sculpt.place(Sculpt.geo(new THREE.BoxGeometry(0.52, 0.17, 0.2).translate(0, 1.52, 0.5)), { p: [p.x, 0, z], r: [0, yaw, 0] }), '#ffe9a6', { kind: K.light }); }
    softs.push([p.x, 0.012, z, p.side ? 2.9 : 1.55, p.side ? 1.55 : 2.9, 0.80]);
  }

  // ── 전깃줄 ──────────────────────────────────────────────────
  function wire(a, b, r = 0.016, sag = 0.6, seg = 9) {
    let last = null; for (let i = 0; i <= seg; i++) { const u = i / seg, p = [U.lerp(a[0], b[0], u), U.lerp(a[1], b[1], u) - sag * 4 * u * (1 - u), U.lerp(a[2], b[2], u)], t = [b[0] - a[0], b[1] - a[1] - sag * 4 * (1 - 2 * u), b[2] - a[2]], n = wires.P.length / 3; for (const s of [-1, 1]) { wires.P.push(...p); wires.T.push(...t); wires.S.push(s, r); } if (last !== null) wires.I.push(last, last + 1, n, last + 1, n + 1, n); last = n; }
  }
  const poles = [];
  function pole(x, d, side) {
    const b = bag(d, true), z = -d, c = '#b7b4ac', h = 10.6; b.cyl([x, 0, z], [x, h, z], 0.18, 0.12, 10, c, { low: 0.6 });
    for (const y of [9.95, 9.1]) { b.box(x - 1.05, x + 1.05, y, y + 0.11, z - 0.06, z + 0.06, '#8b8f97'); for (const s of [-0.95, -0.45, 0.45, 0.95]) b.cyl([x + s, y + 0.11, z], [x + s, y + 0.30, z], 0.045, 0.03, 6, '#f1efe8'); }
    for (const s of [-1, 1]) { b.cyl([x + s * 0.42, 7.35, z], [x + s * 0.42, 8.35, z], 0.26, 0.26, 12, '#9ea6b0', METAL); b.cyl([x + s * 0.42, 8.35, z], [x + s * 0.42, 8.55, z], 0.09, 0.05, 6, '#e9e6dc'); } b.box(x - 0.7, x + 0.7, 7.25, 7.35, z - 0.12, z + 0.12, '#7d8590');
    b.box(x - 0.2, x + 0.2, 1.6, 2.35, z + 0.14, z + 0.34, '#c9ccd0', METAL); for (let i = 0; i < 9; i++) b.cyl([x + (i % 2 ? 0.14 : -0.14), 2.8 + i * 0.45, z], [x + (i % 2 ? 0.34 : -0.34), 2.8 + i * 0.45, z], 0.015, 0.015, 4, '#6d747e', { cap: false });
    b.box(x - 0.19, x + 0.19, 0, 1.3, z - 0.19, z + 0.19, '#f1b51c', { kind: K.hazard, low: 0.7 }); poles.push({ x, d, side });
  }
  function strings() {
    const by = [-1, 1].map((s) => poles.filter((p) => p.side === s).sort((a, b) => a.d - b.d));
    for (const L of by) for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1]; if (b.d - a.d > 40) continue; for (const y of [10.25, 9.4]) for (const s of [-0.95, -0.45, 0.45, 0.95]) wire([a.x + s, y, -a.d], [b.x + s, y, -b.d], 0.014, 0.5 + H(a.d + s) * 0.3); for (let k = 0; k < 4; k++) wire([a.x + 0.12, 7.0 - k * 0.24, -a.d], [b.x + 0.12, 7.0 - k * 0.24, -b.d], 0.022 + H(k + a.d) * 0.02, 0.7 + H(k + b.d) * 0.7); }
    for (const [i, a] of by[0].entries()) { const b = by[1][i]; if (b && abs(a.d - b.d) < 14) for (let k = 0; k < 3; k++) wire([a.x, 8.9 - k * 0.5, -a.d], [b.x, 9.0 - k * 0.6, -b.d], 0.018, 1.0 + k * 0.35, 12); }
    for (const p of poles) for (let k = 0; k < 3; k++) wire([p.x, 7.1, -p.d], [p.side * 13, 8 + H(p.d + k) * 5, -p.d - 5 + k * 5 + H(p.d) * 3], 0.013, 0.25, 6);
  }
  function lampPost(x, d, side) {
    const b = bag(d, true), z = -d, c = '#5c6678', s = -side, P = [[0, 5.6], [0.1, 6.25], [0.45, 6.62], [1.0, 6.72], [1.7, 6.70]]; b.cyl([x, 0, z], [x, 0.9, z], 0.13, 0.11, 10, c, { ...METAL, low: 0.6 }); b.cyl([x, 0.9, z], [x, 5.6, z], 0.075, 0.06, 8, c, { ...METAL, cap: false }); for (let i = 1; i < P.length; i++) b.cyl([x + s * P[i - 1][0], P[i - 1][1], z], [x + s * P[i][0], P[i][1], z], 0.055, 0.05, 7, c, { ...METAL, cap: false });
    b.box(min(x + s * 1.35, x + s * 2.15), max(x + s * 1.35, x + s * 2.15), 6.66, 6.78, z - 0.16, z + 0.16, c, METAL); b.box(min(x + s * 1.42, x + s * 2.08), max(x + s * 1.42, x + s * 2.08), 6.62, 6.66, z - 0.12, z + 0.12, '#fff0c8', { kind: K.light });
    b.box(x - 0.02, x + 0.02, 3.4, 5.0, z + 0.12, z + 0.82, pick(['#ff5a3c', '#2f7fd6'], d), {}); b.cyl([x, 5.0, z], [x, 5.0, z + 0.86], 0.02, 0.02, 5, c); b.cyl([x, 3.4, z], [x, 3.4, z + 0.86], 0.02, 0.02, 5, c);      // 현수기
  }
  function signal(x, d, side) {
    const b = bag(d, true), z = -d, c = '#58616f', e = x - side * 5.2; b.cyl([x, 0, z], [x, 6.3, z], 0.12, 0.10, 10, c, { ...METAL, low: 0.6 }); b.cyl([x, 5.9, z], [e, 6.1, z], 0.075, 0.05, 8, c, METAL); b.box(min(e, e + side * 1.35), max(e, e + side * 1.35), 5.55, 5.98, z - 0.02, z + 0.24, '#1d222c', METAL);
    ['#ff3520', '#ffb21a', '#2ee08a'].forEach((h, i) => { const u = min(e, e + side * 1.35) + 0.26 + i * 0.415; b.cyl([u, 5.765, z + 0.24], [u, 5.765, z + 0.26], 0.155, 0.155, 14, i === 2 ? h : blend(h, '#1a1e26', 0.72), { capKind: i === 2 ? K.light : K.plain }); });
    b.box(x - 0.17, x + 0.17, 2.5, 3.2, z + 0.12, z + 0.32, '#1d222c'); b.box(x - 0.11, x + 0.11, 2.56, 2.80, z + 0.32, z + 0.33, '#2ee08a', { kind: K.light });
  }
  function bench(b, x, y, z, yaw) { const c = '#a9774d', P = (m) => Sculpt.place(m, { p: [x, y, z], r: [0, yaw, 0] }), B = (w, h, l, a, q, e) => Sculpt.geo(new THREE.BoxGeometry(w, h, l).translate(a, q, e)); for (let i = 0; i < 4; i++) b.raw(P(B(1.8, 0.05, 0.10, 0, 0.45, -0.2 + i * 0.13)), c); for (let i = 0; i < 2; i++) b.raw(P(B(1.8, 0.10, 0.04, 0, 0.66 + i * 0.16, 0.27)), c); for (const s of [-0.7, 0.7]) b.raw(P(B(0.06, 0.45, 0.5, s, 0.22, 0)), '#3d4553', METAL); }

  // ── 촬영 장비 ────────────────────────────────────────────────
  function stand(b, x, d, h, yaw, big = 1) {                         // 조명 스탠드
    const z = -d; for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; b.cyl([x + sin(a) * 0.75, 0.02, z + cos(a) * 0.75], [x, 1.05, z], 0.02, 0.022, 5, '#39414e', METAL); } b.cyl([x, 0.5, z], [x, h, z], 0.032, 0.022, 7, '#8d97a5', METAL);
    const P = (m) => Sculpt.place(m, { p: [x, h + 0.1, z], r: [0.28, yaw, 0, 'YXZ'] }), B = (w, q, l, e) => Sculpt.geo(new THREE.BoxGeometry(w * big, q * big, l).translate(0, 0, e)); b.raw(P(B(1.0, 0.74, 0.26, 0)), '#20252f', METAL); b.raw(P(B(0.9, 0.64, 0.02, -0.14)), '#fff2cf', { kind: K.light }); for (const s of [-1, 1]) b.raw(P(Sculpt.geo(new THREE.BoxGeometry(0.02, 0.72 * big, 0.36).rotateY(s * 0.55).translate(s * 0.58 * big, 0, -0.26))), '#20252f');
  }
  function gear() {
    const b = bag(0, true), box = (x, d, y, w, h, l, c, o = {}) => b.box(x - w / 2, x + w / 2, y, y + h, -d - l / 2, -d + l / 2, c, { low: 0.7, ...o });
    stand(b, -6.4, 7.5, 3.1, 2.5); stand(b, 8.1, 9.2, 3.3, -2.5); stand(b, -9.4, -7, 3.4, 2.2, 1.3); stand(b, 10.2, -9, 3.0, -2.2);
    // 이동차 레일과 달리
    for (const s of [-0.36, 0.36]) b.cyl([-8.2 + s, 0.11, 13], [-8.2 + s, 0.11, 2.2], 0.03, 0.03, 6, '#c9d0d8', METAL); for (let i = 0; i < 12; i++) b.box(-8.75, -7.65, 0.02, 0.08, 2.4 + i * 0.95, 2.52 + i * 0.95, '#8a6746'); b.box(-8.75, -7.65, 0.16, 0.24, 5.2, 6.8, '#2a303c', METAL); b.cyl([-8.2, 0.24, 6.0], [-8.2, 1.25, 6.0], 0.09, 0.07, 10, '#59626f', METAL); b.box(-8.42, -7.98, 1.25, 1.62, 5.6, 6.4, '#1c212b', METAL); b.cyl([-8.2, 1.44, 5.6], [-8.2, 1.44, 5.26], 0.11, 0.13, 14, '#12151c', { kind: K.metal, capKind: K.dark });
    // 모니터 책상
    box(9.0, -3.5, 0.72, 2.0, 0.05, 0.8, '#8a6746'); for (const [a, c] of [[-0.9, -0.3], [0.9, -0.3], [-0.9, 0.3], [0.9, 0.3]]) box(9 + a, -3.5 + c, 0, 0.05, 0.72, 0.05, '#4a5260'); for (const s of [-0.5, 0.5]) { box(9 + s, -3.3, 0.86, 0.86, 0.52, 0.06, '#171b24', METAL); b.box(9 + s - 0.39, 9 + s + 0.39, 0.90, 1.34, 3.335, 3.34, '#8fd0ff', { kind: K.light }); box(9 + s, -3.3, 0.77, 0.24, 0.1, 0.18, '#171b24'); }
    for (const [x, d, y, w, h, l, c] of [[10.8, 0.6, 0, 1.3, 0.75, 0.9, '#2c3340'], [10.7, 0.7, 0.75, 1.0, 0.55, 0.75, '#c8432c'], [-10.6, -3.5, 0, 1.4, 0.8, 0.9, '#2c3340'], [-10.5, -3.4, 0.8, 1.1, 0.5, 0.8, '#2f5fae'], [-11.0, -1.9, 0, 0.9, 0.6, 0.9, '#39424f'], [11.2, -6.4, 0, 1.2, 1.1, 1.0, '#2c3340']]) box(x, d, y, w, h, l, c, { kind: K.case });
    for (let i = 0; i < 4; i++) { const r = 0.34 - i * 0.02; b.raw(Sculpt.place(Sculpt.geo(new THREE.TorusGeometry(r, 0.035, 6, 18)), { p: [-9.6, 0.05 + i * 0.05, 1.6], r: [PI / 2, 0, i] }), '#ff7a1c'); } b.raw(Sculpt.cord([[-9.3, 0.04, 1.6], [-7.0, 0.04, 0.2], [-6.6, 0.04, -4.0], [-6.4, 0.04, -7.2]], 0.022, 24, 5), '#1b1f29'); b.raw(Sculpt.cord([[10.2, 0.04, 9], [7.4, 0.04, 5], [8.6, 0.04, -2], [8.1, 0.04, -9]], 0.022, 24, 5), '#1b1f29');
    // 반사판과 콘
    b.raw(Sculpt.place(Sculpt.geo(new THREE.BoxGeometry(1.5, 1.5, 0.04)), { p: [-10.6, 1.3, -11.5], r: [0.25, 0.9, 0] }), '#f3f6f9', METAL); for (const [x, d] of [[-4.8, 12], [4.9, 12.2], [-4.6, -12], [5, -12]]) { b.box(x - 0.2, x + 0.2, 0, 0.04, -d - 0.2, -d + 0.2, '#ff5a1c'); b.cyl([x, 0.04, -d], [x, 0.62, -d], 0.15, 0.03, 12, '#ff5a1c'); b.cyl([x, 0.28, -d], [x, 0.42, -d], 0.108, 0.078, 12, '#ffffff', { cap: false }); }
  }

  // ── 구조물 ──────────────────────────────────────────────────
  /** 격자 기둥: 네 모서리와 엇갈린 살 */
  function truss(b, a, c, w, step, col, r = 0.07) {
    const A = new THREE.Vector3(...a), D = new THREE.Vector3(...c).sub(A), L = D.length(); D.divideScalar(L); const S = new THREE.Vector3(abs(D.y) > 0.9 ? 1 : 0, abs(D.y) > 0.9 ? 0 : 1, 0).cross(D).normalize(), N = D.clone().cross(S), n = max(1, round(L / step)), at = (k, t) => { const q = [[1, 1], [-1, 1], [-1, -1], [1, -1]][k & 3]; return [A.x + D.x * t + (S.x * q[0] + N.x * q[1]) * w / 2, A.y + D.y * t + (S.y * q[0] + N.y * q[1]) * w / 2, A.z + D.z * t + (S.z * q[0] + N.z * q[1]) * w / 2]; };
    for (let k = 0; k < 4; k++) { b.cyl(at(k, 0), at(k, L), r, r, 5, col, { ...METAL, cap: false }); for (let i = 0; i < n; i++) b.cyl(at(k + (i & 1), (i * L) / n), at(k + 1 - (i & 1), ((i + 1) * L) / n), r * 0.55, r * 0.55, 4, col, { cap: false }); }
  }
  function crane() {
    const b = bag(201), c = '#f2a81d'; truss(b, [24, 0, -201], [24, 56, -201], 1.9, 2.0, c, 0.10); truss(b, [40, 53, -201], [-24, 53, -201], 1.5, 1.9, c, 0.08); b.cyl([24, 56, -201], [24, 63, -201], 0.5, 0.12, 6, c, METAL); b.box(34, 40, 49.5, 52.2, -202.2, -199.8, '#8b919b'); b.box(21.6, 23.4, 50.4, 52.6, -200.0, -198.2, '#eef1f4', { kind: K.metal }); wire([24, 62.6, -201], [-18, 53.8, -201], 0.05, 0.2); wire([24, 62.6, -201], [38, 53.8, -201], 0.05, 0.1); b.box(-1.2, 1.2, 51.3, 52.2, -201.8, -200.2, '#59626f', METAL);
    for (const x of [-2.2, 2.2]) for (const z of [-199.0, -203.0]) wire([x, 9.5, z], [0, 24, -201], 0.028, 0, 1); b.box(-0.35, 0.35, 23.6, 24.8, -201.3, -200.7, '#ffcf2e', METAL); for (const x of [-0.3, 0.3]) wire([x, 24.8, -201], [x, 51.3, -201], 0.03, 0, 1);
  }
  function gantry(d, x, y) { const b = bag(d); truss(b, [-12, 33.4, -d], [14, 33.4, -d], 1.2, 1.5, '#e85b3a', 0.07); b.box(9.4, 10.6, 27, 32.8, -d - 0.5, -d + 0.5, '#59626f', METAL); b.box(-12.4, -11, 32, 32.8, -d - 0.6, -d + 0.6, '#59626f', METAL); for (const s of [-1.9, 1.9]) for (const e of [-2.8, 2.8]) wire([x + s, y, -d + e], [x, y + 7, -d], 0.026, 0, 1); for (const s of [-0.25, 0.25]) wire([x + s, y + 7, -d], [x + s, 32.8, -d], 0.028, 0, 1); b.box(x - 0.3, x + 0.3, y + 6.6, y + 7.4, -d - 0.25, -d + 0.25, '#ffcf2e', METAL); }
  function tower(x, d, h) {                                         // 멀리 보이는 방송탑
    const b = far, z = -d, L = [[0, 30], [0.28, 17], [0.55, 9], [0.8, 4.4], [1, 1.2]]; for (let i = 0; i + 1 < L.length; i++) { const [a, w] = L[i], [c, v] = L[i + 1], hue = i % 2 ? '#f4f1ec' : '#e0492d'; for (const [p, q] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) b.cyl([x + (p * w) / 2, a * h, z + (q * w) / 2], [x + (p * v) / 2, c * h, z + (q * v) / 2], 1.3 - i * 0.24, 1.1 - i * 0.24, 5, hue, { cap: false }); const n = 5; for (let j = 0; j < n; j++) for (let k = 0; k < 4; k++) { const Q = [[1, 1], [-1, 1], [-1, -1], [1, -1]], t0 = j / n, t1 = (j + 1) / n, w0 = U.lerp(w, v, t0) / 2, w1 = U.lerp(w, v, t1) / 2, y0 = U.lerp(a, c, t0) * h, y1 = U.lerp(a, c, t1) * h, A = Q[k], B = Q[(k + 1) & 3]; b.cyl([x + A[0] * w0, y0, z + A[1] * w0], [x + B[0] * w1, y1, z + B[1] * w1], 0.42, 0.42, 4, hue, { cap: false }); b.cyl([x + B[0] * w0, y0, z + B[1] * w0], [x + A[0] * w1, y1, z + A[1] * w1], 0.42, 0.42, 4, hue, { cap: false }); } }
    b.box(x - 9, x + 9, h * 0.55, h * 0.55 + 7, z - 9, z + 9, '#f4f1ec', { kind: K.ribbon, uv: [0, 0, 18, 7], win: [1, 0.6] }); b.box(x - 6, x + 6, h * 0.8, h * 0.8 + 4, z - 6, z + 6, '#e0492d'); b.cyl([x, h, z], [x, h * 1.22, z], 0.8, 0.2, 6, '#f4f1ec'); b.box(x - 0.8, x + 0.8, h * 1.22, h * 1.22 + 1.6, z - 0.8, z + 0.8, '#ff3a24', { kind: K.light });
  }

  // ── 구간별 꾸미기 ────────────────────────────────────────────
  function ducts(d, y) {                                             // 밑으로 미끄러지거나 뛰어넘는 배관
    const b = bag(d), z = -d - 0.6, c = '#f2603a', cy = y + 1.66; b.cyl([-13, cy, z], [13, cy, z], 0.53, 0.53, 22, c, { kind: K.go, cap: false }); for (let x = -10.4; x < 13; x += 4.16) { b.cyl([x - 0.09, cy, z], [x + 0.09, cy, z], 0.60, 0.60, 22, '#ffffff', METAL); }
    for (const x of [-12.6, -4.4, 4.4, 12.6]) { b.box(x - 0.13, x + 0.13, y, y + 1.2, z - 0.13, z + 0.13, '#5d6675', { ...METAL, low: 0.6 }); b.box(x - 0.32, x + 0.32, y, y + 0.06, z - 0.32, z + 0.32, '#5d6675'); b.box(x - 0.2, x + 0.2, y + 1.06, y + 1.2, z - 0.42, z + 0.42, '#5d6675', METAL); }
  }
  function aircon(x, d, y) {                                         // 옥상 실외기 (뛰어넘는 장애물)
    const b = bag(d), z = -d; b.box(x - 1.2, x + 1.2, y + 0.12, y + 1.25, z - 0.9, z + 0.9, '#dfe4ea', { kind: K.metal, low: 0.75, top: '#eef1f5' }); for (const s of [-1.05, 0.95]) b.box(x + s, x + s + 0.1, y, y + 0.12, z - 0.85, z + 0.85, '#5d6675');
    for (const s of [-0.58, 0.58]) { b.cyl([x + s, y + 1.25, z], [x + s, y + 1.32, z], 0.50, 0.50, 20, '#cdd4dc', { capKind: K.fan, seed: x + d }); for (const [f, n] of [[z + 0.905, 1], [z - 0.905, -1]]) { const p = [[x + s - 0.48, y + 0.25, f], [x + s + 0.48, y + 0.25, f], [x + s + 0.48, y + 1.12, f], [x + s - 0.48, y + 1.12, f]]; b.quad(...(n > 0 ? p : [p[1], p[0], p[3], p[2]]), [0, 0, n], '#aeb7c2', { kind: K.shutter, uv: [0, 0, 0.96, 0.87], size: [0.96, 0.87] }); } }
    b.box(x - 1.21, x + 1.21, y + 1.13, y + 1.17, z - 0.91, z + 0.91, '#f2603a'); b.raw(Sculpt.cord([[x + 1.2, y + 0.4, z - 0.3], [x + 1.6, y + 0.35, z - 0.4], [x + 1.8, y + 0.08, z - 0.6], [x + 3.4, y + 0.06, z - 0.7]], 0.05, 14, 6), '#c9ced6', METAL);
  }
  function bigTank(x, d, y) { const b = bag(d), z = -d; for (const [i, k] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { b.cyl([x + i * 1.2, y, z + k * 1.2], [x + i * 1.05, y + 1.5, z + k * 1.05], 0.09, 0.09, 7, '#6d7686', METAL); b.cyl([x + i * 1.2, y + 0.1, z + k * 1.2], [x - i * 1.08, y + 1.4, z + k * 1.1], 0.035, 0.035, 5, '#6d7686', { cap: false }); } b.box(x - 1.45, x + 1.45, y + 1.45, y + 1.6, z - 1.45, z + 1.45, '#5d6675', METAL); for (let i = 0; i < 3; i++) { b.cyl([x, y + 1.6 + i * 0.72, z], [x, y + 2.24 + i * 0.72, z], 1.42, 1.42, 26, '#f3b01f', { kind: K.metal, cap: false }); b.cyl([x, y + 2.24 + i * 0.72, z], [x, y + 2.32 + i * 0.72, z], 1.49, 1.49, 26, '#ffd468', METAL); } b.cyl([x, y + 3.76, z], [x, y + 4.2, z], 1.42, 0.35, 26, '#ffc33d', METAL); for (let i = 0; i < 8; i++) b.box(x - 0.22, x + 0.22, y + 0.5 + i * 0.42, y + 0.54 + i * 0.42, z + 1.50, z + 1.54, '#8d97a5'); for (const s of [-0.24, 0.2]) b.box(x + s, x + s + 0.04, y, y + 3.9, z + 1.50, z + 1.54, '#8d97a5'); }
  function crateStack(B) {
    const b = bag(-(B.z0 + B.z1) / 2), C = ['#2c3340', '#c8432c', '#2f5fae', '#39424f', '#d8a22a', '#4b6b58'], X = B.x1 - B.x0, Z = B.z1 - B.z0; let n = 0;
    for (let k = 0; k < 2; k++) for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) { const s = 0.05, x = B.x0 + (i * X) / 2, z = B.z0 + (j * Z) / 3, h = k ? 1.38 : 1.32, y = k ? 1.32 : 0; b.box(x + s, x + X / 2 - s, y, y + h - 0.02, z + s, z + Z / 3 - s, C[(n++ * 5 + (B.x0 > 0 ? 2 : 0)) % 6], { kind: K.case, seed: n, low: k ? 0.9 : 0.6, skip: k ? '' : 'b' }); }
  }
  function pillar(B) {
    const x = (B.x0 + B.x1) / 2, z = (B.z0 + B.z1) / 2, b = bag(-z), c = '#e9e6df'; b.box(x - 1.1, x + 1.1, 0, 0.55, z - 1.1, z + 1.1, c, { kind: K.stone, low: 0.6 }); b.cyl([x, 0.55, z], [x, 0.9, z], 1.06, 0.92, 24, c, { kind: K.stone }); const n = 16;
    for (let i = 0; i < n; i++) { const a = (i / n) * U.TAU, e = ((i + 1) / n) * U.TAU, m = (a + e) / 2, r = 0.92, q = 0.83, P = (t, k, y) => [x + cos(t) * k, y, z + sin(t) * k]; for (const [s, t, k, l] of [[a, m, r, q], [m, e, q, r]]) { const p0 = P(s, k, 0), p1 = P(t, l, 0), nx = p1[2] - p0[2], nz = -(p1[0] - p0[0]), h = hypot(nx, nz); b.quad(P(t, l, 0.9), P(s, k, 0.9), P(s, k * 0.94, 8.9), P(t, l * 0.94, 8.9), [nx / h, 0, nz / h], c, { kind: K.stone, uv: [0, 0, 0.3, 8], ao: [0.8, 1] }); } }
    b.cyl([x, 8.9, z], [x, 9.08, z], 0.98, 0.98, 24, '#ffe2a4', { kind: K.light }); b.cyl([x, 9.08, z], [x, 9.7, z], 0.9, 1.3, 24, c, { kind: K.stone }); b.box(x - 1.45, x + 1.45, 9.7, 10.05, z - 1.45, z + 1.45, c, { kind: K.stone }); b.box(x - 1.6, x + 1.6, 10.05, 10.8, z - 1.6, z + 1.6, '#dcd8cf', { kind: K.stone });
  }
  /** 부서진 구멍의 들쭉날쭉한 가장자리 */
  function tear(z0, z1, x0, x1, y0, y1, seed) {
    const b = bag(-z0), n = 56, w = x1 - x0, h = y1 - y0, L = 2 * (w + h), edge = (t) => { t = ((t % 1) + 1) % 1 * L; return t < w ? [x0 + t, y0] : t < w + h ? [x1, y0 + t - w] : t < 2 * w + h ? [x1 - (t - w - h), y1] : [x0, y1 - (t - 2 * w - h)]; }, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, In = [], Out = [];
    for (let i = 0; i < n; i++) { const p = edge(i / n), r = 0.10 + H(seed + i) * 0.17 + (i % 5 === 0 ? 0.08 : 0); Out.push(p); In.push([U.lerp(p[0], cx, r) + (H(seed + i * 3) - 0.5) * 0.3, U.lerp(p[1], cy, r) + (H(seed + i * 5) - 0.5) * 0.3]); }
    const c = '#b9b2a6', f = z1 - 0.06, k = z0 + 0.06; for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = Out[i], B = Out[j], C = In[j], D = In[i]; b.quad([...A, f], [...B, f], [...C, f], [...D, f], [0, 0, 1], c, { kind: K.stone, uv: [A[0], A[1], C[0], C[1]] }); b.quad([...B, k], [...A, k], [...D, k], [...C, k], [0, 0, -1], c, { kind: K.stone, uv: [A[0], A[1], C[0], C[1]] }); const nx = D[1] - C[1], ny = C[0] - D[0], l = hypot(nx, ny) || 1, s = (cx - D[0]) * nx + (cy - D[1]) * ny > 0 ? 1 : -1, P = [[...D, k], [...C, k], [...C, f], [...D, f]]; b.quad(...P, [(nx / l) * s, (ny / l) * s, 0], '#8f877b', { kind: K.stone, ao: 0.8 }); b.quad(P[3], P[2], P[1], P[0], [(nx / l) * s, (ny / l) * s, 0], '#8f877b', { kind: K.stone, ao: 0.8 });
      if (i % 3 === 0) { const e = [U.lerp(D[0], cx, 0.10 + H(seed + i) * 0.12) + (H(i) - 0.5) * 0.4, U.lerp(D[1], cy, 0.10 + H(seed + i) * 0.12), (f + k) / 2 + (H(i + 9) - 0.5) * 1.6]; b.cyl([...D, (f + k) / 2], e, 0.035, 0.03, 5, '#7a4a35'); } }
  }

  function dressCourse() {
    const L = City.look, near = (b, x0, x1, d0, d1) => abs(b.x0 - x0) < 0.02 && abs(b.x1 - x1) < 0.02 && abs(b.z1 + d0) < 0.02 && abs(b.z0 + d1) < 0.02;
    // 길 양옆 건물: 왼쪽과 오른쪽 순서대로 생김새를 정해 둔다
    const LEFT = ['cream', 'brick', 'white', 'glass', 'rose', 'sky', 'tan', 'sage', 'ribbon', 'cream'], RIGHT = ['white', 'sage', 'ribbon', 'brick', 'cream', 'tan', 'white', 'slate', 'rose', 'sky']; let l = 0, r = 0, seed = 11;
    const roofs = ['#a9c6ba', '#bfc7ce', '#a8c0c9', '#b7cbb9', '#c5c3b8']; let rn = 0, posters = 0;
    for (const B of L) {
      if (B.group || B.tone === 'far') continue; const d0 = -B.z1, d1 = -B.z0, d = (d0 + d1) / 2, b = bag(d), sm = bag(d, true); seed += 17.3;
      if (B.win && B.tone === 'wall') {
        if (abs(B.x0) === 13 || abs(B.x1) === 13) {
          const left = B.x1 <= -13, st = left ? LEFT[l++ % 10] : RIGHT[r++ % 10], street = d1 < 120, floorY = street ? 0 : d < 156 ? 8 : 9.5; building(B, st, seed, { from: floorY, ground: street ? 4.4 : 0, also: d0 === 292 || d0 === 214 ? 'f' : d1 === 188 ? 'k' : '' });
          const w = sideOf(B, left ? 'r' : 'l'); if (street) for (let i = 0; i < 2; i++) { const u = w.W * (0.22 + i * 0.5) + H(seed + i) * 2; if (B.y1 > 12.5) blade(w, sm, u, 5.2 + H(seed + i * 3) * 2.2, bladeNo++, 0.95); } else if (B.y1 > floorY + 7.5) for (let i = 0; i < 2; i++) blade(w, sm, w.W * (0.3 + i * 0.45), floorY + 4.0, bladeNo++, 0.8);
        } else if (d0 === 414) {                                     // 협곡 양쪽 벽
          const left = B.x1 <= -8, st = { ...(left ? STYLE.brick : STYLE.slate), cell: [3.0, 3.2] }, w = sideOf(B, left ? 'r' : 'l'), nx = 22, cw = w.W / nx; shopRow({ __proto__: Wall.prototype, ...w, H: 4.6 }, b, sm, 4.6, st.trim, seed, { props: false });
          w.q(b, 0, w.W, 4.6, 8, 0, st.col, { kind: st.kind, seed, uv: [0, 0, w.W, 3.4], size: [cw, 3.4], win: st.win, ao: 0.3 }); w.q(b, 0, w.W, 8, 15, 0, blend(st.col, '#c9ccd2', 0.5), { kind: K.wall, seed, win: [1, 0], uv: [0, 0, w.W, 7], ao: 0.4 }); w.b(sm, 0, w.W, 15.1, 15.4, 0, 0.18, st.trim);
          const up = { __proto__: Wall.prototype, ...w, O: [w.O[0], 15.4, w.O[2]], H: B.y1 - 15.4 }; facade(up, b, sm, st, seed, { near: true, from: 1.0, ao: 0.6 }); for (const s of ['f', 'k', left ? 'l' : 'r']) facade(sideOf(B, s), b, sm, st, seed + 5, { near: s !== 'l' && s !== 'r', ground: 4.6, props: false }); roofTop(b, B, pick(ROOFS, seed)); roofStuff(sm, B, seed, st.trim);
          for (let i = 0; i < 7; i++) blade(w, sm, 5 + i * 9 + H(seed + i) * 3, 17.2 + H(seed + i * 5) * 5, bladeNo++, 1.15); for (let i = 0; i < 9; i++) balcony(w, sm, 3 + i * 7.2, 6.4 + i * 7.2, 19.4 + (i % 3) * 3.2, 1.0, st.trim, seed + i * 3);
        } else if (d0 >= 468) {                                      // 광장 둘레
          const wide = abs(B.x0) === 92 || abs(B.x1) === 92, end = d0 === 612, st = end ? 'glass' : wide ? (B.x0 < 0 ? 'ribbon' : 'sky') : 'white', main = end || !wide ? (end ? 'f' : 'k') : B.x0 < 0 ? 'r' : 'l'; building(B, st, seed, { main, ground: 5.2, each: end ? 9 : 8, props: false, roof: '#9fb0ba' });
        } else pierced(B, b, sm, seed);
      } else if (B.win && B.tone === 'roof') {                       // 달리는 옥상
        const st = STYLE[['white', 'ribbon', 'cream', 'sky', 'tan'][rn % 5]]; for (const s of ['f', 'k']) facade(sideOf(B, s), b, sm, st, seed + s.charCodeAt(0), { near: true, from: 0, balcony: false }); roofTop(b, B, roofs[rn++ % 5]); courseRoof(B, b, sm, seed);
      } else if (B.tone === 'prop') { if (B.y1 - B.y0 < 1) b.box(B.x0, B.x1, B.y0, B.y1, B.z0, B.z1, ['#2c3340', '#c8432c', '#2f5fae'][floor(d) % 3], { kind: K.case, seed, low: 0.7 }); else aircon((B.x0 + B.x1) / 2, d, B.y0); }
      else if (B.tone === 'steel') { if (B.x1 - B.x0 > 1) { b.box(B.x0, B.x1, B.y0, B.y1, B.z0, B.z1, '#7b8594', { ...METAL, low: 0.6 }); b.box(B.x0 - 0.3, B.x1 + 0.3, 0, 0.5, B.z0 - 0.3, B.z1 + 0.3, '#a8adb5', { low: 0.6 }); } else if (d > 180) b.box(B.x0, B.x1, B.y0, B.y1, B.z0, B.z1, '#6d7686', { ...METAL, low: 0.6 }); }
      else if (B.tone === 'go') goThing(B, b, sm, d);
      else if (B.tone === 'crate') crateStack(B);
      else if (B.tone === 'mat') b.box(B.x0, B.x1, 0, B.y1, B.z0, B.z1, '#1f57d6', { kind: K.mat, low: 0.65, top: '#2462ea' });
      else if (B.tone === 'pillar') pillar(B);
      else if (B.tone === 'band') { if (d0 >= 290 && d1 <= 330) { b.box(B.x0 - 0.25, B.x1 + 0.25, B.y0, B.y1, B.z0 - 0.25, B.z1 + 0.25, '#eceff3', { kind: K.wall, win: [1, 0], top: '#b7bdc6' }); } else if (B.y1 < 1) { b.box(B.x0, B.x1, 0, B.y1, B.z0, B.z1, '#d9d4c8', { kind: K.stone, low: 0.7 }); b.box(B.x0 + 0.3, B.x1 - 0.3, B.y1, B.y1 + 0.012, B.z0 + 0.3, B.z1 - 0.3, '#c9b489', { kind: K.stone }); } }
      else if (B.tone === 'set') setWall(B, b, sm);
    }
    // 비탈길
    for (const R of City.ramps) { const b = bag(104), len = hypot(R.z1 - R.z0, R.y1), n = [0, (R.z1 - R.z0) / len, R.y1 / len], W = R.x1 - R.x0; b.quad([R.x0, 0, R.z1], [R.x1, 0, R.z1], [R.x1, R.y1, R.z0], [R.x0, R.y1, R.z0], n, '#f2603a', { kind: K.go, uv: [0, 0, W, len], size: [W, len] }); for (let i = 1; i < 14; i++) { const t = i / 14, y = R.y1 * t + 0.012, z = U.lerp(R.z1, R.z0, t), e = 0.09; b.quad([R.x0 + 0.35, y, z + e], [R.x1 - 0.35, y, z + e], [R.x1 - 0.35, y + 0.06, z - e], [R.x0 + 0.35, y + 0.06, z - e], n, '#ffffff'); }
      for (const [x, s] of [[R.x0, -1], [R.x1, 1]]) { b.quad(...(s < 0 ? [[x, 0, R.z0], [x, 0, R.z1], [x, 0.01, R.z1], [x, R.y1, R.z0]] : [[x, 0, R.z1], [x, 0, R.z0], [x, R.y1, R.z0], [x, 0.01, R.z1]]), [s, 0, 0], '#59626f', { kind: K.wall, win: [1, 0], uv: [0, 0, 24, 8], ao: 0.8 }); b.cyl([x, 0.05, R.z1], [x, R.y1 + 0.03, R.z0], 0.07, 0.07, 8, '#ffffff', { ...METAL }); } }
    for (const p of City.props) {
      if (p.type === 'tree') tree(bag(p.d, true), p.x, -p.d, p.s, p.d * 1.7 + p.x); if (p.type === 'lamp') lampPost(p.x, p.d, 1); if (p.type === 'car') car(p); if (p.type === 'tank') bigTank(p.x, p.d, p.y); if (p.type === 'sign') bigSign(p);
      if (p.type === 'director') { const b = bag(p.d, true), x = p.x, z = -p.d; b.box(x - 0.36, x + 0.36, 0.60, 0.65, z - 0.3, z + 0.3, '#1c2438'); b.box(x - 0.36, x + 0.36, 1.02, 1.42, z + 0.30, z + 0.34, '#1c2438'); for (const s of [-0.36, 0.36]) { b.cyl([x + s, 0, z - 0.3], [x + s, 0.72, z + 0.28], 0.024, 0.024, 6, '#c79a6b'); b.cyl([x + s, 0, z + 0.3], [x + s, 0.72, z - 0.28], 0.024, 0.024, 6, '#c79a6b'); b.cyl([x + s, 0.62, z + 0.31], [x + s, 1.46, z + 0.33], 0.024, 0.024, 6, '#c79a6b'); b.box(x + s - 0.03, x + s + 0.03, 0.86, 0.90, z - 0.3, z + 0.32, '#c79a6b'); } }
    }
    ducts(79, 0); ducts(172, 9.5);
  }
  const roadMarks = [];
  function goThing(B, b, sm, d) {
    const w = B.x1 - B.x0, h = B.y1 - B.y0, l = B.z1 - B.z0; if (h > 1.0 && w > 20) return;                    // 배관은 따로 그린다
    if (w < 0.1) { const s = sideOf(B, B.x0 < 0 ? 'r' : 'l'); s.q(b, 0, s.W, 0, h, 0, '#f2603a', { kind: K.chevron }); return; }                               // 협곡 벽의 달리기 띠
    if (h > 10) { const left = B.x0 < 0; b.box(B.x0, B.x1, B.y0, B.y1, B.z0, B.z1, '#f2603a', { kind: K.go }); for (let i = 0; i < 6; i++) b.box(left ? B.x0 - 0.35 : B.x1, left ? B.x0 : B.x1 + 0.35, B.y0, B.y1, B.z0 + 0.3 + i * 5.85, B.z0 + 0.5 + i * 5.85, '#59626f', METAL); for (const y of [B.y0 + 0.4, 13, B.y1 - 0.4]) b.box(left ? B.x0 - 0.3 : B.x1 + 0.02, left ? B.x0 - 0.02 : B.x1 + 0.3, y - 0.1, y + 0.1, B.z0, B.z1, '#59626f', METAL); for (let i = 0; i < 5; i++) { const z = B.z0 + 3 + i * 6, x = left ? B.x1 : B.x0, s = left ? 1 : -1; b.box(min(x - s * 0.3, x + s * 0.1), max(x - s * 0.3, x + s * 0.1), B.y1, B.y1 + 0.1, z - 0.04, z + 0.04, '#59626f'); b.box(x - 0.2, x + 0.2, B.y1 + 0.1, B.y1 + 0.22, z - 0.3, z + 0.3, '#fff0c8', { kind: K.light }); } return; }
    b.box(B.x0, B.x1, B.y0, B.y1, B.z0, B.z1, '#f2603a', { kind: K.go, low: 0.8 });
    if (l > 20) { for (const x of [B.x0, B.x1 - 0.22]) b.box(x, x + 0.22, B.y1, B.y1 + 0.012, B.z0, B.z1, '#ffffff'); for (const x of [B.x0 + 0.5, B.x1 - 0.7]) b.box(x, x + 0.2, B.y0 - 0.55, B.y0, B.z0, B.z1, '#59626f', METAL); for (let i = 0; i < 9; i++) roadMarks.push([arrowArt(), 0, B.y1 + 0.02, B.z1 - 3 - i * 4.8, 0.9, 1.5, 0]); }
    else { const e = 0.16, y = B.y1; for (const [x0, x1, z0, z1] of [[B.x0, B.x1, B.z1 - e, B.z1], [B.x0, B.x1, B.z0, B.z0 + e], [B.x0, B.x0 + e, B.z0, B.z1], [B.x1 - e, B.x1, B.z0, B.z1]]) b.box(x0, x1, y, y + 0.012, z0, z1, '#ffffff'); b.box(B.x0 + 0.4, B.x1 - 0.4, B.y0 - 0.3, B.y0, B.z0 + 0.4, B.z1 - 0.4, '#59626f', METAL); }
  }
  function courseRoof(B, b, sm, seed) {
    const y = B.y1, d0 = -B.z1, d1 = -B.z0, strip = (d) => { b.box(-13, 13, y, y + 0.014, -d - 0.26, -d + 0.26, '#f2603a', { kind: K.hazard, skip: 'b' }); };
    if (d0 > 116) strip(d0 + 0.35); if (d1 !== 414) strip(d1 - 0.35);
    for (let i = 0; i < 3; i++) { const d = U.lerp(d0, d1, 0.2 + i * 0.28); roadMarks.push([arrowArt(), 0, y + 0.02, -d, 1.7, 2.6, 0]); }
    for (const s of [-1, 1]) {                                     // 옆 건물 벽에 붙은 배관과 환기구
      for (let k = 0; k < 2; k++) sm.cyl([s * (12.72 - k * 0.24), y + 0.18, B.z1 - 1], [s * (12.72 - k * 0.24), y + 0.18, B.z0 + 1], 0.08, 0.08, 7, k ? '#c9a15c' : '#aab3bf', METAL); for (let d = d0 + 3; d < d1 - 1; d += 4) sm.box(min(s * 12.36, s * 12.86), max(s * 12.36, s * 12.86), y, y + 0.1, -d - 0.08, -d + 0.08, '#6d7686');
      const d = U.lerp(d0, d1, 0.3 + H(seed + s) * 0.4), x = s * 12.35; sm.cyl([x, y, -d], [x, y + 0.75, -d], 0.2, 0.2, 12, '#b9c1cb', METAL); sm.cyl([x, y + 0.75, -d], [x, y + 1.05, -d], 0.34, 0.12, 12, '#cfd6de', METAL); planter(sm, s * 12.3, -(d + 5), 0.7, 1.8, seed + s, y);
    }
  }
  function bigSign(p) {
    const S = adArt(p, p.text), back = p.face === 'front' && p.d < 0, N = back ? [0, 0, -1] : { front: [0, 0, 1], right: [1, 0, 0], left: [-1, 0, 0] }[p.face], w = new Wall([p.x - (p.face === 'front' ? (back ? -p.w : p.w) / 2 : 0), p.y - p.h / 2, -p.d + (p.face === 'right' ? p.w / 2 : p.face === 'left' ? -p.w / 2 : 0)], N, p.w, p.h), b = bag(p.d, true), flush = abs(p.x) < 8;
    if (p.face !== 'front' && !flush) { w.b(b, -0.18, p.w + 0.18, -0.18, p.h + 0.18, -0.05, 0.12, '#2a3040', METAL); for (let i = 0; i < 4; i++) { const u = p.w * (0.14 + i * 0.24); w.b(b, u - 0.03, u + 0.03, p.h + 0.18, p.h + 0.3, 0, 0.9, '#59626f'); w.b(b, u - 0.22, u + 0.22, p.h + 0.12, p.h + 0.26, 0.75, 0.95, '#fff0c8', { kind: K.light }); } boards.on(w, 0, p.w, 0, p.h, 0.135, S, 0.7); } else boards.on(w, 0, p.w, 0, p.h, 0.012, S, p.face === 'front' ? 0.2 : 0.35);
  }
  function setWall(B, b, sm) {                                       // 출발점 뒤의 촬영 세트
    b.box(B.x0, B.x1, 0, B.y1, B.z0, B.z1, '#e9dfcc', { kind: K.wall, win: [1, 0], low: 0.6 }); const z = B.z0 - 0.5; for (const x of [-12.7, -8.5, 8.5, 12.7]) truss(sm, [x, 0, z], [x, 10.6, z], 0.4, 0.55, '#c9d0d8', 0.03); truss(sm, [-13, 10.6, z], [13, 10.6, z], 0.5, 0.6, '#c9d0d8', 0.03); for (let i = 0; i < 7; i++) { const x = -10.5 + i * 3.5; sm.cyl([x, 10.3, z], [x, 9.9, z - 0.3], 0.2, 0.24, 12, '#20252f', { ...METAL, capKind: K.plain }); sm.cyl([x, 9.9, z - 0.3], [x, 9.86, z - 0.33], 0.2, 0.2, 12, '#ffe9b0', { kind: K.light }); }
  }
  // 두 주인공이 뚫고 지나가는 건물
  const HOLE = { ...STYLE.sky, col: '#cfd8e2', trim: '#f5f7fa', cell: [2.5, 3.375], win: [0.62, 0.58] };
  function pierced(B, b, sm, seed) {
    const st = HOLE, thin = B.z1 - B.z0 < 1.5, slim = B.x1 - B.x0 < 1.5, W = (s, o = {}) => { const w = sideOf(B, s); facade(w, b, sm, st, 57, o); };
    if (thin) { for (const s of ['f', 'k']) { const w = sideOf(B, s), o0 = s === 'f' ? B.x0 + 15 : 15 - B.x1, v0 = B.y0 - 17; w.q(b, 0, w.W, 0, w.H, 0, st.col, { kind: st.kind, seed: 57, uv: [o0, v0, o0 + w.W, v0 + w.H], size: st.cell, win: st.win, ao: 0.6 }); } const o = { kind: K.stone, ao: 0.8 }; b.box(B.x0, B.x1, B.y0, B.y1, B.z0, B.z1, '#b9b2a6', { ...o, skip: 'fk' }); return; }
    if (slim) { for (const s of ['f', 'k', B.x0 < 0 ? 'l' : 'r']) W(s, { near: s !== 'k' }); const w = sideOf(B, B.x0 < 0 ? 'r' : 'l'); w.q(b, 0, w.W, 0, w.H, 0, '#d6d2c8', { kind: K.wall, win: [1, 0], ao: 0.55 }); return; }
    if (B.y0 > 5) {                                                // 통로 양쪽
      for (const s of ['f', 'k', B.x0 < 0 ? 'l' : 'r']) W(s); const w = sideOf(B, B.x0 < 0 ? 'r' : 'l'); w.q(b, 0, w.W, 0, w.H, 0, '#c9ced6', { kind: K.wall, win: [1, 0], seed, ao: 0.55 }); w.b(b, 0, w.W, 0, 0.9, 0, 0.012, '#f3b01f', { kind: K.hazard }); w.b(sm, 0, w.W, 4.9, 5.05, 0, 0.12, '#fff3d6', { kind: K.light }); for (let i = 0; i < 6; i++) { w.b(sm, 1.5 + i * 7, 1.72 + i * 7, 0, w.H, 0, 0.12, '#e8ebef'); boards.on(w, 3.2 + i * 7, 4.6 + i * 7, 1.4, 3.35, 0.014, posterArt(i + (B.x0 < 0 ? 0 : 2)), 0); } for (let k = 0; k < 3; k++) sm.cyl(w.at(0, 4.2 + k * 0.2, 0.1), w.at(w.W, 4.2 + k * 0.2, 0.1), 0.06, 0.06, 7, ['#c8432c', '#aab3bf', '#2f7fd6'][k], { ...METAL, cap: false }); return;
    }
    for (const s of ['f', 'k', 'l', 'r']) W(s, { near: s === 'f', ground: s === 'f' || s === 'k' ? 4.4 : 0, props: false }); b.quad([B.x0, B.y1, B.z1], [B.x1, B.y1, B.z1], [B.x1, B.y1, B.z0], [B.x0, B.y1, B.z0], [0, 1, 0], '#aab0ba', { kind: K.wall, win: [1, 0], uv: [0, 0, 32, 40], ao: 0.8 }); for (const x of [-5.8, 5.6]) b.box(x, x + 0.2, B.y1, B.y1 + 0.012, B.z0, B.z1, '#f3b01f');
  }
  function plug(group) { const b = new Bag(); for (const B of City.look) if (B.group === group) { for (const s of ['f', 'k']) { const w = sideOf(B, s), o0 = s === 'f' ? B.x0 + 15 : 15 - B.x1, v0 = B.y0 - 17; w.q(b, 0, w.W, 0, w.H, 0, HOLE.col, { kind: HOLE.kind, seed: 57, uv: [o0, v0, o0 + w.W, v0 + w.H], size: HOLE.cell, win: HOLE.win, ao: 0.6 }); } } return b; }

  /** 멀리 보이는 건물 */
  function skyline() {
    const S = ['white', 'ribbon', 'glass', 'sky', 'slate', 'cream', 'rose', 'glass', 'tan', 'ribbon']; let i = 0; far = new Bag();
    for (const B of City.look) {
      if (B.tone !== 'far') continue; i++; const st = STYLE[S[i % S.length]], h = B.y1, setback = h > 48 && H(i) > 0.35, y1 = setback ? h * (0.62 + H(i + 5) * 0.2) : h, X = B.x1 - B.x0, trim = blend(st.trim, st.col, 0.3), tier = (x0, x1, y0, yy, z0, z1) => { const T = { x0, x1, y0, y1: yy, z0, z1 }; for (const s of ['f', 'k', 'l', 'r']) { const w = sideOf(T, s), nx = max(1, round(w.W / st.cell[0])), ny = max(1, round(w.H / st.cell[1])); w.q(far, 0, w.W, 0, w.H, 0, st.col, { kind: st.kind, seed: i * 3.7, uv: [0, 0, w.W, w.H], size: [w.W / nx, w.H / ny], win: st.win, ao: 0.3 }); } roofTop(far, T, pick(ROOFS, i)); far.box(x0 - 0.2, x1 + 0.2, yy, yy + 1.0, z1 - 0.3, z1 + 0.2, trim); far.box(x0 - 0.2, x1 + 0.2, yy, yy + 1.0, z0 - 0.2, z0 + 0.3, trim); far.box(x0 - 0.2, x0 + 0.3, yy, yy + 1.0, z0, z1, trim); far.box(x1 - 0.3, x1 + 0.2, yy, yy + 1.0, z0, z1, trim); };
      tier(B.x0, B.x1, 0, y1, B.z0, B.z1); if (setback) { const e = X * 0.14; tier(B.x0 + e, B.x1 - e, y1, h, B.z0 + e, B.z1 - e); }
      const cx = (B.x0 + B.x1) / 2 + (H(i + 3) - 0.5) * X * 0.3, cz = (B.z0 + B.z1) / 2; far.box(cx - X * 0.16, cx + X * 0.16, h, h + 3 + H(i) * 3, cz - 3, cz + 3, trim, { kind: K.wall }); if (h > 60) { far.cyl([cx, h + 3, cz], [cx, h + 12 + H(i) * 12, cz], 0.35, 0.12, 5, '#d8dde4'); far.box(cx - 0.4, cx + 0.4, h + 12 + H(i) * 12, h + 12.9 + H(i) * 12, cz - 0.4, cz + 0.4, '#ff3a24', { kind: K.light }); } else if (H(i + 8) > 0.4) waterTank(far, cx + X * 0.3, h, cz, i, 1.5);
    }
    tower(96, 800, 210);
  }

  // ── 조립 ───────────────────────────────────────────────────
  /** 장면에 도시를 세운다. detail: 창 안쪽까지 그릴지 (0, 1, 2) */
  function build(scene, detail, aniso = 8) {
    bags = new Map(); boards = new Board(); leaves = { P: [], N: [], C: [], T: [], I: [] }; wires = { P: [], T: [], S: [], I: [] }; blobs = []; softs = []; poles.length = roadMarks.length = 0; shopNo = bladeNo = 0; Art.init(aniso);
    const out = {}, put = (geo, mat, layers) => { const m = new THREE.Mesh(geo, mat); m.layers.disableAll(); for (const l of layers) m.layers.enable(l); m.matrixAutoUpdate = false; scene.add(m); return m; };
    dressCourse(); skyline(); gear(); crane(); gantry(436.2, -3.2, 8); gantry(458.2, 3.2, 7); tear(-291, -290, -5, 5, 21, 31, 3); tear(-330, -329, -5, 5, 17, 26.5, 90);
    for (let i = 0; i < 5; i++) { pole(-9.1, -6 + i * 23, -1); pole(9.1, 5 + i * 23 > 104 ? 103 : 5 + i * 23, 1); } strings(); signal(-9.3, 18.6, -1); signal(9.3, 10.4, 1);
    for (let i = 0; i < 10; i++) wire([-8, 18.5 + H(i) * 9, -(418 + i * 6.3)], [8, 18 + H(i + 9) * 8, -(420 + i * 6.3 + H(i + 5) * 4)], 0.018 + H(i) * 0.012, 0.9 + H(i + 3) * 1.4, 12);
    for (const [k, t, x, d, w, l] of [['slow', '천천히', 4.0, 3.5, 3.4, 5.4], ['film', '촬영\n구역', -4.2, 25.5, 3.4, 5.6], ['fast', '달려', -4.0, 63, 3.4, 5.2]]) roadMarks.push([roadArt(k, t), x, 0.02, -d, w, l, 0]);
    for (const [r, x, y, z, w, l] of roadMarks) boards.quad([x - w / 2, y, z + l / 2], [x + w / 2, y, z + l / 2], [x + w / 2, y, z - l / 2], [x - w / 2, y, z - l / 2], [0, 1, 0], r, -1);
    for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * U.TAU, r = 41.5; if (cos(a) > -0.8) bench(bag(550, true), sin(a) * r, 0, -550 - cos(a) * r, Math.atan2(sin(a), -cos(a))); }

    const mat = TownPaint.town(detail), simple = detail ? TownPaint.town(0) : mat; out.mat = mat;
    for (const [k, b] of bags) put(b.geometry(), mat, k & 1 ? [0, 2] : [0, 2, 3]); put(far.geometry(), simple, [0, 3]);
    out.plugFront = put(plug('plugFront').geometry(), mat, [0, 2]); out.plugBack = put(plug('plugBack').geometry(), mat, [0, 2]);
    out.ground = put(new THREE.PlaneGeometry(1800, 1800).rotateX(-PI / 2).translate(0, 0, -300), TownPaint.ground(), [0]);
    Art.paint(); out.signs = put(boards.geometry(), TownPaint.sign(Art.tex), [0]);
    { const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', F(leaves.P, 3)); g.setAttribute('normal', F(leaves.N, 3)); g.setAttribute('aC', F(leaves.C, 3)); g.setAttribute('uv', F(leaves.T, 2)); g.setIndex(leaves.I); out.leaves = put(g, TownPaint.leaf(leafArt()), [0]); }
    { const s = new THREE.IcosahedronGeometry(1, 1), g = THREE.mergeGeometries(blobs.map(([x, y, z, r]) => s.clone().scale(r, r, r).translate(x, y, z))); put(g, new THREE.MeshBasicMaterial(), [2, 3]); }
    { const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', F(wires.P, 3)); g.setAttribute('aT', F(wires.T, 3)); g.setAttribute('aS', F(wires.S, 2)); g.setIndex(wires.I); const m = Paint.make('attribute vec3 aT; attribute vec2 aS; varying vec3 vP; varying float vA; uniform float uPix; void main() { vec4 a = viewMatrix * vec4(position, 1.0); vec3 t = mat3(viewMatrix) * aT; float px = -a.z * 2.0 / (projectionMatrix[1][1] * uPix), h = max(aS.y, 0.62 * px); vA = clamp(aS.y / h, 0.0, 1.0); a.xyz += normalize(cross(t, a.xyz)) * aS.x * h; vP = position; gl_Position = projectionMatrix * a; }', `varying vec3 vP; varying float vA; ${Paint.LIGHT} void main() { gl_FragColor = vec4(fogged(vec3(0.030, 0.036, 0.055), vP), vA); }`, {}, { transparent: true, depthWrite: false, side: THREE.DoubleSide }); out.wires = put(g, m, [0]); }
    { // 바닥에 닿은 물체 밑의 옅은 그늘
      const P = [], T = [], A = [], I = []; for (const [x, y, z, w, l, a] of softs) { const i = P.length / 3; for (const [u, v] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { P.push(x + u * w, y, z + v * l); T.push(u, v); A.push(a); } I.push(i, i + 1, i + 2, i, i + 2, i + 3); }
      const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', F(P, 3)); g.setAttribute('uv', F(T, 2)); g.setAttribute('aA', F(A, 1)); g.setIndex(I); put(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, vertexShader: 'attribute float aA; varying vec2 vUv; varying float vA; void main() { vUv = uv; vA = aA; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vUv; varying float vA; void main() { vec2 q = abs(vUv); float d = length(max(q - 0.45, 0.0)) / 0.55; gl_FragColor = vec4(0.012, 0.016, 0.035, vA * smoothstep(1.0, 0.0, d)); }' }), [0]);
    }
    const screen = City.props.find((p) => p.type === 'screen'), fb = new Bag(), { x, y, w, h } = screen, z = -screen.d; for (const [a, b, c, e] of [[-1.4, 0, -1.4, h + 1.4], [w, w + 1.4, -1.4, h + 1.4], [0, w, -1.4, 0], [0, w, h, h + 1.4]]) fb.box(x - w / 2 + a, x - w / 2 + b, y - h / 2 + c, y - h / 2 + e, z, z + 1.0, '#232936', METAL); put(fb.geometry(), simple, [0]);
    out.screen = put(new THREE.PlaneGeometry(w, h).translate(x, y, z + 0.5), Paint.make('varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', `varying vec2 vUv; varying vec3 vP; uniform sampler2D uArt; ${Paint.LIGHT} void main() { vec2 g = vUv * vec2(352.0, 198.0), q = (floor(g) + 0.5) / vec2(352.0, 198.0); float n = 1.0 - smoothstep(0.25, 0.9, max(fwidth(g.x), fwidth(g.y))); vec3 c = pow(texture2D(uArt, mix(vUv, q, n)).rgb, vec3(2.2)); vec2 f = abs(fract(g) - 0.5); c *= mix(1.0, smoothstep(0.52, 0.30, max(f.x, f.y)) * 1.5, n * 0.8); gl_FragColor = vec4(fogged(c * 1.35, vP), 1.0); }`, { uArt: { value: null } }), [0]);
    return out;
  }
  return { build, repaint: () => Art.paint(), Bag };
})();
