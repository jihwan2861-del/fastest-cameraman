'use strict';
/*
  등장인물 모형: 카메라맨, 주인공, 흑막, 스승님, 감독, 그리고 방송 카메라.
  몸과 옷은 sculpt.js로 빚고, 머리카락은 굽은 가닥을 심고, 얼굴은 그림으로 그립니다.
  모든 좌표는 팔을 내리고 똑바로 선 자세(m)입니다. 앞은 -z, 머리 관절의 높이는 1.59입니다.
*/
const Models = (() => {
  const S = Sculpt, { ball, egg, rod, slab, drum, ring, join, cut, both, mirror, turn, move, swell, lock, cord, geo, place, flip } = S, { sin, cos, abs, max, min, hypot, PI, exp } = Math, sm = U.smooth, lerp = U.lerp;
  let grain = 1;                                                   // 면의 굵기 배율. 클수록 가볍다
  const auto = (f, s, box) => S.auto(f, s * grain, box);
  const HY = 1.59, CLOTH = 0, SKIN = 0.25, HAIR = 0.5, HARD = 0.75, GLOW = 1;
  const lin = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.pow(v / 255, 2.2)); };

  // ── 거푸집: 부위를 모아 뼈에 붙인 한 덩어리로 만든다 ─────────────────────
  class Mold {
    constructor(names) { this.names = names; this.id = Object.fromEntries(names.map((n, i) => [n, i])); this.P = []; this.N = []; this.L = []; this.C = []; this.F = []; this.T = []; this.J = []; this.W = []; this.I = []; }
    /**
     * m: 면, col: 색 또는 (x, y, z) => 색
     * w: 뼈 이름 또는 (x, y, z) => [뼈, 무게, ...], kind: 재질, shine: 광택, ao: 그늘을 계산할 주변 모양, uv: 얼굴 그림 좌표, bend: 법선 고치기
     */
    add(m, col, w, { kind = CLOTH, shine = 0, ao = null, uv = null, bend = null, dim = null } = {}) {
      const b = this.P.length / 3, fix = typeof col === 'string' ? lin(col) : null, one = typeof w === 'string' ? [w, 1] : null;
      for (let k = 0; k < m.p.length; k += 3) {
        const x = m.p[k], y = m.p[k + 1], z = m.p[k + 2]; let nx = m.n[k], ny = m.n[k + 1], nz = m.n[k + 2]; this.P.push(x, y, z); this.L.push(nx, ny, nz);
        let a = 1; if (ao) { for (const [d, s] of [[0.03, 0.55], [0.075, 0.40]]) a -= max(0, 1 - ao(x + nx * d, y + ny * d, z + nz * d) / d) * s; a = max(0.05, a); } if (dim) a *= dim(x, y, z);
        const t = uv ? uv(x, y, z, nx, ny, nz) : null; t ? this.T.push(...t) : this.T.push(0, 0, 0);
        if (bend) [nx, ny, nz] = bend(x, y, z, nx, ny, nz); this.N.push(nx, ny, nz); this.C.push(...(fix || lin(col(x, y, z)))); this.F.push(a, kind, shine);
        const q = one || w(x, y, z), j = [0, 0, 0, 0], e = [0, 0, 0, 0]; let n = 0, sum = 0; for (let i = 0; i < q.length && n < 4; i += 2) if (q[i + 1] > 0.001) { const id = this.id[q[i]]; if (id === undefined) throw new Error('없는 뼈: ' + q[i]); j[n] = id; e[n++] = q[i + 1]; sum += q[i + 1]; } this.J.push(...j); this.W.push(...e.map((v) => v / sum));
      }
      for (let k = 0; k < m.i.length; k++) this.I.push(b + m.i[k]); return this;
    }
    geometry() {
      const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n); g.setAttribute('position', F(this.P, 3)); g.setAttribute('normal', F(this.N, 3)); g.setAttribute('aN', F(this.L, 3)); g.setAttribute('aC', F(this.C, 3)); g.setAttribute('aFx', F(this.F, 3)); g.setAttribute('aUv', F(this.T, 3));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(this.J), 4)); g.setAttribute('skinWeight', F(this.W, 4)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.I), 1)); return g;
    }
  }

  // ── 뼈에 붙는 무게 ───────────────────────────────────────────
  const W = {
    torso: (x, y) => { const s = sm(1.00, 1.11, y), h = sm(1.57, 1.64, y); return ['tilt', 1 - s, 'spine', s * (1 - h), 'head', s * h]; },
    arm: (k) => (x, y) => { const e = 1 - sm(1.165, 1.255, y), t = sm(1.49, 1.575, y) * 0.5; return ['a' + k, (1 - e) * (1 - t), 'e' + k, e, 'spine', (1 - e) * t]; },
    leg: (k) => (x, y) => { const e = 1 - sm(0.445, 0.550, y), f = 1 - sm(0.055, 0.125, y); return ['l' + k, 1 - e, 'k' + k, e * (1 - f), 'f' + k, e * f]; },
  };
  const BOX = { body: [-0.36, 0.86, -0.28, 0.36, 1.76, 0.28], arm: [0.08, 0.76, -0.17, 0.40, 1.66, 0.17], leg: [-0.04, -0.06, -0.28, 0.27, 1.08, 0.18], head: [-0.32, -0.16, -0.32, 0.32, 0.62, 0.36] };
  const up = (m) => place(m, { p: [0, HY, 0] });
  /** 오른쪽에 만든 부위를 양쪽에 붙인다 */
  const pair = (m, f, res, box, col, weight, o) => { const r = auto(f, res, box); m.add(r, col, weight('R'), o); m.add(flip(r), col, weight('L'), o); };
  const pairMesh = (m, r, col, weight, o) => { m.add(r, col, typeof weight === 'string' ? weight : weight('R'), o); m.add(flip(r), col, typeof weight === 'string' ? weight : weight('L'), o); };
  const both2 = (R) => (k) => R + k;                                // 'a' → 'aR' / 'aL'
  /** 앞(또는 뒤)에서 본 표면의 z */
  const faceZ = (f, x, y, back = false) => { let z = back ? 0.5 : -0.5; for (let i = 0; i < 60; i++) { const d = f(x, y, z); if (d < 0.0006) break; z += (back ? -1 : 1) * d * 0.9; } return z; };

  // ── 머리 (머리 관절 기준) ─────────────────────────────────────
  const skull = join(0.050, egg(0, 0.168, 0.012, 0.133, 0.146, 0.150), egg(0, 0.112, -0.040, 0.106, 0.108, 0.100), mirror(rod(0.078, 0.092, -0.022, 0.010, 0.024, -0.092, 0.032, 0.021)), egg(0, 0.022, -0.094, 0.024, 0.025, 0.028));
  const headF = join(0.018, skull, rod(0, 0.094, -0.139, 0, 0.075, -0.157, 0.0065, 0.0070), mirror(egg(0.137, 0.112, 0.022, 0.015, 0.036, 0.024)));
  const FACE = 0.30, faceUV = (x, y, z, nx, ny, nz) => [x / FACE + 0.5, (y - HY + 0.03) / FACE, nz < -0.12 && z < 0 ? 1 : 0];
  const faceN = (x, y, z, nx, ny, nz) => { const k = 0.85 * sm(0.03, -0.05, z); let a = x * 1.05, b = (y - HY - 0.115) * 0.7, c = z - 0.05; const l = hypot(a, b, c) || 1; a = lerp(nx, a / l, k); b = lerp(ny, b / l, k); c = lerp(nz, c / l, k); const q = hypot(a, b, c) || 1; return [a / q, b / q, c / q]; };
  function headSkin(m, skin, res = 0.0085) {
    m.add(up(auto(headF, res, BOX.head)), skin, 'head', { kind: SKIN, uv: faceUV, bend: faceN, dim: (x, y, z) => 1 - 0.42 * sm(HY + 0.175, HY + 0.225, y) - 0.25 * sm(0.10, 0.145, abs(x)) * sm(HY + 0.03, HY + 0.10, y) });
    m.add(auto(rod(0, 1.44, 0.016, 0, 1.66, 0.006, 0.052, 0.048), 0.012, BOX.body), skin, W.torso, { kind: SKIN, dim: (x, y) => 1 - 0.55 * sm(1.555, 1.60, y) });
  }
  const scalp = (grow = 1) => cut(0.018, egg(0, 0.170, 0.014, 0.146 * grow, 0.157 * grow, 0.163 * grow), slab(0, 0.090, -0.145, 0.116, 0.118, 0.100, 0.05), slab(0, 0.018, -0.020, 0.22, 0.085, 0.075, 0.03));
  /** 머리에서 뻗은 가닥. az: 방위(도, 0 앞, 90 오른쪽), el: 높이각, bow: 끝이 휘는 방향 */
  function tuft(az, el, len, w, bow = [0, 0, 0], flat = 0.5) {
    const a = (az * PI) / 180, e = (el * PI) / 180, d = [sin(a) * cos(e), sin(e), -cos(a) * cos(e)], C = [0, 0.165, 0.012], at = (r, k) => [0, 1, 2].map((i) => C[i] + d[i] * r + bow[i] * len * k);
    return lock([at(0.105, 0), at(0.150 + len * 0.22, 0.10), at(0.150 + len * 0.62, 0.48), at(0.150 + len, 1)], w, w * flat, d, 9, 8);
  }
  const strand = (pts, w, t = w * 0.42, out = [0, 0.2, -1], seg = 9) => lock(pts, w, t, out, seg, 8);

  // ── 손과 발 ─────────────────────────────────────────────────
  const fist = (() => { const x = 0.222, f = [slab(x, 0.920, 0.002, 0.021, 0.036, 0.034, 0.016)]; for (let i = 0; i < 4; i++) { const z = -0.029 + i * 0.0195; f.push(rod(x + 0.012, 0.889, z, x - 0.022, 0.879, z, 0.0125, 0.0120), rod(x - 0.022, 0.879, z, x - 0.030, 0.905, z, 0.0120, 0.0110)); } return join(0.008, ...f, rod(x + 0.006, 0.935, -0.036, x - 0.020, 0.902, -0.050, 0.0135, 0.0125), rod(x - 0.020, 0.902, -0.050, x - 0.034, 0.892, -0.030, 0.0120, 0.0110)); })();
  const open = (curl = 0.5, len = 1) => { const x = 0.222, f = [slab(x, 0.922, 0.000, 0.017, 0.036, 0.034, 0.014)]; for (let i = 0; i < 4; i++) { const z = -0.029 + i * 0.0195, L = (0.030 + (i === 1 || i === 2 ? 0.005 : 0)) * len, a = curl * 0.9, b = curl * 1.7; const p = [x, 0.888, z], q = [p[0] - sin(a) * L, p[1] - cos(a) * L, z], r = [q[0] - sin(b) * L * 0.9, q[1] - cos(b) * L * 0.9, z]; f.push(rod(...p, ...q, 0.0112, 0.0102), rod(...q, ...r, 0.0100, 0.0075)); } return join(0.007, ...f, rod(x, 0.940, -0.034, x - 0.014, 0.908, -0.058, 0.0125, 0.0112), rod(x - 0.014, 0.908, -0.058, x - 0.022, 0.884, -0.062, 0.0108, 0.0085)); };
  const HANDBOX = [0.14, 0.78, -0.10, 0.30, 0.99, 0.08];
  function shoe(m, col, sole, o = {}) {
    const x = 0.097, foot = join(0.035, egg(x, 0.052, -0.120, 0.050, 0.042, 0.085), egg(x, 0.062, 0.010, 0.043, 0.052, 0.066), rod(x, 0.13, 0.012, x, 0.07, -0.02, 0.046, 0.044)), base = both(0.006, (px, y, z) => { const h = (z + 0.215) / 0.29, w = 0.040 + 0.014 * sin(min(1, max(0, 1 - h)) * PI * 0.8); return max(abs(px - x - 0.003 * (z < -0.08 ? -1 : 0)) - w, abs(z + 0.068) - 0.148); }, (px, y, z) => abs(y - 0.008 - (z < -0.15 ? (-(z + 0.15)) * 0.16 : 0)) - 0.0185);
    pair(m, cut(0.004, foot, (px, y) => y - 0.020), 0.009, BOX.leg, col, W.leg, { shine: o.shine ?? 0.12 }); pair(m, base, 0.0085, BOX.leg, sole, W.leg, {});
  }

  // ── 옷 주름 ─────────────────────────────────────────────────
  const fold = (a, y0, w, f = 95) => (x, y, z) => a * sin(y * f + x * 26 + z * 34 + sin(z * 40) * 0.8) * exp(-(((y - y0) / w) ** 2));
  const plus = (...f) => (x, y, z) => f.reduce((s, g) => s + g(x, y, z), 0);
  const chest = (k = 1) => join(0.06, egg(0, 1.385, 0.004, 0.153 * k, 0.148, 0.106 * k), egg(0, 1.205, 0.004, 0.113 * k, 0.130, 0.086 * k), rod(-0.140, 1.492, 0.010, 0.140, 1.492, 0.010, 0.048), egg(0, 1.050, 0.002, 0.129 * k, 0.085, 0.096 * k));
  const between = (f, a, b, k = 0.006) => (x, y, z) => { const d = f(x, y, z), e = max(a - y, y - b), h = max(k - abs(d - e), 0) / k; return max(d, e) + h * h * k * 0.25; };
  const belt = (m, col, buckle, r = 0.012) => { m.add(auto(between(swell(chest(), () => r), 1.032, 1.078), 0.0095, BOX.body), col, 'tilt', { kind: HARD, shine: 0.25 }); if (buckle) m.add(auto(slab(0, 1.055, faceZ(chest(), 0, 1.055) - r - 0.004, 0.030, 0.024, 0.010, 0.006), 0.006, BOX.body), buckle, 'tilt', { kind: HARD, shine: 0.8 }); };
  const pants = (loose = 1, len = 0.10) => { const x = 0.096; return swell(join(0.03, egg(0.082, 0.955, 0.004, 0.090, 0.10, 0.100), rod(x - 0.004, 0.93, 0.002, x, 0.52, -0.005, 0.089 * loose, 0.066 * loose), rod(x, 0.50, -0.005, x, len, 0.004, 0.064 * loose, 0.050 * loose)), plus(fold(0.0042, 0.49, 0.06, 88), fold(0.0030, 0.88, 0.05, 70), fold(0.0036, len + 0.05, 0.05, 105))); };
  const hips = egg(0, 0.990, 0.003, 0.140, 0.088, 0.104);
  const sleeve = (r = 1, to = 1.06) => swell(join(0.03, egg(0.198, 1.490, 0.002, 0.060 * r, 0.066 * r, 0.059 * r), rod(0.210, 1.49, 0.002, 0.222, 1.21, 0, 0.050 * r, 0.044 * r), rod(0.222, 1.21, 0, 0.222, to, -0.002, 0.044 * r, 0.044 * r)), plus(fold(0.0040, 1.21, 0.055), fold(0.0025, 1.42, 0.04)));

  // ── 매달린 것 (목도리, 망토, 긴 머리): 사슬 뼈에 붙는다 ───────────────────
  // {name, bone, at, dir, len, n, right, ...}: figure.js가 흔들림을 계산한다
  const along = (c) => (x, y, z) => { const t = ((x - c.at[0]) * c.dir[0] + (y - c.at[1]) * c.dir[1] + (z - c.at[2]) * c.dir[2]) / c.len, q = U.clamp(t, 0, 1) * c.n, i = min(c.n - 1, Math.floor(q)), f = sm(0, 1, q - i); return i + 1 < c.n ? [c.name + i, 1 - f, c.name + (i + 1), f] : [c.name + i, 1]; };
  const chain = (name, bone, at, dir, len, n, right = [1, 0, 0], o = {}) => { const l = hypot(...dir); return { name, bone, at, dir: dir.map((v) => v / l), len, n, right, ...o }; };
  /** 사슬을 따라 늘어진 천: 너비가 변하는 얇은 판 */
  function ribbon(c, w0, w1, t, seg = 14, wave = 0) {
    const p = [], n = [], idx = [], [dx, dy, dz] = c.dir, R = c.right, O = [R[1] * dz - R[2] * dy, R[2] * dx - R[0] * dz, R[0] * dy - R[1] * dx], cols = 5;
    for (const s of [1, -1]) { const b = p.length / 3; for (let j = 0; j <= seg; j++) for (let i = 0; i <= cols; i++) { const v = j / seg, k = i / cols - 0.5, w = lerp(w0, w1, v), q = v * c.len, bulge = (0.25 - k * k) * 4, e = t * 0.5 * s * (0.25 + 0.75 * bulge) + wave * sin(k * 9); p.push(c.at[0] + dx * q + R[0] * k * w + O[0] * e, c.at[1] + dy * q + R[1] * k * w + O[1] * e, c.at[2] + dz * q + R[2] * k * w + O[2] * e); const a = k * 1.3 * s; n.push(O[0] * s * cos(a) + R[0] * sin(a) * s, O[1] * s * cos(a) + R[1] * sin(a) * s, O[2] * s * cos(a) + R[2] * sin(a) * s); } for (let j = 0; j < seg; j++) for (let i = 0; i < cols; i++) { const a = b + j * (cols + 1) + i, d = a + cols + 1; s > 0 ? idx.push(a, a + 1, d + 1, a, d + 1, d) : idx.push(a, d + 1, a + 1, a, d, d + 1); } }
    const m = { p: new Float32Array(p), n: new Float32Array(n), i: new Uint32Array(idx) }; return facing(m);
  }
  /** 면의 감는 방향을 법선에 맞춘다 */
  function facing(m) { const { p, n, i } = m; for (let k = 0; k < i.length; k += 3) { const [a, b, c] = [i[k] * 3, i[k + 1] * 3, i[k + 2] * 3], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]; if ((uy * vz - uz * vy) * n[a] + (uz * vx - ux * vz) * n[a + 1] + (ux * vy - uy * vx) * n[a + 2] < 0) { const t = i[k + 1]; i[k + 1] = i[k + 2]; i[k + 2] = t; } } return m; }

  // ── 주인공 ──────────────────────────────────────────────────
  const HERO = {
    chains: [chain('sa', 'spine', [-0.055, 1.560, 0.095], [-0.10, -1, 0.42], 1.02, 6, [1, 0, 0]), chain('sb', 'spine', [0.050, 1.555, 0.098], [0.16, -1, 0.40], 0.82, 5, [1, 0, 0])],
    build(m) {
      const Y = '#ffae14', N = '#252b49', R = '#e5301f', B = '#f8f9fc', T = chest();
      headSkin(m, '#ffd3ae'); m.add(auto(between(swell(T, () => 0.004), 1.03, 1.56), 0.0115, BOX.body), N, W.torso, { ao: T }); m.add(auto(hips, 0.012, BOX.body), N, 'tilt'); belt(m, R, '#ffd451');
      // 짧은 재킷: 앞이 벌어져 속옷이 보인다
      const gap = (y) => lerp(0.016, 0.088, sm(1.14, 1.53, y)), J = between(swell(T, (x, y, z) => 0.017 + 0.014 * sm(1.22, 1.10, y) + fold(0.0032, 1.19, 0.05, 80)(x, y, z)), 1.105, 1.552, 0.012), slit = (x, y, z) => max(abs(x) - gap(y), z + 0.01), jacket = cut(0.008, J, slit);
      m.add(auto(jacket, 0.0105, BOX.body), Y, W.torso, { ao: T }); const thick = swell(J, () => 0.0080);
      m.add(auto(cut(0.004, between(thick, 1.100, 1.136, 0.006), slit), 0.0068, BOX.body), B, W.torso); m.add(auto(both(0.005, thick, (x, y, z) => max(abs(abs(x) - gap(y) - 0.010) - 0.0125, z + 0.02)), 0.0064, BOX.body), B, W.torso);
      m.add(auto(both(0.004, swell(J, () => 0.0065), (x, y, z) => max(abs(x) - 0.030 - 0.12 * max(0, y - 1.36), abs(y - 1.36) - 0.055 + abs(x) * 0.5, 0.02 - z)), 0.0064, BOX.body), B, W.torso);        // 등판의 역삼각 무늬
      pair(m, sleeve(1.04, 1.085), 0.0105, BOX.arm, Y, W.arm, { ao: null, dim: (x, y) => 1 - 0.35 * sm(1.40, 1.30, y) * sm(0.19, 0.16, abs(x)) }); pair(m, drum(0.222, 1.080, -0.002, 0.052, 0.052, 0.017, 0.008), 0.0075, BOX.arm, B, W.arm); pair(m, drum(0.2125, 1.405, 0.002, 0.0575, 0.0570, 0.012, 0.005), 0.0070, BOX.arm, B, W.arm);
      // 장갑
      pair(m, join(0.012, rod(0.222, 1.075, -0.002, 0.222, 0.955, 0, 0.044, 0.036), drum(0.222, 1.030, 0, 0.052, 0.052, 0.022, 0.010)), 0.0085, BOX.arm, R, W.arm, { shine: 0.12 }); pair(m, fist, 0.0062, HANDBOX, R, W.arm, { shine: 0.12 }); pair(m, slab(0.2465, 0.925, 0.002, 0.006, 0.018, 0.024, 0.004), 0.005, HANDBOX, '#ffd451', W.arm, { kind: HARD, shine: 0.7 });
      // 바지, 장화
      pair(m, pants(1.03, 0.24), 0.0115, BOX.leg, N, W.leg, { ao: null, dim: (x, y) => 1 - 0.30 * sm(0.80, 0.93, y) * sm(0.05, 0.0, abs(x)) });
      pair(m, swell(join(0.03, rod(0.097, 0.345, 0.004, 0.097, 0.12, 0.008, 0.063, 0.050), rod(0.097, 0.12, 0.008, 0.097, 0.07, 0.0, 0.050, 0.048)), fold(0.003, 0.14, 0.04, 100)), 0.0095, BOX.leg, R, W.leg, { shine: 0.15 }); pair(m, drum(0.097, 0.350, 0.004, 0.071, 0.071, 0.020, 0.009), 0.0085, BOX.leg, B, W.leg); pair(m, both(0.004, egg(0.097, 0.485, -0.040, 0.056, 0.070, 0.045), (x, y, z) => z + 0.030), 0.0085, BOX.leg, Y, W.leg, { kind: HARD, shine: 0.35 }); shoe(m, R, B);
      // 목도리
      const wrap = swell(join(0.02, turn(ring(0, 1.548, 0.012, 0.082, 0.034, 1.06, 0.98), 0.16, 0, 0.05, 0, 1.548, 0.012), turn(ring(0, 1.585, 0.010, 0.076, 0.027, 1.05, 1), 0.10, 0, -0.10, 0, 1.585, 0.01)), (x, y, z) => 0.0035 * sin(Math.atan2(x, z) * 9 + y * 60)); m.add(auto(wrap, 0.0095, BOX.body), R, W.torso, { ao: headUp }); m.add(auto(egg(-0.005, 1.558, 0.108, 0.036, 0.030, 0.026), 0.0085, BOX.body), R, 'spine');
      HERO.chains.forEach((c, i) => m.add(ribbon(c, 0.085, 0.150 - i * 0.015, 0.013, 18, 0.004), (x, y, z) => { const t = ((x - c.at[0]) * c.dir[0] + (y - c.at[1]) * c.dir[1] + (z - c.at[2]) * c.dir[2]) / c.len; return t > 0.86 && t < 0.94 ? B : R; }, along(c)));
      heroHair(m);
    },
    face: { skin: '#ffd3ae', iris: ['#a33a00', '#ff9a1f', '#ffe06a'], brow: '#2b3155', lash: '#191a30', up: 0.0245, lo: 0.0155, wide: 0.0320, tilt: 0.0030, brows: 1.10, size: 1.14 }, gold: true,
  };
  function headUp(x, y, z) { return headF(x, y - HY, z); }
  function heroHair(m) {
    const H = '#3a4474', o = { kind: HAIR, shine: 0 }, add = (g) => m.add(up(g), H, 'head', o); m.add(up(auto(scalp(1.03), 0.0100, BOX.head)), H, 'head', { kind: HAIR, dim: () => 0.8 });
    for (const [az, el, len, w, bow] of [
      [0, 84, 0.115, 0.200, [0, 0.10, 0.75]], [48, 66, 0.135, 0.180, [0.25, 0.25, 0.55]], [-48, 66, 0.150, 0.180, [-0.30, 0.25, 0.50]], [180, 66, 0.185, 0.200, [0, 0.12, 0.55]], [118, 54, 0.190, 0.180, [0.30, 0.16, 0.50]], [-118, 54, 0.190, 0.180, [-0.30, 0.16, 0.50]],
      [158, 36, 0.215, 0.180, [0.12, 0.10, 0.45]], [-158, 36, 0.215, 0.180, [-0.12, 0.10, 0.45]], [92, 40, 0.140, 0.155, [0.42, 0.28, 0.40]], [-92, 40, 0.140, 0.155, [-0.42, 0.28, 0.40]], [122, 18, 0.170, 0.155, [0.28, 0.06, 0.42]], [-122, 18, 0.170, 0.155, [-0.28, 0.06, 0.42]],
      [180, 12, 0.180, 0.170, [0, -0.06, 0.35]], [150, 2, 0.140, 0.150, [0.18, -0.14, 0.32]], [-150, 2, 0.140, 0.150, [-0.18, -0.14, 0.32]], [98, 12, 0.100, 0.120, [0.36, -0.10, 0.30]], [-98, 12, 0.100, 0.120, [-0.36, -0.10, 0.30]], [172, -18, 0.105, 0.130, [0.05, -0.46, 0.18]], [-150, -20, 0.090, 0.110, [-0.12, -0.46, 0.12]], [146, -20, 0.090, 0.110, [0.12, -0.46, 0.12]],
    ]) add(tuft(az, el, len, w, bow, 0.50));
    // 앞머리: 정수리에서 넘어와 이마에서 뾰족하게 갈라진다
    for (const [x0, x1, x2, y2, w, z2] of [[-0.060, -0.118, -0.142, 0.112, 0.082, -0.108], [-0.045, -0.090, -0.112, 0.128, 0.086, -0.148], [-0.024, -0.050, -0.066, 0.140, 0.086, -0.176], [-0.004, -0.004, -0.020, 0.122, 0.090, -0.186], [0.018, 0.040, 0.036, 0.142, 0.084, -0.182], [0.040, 0.080, 0.088, 0.124, 0.086, -0.160], [0.058, 0.114, 0.138, 0.110, 0.080, -0.110]]) add(strand([[x0, 0.330, 0.010], [x1 * 0.80, 0.322, -0.088], [x1, 0.262, -0.166 + abs(x1) * 0.42], [x2, y2, z2 + 0.010]], w, w * 0.25, [0, 0.35, -1], 11));
    for (const s of [-1, 1]) { add(strand([[s * 0.110, 0.260, -0.020], [s * 0.150, 0.180, -0.058], [s * 0.146, 0.110, -0.078], [s * 0.130, 0.052, -0.100]], 0.062, 0.026, [s, 0, -0.4])); add(strand([[s * 0.118, 0.235, 0.010], [s * 0.158, 0.150, -0.010], [s * 0.158, 0.070, -0.022]], 0.060, 0.028, [s, 0, 0])); }
    for (const [az, el, len, w, bow] of [[-24, 58, 0.075, 0.130, [-0.35, 0.30, 0.10]], [18, 60, 0.080, 0.130, [0.30, 0.34, 0.15]], [-4, 66, 0.105, 0.105, [-0.20, 0.42, -0.05]]]) add(tuft(az, el, len, w, bow, 0.40));
  }

  // ── 흑막 ────────────────────────────────────────────────────
  const VILL = {
    chains: [
      ...[-0.17, -0.085, 0, 0.085, 0.17].map((x, i) => chain('c' + 'abcde'[i], 'spine', [x, 1.520, 0.098 - abs(x) * 0.12], [x * 0.95, -1, 0.10], 1.34, 6, [1, 0, 0], { cape: true })),
      ...[-0.075, 0, 0.075].map((x, i) => chain('h' + 'abc'[i], 'head', [x, HY + 0.150, 0.125 - abs(x) * 0.3], [x * 0.5, -1, 0.10], 0.86, 5, [1, 0, 0], { hair: true })),
    ],
    build(m) {
      const D = '#231a3c', P = '#5b34b4', G = '#f0b93a', K = '#17131f', T = chest(1.02), V = VILL.chains; headSkin(m, '#ecdcf2');
      m.add(auto(between(swell(T, () => 0.008), 1.00, 1.57), 0.0115, BOX.body), D, W.torso, { ao: T }); m.add(auto(hips, 0.012, BOX.body), D, 'tilt'); belt(m, G, '#e3224a', 0.017);
      // 가슴 갑옷
      const plate = both(0.006, swell(T, (x, y) => 0.022), (x, y, z) => max(abs(x) - 0.150, max(y - 1.535 + 0.55 * max(0, 0.085 - abs(x)), 1.265 + 0.55 * abs(x) - y))), rim = (x, y, z) => max(swell(T, () => 0.030)(x, y, z), abs(max(abs(x) - 0.150, max(y - 1.535 + 0.55 * max(0, 0.085 - abs(x)), 1.265 + 0.55 * abs(x) - y)) + 0.007) - 0.0085);
      m.add(auto(plate, 0.0095, BOX.body), P, W.torso, { kind: HARD, shine: 0.55, ao: T }); m.add(auto(rim, 0.0062, BOX.body), G, W.torso, { kind: HARD, shine: 0.8 }); m.add(auto(egg(0, 1.395, faceZ(T, 0, 1.395) - 0.026, 0.021, 0.028, 0.012), 0.0050, BOX.body), '#ff2b57', 'spine', { kind: GLOW });
      // 허리 아래 갑옷 자락
      for (const [x, z, a] of [[0.090, -0.085, -0.30], [0.135, 0.02, -1.35]]) pair(m, both(0.004, turn(slab(x, 0.945, z, 0.052, 0.098, 0.009, 0.006), -0.12, a, 0, x, 1.03, z), (px, y) => 0.862 + abs(px - x) * 0.7 - y), 0.0085, BOX.leg.map((v, i) => (i === 4 ? 1.12 : v)), P, () => 'tilt', { kind: HARD, shine: 0.45 });
      // 높은 깃
      const neck = (r) => (x, y, z) => { const t = (y - 1.50) / 0.20, a = Math.atan2(x, z), R = lerp(0.085, 0.150, U.sat(t)) + r, top = 1.700 - 0.075 * sm(1.2, 2.5, abs(a)); return max(abs(hypot(x * 0.95, z - 0.012) - R) - 0.0075, max(max(1.49 - y, y - top), abs(a) - 2.45)); };
      m.add(auto(neck(0), 0.0080, BOX.body), K, 'spine', { shine: 0.1 }); m.add(auto((x, y, z) => { const a = abs(Math.atan2(x, z)), top = 1.700 - 0.075 * sm(1.2, 2.5, a), R = lerp(0.085, 0.150, U.sat((y - 1.50) / 0.20)); return max(hypot(hypot(x * 0.95, z - 0.012) - R, y - top) - 0.0095, a - 2.47); }, 0.0062, BOX.body), G, 'spine', { kind: HARD, shine: 0.7 });
      // 어깨 갑옷 두 겹
      const pad = (r, y0, tip) => both(0.006, egg(0.226, 1.496, 0.004, 0.096 * r, 0.080 * r, 0.092 * r), (x, y) => y0 + (x - 0.23) * tip - y), padW = (k) => (x, y) => ['spine', 0.45, 'a' + k, 0.55];
      pair(m, pad(1.0, 1.478, -0.30), 0.0080, [0.10, 1.38, -0.16, 0.40, 1.66, 0.16], P, padW, { kind: HARD, shine: 0.55 }); pair(m, pad(1.17, 1.528, -0.22), 0.0080, [0.08, 1.38, -0.18, 0.42, 1.68, 0.18], P, padW, { kind: HARD, shine: 0.55 });
      pair(m, both(0.004, egg(0.226, 1.496, 0.004, 0.120, 0.101, 0.1155), (x, y) => abs(1.530 + (x - 0.23) * -0.22 - y) - 0.0095), 0.0066, [0.08, 1.38, -0.18, 0.42, 1.68, 0.18], G, padW, { kind: HARD, shine: 0.8 }); pairMesh(m, lock([[0.285, 1.560, 0.004], [0.345, 1.600, 0.004], [0.385, 1.690, 0.012]], 0.048, 0.040, [0, 0, 1], 7, 8), G, padW, { kind: HARD, shine: 0.8 });
      // 팔: 검은 소매와 금빛 건틀릿
      pair(m, sleeve(0.98, 1.10), 0.0110, BOX.arm, D, W.arm); pair(m, swell(rod(0.222, 1.150, 0, 0.222, 0.965, 0, 0.050, 0.037), (x, y) => 0.0035 * sm(-0.2, 0.6, sin(y * 150))), 0.0080, BOX.arm, G, W.arm, { kind: HARD, shine: 0.75 }); pairMesh(m, lock([[0.262, 1.080, 0.01], [0.290, 1.150, 0.02], [0.300, 1.245, 0.045]], 0.060, 0.016, [1, 0, 0], 7, 8), G, W.arm, { kind: HARD, shine: 0.75 }); pair(m, open(0.62, 1.12), 0.0062, HANDBOX, D, W.arm, { shine: 0.2 });
      for (let i = 0; i < 4; i++) { const L = 0.034, z = -0.029 + i * 0.0195, x0 = 0.222 - sin(0.56) * L - sin(1.05) * L * 0.85, y0 = 0.888 - cos(0.56) * L - cos(1.05) * L * 0.85; pairMesh(m, lock([[x0 + 0.006, y0 + 0.006, z], [x0 - 0.010, y0 - 0.008, z], [x0 - 0.022, y0 - 0.028, z]], 0.016, 0.014, [0, 0, 1], 4, 6), G, W.arm, { kind: HARD, shine: 0.7 }); }
      // 다리
      pair(m, pants(0.98, 0.16), 0.0115, BOX.leg, D, W.leg); pair(m, swell(rod(0.097, 0.435, 0, 0.097, 0.10, 0.006, 0.067, 0.049), (x, y, z) => 0.006 * sm(0.0, -0.05, z)), 0.0090, BOX.leg, P, W.leg, { kind: HARD, shine: 0.45 }); pair(m, drum(0.097, 0.430, 0, 0.074, 0.074, 0.011, 0.005), 0.0080, BOX.leg, G, W.leg, { kind: HARD, shine: 0.8 }); pair(m, drum(0.097, 0.110, 0.004, 0.057, 0.060, 0.010, 0.005), 0.0080, BOX.leg, G, W.leg, { kind: HARD, shine: 0.8 });
      pairMesh(m, lock([[0.097, 0.440, -0.062], [0.097, 0.510, -0.090], [0.097, 0.600, -0.085]], 0.080, 0.026, [0, 0, -1], 7, 8), G, W.leg, { kind: HARD, shine: 0.75 }); shoe(m, D, G, { shine: 0.25 });
      cape(m, V.slice(0, 5), K, '#8a1846', G); villHair(m, V.slice(5));
    },
    face: { skin: '#ecdcf2', iris: ['#4a0018', '#e01440', '#ff8aa0'], brow: '#8f93b8', lash: '#160f24', up: 0.0172, lo: 0.0100, wide: 0.0335, tilt: 0.0090, brows: 0.80, size: 1.06, slit: true, mark: '#7a35d6' },
  };
  /** 망토: 다섯 줄의 사슬 사이를 잇는 천. 바깥은 검고 안은 붉다 */
  function cape(m, C, outer, inner, trim) {
    const nx = 32, ny = 26, L = C[0].len, P = [], pos = (u, v) => { const q = u * 4, i = min(3, Math.floor(q)), f = q - i, a = C[i], b = C[i + 1], k = v * L, s = (c, j) => c.at[j] + c.dir[j] * k, w = sin(u * PI * 7) * (0.008 + v * 0.030); return [lerp(s(a, 0), s(b, 0), f) * (1 + v * 0.10), lerp(s(a, 1), s(b, 1), f), lerp(s(a, 2), s(b, 2), f) + w]; };
    const g = { p: [], n: [], i: [] }, e = 0.01; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, v = j / ny, c = pos(u, v), a = pos(min(1, u + e), v), b = pos(max(0, u - e), v), d = pos(u, min(1, v + e)), f = pos(u, max(0, v - e)), X = a.map((q, k) => q - b[k]), Y = f.map((q, k) => q - d[k]), n = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]], l = hypot(...n); g.p.push(...c); g.n.push(...n.map((q) => q / l)); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; g.i.push(a, b, b + 1, a, b + 1, a + 1); }
    const A = { p: new Float32Array(g.p), n: new Float32Array(g.n), i: new Uint32Array(g.i) }, w = (x, y, z) => { const v = U.clamp((1.520 - y) / (L * -C[2].dir[1]), 0, 1), q = v * C[0].n, i = min(C[0].n - 1, Math.floor(q)), f = sm(0, 1, q - i), W0 = (c) => lerp(C[c].at[0], C[c].at[0] + C[c].dir[0] * L, v) * (1 + v * 0.10); let k = 0; while (k < 3 && x > W0(k + 1)) k++; const h = U.clamp((x - W0(k)) / (W0(k + 1) - W0(k) || 1), 0, 1), s = h < 0.5 ? k : k + 1, r = [C[k].name + i, (1 - h) * (1 - f), C[k + 1].name + i, h * (1 - f)]; if (i + 1 < C[0].n) r.push(C[k].name + (i + 1), (1 - h) * f, C[k + 1].name + (i + 1), h * f); return r; };
    const edge = (c) => (x, y) => (y < 1.520 - L * 0.955 * -C[2].dir[1] ? trim : c), off = (d, s) => ({ p: A.p.map((v, k) => v + A.n[k] * d), n: s < 0 ? A.n.map((v) => -v) : A.n, i: s < 0 ? A.i.slice().reverse() : A.i }); m.add(facing(off(0.004, 1)), edge(outer), w, { shine: 0.06 }); m.add(facing(off(-0.004, -1)), edge(inner), w, {});
  }
  function villHair(m, C) {
    const H = '#dfe3f6', o = { kind: HAIR }, add = (g) => m.add(up(g), H, 'head', o); m.add(up(auto(scalp(1.03), 0.0100, BOX.head)), H, 'head', { kind: HAIR, dim: () => 0.85 });
    // 정수리에서 뒤로 덮고, 등까지 내려오는 머리
    for (let i = 0; i < 9; i++) { const a = ((i - 4) / 4) * 1.75, x = sin(a), z = cos(a); add(lock([[x * 0.02, 0.330, 0.010], [x * 0.100, 0.302, 0.012 + z * 0.095], [x * 0.158, 0.205, 0.012 + z * 0.160], [x * 0.162, 0.100, 0.014 + z * 0.166], [x * 0.140, -0.030 - 0.03 * (i % 2), 0.018 + z * 0.165]], 0.150, 0.050, [x, 0.25, z], 12, 8)); }
    const tail = (c, dx, dz, k, w) => { const p = (t, e = 0) => [c.at[0] + c.dir[0] * c.len * t + dx * (0.6 + t), c.at[1] + c.dir[1] * c.len * t, c.at[2] + c.dir[2] * c.len * t + dz + e], g = lock([p(-0.06, -0.030), p(0.20, 0.014), p(0.58, 0.004), p(k, 0.02)], w, w * 0.34, [0, 0, 1], 16, 8); m.add(g, H, along(c), o); };
    for (const [i, c] of C.entries()) for (const [dx, dz, k, w] of [[-0.030, 0.010, 0.92, 0.118], [0.030, 0.018, 1.0, 0.118], [0.000, -0.008, 0.84, 0.130], [(i - 1) * 0.052, 0.002, 0.74, 0.105]]) tail(c, dx, dz, k, w);
    // 가운데 가르마에서 흘러내린 앞머리
    for (const s of [-1, 1]) {
      add(strand([[s * 0.000, 0.334, 0.000], [s * 0.040, 0.318, -0.110], [s * 0.098, 0.236, -0.156], [s * 0.126, 0.130, -0.136], [s * 0.124, 0.040, -0.120]], 0.092, 0.034, [s * 0.25, 0.3, -1], 13));
      add(strand([[s * 0.006, 0.336, 0.030], [s * 0.090, 0.308, -0.066], [s * 0.150, 0.200, -0.082], [s * 0.158, 0.040, -0.078], [s * 0.142, -0.150, -0.104], [s * 0.128, -0.250, -0.112]], 0.092, 0.036, [s, 0.2, -0.5], 17));
      add(strand([[s * 0.010, 0.334, 0.060], [s * 0.120, 0.288, 0.000], [s * 0.166, 0.170, 0.000], [s * 0.166, 0.020, 0.010], [s * 0.150, -0.130, 0.030]], 0.110, 0.040, [s, 0.2, 0], 14));
      add(strand([[s * 0.004, 0.330, -0.060], [s * 0.020, 0.298, -0.156], [s * 0.046, 0.228, -0.184], [s * 0.066, 0.146, -0.176]], 0.044, 0.018));
      // 금빛 뿔 장식
      m.add(up(lock([[s * 0.100, 0.235, -0.035], [s * 0.185, 0.280, -0.030], [s * 0.225, 0.375, 0.000], [s * 0.190, 0.485, -0.045]], 0.050, 0.044, [0, 0, 1], 14, 10)), '#f0b93a', 'head', { kind: HARD, shine: 0.8 }); m.add(up(auto(egg(s * 0.112, 0.232, -0.040, 0.034, 0.034, 0.036), 0.0075, BOX.head)), '#5b34b4', 'head', { kind: HARD, shine: 0.6 }); }
  }

  // ── 카메라맨 ────────────────────────────────────────────────
  const STAFF = {
    chains: [chain('ta', 'tilt', [-0.128, 1.045, 0.070], [-0.10, -1, 0.10], 0.46, 4, [0.55, 0, 0.83])],
    build(m) {
      const V = '#11a99a', V2 = '#0b7f78', K = '#262b3b', N = '#36406a', B = '#f6f7f8', T = chest(), Z = (x, y, d) => faceZ(T, x, y) - 0.027 - d; headSkin(m, '#ffc99c');
      m.add(auto(between(swell(T, (x, y, z) => 0.008 + fold(0.0025, 1.08, 0.04, 90)(x, y, z)), 1.00, 1.545), 0.0115, BOX.body), B, W.torso, { ao: T }); m.add(auto(hips, 0.012, BOX.body), N, 'tilt');
      // 주머니가 많은 조끼
      const gap = (y) => lerp(0.010, 0.095, sm(1.33, 1.55, y)), J = between(swell(T, (x, y, z) => 0.027 + 0.004 * sm(1.16, 1.06, y) + 0.0035 * sin(y * 52) * sm(0.02, 0.06, z)), 1.045, 1.538, 0.014), vest = cut(0.010, J, (x, y, z) => max(abs(x) - gap(y), z + 0.01), mirror((x, y, z) => hypot((x - 0.226) * 1.0, (y - 1.470) * 0.80, z * 0.8) - 0.068));
      m.add(auto(vest, 0.0105, BOX.body), V, W.torso, { ao: T }); const on = (f, d) => both(0.004, swell(J, () => d), f), pocket = (x, y, w, h) => on((px, py, z) => max(max(abs(px - x) - w, abs(py - y) - h), z), 0.013);
      for (const x of [-0.086, 0.086]) { m.add(auto(pocket(x, 1.130, 0.044, 0.046), 0.0085, BOX.body), V, W.torso, { dim: () => 0.96 }); m.add(auto(on((px, py, z) => max(max(abs(px - x) - 0.047, abs(py - 1.172) - 0.013), z), 0.017), 0.0075, BOX.body), V2, W.torso); } m.add(auto(pocket(0.086, 1.335, 0.032, 0.032), 0.0085, BOX.body), V, W.torso);
      m.add(auto(on((x, y, z) => max(abs(x) - 0.0055, z), 0.006), 0.0065, BOX.body), B, W.torso, { kind: HARD, shine: 0.4 });                            // 지퍼
      for (const y of [1.175, 1.128]) m.add(auto(on((x, py, z) => max(abs(py - y) - 0.0105, 0.012 - z), 0.0035), 0.0070, BOX.body), y > 1.15 ? '#ffd94a' : '#dfe6ec', W.torso, { shine: 0.3 });  // 등판의 반사띠
      const rz = Z(-0.082, 1.375, 0.006); m.add(auto(slab(-0.082, 1.375, rz, 0.021, 0.042, 0.014, 0.006), 0.0066, BOX.body), K, 'spine', { kind: HARD, shine: 0.4 }); m.add(cord([[-0.094, 1.41, rz], [-0.094, 1.49, rz + 0.004]], 0.0055, 3, 6), K, 'spine', { kind: HARD }); m.add(auto(slab(-0.076, 1.395, rz - 0.015, 0.004, 0.004, 0.003, 0.001), 0.004, BOX.body), '#5dff8a', 'spine', { kind: GLOW });  // 무전기
      m.add(cord([[-0.082, 1.42, rz], [-0.112, 1.47, -0.110], [-0.128, 1.53, -0.056], [-0.138, 1.62, -0.02], [-0.156, 1.70, 0.01]], 0.0045, 16, 5), K, (x, y) => ['spine', 1 - sm(1.55, 1.66, y), 'head', sm(1.55, 1.66, y)], { kind: HARD });
      // 목에 건 사원증
      for (const s of [-1, 1]) m.add(cord([[s * 0.052, 1.565, 0.03], [s * 0.068, 1.545, -0.045], [s * 0.045, 1.44, Z(0.045, 1.44, -0.010)], [0.0, 1.30, Z(0, 1.30, 0.002)]], 0.0048, 16, 5), '#ff5a3c', W.torso); m.add(auto(slab(0, 1.258, Z(0, 1.258, 0.010), 0.029, 0.041, 0.005, 0.003), 0.0055, BOX.body), B, 'spine', {}); m.add(auto(slab(0, 1.270, Z(0, 1.270, 0.0155), 0.014, 0.014, 0.002, 0.001), 0.005, BOX.body), '#2f6fd6', 'spine');
      // 허리: 벨트, 테이프, 주머니, 배터리
      m.add(auto(between(swell(T, () => 0.024), 1.005, 1.045), 0.0095, BOX.body), K, 'tilt', { kind: HARD, shine: 0.2 }); m.add(auto(slab(0, 1.025, Z(0, 1.025, 0.001), 0.026, 0.021, 0.009, 0.005), 0.0060, BOX.body), '#c9ced8', 'tilt', { kind: HARD, shine: 0.8 });
      m.add(auto(slab(0.060, 1.000, 0.150, 0.054, 0.044, 0.028, 0.014), 0.0085, BOX.body), K, 'tilt', { kind: HARD, shine: 0.25 }); m.add(auto(slab(0.060, 1.012, 0.180, 0.040, 0.004, 0.003, 0.001), 0.005, BOX.body), '#ff8a1e', 'tilt', { kind: GLOW });
      for (const [y, c] of [[0.985, '#ff8a1e'], [0.955, '#f3f4f6'], [0.925, '#2f6fd6']]) m.add(place(geo(new THREE.TorusGeometry(0.036, 0.0145, 8, 20)), { p: [0.166, y, -0.012], r: [PI / 2 + 0.10, 0.15, 0], s: [1, 1, 0.95] }), c, 'tilt', { shine: 0.15 }); m.add(cord([[0.160, 1.02, -0.012], [0.166, 0.96, -0.012], [0.166, 0.895, -0.012]], 0.006, 6, 6), K, 'tilt');
      // 팔: 흰 반소매, 맨팔, 손목시계, 반장갑
      pair(m, swell(join(0.03, egg(0.198, 1.490, 0.002, 0.063, 0.068, 0.062), rod(0.210, 1.49, 0.002, 0.2175, 1.330, 0, 0.055, 0.056)), fold(0.003, 1.36, 0.04)), 0.0105, BOX.arm, B, W.arm); pair(m, drum(0.2180, 1.318, 0, 0.0600, 0.0600, 0.0100, 0.0045), 0.0070, BOX.arm, V, W.arm);
      pair(m, join(0.02, rod(0.219, 1.36, 0, 0.222, 1.21, 0, 0.043, 0.037), rod(0.222, 1.21, 0, 0.222, 1.10, 0, 0.039, 0.038), rod(0.222, 1.10, 0, 0.222, 0.95, 0, 0.038, 0.028)), 0.0100, BOX.arm, '#ffc99c', W.arm, { kind: SKIN }); const watch = auto(join(0.003, drum(0.222, 0.985, 0, 0.036, 0.036, 0.0095, 0.004), slab(0.256, 0.985, 0, 0.007, 0.017, 0.017, 0.005)), 0.0060, BOX.arm); m.add(flip(watch), K, W.arm('L'), { kind: HARD, shine: 0.5 }); m.add(flip(auto(slab(0.2635, 0.985, 0, 0.002, 0.012, 0.012, 0.001), 0.0045, BOX.arm)), '#7be0ff', W.arm('L'), { kind: GLOW });
      const R = auto(fist, 0.0062, HANDBOX), Lh = flip(auto(open(0.55), 0.0062, HANDBOX)), two = (x, y) => (y > 0.880 ? K : '#ffc99c'); m.add(R, two, W.arm('R'), { shine: 0.1 }); m.add(Lh, two, W.arm('L'), { shine: 0.1 }); pair(m, drum(0.222, 0.952, 0, 0.032, 0.034, 0.010, 0.005), 0.0070, BOX.arm, V, W.arm);
      // 건빵바지, 무릎 보호대, 운동화
      pair(m, pants(1.12, 0.125), 0.0115, BOX.leg, N, W.leg); pair(m, slab(0.183, 0.735, 0.004, 0.016, 0.068, 0.050, 0.012), 0.0095, BOX.leg, '#2f385f', W.leg); pair(m, slab(0.186, 0.796, 0.004, 0.018, 0.012, 0.054, 0.007), 0.0085, BOX.leg, '#28304f', W.leg); pair(m, drum(0.097, 0.135, 0.004, 0.061, 0.063, 0.020, 0.010), 0.0090, BOX.leg, '#2b3355', W.leg);
      pair(m, both(0.006, egg(0.097, 0.492, -0.046, 0.066, 0.082, 0.050), (x, y, z) => z + 0.026), 0.0085, BOX.leg, '#8d98b8', W.leg, { kind: HARD, shine: 0.35 }); pair(m, slab(0.097, 0.492, -0.092, 0.030, 0.036, 0.008, 0.007), 0.0070, BOX.leg, K, W.leg, { kind: HARD, shine: 0.3 }); for (const y of [0.540, 0.440]) pair(m, drum(0.097, y, -0.002, 0.0755 - (y < 0.5 ? 0.006 : 0), 0.0755, 0.009, 0.004), 0.0080, BOX.leg, K, W.leg);
      shoe(m, '#f0301f', '#ffffff'); pair(m, join(0.003, ...[0, 1, 2].map((i) => rod(0.075, 0.103 - i * 0.012, -0.050 - i * 0.026, 0.119, 0.103 - i * 0.012, -0.050 - i * 0.026, 0.0060))), 0.0060, BOX.leg, '#ffffff', W.leg); pair(m, slab(0.097, 0.118, 0.040, 0.026, 0.020, 0.012, 0.006), 0.0070, BOX.leg, '#ffffff', W.leg);
      m.add(ribbon(STAFF.chains[0], 0.120, 0.130, 0.016, 12, 0.006), (x, y) => (y < 0.665 && y > 0.635 ? '#ff5a3c' : '#ffd94a'), along(STAFF.chains[0]));             // 뒷주머니의 수건
      // 머리: 거꾸로 쓴 모자, 헤드폰
      const H = '#5a3a28', o = { kind: HAIR }; m.add(up(auto(cut(0.012, egg(0, 0.160, 0.016, 0.143, 0.150, 0.160), slab(0, 0.090, -0.145, 0.116, 0.130, 0.100, 0.05), slab(0, 0.010, -0.030, 0.22, 0.090, 0.080, 0.03)), 0.0110, BOX.head)), H, 'head', o);
      for (const [p, w] of [[[[-0.045, 0.262, -0.105], [-0.065, 0.238, -0.150], [-0.094, 0.178, -0.150]], 0.044], [[[-0.005, 0.268, -0.115], [-0.022, 0.240, -0.166], [-0.050, 0.182, -0.172]], 0.048], [[[0.025, 0.268, -0.112], [0.022, 0.236, -0.168], [0.004, 0.190, -0.176]], 0.044], [[[0.055, 0.262, -0.100], [0.070, 0.230, -0.152], [0.078, 0.176, -0.158]], 0.046], [[[-0.128, 0.170, -0.030], [-0.146, 0.110, -0.046], [-0.136, 0.045, -0.060]], 0.036], [[[0.128, 0.170, -0.030], [0.146, 0.110, -0.046], [0.136, 0.045, -0.060]], 0.036]]) m.add(up(strand(p, w, w * 0.42)), H, 'head', o);
      for (const [az, el, len, w, bow] of [[180, -22, 0.075, 0.080, [0, -0.35, 0.35]], [150, -20, 0.075, 0.075, [0.2, -0.35, 0.2]], [-150, -20, 0.080, 0.075, [-0.2, -0.35, 0.2]], [122, -16, 0.065, 0.065, [0.3, -0.35, 0]], [-122, -16, 0.065, 0.065, [-0.3, -0.35, 0]]]) m.add(up(tuft(az, el, len, w, bow, 0.5)), H, 'head', o);
      const line = (y, z) => y - 0.168 - z * -0.30, dome = egg(0, 0.170, 0.012, 0.156, 0.170, 0.172), capF = both(0.006, dome, (x, y, z) => -line(y, z)); m.add(up(auto(cut(0.008, capF, both(0.004, (x, y, z) => hypot(x * 0.95, y - 0.205) - 0.052, (x, y, z) => z + 0.05)), 0.0095, BOX.head)), V, 'head', { ao: null });
      m.add(up(auto(both(0.004, swell(dome, () => 0.0070), (x, y, z) => abs(line(y, z) - 0.010) - 0.012), 0.0066, BOX.head)), V2, 'head'); m.add(up(auto(egg(0, 0.341, 0.012, 0.013, 0.007, 0.013), 0.005, BOX.head)), V2, 'head'); for (let i = 0; i < 6; i++) { const a = (i / 6) * U.TAU + 0.52, P = (e) => [sin(a) * cos(e) * 0.1575, 0.170 + sin(e) * 0.1715, 0.012 - cos(a) * cos(e) * 0.1735]; m.add(up(cord([P(0.25), P(0.6), P(0.95), P(1.3), P(1.55)], 0.0022, 12, 4)), V2, 'head'); }
      const peak = (x, y, z) => { const k = U.sat((z - 0.10) / 0.18); return max(abs(y - (0.128 - 0.055 * k - 2.2 * x * x)) - 0.0085, hypot(x * 1.0, (z - 0.125) * 0.92) - 0.128, 0.105 - z); }; m.add(up(auto(peak, 0.0068, BOX.head)), V2, 'head', { shine: 0.05 });
      m.add(up(cord([[-0.160, 0.125, 0.006], [-0.176, 0.215, 0.004], [-0.128, 0.322, 0.004], [0, 0.366, 0.006], [0.128, 0.322, 0.004], [0.176, 0.215, 0.004], [0.160, 0.125, 0.006]], 0.0125, 28, 8)), K, 'head', { kind: HARD, shine: 0.35 });
      for (const s of [-1, 1]) { m.add(up(auto(turn(drum(s * 0.165, 0.118, 0.012, 0.047, 0.047, 0.018, 0.010), 0, 0, PI / 2, s * 0.165, 0.118, 0.012), 0.0078, BOX.head)), K, 'head', { kind: HARD, shine: 0.4 }); m.add(up(auto(turn(drum(s * 0.185, 0.118, 0.012, 0.028, 0.028, 0.004, 0.002), 0, 0, PI / 2, s * 0.185, 0.118, 0.012), 0.0062, BOX.head)), V, 'head', { kind: HARD, shine: 0.5 }); }
      m.add(up(cord([[-0.172, 0.090, -0.010], [-0.168, 0.045, -0.070], [-0.120, 0.022, -0.128], [-0.062, 0.030, -0.156]], 0.0048, 16, 6)), K, 'head', { kind: HARD }); m.add(up(auto(egg(-0.054, 0.032, -0.160, 0.016, 0.012, 0.012), 0.005, BOX.head)), K, 'head');
    },
    back: { col: '#11a99a', at: (u, v) => { const x = (u - 0.5) * 0.250, y = 1.300 + (v - 0.5) * 0.128, T = swell(chest(), (a, b, c) => 0.027 + 0.004 * sm(1.16, 1.06, b) + 0.0035 * sin(b * 52) * sm(0.02, 0.06, c)); return [x, y, faceZ(T, x, y, true) + 0.0035]; } },
    face: { skin: '#ffc99c', iris: ['#3a1c0e', '#8a5230', '#d39a62'], brow: '#4a2d1e', lash: '#22161a', up: 0.0230, lo: 0.0155, wide: 0.0300, tilt: 0.0010, brows: 1.25, size: 1.14, plaster: true },
  };

  // ── 감독 ────────────────────────────────────────────────────
  const BOSS = {
    chains: [],
    build(m) {
      const O = '#ff6a3c', K = '#1c2438', T = join(0.06, chest(1.10), egg(0, 1.19, -0.020, 0.146, 0.130, 0.135)); headSkin(m, '#f7bf93'); m.add(auto(between(swell(T, () => 0.006), 1.00, 1.55), 0.0125, BOX.body), '#f4f1ea', W.torso, { ao: T }); m.add(auto(hips, 0.0125, BOX.body), '#cdbb95', 'tilt');
      const puff = between(swell(T, (x, y) => 0.030 + 0.012 * abs(sin((y - 1.02) * 32))), 1.03, 1.560, 0.016); m.add(auto(cut(0.01, puff, (x, y, z) => max(abs(x) - lerp(0.03, 0.075, sm(1.1, 1.5, y)), z + 0.01), mirror((x, y, z) => hypot(x - 0.24, (y - 1.465) * 0.8, z * 0.8) - 0.066)), 0.0115, BOX.body), O, W.torso, { ao: T, shine: 0.1 }); belt(m, '#6b4a35', '#d8b15a');
      pair(m, sleeve(1.05, 1.03), 0.0115, BOX.arm, '#f4f1ea', W.arm); pair(m, rod(0.222, 1.05, 0, 0.222, 0.95, 0, 0.037, 0.030), 0.0105, BOX.arm, '#f7bf93', W.arm, { kind: SKIN }); pair(m, fist, 0.0070, HANDBOX, '#f7bf93', W.arm, { kind: SKIN }); pair(m, pants(1.1, 0.10), 0.0125, BOX.leg, '#cdbb95', W.leg); shoe(m, '#6b4a35', '#efe6d2');
      const line = (y, z) => y - 0.185 + z * 0.10, dome = egg(0, 0.172, 0.012, 0.156, 0.165, 0.171); m.add(up(auto(both(0.006, dome, (x, y, z) => -line(y, z)), 0.0100, BOX.head)), K, 'head'); m.add(up(auto((x, y, z) => max(abs(y - (0.196 - 0.25 * max(0, -z - 0.15) - 2.0 * x * x)) - 0.0085, hypot(x, (z + 0.135) * 0.92) - 0.128, z + 0.125), 0.0068, BOX.head)), K, 'head'); m.add(up(auto(slab(0, 0.235, -0.150, 0.040, 0.022, 0.012, 0.004), 0.0070, BOX.head)), '#ffd02e', 'head');
      m.add(up(auto(cut(0.012, egg(0, 0.158, 0.018, 0.142, 0.148, 0.158), slab(0, 0.090, -0.145, 0.120, 0.130, 0.115, 0.05), slab(0, 0.010, -0.030, 0.22, 0.090, 0.080, 0.03)), 0.0115, BOX.head)), '#3b3230', 'head', { kind: HAIR });
      for (const s of [-1, 1]) m.add(up(auto(turn(slab(s * 0.053, 0.118, -0.150, 0.041, 0.027, 0.009, 0.007), 0, s * -0.34, 0, 0, 0.118, -0.150), 0.0065, BOX.head)), '#14151d', 'head', { kind: HARD, shine: 0.9 }); m.add(up(cord([[-0.142, 0.128, 0.02], [-0.112, 0.128, -0.10], [0, 0.128, -0.158], [0.112, 0.128, -0.10], [0.142, 0.128, 0.02]], 0.0055, 20, 6)), '#14151d', 'head', { kind: HARD });
      for (const s of [-1, 1]) m.add(up(strand([[0, 0.064, -0.150], [s * 0.026, 0.060, -0.150], [s * 0.052, 0.046, -0.132]], 0.018, 0.012, [0, 1, 0], 6)), '#3b3230', 'head', { kind: HAIR }); m.add(up(strand([[0, 0.012, -0.112], [0, -0.012, -0.118], [0, -0.045, -0.112]], 0.034, 0.022, [0, 0, -1], 6)), '#3b3230', 'head', { kind: HAIR });
      // 확성기
      const horn = (list, c, o) => { for (const g of list) m.add(place(geo(g), { p: [0.222, 0.880, -0.060], r: [-PI / 2, 0, 0] }), c, 'eR', { kind: HARD, shine: 0.4, ...o }); }; horn([new THREE.CylinderGeometry(0.135, 0.040, 0.24, 24, 1, true).translate(0, 0.20, 0)], '#f6f7fa'); horn([new THREE.CylinderGeometry(0.040, 0.134, 0.24, 24, 1, true).scale(-1, -1, 1).translate(0, 0.199, 0)], '#c9ced8'); horn([new THREE.TorusGeometry(0.136, 0.010, 8, 26).rotateX(PI / 2).translate(0, 0.32, 0), new THREE.CylinderGeometry(0.046, 0.046, 0.12, 16).translate(0, 0.03, 0)], O);
    },
    face: { skin: '#f7bf93', iris: ['#111111', '#333333', '#888888'], brow: '#3b3230', lash: '#1b1a22', up: 0.016, lo: 0.010, wide: 0.026, tilt: 0, brows: 1.4, bare: true },
  };

  // ── 스승님의 환영 ─────────────────────────────────────────────
  const SAGE = {
    chains: [],
    build(m) {
      const L = '#ffffff', ROBE = '#8d9ac6', FACE_ = '#f3cfa8', T = chest(1.05); headSkin(m, FACE_); const robe = swell(join(0.08, T, (x, y, z) => { const t = U.sat((1.35 - y) / 1.3), a = Math.atan2(x, z); return max(hypot(x, z * 1.15) - lerp(0.15, 0.36, t) - 0.012 * t * sin(a * 11), max(y - 1.35, 0.02 - y)) * 0.8; }), () => 0.012); m.add(auto(robe, 0.016, [-0.5, -0.05, -0.45, 0.5, 1.7, 0.45]), ROBE, W.torso);
      pair(m, join(0.03, egg(0.205, 1.49, 0, 0.075, 0.078, 0.072), rod(0.215, 1.48, 0, 0.222, 1.0, 0, 0.062, 0.098)), 0.013, BOX.arm, ROBE, W.arm); pair(m, open(0.35), 0.0075, HANDBOX, FACE_, W.arm);
      m.add(up(auto((x, y, z) => { const r = hypot(x, z - 0.01); return max(y - (0.385 - r * 0.62), (0.365 - r * 0.62) - y, r - 0.335) * 0.8; }, 0.0100, [-0.42, 0.05, -0.42, 0.42, 0.45, 0.42])), (x, y, z) => { const r = hypot(x, z - 0.01), a = Math.atan2(x, z); return r > 0.318 || abs(r - 0.19) < 0.008 ? '#6b4a24' : (Math.floor((a / PI) * 22) & 1) ? '#c79a55' : '#b98a47'; }, 'head'); for (let i = 0; i < 13; i++) { const u = i / 12 - 0.5; m.add(up(strand([[u * 0.17, 0.052 - abs(u) * -0.06, -0.135 + abs(u) * 0.10], [u * 0.22, -0.06, -0.165 + abs(u) * 0.10], [u * 0.17, -0.22 - (0.25 - u * u) * 0.35, -0.150], [u * 0.06, -0.34 - (0.25 - u * u) * 0.6, -0.130]], 0.046, 0.026, [0, 0, -1], 12)), L, 'head', { kind: HAIR }); } for (const s of [-1, 1]) m.add(up(strand([[s * 0.022, 0.150, -0.152], [s * 0.070, 0.158, -0.140], [s * 0.120, 0.118, -0.108], [s * 0.140, 0.040, -0.098]], 0.020, 0.012, [0, 1, -0.4], 9)), L, 'head', { kind: HAIR });
    },
    face: { skin: '#f3cfa8', iris: ['#2c2a3c', '#4a4560', '#8f8ab0'], brow: '#ffffff', lash: '#2a2036', up: 0.016, lo: 0.010, wide: 0.028, tilt: 0, brows: 0, ghost: true },
  };

  // ── 얼굴 그림 ───────────────────────────────────────────────
  const faces = new Map(), PX = 512;
  function face(kind, key, st) {
    const id = key + kind; if (faces.has(id)) return faces.get(id);
    const c = document.createElement('canvas'); c.width = c.height = PX; const g = c.getContext('2d'), s = PX / FACE, X = (x) => (x / FACE + 0.5) * PX, Y = (y) => (1 - (y + 0.03) / FACE) * PX; g.fillStyle = st.skin; g.fillRect(0, 0, PX, PX); g.lineCap = g.lineJoin = 'round';
    const P = (...a) => { g.beginPath(); a.forEach((q, i) => (i ? (q.length === 2 ? g.lineTo(X(q[0]), Y(q[1])) : q.length === 4 ? g.quadraticCurveTo(X(q[0]), Y(q[1]), X(q[2]), Y(q[3])) : g.bezierCurveTo(X(q[0]), Y(q[1]), X(q[2]), Y(q[3]), X(q[4]), Y(q[5]))) : g.moveTo(X(q[0]), Y(q[1])))); };
    const fill = (col, a = 1) => { g.globalAlpha = a; g.fillStyle = col; g.fill(); g.globalAlpha = 1; }, line = (col, w, a = 1) => { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w * s; g.stroke(); g.globalAlpha = 1; }, EY = 0.112, EX = 0.0535, warm = st.ghost ? '#8fa6d8' : st.mark ? '#b58fc9' : '#e58f6c';
    /** 눈. lid: 뜬 정도, drop: 눈꼬리 높이 더하기, look: 시선 */
    const eye = (q, lid = 1, drop = 0, look = [0, 0], iris = 1) => {
      const cx = q * EX, w = st.wide, u = st.up * lid, l = st.lo * (0.55 + 0.45 * lid), t = st.tilt + drop, I = [cx - q * w * 0.92, EY - 0.0035 - t * 0.35], O = [cx + q * w, EY + t], top = [cx - q * w * 0.60, EY + u * 1.18, cx + q * w * 0.45, EY + u * 1.32 + t * 0.4, ...O], bot = [cx + q * w * 0.62, EY - l * 1.25 + t * 0.3, cx - q * w * 0.45, EY - l * 1.30, ...I];
      g.save(); P(I, top, bot); fill('#ffffff'); g.clip(); const ix = cx - q * 0.0025 + look[0], iy = EY + 0.0015 + look[1], rx = 0.0148 * iris * (st.size || 1), ry = 0.0205 * iris * (st.size || 1), G = g.createLinearGradient(0, Y(iy + ry), 0, Y(iy - ry)); G.addColorStop(0, st.iris[0]); G.addColorStop(0.42, st.iris[1]); G.addColorStop(1, st.iris[2]);
      const disc = (x, y, a, b, col, al = 1) => { g.globalAlpha = al; g.fillStyle = col; g.beginPath(); g.ellipse(X(x), Y(y), a * s, b * s, 0, 0, 7); g.fill(); g.globalAlpha = 1; }; disc(ix, iy, rx, ry, st.iris[0]); g.fillStyle = G; g.beginPath(); g.ellipse(X(ix), Y(iy), (rx - 0.0017) * s, (ry - 0.0017) * s, 0, 0, 7); g.fill();
      if (st.slit) disc(ix, iy, 0.0030, ry * 0.72, '#12040c'); else disc(ix, iy + 0.001, rx * 0.42, ry * 0.46, '#1a0d10'); disc(ix, iy - ry * 0.55, rx * 0.55, ry * 0.22, st.iris[2], 0.55); g.globalAlpha = 0.34; g.fillStyle = '#3b3f78'; g.fillRect(X(cx) - 0.05 * s, Y(EY + 0.05), 0.1 * s, (0.05 - u * 0.62) * s); g.globalAlpha = 1; disc(ix - 0.0055, iy + ry * 0.42, 0.0045, 0.0055, '#ffffff'); disc(ix + 0.0058, iy - ry * 0.38, 0.0020, 0.0024, '#ffffff', 0.95); g.restore();
      const h = 0.0072; P([I[0] - q * 0.001, I[1]], top, [O[0] + q * 0.0080, O[1] + 0.0065 + t * 0.3], [cx + q * w * 0.55, EY + u * 1.32 + h * 1.25 + t * 0.4, cx - q * w * 0.05, EY + u * 1.06 + h * 0.9], [cx - q * w * 0.72, EY + u * 0.95 + h * 0.4, I[0] - q * 0.001, I[1]]); fill(st.lash); P(O, [cx + q * w * 0.62, EY - l * 1.25 + t * 0.3, cx + q * w * 0.05, EY - l * 1.02]); line(st.lash, 0.0017, 0.85); if (lid > 0.5) { P([cx - q * w * 0.55, EY + u + 0.0125], [cx + q * w * 0.25, EY + u * 1.1 + 0.0165 + t * 0.4, cx + q * w * 0.95, EY + t + 0.0135]); line(warm, 0.0015, 0.8); }
      if (st.mark) { P([cx + q * w * 0.35, EY - l - 0.004], [cx + q * w * 0.62, EY - l - 0.022], [cx + q * w * 0.20, EY - l - 0.040], [cx + q * w * 0.34, EY - l - 0.018]); fill(st.mark, 0.9); }
    };
    const shut = (q, up_ = 1, w = 0.0052) => { const cx = q * EX, W = st.wide * 0.95; P([cx - q * W, EY - 0.002], [cx, EY + 0.019 * up_, cx + q * W, EY - 0.001]); line(st.lash, w); };
    const brow = (q, a, b, bow = 0.004, k = 1) => { if (!st.brows) return; const x0 = q * (EX - 0.030), x1 = q * (EX + 0.034), h = 0.0082 * st.brows * k; P([x0, EY + a], [q * (EX + 0.004), EY + (a + b) / 2 + bow + h * 0.4, x1, EY + b], [q * (EX + 0.006), EY + (a + b) / 2 + bow - h * 0.9, x0 + q * 0.0015, EY + a - h]); fill(st.brow); };
    const two = (fn) => { fn(-1); fn(1); }, MY = 0.045, lip = st.ghost ? '#5b75b5' : st.mark ? '#6d2f52' : '#8a3a30', ink = '#241620';
    const mouth = (w, h, y = MY, teeth = 1) => { P([-w, y + h * 0.35], [0, y + h * 0.75, w, y + h * 0.35], [w * 0.92, y - h * 0.95, 0, y - h, ], [-w * 0.92, y - h * 0.95, -w, y + h * 0.35]); g.save(); fill('#6e1a28'); g.clip(); g.fillStyle = '#ef7d7d'; g.beginPath(); g.ellipse(X(0), Y(y - h * 0.85), w * 0.62 * s, h * 0.55 * s, 0, 0, 7); g.fill(); if (teeth) { g.fillStyle = '#ffffff'; g.fillRect(X(-w), Y(y + h), 2 * w * s, h * 0.78 * s); if (teeth > 1) g.fillRect(X(-w), Y(y - h * 0.55), 2 * w * s, h * s); } g.restore(); line(ink, 0.0022); };
    const curve = (x0, y0, cx, cy, x1, y1, w = 0.0030) => { P([x0, y0], [cx, cy, x1, y1]); line(ink, w); };
    // 코 그림자, 볼
    P([-0.0045, 0.0725], [0.0005, 0.0690, 0.0050, 0.0735]); line(warm, 0.0018, 0.9); if (!st.ghost && !st.mark) two((q) => { const G = g.createRadialGradient(X(q * 0.078), Y(0.074), 0, X(q * 0.078), Y(0.074), 0.024 * s); G.addColorStop(0, 'rgba(255,120,90,.26)'); G.addColorStop(1, 'rgba(255,120,90,0)'); g.fillStyle = G; g.fillRect(X(q * 0.078) - 0.03 * s, Y(0.104), 0.06 * s, 0.06 * s); });
    const B = { 화: [0.0200, 0.0400], 평: [0.0310, 0.0370], 슬: [0.0420, 0.0300], 놀: [0.0440, 0.0420] };
    if (st.bare) { two((q) => brow(q, kind === 'panic' ? 0.040 : 0.030, 0.034)); if (kind === 'shout' || kind === 'panic') mouth(0.020, 0.016, 0.036); else curve(-0.020, 0.037, 0, 0.031, 0.020, 0.039); }
    else switch (kind) {
      case 'angry': two((q) => { eye(q, 0.92, 0.0015); brow(q, ...B.화, 0.002, 1.15); }); P([-0.0045, 0.1265], [-0.0065, 0.1385]); line(warm, 0.0018, 0.9); P([0.0045, 0.1265], [0.0065, 0.1385]); line(warm, 0.0018, 0.9); P([-0.017, 0.045], [-0.006, 0.0495, 0.002, 0.0475], [0.012, 0.0450, 0.018, 0.0420]); line(ink, 0.0032); break;
      case 'smirk': two((q) => { eye(q, 0.78, 0); brow(q, q > 0 ? 0.031 : 0.019, q > 0 ? 0.043 : 0.036, 0.004); }); P([-0.014, 0.044], [0.006, 0.0360, 0.026, 0.0545]); line(ink, 0.0032); P([0.026, 0.0545], [0.0295, 0.0560]); line(ink, 0.0024); break;
      case 'shout': two((q) => { eye(q, 1.06, 0.001, [0, 0], 0.86); brow(q, 0.0175, 0.0430, 0.001, 1.2); }); P([-0.0045, 0.1265], [-0.0070, 0.1400]); line(warm, 0.0018); P([0.0045, 0.1265], [0.0070, 0.1400]); line(warm, 0.0018); mouth(0.0235, 0.0205, 0.040, 2); break;
      case 'hurt': two((q) => { P([q * (EX + 0.024), EY + 0.017], [q * (EX - 0.016), EY + 0.001], [q * (EX + 0.024), EY - 0.014]); line(st.lash, 0.0050); brow(q, 0.026, 0.034, -0.002); }); mouth(0.0200, 0.0135, 0.041, 2); break;
      case 'sad': two((q) => { eye(q, 0.86, -0.0035, [0, -0.002], 1.06); brow(q, ...B.슬, 0.001); P([q * (EX + 0.010), EY - 0.017], [q * (EX + 0.019), EY - 0.042, q * (EX + 0.010), EY - 0.047], [q * (EX + 0.001), EY - 0.042, q * (EX + 0.010), EY - 0.017]); fill('#a9e1ff'); line('#4c9fe0', 0.0014); }); curve(-0.015, 0.0395, 0, 0.0485, 0.015, 0.0395); break;
      case 'tired': two((q) => { shut(q, -0.55); brow(q, 0.0380, 0.0285, 0.002); P([q * (EX - 0.014), EY - 0.021], [q * EX, EY - 0.026, q * (EX + 0.016), EY - 0.020]); line(warm, 0.0016, 0.8); }); mouth(0.0135, 0.0100, 0.042, 0); break;
      case 'blank': two((q) => { g.fillStyle = st.lash; g.beginPath(); g.ellipse(X(q * EX), Y(EY), 0.0065 * s, 0.0095 * s, 0, 0, 7); g.fill(); P([q * (EX - 0.014), EY + 0.036], [q * (EX + 0.014), EY + 0.036]); line(st.brow, 0.0050); }); curve(-0.010, 0.043, 0, 0.043, 0.010, 0.043); break;
      case 'focus': eye(-1, 0.95, 0.001); brow(-1, 0.0230, 0.0375, 0.002); shut(1, 0.45, 0.0056); P([EX - 0.022, EY + 0.012], [EX - 0.030, EY + 0.016]); line(warm, 0.0016); brow(1, 0.0200, 0.0290, 0.000); curve(-0.015, 0.0430, 0, 0.0470, 0.016, 0.0455); break;
      case 'panic': two((q) => { const x = X(q * EX), y = Y(EY); g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(x, y, 0.0275 * s, 0.0265 * s, 0, 0, 7); g.fill(); line(st.lash, 0.0036); g.fillStyle = st.iris[0]; g.beginPath(); g.arc(x, y, 0.0052 * s, 0, 7); g.fill(); brow(q, ...B.놀, 0.003); }); P([-0.024, 0.049], [-0.012, 0.056], [0, 0.050], [0.012, 0.056], [0.024, 0.049], [0.021, 0.024], [0.010, 0.030], [0, 0.024], [-0.010, 0.030], [-0.021, 0.024], [-0.024, 0.049]); fill('#6e1a28'); line(ink, 0.0026); P([0.104, 0.160], [0.114, 0.140, 0.106, 0.136], [0.098, 0.140, 0.104, 0.160]); fill('#a9e1ff'); line('#4c9fe0', 0.0014); break;
      case 'relief': two((q) => { shut(q, 0.95); brow(q, 0.0370, 0.0340, 0.005); }); P([-0.017, 0.0485], [0, 0.0330, 0.017, 0.0485]); line(ink, 0.0032); break;
      case 'shades': two((q) => { P([q * 0.012, EY + 0.020], [q * 0.094, EY + 0.016], [q * 0.086, EY - 0.018], [q * 0.024, EY - 0.021], [q * 0.012, EY + 0.020]); fill('#20305e'); }); P([-0.02, EY + 0.018], [0.02, EY + 0.018]); line('#20305e', 0.006); mouth(0.0190, 0.0130, 0.042, 1); break;
    }
    if (st.plaster) { g.save(); g.translate(X(0.076), Y(0.080)); g.rotate(-0.35); g.fillStyle = '#f7e2b8'; g.strokeStyle = '#d8a56e'; g.lineWidth = 0.0012 * s; g.beginPath(); g.roundRect(-0.016 * s, -0.0062 * s, 0.032 * s, 0.0124 * s, 0.0055 * s); g.fill(); g.stroke(); g.fillStyle = '#ecc894'; g.fillRect(-0.0055 * s, -0.0062 * s, 0.011 * s, 0.0124 * s); g.restore(); }
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; faces.set(id, t); return t;
  }
  /** 옷에 붙는 글씨 */
  function mark(text, bg, fg) { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 512, 256); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '196px "Black Han Sans","Malgun Gothic",sans-serif'; g.fillText(text, 256, 138, 492); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; }

  // ── 방송 카메라 ───────────────────────────────────────────────
  function camera(m) {
    const D = '#23283a', L = '#4a5370', o = { kind: HARD, shine: 0.45 }, add = (f, c, res = 0.0075, e = o) => m.add(auto(f, res, [-0.30, -0.25, -0.72, 0.30, 0.38, 0.52]), c, 'cam', e), cz = (x, y, z0, z1, r0, r1 = r0) => (px, py, z) => { const t = U.sat((z - z0) / (z1 - z0)); return max(hypot(px - x, py - y) - lerp(r0, r1, t), max(z0 - z, z - z1)); }, soft = (f, r) => (x, y, z) => f(x, y, z) - r;
    add(slab(0, 0.005, 0.010, 0.092, 0.112, 0.215, 0.022), D); add(slab(0, 0.075, 0.020, 0.097, 0.020, 0.180, 0.008), L); add(slab(0, -0.118, 0.060, 0.080, 0.022, 0.150, 0.014), '#151824', 0.0085, { shine: 0.1 }); add(slab(0, 0.000, 0.275, 0.078, 0.092, 0.060, 0.016), L); add(slab(0, 0.000, 0.350, 0.062, 0.072, 0.024, 0.010), D); add(slab(0.040, 0.050, 0.376, 0.010, 0.010, 0.004, 0.002), '#4dff7c', 0.005, { kind: GLOW });
    add(soft(cz(0, 0.005, -0.300, -0.190, 0.070, 0.082), 0.006), D); add(soft(cz(0, 0.005, -0.255, -0.232, 0.084), 0.005), L); add(soft(cz(0, 0.005, -0.400, -0.300, 0.066, 0.066), 0.006), D); for (const z of [-0.325, -0.375]) add(join(0, ...Array.from({ length: 18 }, (_, i) => rod(cos(i / 18 * U.TAU) * 0.0715, 0.005 + sin(i / 18 * U.TAU) * 0.0715, z - 0.010, cos(i / 18 * U.TAU) * 0.0715, 0.005 + sin(i / 18 * U.TAU) * 0.0715, z + 0.010, 0.0062)), ring2(0, 0.005, z, 0.069, 0.009)), '#171a26', 0.0062);
    add(cut(0.004, slab(0, 0.005, -0.475, 0.112, 0.088, 0.072, 0.014), slab(0, 0.005, -0.520, 0.096, 0.072, 0.080, 0.008)), D); m.add(place(geo(new THREE.SphereGeometry(0.066, 24, 8, 0, U.TAU, 0, 0.9)), { p: [0, 0.005, -0.382], r: [-PI / 2, 0, 0] }), '#2b4f9e', 'cam', { kind: HARD, shine: 1 }); add(soft(cz(0, 0.005, -0.4290, -0.4275, 0.030), 0.001), '#8fc8ff', 0.0060, { kind: GLOW });
    add(join(0.012, rod(0, 0.185, -0.120, 0, 0.185, 0.150, 0.0145), rod(0, 0.185, -0.120, 0, 0.095, -0.150, 0.0125), rod(0, 0.185, 0.150, 0, 0.095, 0.170, 0.0125)), D); add(rod(0, 0.186, -0.060, 0, 0.186, 0.100, 0.0185), '#151824', 0.0075, { shine: 0.1 });
    add(swell(rod(0.128, 0.128, -0.380, 0.128, 0.128, -0.185, 0.036, 0.034), (x, y, z) => 0.0035 * sin(x * 190) * sin(y * 190) * sin(z * 150)), '#7f8aa8', 0.0085, { shine: 0 }); add(rod(0.128, 0.128, -0.18, 0.128, 0.128, -0.05, 0.013), D, 0.0065); add(join(0.004, rod(0.128, 0.128, -0.10, 0.075, 0.090, -0.10, 0.008), ring2(0.128, 0.128, -0.10, 0.020, 0.006)), D, 0.0060);
    add(join(0.006, slab(-0.150, 0.055, -0.150, 0.032, 0.030, 0.050, 0.010), rod(-0.090, 0.055, -0.140, -0.150, 0.055, -0.140, 0.014)), D); add(soft(cz(-0.150, 0.055, -0.098, -0.060, 0.030, 0.038), 0.005), '#151824', 0.0075, { shine: 0 }); add(cut(0.003, slab(-0.150, 0.055, -0.212, 0.030, 0.024, 0.012, 0.004), slab(-0.150, 0.055, -0.224, 0.024, 0.018, 0.010, 0.002)), '#151824'); add(slab(-0.095, -0.010, 0.040, 0.0035, 0.044, 0.075, 0.003), '#eef2f7', 0.0062, { shine: 0.2 }); add(slab(-0.099, 0.012, 0.040, 0.002, 0.010, 0.055, 0.001), '#f0301f', 0.0050); for (let i = 0; i < 3; i++) add(slab(-0.0955, 0.052, -0.120 + i * 0.032, 0.004, 0.0085, 0.0085, 0.003), ['#ff8a1e', '#dfe5ee', '#dfe5ee'][i], 0.0045);
    add(join(0.010, rod(0.098, -0.050, -0.250, 0.110, -0.075, -0.205, 0.020), rod(0.098, -0.010, -0.270, 0.098, -0.060, -0.250, 0.016)), '#151824', 0.0075, { shine: 0.1 }); m.add(cord([[0.02, 0.03, 0.375], [0.05, -0.04, 0.42], [0.02, -0.12, 0.34], [0.03, -0.14, 0.24]], 0.0075, 18, 6), '#151824', 'cam', o);
  }
  const ring2 = (x, y, z, R, r) => (a, b, c) => hypot(hypot(a - x, b - y) - R, c - z) - r;

  return { Mold, HERO, VILL, STAFF, BOSS, SAGE, face, mark, camera, faceZ, coarse: (k) => { grain = k; } };
})();
