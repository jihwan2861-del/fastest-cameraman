'use strict';
/*
  움직이는 인형: models.js의 모형을 관절에 붙이고, 천과 머리카락을 흔들고, 표정을 바꿉니다.
  앞은 -z 방향입니다. 팔다리는 x축 회전이 +면 앞으로 올라갑니다.
*/
const Rig = (() => {
  // ── 자세 ───────────────────────────────────────────────────
  const KEYS = ['y', 'lean', 'turn', 'roll', 'spX', 'spY', 'spZ', 'hdX', 'hdY', 'hdZ', 'aLx', 'aLy', 'aLz', 'eL', 'aRx', 'aRy', 'aRz', 'eR', 'lLx', 'lLz', 'kL', 'fL', 'lRx', 'lRz', 'kR', 'fR'];
  const K = Object.fromEntries(KEYS.map((k, i) => [k, i]));
  const fill = (out, o) => { out.fill(0); for (const k in o) out[K[k]] = o[k]; return out; };
  const pose = (o) => fill(new Float32Array(KEYS.length), o);
  const swap = { L: 'R', R: 'L' };
  const mirror = (o) => {
    const r = {};
    for (const k in o) {
      const m = k.match(/^(a|e|l|k|f)([LR])(.*)$/);
      if (m) r[m[1] + swap[m[2]] + m[3]] = /[yz]/.test(m[3]) ? -o[k] : o[k];
      else r[k] = ['turn', 'roll', 'spY', 'spZ', 'hdY', 'hdZ'].includes(k) ? -o[k] : o[k];
    }
    return r;
  };
  const punch = { lean: -0.35, spY: 0.7, hdY: -0.5, aRx: 1.6, eR: 0.05, aLx: 0.5, aLz: -0.3, eL: 2, lLx: 0.95, kL: -0.7, lRx: -0.6, kR: -0.5 };
  const kick = { lean: 0.45, spX: -0.25, spY: -0.4, lRx: 1.9, kR: -0.05, lLx: -0.25, kL: -0.5, aLx: 0.9, aLz: -0.8, eL: 1.1, aRx: -0.5, aRz: 0.8, eR: 0.8 };
  const POSES = {
    guard: { lean: -0.12, spX: -0.1, hdX: 0.1, aLx: 1.05, aLz: -0.3, eL: 1.7, aRx: 0.7, aRz: 0.3, eR: 1.9, lLx: 0.6, lLz: -0.15, kL: -0.8, lRx: -0.25, lRz: 0.15, kR: -0.6 },
    hover: { aLx: 0.1, aLz: -0.5, eL: 0.6, aRx: 0.1, aRz: 0.5, eR: 0.6, lLx: 0.35, kL: -0.7, lRx: -0.1, kR: -0.35 },
    punchR: punch, punchL: mirror(punch), kickR: kick, kickL: mirror(kick),
    upper: { lean: 0.2, spY: 0.4, aRx: 2.8, eR: 0.3, aLx: 0.2, eL: 1.7, lRx: 1.2, kR: -1.7, lLx: -0.2, kL: -0.2 },
    block: { lean: 0.12, hdX: -0.25, aLx: 1.45, aLy: -0.6, eL: 1.9, aRx: 1.45, aRy: 0.6, eR: 1.9, lLx: 1, kL: -1.4, lRx: 0.4, kR: -1.1 },
    hurt: { lean: 0.7, spX: 0.4, hdX: 0.5, aLx: 0.7, aLz: -1, eL: 0.4, aRx: 0.7, aRz: 1, eR: 0.4, lLx: 1.1, kL: -0.7, lRx: 0.7, kR: -0.5 },
    dash: { lean: -1.25, hdX: 0.95, aLx: -0.75, aLz: -0.3, eL: 0.2, aRx: -0.75, aRz: 0.3, eR: 0.2, lLx: 0.05, kL: -0.25, lRx: 0.7, kR: -1.5 },
    rush: { lean: -1.15, hdX: 0.9, spY: 0.3, aRx: 2.75, eR: 0.05, aLx: -0.8, aLz: -0.35, eL: 0.4, lLx: 0.05, kL: -0.2, lRx: 0.7, kR: -1.5 },
    blast: { lean: 1.05, hdX: -0.4, aLx: 1.6, aLz: -0.5, eL: 0.2, aRx: 1.4, aRz: 0.6, eR: 0.3, lLx: 1.2, kL: -0.2, lRx: 0.95, kR: -0.5 },
    charge: { y: -0.17, lean: -0.05, spX: -0.12, hdX: 0.3, aLx: -0.1, aLz: -0.75, eL: 1.5, aRx: -0.1, aRz: 0.75, eR: 1.5, lLx: 0.6, lLz: -0.5, kL: -1, lRx: 0.35, lRz: 0.5, kR: -1 },
    draw: { y: -0.2, lean: -0.1, spY: 0.9, hdY: -0.8, aLx: 0.35, aLz: 0.5, eL: 1.3, aRx: -0.5, aRz: 0.2, eR: 1.2, lLx: 0.9, lLz: -0.3, kL: -1, lRx: -0.4, lRz: 0.3, kR: -0.6 },
    beam: { y: -0.16, lean: -0.1, spX: 0.1, hdX: 0.35, aLx: 2.1, aLz: 0.18, eL: 0.05, aRx: 2.1, aRz: -0.18, eR: 0.05, lLx: 0.95, lLz: -0.25, kL: -0.95, lRx: -0.55, lRz: 0.25, kR: -0.4 },
    raise: { spX: 0.15, hdX: -0.25, aLx: 2.8, aLz: -0.5, eL: 0.35, aRx: 2.8, aRz: 0.5, eR: 0.35, lLx: 0.2, kL: -0.4, lRx: -0.05, kR: -0.7 },
    push: { lean: -0.2, hdX: -0.35, aLx: 1.05, aLz: -0.15, eL: 0.1, aRx: 1.05, aRz: 0.15, eR: 0.1, lLx: 0.7, kL: -1, lRx: 0.1, kR: -0.8 },
    land: { y: -0.36, lean: -0.35, hdX: 0.3, aLx: 0.6, aLz: -0.5, eL: 0.6, aRx: -0.4, aRz: 0.6, eR: 0.6, lLx: 1.4, lLz: -0.2, kL: -1.8, lRx: 0.3, lRz: 0.3, kR: -1.3 },
    stand: { aLz: -0.14, eL: 0.25, aRz: 0.14, eR: 0.25, lLz: -0.06, lRz: 0.06 },
    sad: { spX: -0.2, hdX: -0.45, aLz: -0.12, eL: 0.5, aRz: 0.12, eR: 0.5, lLz: -0.08, lRz: 0.08 },
    pant: { y: -0.1, lean: -0.5, spX: -0.3, hdX: 0.35, aLx: 0.85, eL: 0.25, aLz: -0.12, aRx: 0.85, eR: 0.25, aRz: 0.12, lLx: 0.8, lLz: -0.2, kL: -0.7, lRx: 0.6, lRz: 0.2, kR: -0.6 },
    lie: { y: -0.84, lean: 1.5, aLx: 0.2, aLz: -1.3, eL: 0.4, aRx: 0.1, aRz: 1.2, eR: 0.6, lLx: 0.15, lLz: -0.3, kL: -0.35, lRx: 0.1, lRz: 0.25, kR: -0.1 },
    sit: { y: -0.8, lean: 0.3, spX: -0.25, hdX: 0.1, aLx: -0.65, aLz: -0.4, eL: 0.1, aRx: -0.65, aRz: 0.4, eR: 0.1, lLx: 1.9, lLz: -0.2, kL: -0.45, lRx: 2.4, lRz: 0.2, kR: -1.9 },
    point: { y: -0.8, lean: 0.12, spX: -0.1, spY: 0.25, hdX: 0.05, aLx: -0.65, aLz: -0.4, eL: 0.1, aRx: 1.62, eR: 0.05, lLx: 1.75, lLz: -0.2, kL: -0.45, lRx: 2.25, lRz: 0.2, kR: -1.9 },
    chair: { y: -0.42, lean: 0.05, hdX: 0.05, aLx: 0.6, aLz: -0.2, eL: 0.9, aRx: 1.5, aRz: 0.2, eR: 1.9, lLx: 1.5, lLz: -0.15, kL: -1.4, lRx: 1.5, lRz: 0.15, kR: -1.4 },
  };
  for (const k in POSES) POSES[k] = pose(POSES[k]);

  // ── 매달린 것: 목도리, 망토, 긴 머리 ────────────────────────────────
  // 사슬마다 점을 늘어놓고, 앞 점을 따라가게 하면서 바람과 무게를 준다
  const V = () => new THREE.Vector3(), A = V(), B = V(), C = V(), D = V(), G = V(), Q = new THREE.Quaternion(), QP = new THREE.Quaternion(), S3 = V(), M = new THREE.Matrix4();
  class Strands {
    constructor(fig, list) {
      this.fig = fig; this.list = list.map((c) => ({ ...c, off: V().fromArray(c.at).sub(fig.rest[c.bone]), d: V().fromArray(c.dir), P: Array.from({ length: c.n + 1 }, V), O: Array.from({ length: c.n + 1 }, V), bones: Array.from({ length: c.n }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }) }));
      this.cape = this.list.filter((c) => c.cape); this.fresh = true;
      for (const c of this.list) c.bones.forEach((b, i) => b.matrixWorld.makeTranslation(...c.at.map((v, k) => v + (c.dir[k] * c.len * i) / c.n)));
    }
    /** 몸통과 다리를 뚫고 들어온 점을 밖으로 민다 */
    push(p, a, b, r) { C.copy(b).sub(a); const h = U.sat(D.copy(p).sub(a).dot(C) / Math.max(1e-6, C.lengthSq())); D.copy(p).sub(C.multiplyScalar(h).add(a)); const l = D.length(); if (l < r && l > 1e-5) p.addScaledVector(D, r / l - 1); }
    /** gust: 바람 세기, lift: 아래에서 솟는 바람(기를 모을 때) */
    update(dt, time, gust = 1, lift = 0) {
      const f = this.fig, size = f.root.scale.x, stop = dt <= 0, h = Math.min(dt, 1 / 24), n = Math.max(1, Math.ceil(h / 0.0085)), e = h / n;
      for (const c of this.list) {
        const J = f[c.bone]; A.copy(c.off).applyMatrix4(J.matrixWorld); J.matrixWorld.decompose(S3, QP, B); G.copy(c.d).applyQuaternion(QP); c.seg = (c.len / c.n) * size; c.q = (c.q || new THREE.Quaternion()).copy(QP); c.g = (c.g || V()).copy(G);
        const go = B.copy(A).sub(c.P[0]).length();
        if (this.fresh || go > 9 * size) c.P.forEach((p, i) => { p.copy(A).addScaledVector(G, c.seg * i); c.O[i].copy(p); });
        else if (!stop) { const v = go / Math.max(dt, 1e-4), wind = 13 * size, carry = v > 0.01 ? 1 - (wind * (1 - Math.exp(-v / wind))) / v : 1; for (let i = 1; i <= c.n; i++) { c.P[i].addScaledVector(B, carry); c.O[i].addScaledVector(B, carry); } }
        c.from = (c.from || V()).copy(this.fresh || go > 9 * size ? A : c.P[0]); c.to = (c.to || V()).copy(A);
      }
      const hip = f.tilt.matrixWorld, sp = f.spine.matrixWorld;
      f.p0.set(0, -0.02, 0).applyMatrix4(hip); f.p1.set(0, 0.36, 0).applyMatrix4(sp); f.p2.setFromMatrixPosition(f.lL.matrixWorld); f.p3.setFromMatrixPosition(f.kL.matrixWorld); f.p4.setFromMatrixPosition(f.lR.matrixWorld); f.p5.setFromMatrixPosition(f.kR.matrixWorld);
      if (!stop) for (let s = 1; s <= n; s++) {
        for (const [ci, c] of this.list.entries()) {
          c.P[0].copy(c.from).lerp(c.to, s / n); const keep = Math.pow(c.hair ? 0.012 : 0.006, e), k0 = c.hair ? 24 : c.cape ? 15 : 7;
          for (let i = 1; i <= c.n; i++) {
            const p = c.P[i], o = c.O[i], u = i / c.n; A.copy(p).sub(o).multiplyScalar(keep); o.copy(p); p.add(A); p.y += (lift * u - 17) * size * e * e;
            const w = (15 + 8 * Math.sin(time * 1.3 + ci)) * gust * size * u, a = time * (c.hair ? 5.2 : 7.4) - i * 0.95 + ci * 0.55; p.x += (Math.sin(a) * 1.5 + 0.35) * w * e * e; p.z += (Math.cos(a * 0.83 + 1) * 0.8 + 0.75) * w * e * e; p.y += Math.sin(a * 1.21) * 0.8 * w * e * e;
            B.copy(c.P[i - 1]).addScaledVector(c.g, c.seg); p.lerp(B, 1 - Math.exp(-k0 * (1 - u * 0.82) * e));               // 뿌리 쪽은 원래 모양을 지키려 한다
            const r = c.hair ? 0.135 : c.cape ? 0.150 : 0.120; this.push(p, f.p0, f.p1, r * size); if (c.cape) { this.push(p, f.p2, f.p3, 0.115 * size); this.push(p, f.p4, f.p5, 0.115 * size); }
            B.copy(p).sub(c.P[i - 1]); p.copy(c.P[i - 1]).addScaledVector(B, c.seg / Math.max(1e-5, B.length()));
          }
          for (let i = 1; i < c.n; i++) c.O[i].addScaledVector(B.copy(c.P[i]).sub(c.O[i]), 0.02);
        }
        for (let k = 0; k + 1 < this.cape.length; k++) { const a = this.cape[k], b = this.cape[k + 1]; for (let i = 1; i <= a.n; i++) { const u = (i / a.n) * a.len, want = size * Math.hypot(b.at[0] - a.at[0] + (b.dir[0] - a.dir[0]) * u, 0.01); B.copy(b.P[i]).sub(a.P[i]); const l = B.length() || 1, m = ((l - want) / l) * (l > want ? 0.42 : 0.22); a.P[i].addScaledVector(B, m); b.P[i].addScaledVector(B, -m); } }
      }
      this.fresh = false;
      for (const c of this.list) for (let i = 0; i < c.n; i++) { A.copy(c.P[i + 1]).sub(c.P[i]).normalize(); Q.setFromUnitVectors(c.g, A).multiply(c.q); c.bones[i].matrixWorld.compose(c.P[i], Q, S3.setScalar(size)); }
    }
  }

  // ── 인형 ───────────────────────────────────────────────────
  const JOINTS = [['tilt', 'root', 0, 0.98, 0], ['spine', 'tilt', 0, 0.08, 0], ['head', 'spine', 0, 0.53, 0], ['aL', 'spine', -0.215, 0.44, 0], ['eL', 'aL', 0, -0.29, 0], ['aR', 'spine', 0.215, 0.44, 0], ['eR', 'aR', 0, -0.29, 0], ['lL', 'tilt', -0.095, -0.03, 0], ['kL', 'lL', 0, -0.45, 0], ['fL', 'kL', 0, -0.43, 0], ['lR', 'tilt', 0.095, -0.03, 0], ['kR', 'lR', 0, -0.45, 0], ['fR', 'kR', 0, -0.43, 0]];
  const show = (m, ...layers) => { m.layers.set(layers[0]); for (const l of layers.slice(1)) m.layers.enable(l); m.frustumCulled = false; return m; };
  const BALL = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.6);      // 크기를 미리 정해 두지 않으면 처음 보일 때 모든 점을 훑느라 끊긴다
  /** 작게 보일 때와 그림자에 쓰는 가벼운 면: 가까이 붙은 점을 하나로 묶는다 */
  function thin(g, cell) {
    const A = g.attributes, p = A.position.array, m = A.normal.array, t = A.aUv.array, I = g.index.array, cells = new Map(), to = new Uint32Array(A.position.count), keep = [], out = [], lite = new THREE.BufferGeometry();
    for (let v = 0, k = 0; v < to.length; v++, k += 3) {
      const key = (((((p[k] / cell + 128) & 255) << 16) | (((p[k + 1] / cell + 64) & 255) << 8) | ((p[k + 2] / cell + 128) & 255)) * 16) + (m[k] > 0 ? 1 : 0) + (m[k + 1] > 0 ? 2 : 0) + (m[k + 2] > 0 ? 4 : 0) + (t[k + 2] > 0.5 ? 8 : 0); let r = cells.get(key);
      if (r === undefined) { r = keep.length; keep.push(v); cells.set(key, r); } to[v] = r;
    }
    for (let k = 0; k < I.length; k += 3) { const a = to[I[k]], b = to[I[k + 1]], c = to[I[k + 2]]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
    for (const n in A) { const s = A[n].itemSize, from = A[n].array, q = new from.constructor(keep.length * s); for (let i = 0; i < keep.length; i++) for (let e = 0; e < s; e++) q[i * s + e] = from[keep[i] * s + e]; lite.setAttribute(n, new THREE.BufferAttribute(q, s)); }
    lite.setIndex(new THREE.BufferAttribute(new Uint32Array(out), 1)); return lite;
  }
  class Figure {
    constructor(spec) {
      this.spec = spec; this.root = new THREE.Group(); this.rest = {};
      for (const [k, up, x, y, z] of JOINTS) { const b = new THREE.Bone(); b.position.set(x, y, z); this[up].add(b); this[k] = b; }
      this.root.updateMatrixWorld(true); for (const [k] of JOINTS) this.rest[k] = V().setFromMatrixPosition(this[k].matrixWorld);
      for (const k of ['p0', 'p1', 'p2', 'p3', 'p4', 'p5']) this[k] = V();
      this.now = new Float32Array(KEYS.length); this.goal = new Float32Array(KEYS.length); this.strands = new Strands(this, spec.chains);
      const names = [...JOINTS.map((j) => j[0]), ...spec.chains.flatMap((c) => Array.from({ length: c.n }, (_, i) => c.name + i))], bones = [...JOINTS.map((j) => this[j[0]]), ...this.strands.list.flatMap((c) => c.bones)];
      if (!spec.geometry) { const m = new Models.Mold(names); spec.build(m); spec.geometry = m.geometry(); }
      this.skeleton = new THREE.Skeleton(bones); const id = new THREE.Matrix4(), skin = (mat, layer, g = spec.geometry) => { const m = show(new THREE.SkinnedMesh(g, mat), layer); m.bind(this.skeleton, id); m.boundingSphere = BALL; this.root.add(m); return m; };
      if (spec.face.ghost) { this.mat = ghost(); this.veil = skin(veil(), 1); this.veil.renderOrder = 1; this.mesh = skin(this.mat, 1); this.mesh.renderOrder = 2; this.line = skin(hollow(this.mat), 1); this.line.renderOrder = 3; }
      else { const g = (spec.lite = spec.lite || thin(spec.geometry, 0.021)); this.mat = Paint.toon(); this.mesh = skin(this.mat, 0); this.ink = Paint.ink(); this.line = skin(this.ink, 0); this.far = [skin(this.mat, 0, g), skin(this.ink, 0, g)]; this.caster = skin(this.mat, 2, g); this.caster.userData.cast = true; this.near(true); }
      if (spec.back) this.spine.add(backMark(spec, this.rest.spine));
      this.setFace(spec.first || 'angry');
    }
    /** 크게 보이면 자세한 면, 작게 보이면 가벼운 면 */
    near(on) { this.mesh.visible = this.line.visible = on; for (const m of this.far) m.visible = !on; }
    setFace(kind) { if (this.faceKind === kind) return; this.faceKind = kind; this.mat.uniforms.uFace.value = Models.face(kind, this.spec.id, this.spec.face); }
    /** 목표 자세로 부드럽게 움직인다. k가 클수록 빠르다. */
    ease(goal, k, dt) {
      const u = 1 - Math.exp(-k * dt), n = this.now;
      for (let i = 0; i < n.length; i++) n[i] += (goal[i] - n[i]) * u;
      this.tilt.position.y = 0.98 + n[K.y];
      this.tilt.rotation.set(n[K.lean], n[K.turn], n[K.roll], 'YZX');
      this.spine.rotation.set(n[K.spX], n[K.spY], n[K.spZ], 'YXZ');
      this.head.rotation.set(n[K.hdX], n[K.hdY], n[K.hdZ], 'YXZ');
      this.aL.rotation.set(n[K.aLx], n[K.aLy], n[K.aLz]); this.eL.rotation.x = n[K.eL];
      this.aR.rotation.set(n[K.aRx], n[K.aRy], n[K.aRz]); this.eR.rotation.x = n[K.eR];
      this.lL.rotation.set(n[K.lLx], 0, n[K.lLz]); this.kL.rotation.x = n[K.kL]; this.fL.rotation.x = n[K.fL];
      this.lR.rotation.set(n[K.lRx], 0, n[K.lRz]); this.kR.rotation.x = n[K.kR]; this.fR.rotation.x = n[K.fR];
    }
    /** 자세를 정한 뒤 부른다. 매달린 것들을 흔들고 뼈를 확정한다 */
    sway(dt, time, gust = 1, lift = 0) { this.root.updateMatrixWorld(true); this.strands.update(dt, time, gust, lift); }
    settle() { this.strands.fresh = true; }
  }
  function backMark(spec, at) {
    const nx = 10, ny = 6, P = [], N = [], T = [], I = [], c = parseInt(spec.back.col.slice(1), 16), col = [c >> 16, (c >> 8) & 255, c & 255].map((v) => Math.pow(v / 255, 2.2)), F = (a, n) => new THREE.Float32BufferAttribute(a, n), cnt = (nx + 1) * (ny + 1);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const p = spec.back.at(i / nx, j / ny); P.push(p[0] - at.x, p[1] - at.y, p[2] - at.z); T.push(i / nx, j / ny, 1); if (i < nx && j < ny) { const a = j * (nx + 1) + i, b = a + nx + 1; I.push(a, a + 1, b + 1, a, b + 1, b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', F(P, 3)); g.setAttribute('aUv', F(T, 3)); g.setAttribute('aC', F(Array.from({ length: cnt }, () => col).flat(), 3)); g.setAttribute('aFx', F(Array.from({ length: cnt }, () => [1, 0, 0]).flat(), 3)); g.setIndex(I); g.computeVertexNormals();
    const m = Paint.toon(); m.uniforms.uFace.value = Models.mark('촬영팀', spec.back.col, '#ffffff'); return show(new THREE.Mesh(g, m), 0);
  }

  const veil = () => new THREE.ShaderMaterial({ vertexShader: Paint.VERT, fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }', colorWrite: false });
  /** 스승님: 가장자리만 빛나는 환영 */
  const HAZE = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
  const FADE = `float mist(vec3 p) { float n = texture2D(uNoise, p.xy * 0.030 + vec2(uTime * 0.012, -uTime * 0.02)).r; return smoothstep(uFoot.x, uFoot.y, p.y + (n - 0.5) * 9.0) * uShow; }`;
  const ghost = () => Paint.make(Paint.VERT, `
    varying vec3 vP, vN, vC, vFx, vUv; uniform sampler2D uFace; uniform float uShow; uniform vec2 uFoot; ${Paint.LIGHT} ${FADE}
    void main() {
      vec3 N = normalize(vN), V = normalize(uEye - vP), base = vC; if (vUv.z > 0.5) base = pow(texture2D(uFace, vUv.xy).rgb, vec3(2.2));
      float rim = pow(max(0.0, 1.0 - max(0.0, dot(N, V))), 2.4), lit = smoothstep(0.46, 0.56, dot(N, uSun) * 0.5 + 0.5) * mix(0.75, 1.0, vFx.x), drift = texture2D(uNoise, vP.xy * 0.018 + vec2(0.0, -uTime * 0.03)).r;
      vec3 c = base * mix(vec3(0.50, 0.55, 0.78), vec3(1.30, 1.22, 1.10), lit) * mix(0.72, 1.0, vFx.x) + vec3(1.0, 0.94, 0.80) * rim * 0.85;
      float k = mist(vP) * clamp(0.84 + rim * 0.3 + (drift - 0.5) * 0.5, 0.0, 0.95);
      gl_FragColor = vec4(c * k, k);
    }`, { uFace: { value: null }, uShow: { value: 1 }, uFoot: { value: new THREE.Vector2(0, 1) } }, HAZE);
  /** 환영의 외곽선 */
  const hollow = (m) => { const q = Paint.ink({ side: THREE.BackSide, ...HAZE }); Object.assign(q.uniforms, { uShow: m.uniforms.uShow, uFoot: m.uniforms.uFoot }); q.fragmentShader = `varying vec3 vC, vP; uniform float uShow; uniform vec2 uFoot; ${Paint.LIGHT} ${FADE} void main() { float k = mist(vP) * 0.85; gl_FragColor = vec4(vec3(0.03, 0.025, 0.05) * k, k); }`; return q; };

  // ── 잔상: 지금 자세를 그대로 얼려 둔 복사본 ─────────────────────────────
  class Echo {
    constructor(fig, mat) {
      this.src = fig.skeleton; this.root = fig.root; const s = (this.sk = new THREE.Skeleton(fig.skeleton.bones, fig.skeleton.boneInverses)); s.update = () => {};
      this.mesh = show(new THREE.SkinnedMesh(fig.spec.lite, mat), 1); this.mesh.bind(s, new THREE.Matrix4()); this.mesh.boundingSphere = BALL; this.mesh.bindMode = THREE.DetachedBindMode; this.mesh.bindMatrixInverse.identity(); this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; this.age = 9;
    }
    take() { this.src.update(); if (!this.sk.boneTexture) this.sk.computeBoneTexture(); this.sk.boneMatrices.set(this.src.boneMatrices.subarray(0, Math.min(this.src.boneMatrices.length, this.sk.boneMatrices.length))); this.sk.boneTexture.needsUpdate = true; this.age = 0; }
  }

  // ── 등장인물 ────────────────────────────────────────────────
  const { HERO, VILL, STAFF, BOSS, SAGE } = Models;
  Object.entries({ HERO: ['angry'], VILL: ['smirk'], STAFF: ['focus'], BOSS: ['shades'], SAGE: ['relief'] }).forEach(([k, [f]]) => { Models[k].id = k; Models[k].first = f; });

  /** 어깨에 메는 방송 카메라 */
  function broadcastCamera() {
    const g = new THREE.Group(), m = new Models.Mold(['cam']); Models.camera(m); const geo = m.geometry(); geo.deleteAttribute('skinIndex'); geo.deleteAttribute('skinWeight');
    const box = (w, h, d, c) => { const q = new THREE.BoxGeometry(w, h, d), n = q.attributes.position.count; q.setAttribute('aC', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => c).flat(), 3)); q.setAttribute('aFx', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [1, 1, 0]).flat(), 3)); q.setAttribute('aUv', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); return q; };
    const few = thin(geo, 0.018); g.body = show(new THREE.Mesh(geo, Paint.toon()), 0); g.line = show(new THREE.Mesh(geo, Paint.ink()), 0); g.far = [show(new THREE.Mesh(few, g.body.material), 0), show(new THREE.Mesh(few, g.line.material), 0)]; g.caster = show(new THREE.Mesh(few, g.body.material), 2); g.caster.userData.cast = true; g.add(g.body, g.line, ...g.far, g.caster); g.near = (on) => { g.body.visible = g.line.visible = on; for (const m of g.far) m.visible = !on; }; g.near(true);
    g.lamp = show(new THREE.Mesh(box(0.036, 0.030, 0.036, [1, 0.05, 0.03]), Paint.toon()), 0); g.lamp.position.set(0, 0.218, -0.115); g.add(g.lamp);
    return g;
  }

  return { Figure, Echo, POSES, K, KEYS, fill, HERO, VILL, STAFF, BOSS, SAGE, broadcastCamera, show, ghosts: () => { const g = ghost(); return [g, veil(), hollow(g)]; } };
})();
