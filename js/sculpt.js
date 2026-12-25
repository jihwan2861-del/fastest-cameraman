'use strict';
/*
  빚기.
  공, 막대, 상자를 찰흙처럼 이어 붙인 모양을 매끈한 면으로 바꿔 줍니다. 캐릭터의 몸과 옷, 자동차를 이걸로 만듭니다.
  모양은 "그 점에서 표면까지의 거리"를 돌려주는 함수입니다. 안쪽이면 음수입니다.
*/
const Sculpt = (() => {
  const { sqrt, abs, min, max, cos, sin } = Math;
  const ball = (cx, cy, cz, r) => (x, y, z) => { x -= cx; y -= cy; z -= cz; return sqrt(x * x + y * y + z * z) - r; };
  const egg = (cx, cy, cz, rx, ry, rz) => (x, y, z) => {
    const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k = sqrt(a * a + b * b + c * c), p = a / rx, q = b / ry, r = c / rz, m = sqrt(p * p + q * q + r * r);
    return m < 1e-9 ? -min(rx, ry, rz) : (k * (k - 1)) / m;
  };
  /** 양 끝 굵기가 다른 막대 */
  const rod = (ax, ay, az, bx, by, bz, ra, rb = ra) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = dx * dx + dy * dy + dz * dz || 1e-9;
    return (x, y, z) => { x -= ax; y -= ay; z -= az; let h = (x * dx + y * dy + z * dz) / L; h = h < 0 ? 0 : h > 1 ? 1 : h; const a = x - dx * h, b = y - dy * h, c = z - dz * h; return sqrt(a * a + b * b + c * c) - ra - (rb - ra) * h; };
  };
  const slab = (cx, cy, cz, hx, hy, hz, r = 0) => (x, y, z) => {
    const a = abs(x - cx) - hx + r, b = abs(y - cy) - hy + r, c = abs(z - cz) - hz + r, p = max(a, 0), q = max(b, 0), s = max(c, 0);
    return sqrt(p * p + q * q + s * s) + min(max(a, b, c), 0) - r;
  };
  /** 세워진 원통. rx와 rz가 다르면 타원 기둥, r2를 주면 위쪽 굵기 배율 */
  const drum = (cx, cy, cz, rx, rz, hh, round = 0, top = 1) => (x, y, z) => {
    const t = (y - cy) / (2 * hh) + 0.5, k = 1 + (top - 1) * (t < 0 ? 0 : t > 1 ? 1 : t), a = (x - cx) / (rx * k), c = (z - cz) / (rz * k), m = sqrt(a * a + c * c), s = min(rx, rz) * k, d = (m - 1) * (m > 1e-6 ? s * (1 + (max(rx, rz) / min(rx, rz) - 1) * (rx > rz ? abs(a) : abs(c)) / m) : s) + round, e = abs(y - cy) - hh + round;
    const p = max(d, 0), q = max(e, 0); return sqrt(p * p + q * q) + min(max(d, e), 0) - round;
  };
  const ring = (cx, cy, cz, R, r, sx = 1, sz = 1) => (x, y, z) => { x = (x - cx) / sx; z = (z - cz) / sz; const q = sqrt(x * x + z * z) - R; y -= cy; return (sqrt(q * q + y * y) - r) * min(sx, sz); };
  /** 부드럽게 합치기. k는 이음매가 녹는 폭 */
  const join = (k, ...f) => { const n = f.length; return k <= 0 ? (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < n; i++) { const e = f[i](x, y, z); if (e < d) d = e; } return d; } : (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < n; i++) { const e = f[i](x, y, z), h = max(k - abs(d - e), 0) / k; d = min(d, e) - h * h * k * 0.25; } return d; }; };
  const cut = (k, a, ...b) => { const c = join(0, ...b); return (x, y, z) => { const d = a(x, y, z), e = -c(x, y, z); if (k <= 0) return max(d, e); const h = max(k - abs(d - e), 0) / k; return max(d, e) + h * h * k * 0.25; }; };
  const both = (k, a, b) => (x, y, z) => { const d = a(x, y, z), e = b(x, y, z), h = k > 0 ? max(k - abs(d - e), 0) / k : 0; return max(d, e) + h * h * k * 0.25; };
  const mirror = (f) => (x, y, z) => f(abs(x), y, z);
  /** (px, py, pz)를 중심으로 돌린다 (x → y → z 순서) */
  const turn = (f, rx, ry, rz, px = 0, py = 0, pz = 0) => {
    const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).invert().elements;
    return (x, y, z) => { x -= px; y -= py; z -= pz; return f(e[0] * x + e[4] * y + e[8] * z + px, e[1] * x + e[5] * y + e[9] * z + py, e[2] * x + e[6] * y + e[10] * z + pz); };
  };
  const move = (f, dx, dy, dz) => (x, y, z) => f(x - dx, y - dy, z - dz);
  /** 표면을 fn(x, y, z)만큼 부풀린다. 옷 주름에 쓴다 */
  const swell = (f, fn) => (x, y, z) => f(x, y, z) - fn(x, y, z);
  const shell = (f, t) => (x, y, z) => abs(f(x, y, z)) - t;

  /** 거리 함수를 면으로. lo, hi: 상자 범위, s: 칸 크기 */
  function mesh(f, lo, hi, s) {
    const nx = Math.ceil((hi[0] - lo[0]) / s) + 2, ny = Math.ceil((hi[1] - lo[1]) / s) + 2, nz = Math.ceil((hi[2] - lo[2]) / s) + 2, g = new Float32Array(nx * ny * nz), X = (i) => lo[0] + (i - 0.5) * s, Y = (j) => lo[1] + (j - 0.5) * s, Z = (k) => lo[2] + (k - 0.5) * s, B = 4, reach = B * s * 0.5 * 1.7321 + s * 1.3, near = s * 2.7, live = [];
    for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
      const d = f(X(i + 1.5), Y(j + 1.5), Z(k + 1.5)), skip = abs(d) > reach * 1.3, K = min(nz, k + B), J = min(ny, j + B), I = min(nx, i + B);
      if (skip) { for (let c = k; c < K; c++) for (let b = j; b < J; b++) g.fill(d, (c * ny + b) * nx + i, (c * ny + b) * nx + I); continue; }
      live.push(i, j, k);
      for (let c = k; c < K; c += 2) for (let b = j; b < J; b += 2) for (let a = i; a < I; a += 2) {      // 표면에서 먼 칸은 가운데 값 하나로 때운다
        const e = f(X(a + 0.5), Y(b + 0.5), Z(c + 0.5)), far = abs(e) > near, K2 = min(K, c + 2), J2 = min(J, b + 2), I2 = min(I, a + 2);
        for (let w = c; w < K2; w++) for (let v = b; v < J2; v++) for (let u = a, q = (w * ny + v) * nx + a; u < I2; u++, q++) g[q] = far ? e : f(X(u), Y(v), Z(w));
      }
    }
    const at = new Int32Array(nx * ny * nz).fill(-1), P = [], Gr = [], sy = nx, sz = nx * ny, C = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1];
    const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    // 표면이 지나는 덩어리만 훑는다
    const each = (lo, fn) => { for (let b = 0; b < live.length; b += 3) { const i0 = live[b], j0 = live[b + 1], k0 = live[b + 2], K = min(nz - 1, k0 + B), J = min(ny - 1, j0 + B), I = min(nx - 1, i0 + B); for (let k = max(lo, k0); k < K; k++) for (let j = max(lo, j0); j < J; j++) for (let i = max(lo, i0); i < I; i++) fn(i, j, k, (k * ny + j) * nx + i); } };
    each(0, (i, j, k, q) => {
      let m = 0; for (let c = 0; c < 8; c++) if (g[q + C[c]] < 0) m |= 1 << c;
      if (m === 0 || m === 255) return;
      let x = 0, y = 0, z = 0, n = 0;
      for (const [a, b] of E) { const u = (m >> a) & 1, v = (m >> b) & 1; if (u === v) continue; const da = g[q + C[a]], t = da / (da - g[q + C[b]]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
      at[q] = P.length / 3; P.push(X(i + x / n), Y(j + y / n), Z(k + z / n));
      const a = g[q], b = g[q + 1], c = g[q + sy], d = g[q + sy + 1], e = g[q + sz], h = g[q + sz + 1], o = g[q + sz + sy], w = g[q + sz + sy + 1]; Gr.push(b + d + h + w - a - c - e - o, c + d + o + w - a - b - e - h, e + h + o + w - a - b - c - d);
    });
    const p = new Float32Array(P), nor = new Float32Array(P.length), e = s * 0.22;
    for (let v = 0; v < p.length; v += 3) {
      let x = p[v], y = p[v + 1], z = p[v + 2], a = Gr[v], b = Gr[v + 1], c = Gr[v + 2], l = sqrt(a * a + b * b + c * c) || 1; const d = max(-s, min(s, f(x, y, z))) / l; x -= a * d; y -= b * d; z -= c * d;      // 진짜 표면으로 당기고
      const q = f(x + e, y - e, z - e), r = f(x - e, y - e, z + e), t = f(x - e, y + e, z - e), u = f(x + e, y + e, z + e); a = q - r - t + u; b = t + u - q - r; c = r + u - q - t; l = sqrt(a * a + b * b + c * c) || 1; a /= l; b /= l; c /= l;      // 법선을 구한다
      p[v] = x; p[v + 1] = y; p[v + 2] = z; nor[v] = a; nor[v + 1] = b; nor[v + 2] = c;
    }
    const idx = [], face = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
    each(1, (i, j, k, q) => {
      const in_ = g[q] < 0;
      if (in_ !== g[q + 1] < 0) face(at[q - sy - sz], at[q - sz], at[q], at[q - sy], !in_);
      if (in_ !== g[q + sy] < 0) face(at[q - 1 - sz], at[q - 1], at[q], at[q - sz], !in_);
      if (in_ !== g[q + sz] < 0) face(at[q - 1 - sy], at[q - sy], at[q], at[q - 1], !in_);
    });
    return { p, n: nor, i: new Uint32Array(idx) };
  }
  /** 모양이 차지하는 범위를 대충 찾아서 면으로 만든다 */
  function auto(f, s, box = [-1.2, -0.3, -1, 1.2, 2.6, 1]) {
    const c = max(0.05, s * 3); let lo = [9, 9, 9], hi = [-9, -9, -9];
    for (let z = box[2]; z <= box[5]; z += c) for (let y = box[1]; y <= box[4]; y += c) for (let x = box[0]; x <= box[3]; x += c) if (f(x, y, z) < c * 0.95) { lo = [min(lo[0], x), min(lo[1], y), min(lo[2], z)]; hi = [max(hi[0], x), max(hi[1], y), max(hi[2], z)]; }
    if (hi[0] < lo[0]) return { p: new Float32Array(0), n: new Float32Array(0), i: new Uint32Array(0) };
    return mesh(f, lo.map((v) => v - c), hi.map((v) => v + c), s);
  }
  /** 왼쪽을 오른쪽으로 뒤집은 복사본 */
  function flip(m) { const p = m.p.slice(), n = m.n.slice(), i = m.i.slice(); for (let k = 0; k < p.length; k += 3) { p[k] = -p[k]; n[k] = -n[k]; } for (let k = 0; k < i.length; k += 3) { const t = i[k + 1]; i[k + 1] = i[k + 2]; i[k + 2] = t; } return { ...m, p, n, i }; }

  /**
   * 머리카락 한 가닥: 굽은 선을 따라 끝으로 갈수록 가늘어지는 납작한 뿔.
   * pts: 지나는 점들, w: 뿌리 너비, t: 두께, out: 바깥쪽 방향
   */
  function lock(pts, w, t, out, seg = 9, sides = 8, tip = 0.02) {
    const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), p = [], n = [], idx = [], O = new THREE.Vector3(...out), c = new THREE.Vector3(), T = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3();
    for (let j = 0; j <= seg; j++) {
      const u = j / seg, k = max(tip, Math.pow(1 - u, 0.72) * (0.72 + 1.1 * u * (1 - u))); curve.getPoint(u, c); curve.getTangent(u, T); S.crossVectors(T, O).normalize(); N.crossVectors(S, T).normalize();
      for (let i = 0; i < sides; i++) { const a = (i / sides) * U.TAU, x = cos(a), y = sin(a), ex = Math.sign(x) * Math.pow(abs(x), 0.9) * w * 0.5 * k, ey = Math.sign(y) * Math.pow(abs(y), 1.25) * t * 0.5 * k; p.push(c.x + S.x * ex + N.x * ey, c.y + S.y * ex + N.y * ey, c.z + S.z * ex + N.z * ey); const nx = x / w, ny = y / t, l = Math.hypot(nx, ny); n.push((S.x * nx + N.x * ny) / l, (S.y * nx + N.y * ny) / l, (S.z * nx + N.z * ny) / l); }
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + ((i + 1) % sides); idx.push(a, b + sides, b, a, a + sides, b + sides); }
    const e = p.length / 3; curve.getPoint(1, c); curve.getTangent(1, T); p.push(c.x + T.x * 0.004, c.y + T.y * 0.004, c.z + T.z * 0.004); n.push(T.x, T.y, T.z); for (let i = 0; i < sides; i++) idx.push(seg * sides + i, e, seg * sides + ((i + 1) % sides));
    return { p: new Float32Array(p), n: new Float32Array(n), i: new Uint32Array(idx) };
  }
  /** 점들을 따라가는 관: 전선, 끈, 배관 */
  function cord(pts, r, seg = 12, sides = 6, closed = false) {
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), closed), seg, r, sides, closed);
    return { p: g.attributes.position.array, n: g.attributes.normal.array, i: Uint32Array.from(g.index.array) };
  }
  const geo = (g) => ({ p: Float32Array.from(g.attributes.position.array), n: Float32Array.from(g.attributes.normal.array), i: g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i) });
  /** 자리 옮기기: p 위치, r 회전, s 크기 */
  function place(m, { p = [0, 0, 0], r = [0, 0, 0], s = 1 } = {}) {
    const S = Array.isArray(s) ? s : [s, s, s], M = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...S)), N = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(), a = m.p.slice(), b = m.n.slice();
    for (let k = 0; k < a.length; k += 3) { v.fromArray(a, k).applyMatrix4(M).toArray(a, k); v.fromArray(b, k).applyMatrix3(N).normalize().toArray(b, k); }
    return { ...m, p: a, n: b };
  }
  return { ball, egg, rod, slab, drum, ring, join, cut, both, mirror, turn, move, swell, shell, mesh, auto, flip, lock, cord, geo, place };
})();
