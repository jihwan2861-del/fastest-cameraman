'use strict';
/* 무대: 도시, 하늘, 배우, 효과를 그립니다. 무엇을 그릴지는 전투 시간과 카메라맨 상태만 보고 정합니다. */
const Stage = (() => {
  const S = { now: 0, calm: false, view: { focus: 10, blur: 0, rush: 0, motion: 1 } }, F = Fx, { sin, cos, PI, max, min, hypot, floor } = Math, H = U.hash;
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler();
  const UP = new THREE.Vector3(0, 1, 0), FRONT = new THREE.Vector3(0, 0, 1);
  // 빛나는 색(1보다 크면 번진다)과 연기 색
  const GLOW = { hero: [3.0, 1.25, 0.10], vill: [1.35, 0.30, 3.0], white: [0.55, 1.35, 3.0] }, HOT = [2.6, 2.4, 2.0], RED = [3.4, 0.28, 0.08], BLUE = [0.18, 0.75, 3.2];
  const DUST = F.lin('#d8d2c8'), WHITE = F.lin('#f1f3f8'), ASH = F.lin('#6d6a78'), STONE = [F.lin('#b9b6b2'), F.lin('#d6d2ca'), F.lin('#8f8d92'), F.lin('#c9a184')];
  let renderer, scene, town, film = [], filmAt = 0, hud, hudCam, monitor, rush, dust = [];

  // ── 배우 ───────────────────────────────────────────────────
  const goal = new Float32Array(Rig.KEYS.length), K = Rig.K;
  const SLOW = new Set(['hover', 'stand', 'sad', 'charge', 'raise', 'pant', 'sit', 'point', 'lie', 'land', 'guard']);
  const echoMat = (c) => Paint.make(Paint.VERT, `varying vec3 vP, vN, vC, vFx, vUv; uniform vec3 uCol; uniform float uK; void main() { vec3 V = normalize(cameraPosition - vP); float f = 1.0 - abs(dot(normalize(vN), V)); gl_FragColor = vec4(uCol * (0.10 + 1.25 * f * f) * uK, 0.0); }`, { uCol: { value: new THREE.Vector3(...c) }, uK: { value: 0 } }, { ...F.MIX, side: THREE.FrontSide });
  async function buildCast(say) {
    await say('주인공 머리 세우는 중'); S.hero = new Rig.Figure(Rig.HERO); await say('흑막 망토 다리는 중'); S.vill = new Rig.Figure(Rig.VILL); await say('카메라맨 신발끈 묶는 중'); S.staff = new Rig.Figure(Rig.STAFF); await say('감독님 모시는 중'); S.sage = new Rig.Figure(Rig.SAGE); S.boss = new Rig.Figure(Rig.BOSS);
    [S.hero, S.vill].forEach((f, k) => { f.root.scale.setScalar(Fight.SIZE); f.hurt = 0; f.echoes = Array.from({ length: 5 }, () => { const e = new Rig.Echo(f, echoMat([GLOW.hero, GLOW.vill][k])); e.mesh.renderOrder = 3; scene.add(e.mesh); return e; }); f.echoT = 0; scene.add(f.root); });
    S.sage.root.scale.setScalar(15); S.sage.root.position.set(0, 0, -409); S.sage.root.rotation.y = PI; S.sage.root.visible = false; S.sage.ease(Rig.POSES.stand, 1000, 1); scene.add(S.sage.root);
    S.cam = Rig.broadcastCamera(); S.staff.root.add(S.cam);
    const m = new Models.Mold(['b']), { drum, rod, both } = Sculpt; m.add(Sculpt.auto(drum(0.222, 0.885, -0.050, 0.034, 0.034, 0.075, 0.014), 0.008), '#5cc4f2', 'b', { kind: 0.75, shine: 0.9 }); m.add(Sculpt.auto(drum(0.222, 0.975, -0.050, 0.017, 0.017, 0.016, 0.004), 0.006), '#f4f6fa', 'b', { shine: 0.3 }); const bg = m.geometry(); bg.deleteAttribute('skinIndex'); bg.deleteAttribute('skinWeight'); { const e = S.staff.rest.eL; bg.translate(-0.444 - e.x, -e.y, -e.z); }
    S.bottle = new THREE.Group(); S.bottle.add(Rig.show(new THREE.Mesh(bg, Paint.toon()), 0, 2), Rig.show(new THREE.Mesh(bg, Paint.ink()), 0)); S.staff.eL.add(S.bottle); scene.add(S.staff.root);
    const d = City.props.find((p) => p.type === 'director'); S.boss.root.position.set(d.x, 0.08, -d.d + 0.05); S.boss.root.rotation.y = 0.75; scene.add(S.boss.root);
    S.parts = []; S.staff.root.traverse((o) => { if (o.isMesh && !o.userData.cast) S.parts.push(o); });
  }
  /** 카메라맨의 몸을 숨긴다. 그림자는 남는다 */
  function body(on) { for (const m of S.parts) on ? m.layers.enable(0) : m.layers.disable(0); }

  /** 작게 보이는 인물은 가벼운 모형으로 바꾼다. tall: 그릴 화면의 높이(화소) */
  function pick(camera, tall) {
    const k = camera.projectionMatrix.elements[5] * tall * 0.5, e = camera.position;
    for (const f of [S.hero, S.vill, S.staff, S.boss]) { const p = f.root.position, s = f.root.scale.x, on = (1.8 * s * k) / max(0.4, hypot(p.x - e.x, p.y + s - e.y, p.z - e.z)) > 230; for (const q of f === S.staff ? [f, S.cam] : [f]) { q.near(on); if (S.both) { q.near(false); (q.mesh || q.body).visible = q.line.visible = true; } } }
  }

  function drawActor(fig, a, t, dt, who, eye) {
    fig.root.visible = a.on; fig.root.position.set(a.x, a.y, a.z); let yaw = a.yaw; goal.set(Rig.POSES[a.act] || Rig.POSES.hover);
    if (a.act === 'dash') goal[K.lean] += a.tilt;
    if (a.act === 'hover') { goal[K.lLx] += sin(t * 2.2) * 0.12; goal[K.lRx] -= sin(t * 2.2) * 0.12; goal[K.aLz] -= sin(t * 1.7) * 0.06; goal[K.aRz] += sin(t * 1.7) * 0.06; }
    if (a.act === 'stand' || a.act === 'guard') goal[K.spX] += sin(t * 2.1 + who) * 0.025;
    if (a.act === 'pant') goal[K.spX] += sin(t * 7) * 0.09;
    if (a.act === 'charge' || a.act === 'beam' || a.act === 'push') { goal[K.spX] += sin(t * 61) * 0.02; goal[K.aLz] += sin(t * 53) * 0.03; }
    if (a.watch > 0 && eye) {
      const to = U.yawTo(eye.x - a.x, eye.z - a.z), up = U.pitchTo(eye.x - a.x, eye.y - (a.y + (a.act === 'stand' ? 2.5 : 1.3)), eye.z - a.z);
      yaw = a.yaw + U.wrap(to - a.yaw) * a.watch; goal[K.hdX] = U.lerp(goal[K.hdX], U.clamp(up - goal[K.lean] - goal[K.spX], -0.6, 0.6), a.watch); goal[K.hdY] = 0;
    }
    fig.root.rotation.y = yaw; fig.ease(goal, a.act === 'dash' || a.act === 'rush' ? 40 : SLOW.has(a.act) ? 11 : 30, dt); fig.setFace(a.face);
    const sp = hypot(a.vx, a.vy, a.vz), strong = a.act === 'charge' || a.act === 'draw' || a.act === 'beam' || a.act === 'raise' || a.act === 'push'; if (a.on) fig.sway(dt, t, 1 + U.sat(sp / 40) * 1.5 + (strong ? 1.4 : 0), strong ? 34 * a.aura : 0);
    if (a.act === 'hurt' && fig.was !== 'hurt') fig.hurt = 1; fig.was = a.act; fig.hurt = U.damp(fig.hurt, 0, 16, dt);
    const g = GLOW[who ? 'vill' : 'hero'], glow = max(0, a.aura - 0.32) * (who ? 0.10 : 0.07), h = fig.hurt * 0.30, G = fig.mat.uniforms; G.uGlow.value.set(g[0] * glow + h, g[1] * glow + h, g[2] * glow + h); G.uGold.value = who ? 0 : a.power;

    // 기운: 빠르게 날 때는 뒤로 눕는다
    const k = a.on ? U.smooth(0.30, 0.62, a.aura) * (0.35 + 0.65 * a.aura) : 0; v1.set(-a.vx, -a.vy, -a.vz).multiplyScalar(1 / 34).add(v2.set(0, 1, 0)).normalize(); F.aura(who, a.x, a.y + 0.1, a.z, k, 1.55 + a.aura * 0.75, v1, who * 3.3);
    // 잔상
    fig.echoT += dt; if (a.on && sp > 30 && fig.echoT > 0.045 && dt > 0) { fig.echoT = 0; fig.echoes.reduce((p, q) => (q.age > p.age ? q : p)).take(); } for (const e of fig.echoes) { e.age += dt; const u = e.age / 0.30; e.mesh.visible = u < 1; if (u < 1) e.mesh.material.uniforms.uK.value = (1 - u) * (1 - u) * 0.42; }
  }
  const pa = { x: 0, y: 0, z: 0 }, pb = { x: 0, y: 0, z: 0 };
  function drawTrail(k, t, a) {
    const sp = hypot(a.vx, a.vy, a.vz); if (!a.on || sp < 14) return; const n = 22, pts = [], lo = [], hi = [], g = U.smooth(14, 34, sp);
    for (let i = 0; i < n; i++) { Fight.places(t - i * 0.014, pa, pb); const q = k ? pb : pa; pts.push(q.x, q.y + 1.4, q.z); if (i % 2 === 0) { lo.push(q.x + sin(t * 9 + i) * 0.4, q.y + 0.35, q.z); hi.push(q.x - sin(t * 8 + i * 1.3) * 0.5, q.y + 2.5, q.z); } }
    const c = GLOW[k ? 'vill' : 'hero']; F.ribbon(pts, (u) => 1.75 * (1 - u * 0.75), c, (u) => Math.pow(1 - u, 1.5) * 0.62 * g, 0); for (const p of [lo, hi]) F.ribbon(p, (u) => 0.5 * (1 - u * 0.5), [1.1, 1.15, 1.25], (u) => (1 - u) * 0.8 * g, 2);
  }
  /** 몸 둘레를 타고 흐르는 번개 */
  function arcs(a, t, n, c, r, seed) { const f = floor(t * 22); for (let i = 0; i < n; i++) { const s = f * 13.7 + i * 5.1 + seed; if (H(s) < 0.35) continue; const p = H(s + 1) * U.TAU, q = p + (H(s + 2) - 0.5) * 2.4, y = H(s + 3) * 2.6, z = y + (H(s + 4) - 0.4) * 2.2, R = r * (0.75 + H(s + 5) * 0.5); F.bolt(a.x + cos(p) * R, a.y + y, a.z + sin(p) * R, a.x + cos(q) * R * 1.2, a.y + z, a.z + sin(q) * R * 1.2, 0.42, 0.055 + r * 0.018, c, s, 0.9, 9); } }

  // ── 효과표 그리기 ───────────────────────────────────────────
  /** 던져진 물체가 바닥에 닿아 멈추는 것까지 계산한다 */
  function toss(y0, vy, floor0, g, age) { const land = (vy + Math.sqrt(max(0, vy * vy + 2 * g * (y0 - floor0)))) / g; return age < land ? [y0 + vy * age - 0.5 * g * age * age, age] : [floor0, land]; }
  function sparks(x, y, z, n, v, age, life, size, c, seed, g = 16, up = 0.2) {
    const u = age / life; if (u >= 1) return; const k = 2.6, d = (1 - Math.exp(-k * age)) / k, e = Math.exp(-k * age);
    for (let i = 0; i < n; i++) { const a = H(seed + i * 1.31) * U.TAU, b = H(seed + i * 2.17 + 50) * 2 - 1, q = Math.sqrt(1 - b * b), s = v * (0.35 + 0.65 * H(seed + i * 3.7 + 90)), vx = cos(a) * q * s, vy = (b + up) * s, vz = sin(a) * q * s, w = size * (0.5 + 0.7 * H(seed + i)); F.flash('streak', x + vx * d, y + vy * d - g * age * age * 0.5, z + vz * d, w * (1 - u * 0.6), c, { a: 1 - u * u, sx: 4 + 9 * (1 - u), dir: [vx * e, vy * e - g * age, vz * e] }); }
  }
  const ring3 = (x, y, z, r, dir, c, u, seed, a) => F.plate('ring', x, y, z, r, dir, c, { u, seed, a });
  let best = null;                                                                                    // 지금 가장 센 섬광 (주변을 비춘다)
  const lightUp = (x, y, z, c, k, r) => { const p = k * r; if (k > 0.02 && (!best || p > best.p)) best = { x, y, z, c, k, r, p }; };
  const shock = (x, y, z, r, k) => { if (k > 0.03 && Post.shocks.length < 3) Post.shocks.push({ x, y, z, r, k }); };
  function drawEvents(t) {
    for (const e of Fight.events) {
      if (e.t > t) break; const age = t - e.t; if (age > e.dur) continue; const u = age / e.dur, { x, y, z, size: s, seed } = e, out = U.outCubic(u), c = GLOW[e.tint] || HOT;
      switch (e.type) {
        case 'spark': F.flash('star', x, y, z, s * (0.85 + out * 0.45), c, { u, seed, spin: H(seed) * 6 }); F.flash('glow', x, y, z, s * 2.2, c, { a: (1 - u) * 0.22, back: 1.5 }); sparks(x, y, z, 4, 16, age, 0.16, 0.055, c, seed); lightUp(x, y, z, c, (1 - u) * 0.35, 9); break;
        case 'hit': {
          const k = u / 0.5; if (k < 1) F.flash('star', x, y, z, s * (1.05 + k * 0.7), c, { u: k, seed, spin: H(seed) * 6, back: 2.2 }); F.flash('slash', x, y, z, s * (1.25 + out * 0.7), c, { u: u * 1.1, seed, spin: H(seed + 3) * 6.28, a: 1 - u * u });
          F.flash('glow', x, y, z, s * 3, c, { a: (1 - u) * (1 - u) * 0.32, back: 2.4 }); F.flash('lines', x, y, z, s * (2 + out * 1.7), HOT, { u, seed, a: (1 - u) * 0.7, back: 1.5 }); ring3(x, y, z, s * (0.7 + out * 2.8), v3.set(H(seed) - 0.5, 0.35, 1).normalize(), [1.4, 1.4, 1.5], u, seed, 1 - u); sparks(x, y, z, 12, 26, age, e.dur, 0.075, c, seed); lightUp(x, y, z, c, (1 - u) * 1.1, 18); shock(x, y, z, s * out * 3.2, (1 - u) * 0.42); break;
        }
        case 'big': {
          S.big = max(S.big, 1 - U.smooth(0.6, 1, u));          if (age < 0.30) F.flash('star', x, y, z, s * (0.85 + age * 2.2), c, { u: age / 0.30, seed, spin: H(seed) * 6, back: 4.6 }); F.flash('glow', x, y, z, s * 2.5, c, { a: Math.pow(1 - u, 2.6) * 0.42, back: 4 }); F.flash('lines', x, y, z, s * (1.8 + out * 1.4), HOT, { u, seed, a: (1 - u) * 0.8, back: 2 }); if (age < 0.25) F.flash('glint', x, y, z, s * 3.0 * (1 - age * 2), [2.0, 1.8, 1.5], { a: (1 - age * 4) * 0.7, sx: 1.6, back: 1.5 });
          ring3(x, y - s * 0.25, z, s * (0.4 + out * 3.6), UP, [1.7, 1.6, 1.5], u, seed, 1 - u); ring3(x, y, z, s * (0.3 + out * 2.6), v3.set(0.2, 0.1, 1).normalize(), [1.8, 1.7, 1.6], u, seed + 1, 1 - u); sparks(x, y, z, 40, 46, age, e.dur * 0.9, 0.10, c, seed, 12); lightUp(x, y, z, [c[0] * 0.5 + 0.9, c[1] * 0.5 + 0.8, c[2] * 0.5 + 0.6], Math.pow(1 - u, 1.6) * 1.4, 38); shock(x, y, z, s * out * 3.4, 1 - u);
          for (let i = 0; i < 22; i++) {                            // 연기는 배우를 가리지 않게 바깥이나 바닥으로만 퍼진다
            const a = (i / 22) * U.TAU + H(i + seed) * 0.4, r = s * (0.75 + out * 1.7) * (0.85 + H(i + 5) * 0.3), k = s * 0.24 * (0.6 + H(i + 3) * 0.8) * (0.55 + out * 0.8); if (e.flat) F.smoke(x + cos(a) * r, 0.5 + H(i) * 0.6, z + sin(a) * r, k * 0.9, DUST, 0.12 + u * 0.88, i + seed); else F.smoke(x + cos(a) * r, y + sin(a) * r * 0.75, z + e.back + sin(i * 2.4) * s * 0.12, k, WHITE, 0.12 + u * 0.88, i + seed); }
          break;
        }
        case 'boom': {                                              // 소리를 찢고 튀어 나간 자리
          v3.set(e.dx, e.dy, e.dz).normalize(); for (let i = 0; i < 4; i++) { const k = u * 1.25 - i * 0.07; if (k <= 0 || k >= 1) continue; const o = U.outCubic(k), d = i * 1.7; ring3(x + v3.x * d, y + v3.y * d, z + v3.z * d, s * (0.24 + o) * (1 - i * 0.15), v3, [1.5, 1.6, 1.8], k, seed + i, (1 - k) * 0.95); }
          for (let i = 0; i < 12; i++) { const a = (i / 12) * U.TAU, r = s * (0.18 + out * 0.8), p = v1.set(0, 1, 0).cross(v3).normalize(), w = v2.crossVectors(v3, p); F.smoke(x + (p.x * cos(a) + w.x * sin(a)) * r, y + (p.y * cos(a) + w.y * sin(a)) * r, z + (p.z * cos(a) + w.z * sin(a)) * r, 0.75 + out * 0.8, WHITE, 0.2 + u * 0.8, i + seed, 0, 0.85); } shock(x, y, z, s * out * 1.5, (1 - u) * 0.5); break;
        }
        case 'pop': F.flash('star', x, y, z, s * (0.7 + out * 0.5), BLUE, { u, seed, spin: H(seed) * 6 }); ring3(x, y, z, s * (0.3 + out * 1.1), FRONT, BLUE, u, seed, 1 - u); F.flash('lines', x, y, z, s * (1 + out), BLUE, { u, seed, a: 1 - u }); F.flash('glow', x, y, z, s * 2.4, BLUE, { a: (1 - u) * 0.7 }); sparks(x, y, z, 16, 24, age, e.dur, 0.07, BLUE, seed, 0); lightUp(x, y, z, BLUE, 1 - u, 16); break;
        case 'next': { const r = s * (1.7 - 0.7 * U.outCubic(u * 1.6)); F.plate('danger', x, y, z, r, FRONT, [0.25, 0.9, 3.4], { u, a: min(1, u * 8) }); F.flash('glow', x, y, z, s * 1.7, BLUE, { a: 0.18 + 0.12 * sin(t * 30) }); if (u > 0.5) { const f = floor(t * 24); for (let i = 0; i < 3; i++) { const p = H(f + i * 7) * U.TAU, q = p + 1.4; F.bolt(x + cos(p) * r, y + sin(p) * r, z, x + cos(q) * r * 0.4, y + sin(q) * r * 0.4, z, 0.3, 0.14, BLUE, f + i, u); } } break; }
        case 'word': { const pop = u < 0.13 ? 0.35 + (u / 0.13) * 0.95 : u < 0.24 ? 1.30 - ((u - 0.13) / 0.11) * 0.36 : 0.94 + min(1, (u - 0.24) / 0.1) * 0.06; const sh = u < 0.35 ? (1 - u / 0.35) * 0.05 * s : 0; F.say(x + sin(t * 91) * sh, y + u * s * 0.12 + cos(t * 83) * sh, z, s * pop, e.text, e.tint, seed, 1 - U.smooth(0.80, 1, u), 0.10 + (1 - U.sat(u * 5)) * 0.5); break; }
        case 'dust': for (let i = 0; i < 14; i++) { const a = (i / 14) * U.TAU + H(i), r = s * (0.3 + out * 1.7); F.smoke(x + cos(a) * r, y + 0.25 + out * 0.5, z + sin(a) * r, s * (0.26 + 0.22 * out) * (0.7 + H(i) * 0.6), DUST, 0.1 + u * 0.9, i + seed); } F.plate('wave', x, y + 0.05, z, s * (0.6 + out * 2.2), UP, [0.9, 0.85, 0.8], { u, a: (1 - u) * 0.6 }); break;
        case 'wall': wall(e, age); break;
        case 'crash': crash(e, age); break;
        case 'quakeRing': {
          const r = max(0.1, age * e.speed), m = S.waves[S.wn++ % S.waves.length], fade = 1 - U.smooth(0.75, 1, u); m.visible = true; m.position.set(x, 0, z); m.scale.set(r, 0.95, r); m.material.uniforms.uFade.value = fade; m.material.uniforms.uR.value = r; F.plate('wave', x, 0.10, z, r, UP, [2.8, 0.75, 0.10], { u, a: fade });
          for (let i = 0; i < 22; i++) { const a = (i / 22) * U.TAU + seed, k = (t * 5 + H(i) * 3) % 1; F.smoke(x + cos(a) * (r - 0.5 - k * 2), 0.3 + k * 0.8, z + sin(a) * (r - 0.5 - k * 2), 0.5 + k * 0.6, DUST, 0.2 + k * 0.8, i + seed, 0, fade * 0.8); } lightUp(x, 1.5, z, RED, fade * 0.7 * (1 - u), 30); break;
        }
        case 'burst': burst(e, age, u); break;
      }
    }
  }
  /** 벽이 터져 나간다: 콘크리트, 유리, 먼지 */
  function wall(e, age) {
    const { x, y, z, seed, dur } = e, n = floor(e.count * 1.5), gone = 1 - U.smooth(dur * 0.62, dur, age);
    for (let i = 0; i < n; i++) {
      const a = U.hash2(seed, i), b = U.hash2(seed + 1, i), c = U.hash2(seed + 2, i), d = U.hash2(seed + 3, i), vx = (a - 0.5) * 22, vz = -e.push * (9 + c * 27), [yy, tt] = toss(y + (b - 0.5) * e.h, -3 + d * 13, e.floor + 0.16, 26, age), k = (0.14 + c * c * 0.75) * gone;
      F.rock(x + (a - 0.5) * e.w * 0.9 + vx * tt, yy, z + vz * tt, k * (0.8 + d * 0.7), k * (0.6 + a * 0.5), k * (0.7 + b * 0.5), tt * (5 + a * 9), tt * (4 + b * 9), d * 6, STONE[i % 4]); if (i % 4 === 0 && tt === age && age < 1.1) F.smoke(x + (a - 0.5) * e.w * 0.9 + vx * (tt - 0.05), yy, z + vz * (tt - 0.05), k * 1.3 + 0.2, DUST, 0.25 + age * 0.6, i, 0, 0.8);
    }
    for (let i = 0; i < 70; i++) { const a = U.hash2(seed + 7, i), b = U.hash2(seed + 8, i), c = U.hash2(seed + 9, i), vx = (a - 0.5) * 30, vz = -e.push * (12 + c * 34), [yy, tt] = toss(y + (b - 0.5) * e.h, 1 + U.hash2(seed + 4, i) * 12, e.floor + 0.05, 24, age); F.shard(x + (a - 0.5) * e.w * 0.9 + vx * tt, yy, z + vz * tt, (0.14 + c * 0.32) * gone, tt * 9 * a + 1, tt * 7 * b, tt * 8 + i); }
    if (age < 2.4) for (let i = 0; i < 34; i++) { const a = H(i + seed), b = H(i + seed + 40), k = age / (1.5 + a * 0.9), o = U.outCubic(k); if (k < 1) F.smoke(x + (a - 0.5) * e.w * (1 + o * 1.5), y + (b - 0.5) * e.h * (1 + o * 0.4) + k * 1.6 - k * k * 2, z - e.push * o * (2 + H(i + 80) * 11), (0.9 + a * 1.5) * (0.6 + o * 0.9), DUST, 0.05 + k * 0.95, i + seed); }
    if (age < 0.35) { F.flash('lines', x, y, z, e.w * (1 + age * 3), HOT, { u: age / 0.35, seed, a: 0.9 }); lightUp(x, y, z - e.push * 3, [2.6, 1.9, 1.1], 1.6 * (1 - age / 0.35), 34); shock(x, y, z, e.w * age * 6, 0.9 * (1 - age / 0.35)); }
  }
  function crash(e, age) {
    const { x, y, z, size: s, seed } = e, open = U.outCubic(age * 7), end = 1 - U.smooth(e.dur - 2, e.dur, age); F.plate('crack', x, y + 0.03, z, s * 1.9 * open, UP, [3.2, 0.9, 0.10], { u: Math.exp(-age * 2.2), seed: seed % 17, a: end });
    for (let i = 0; i < floor(e.count * 1.6); i++) { const a = U.hash2(seed, i) * U.TAU, b = U.hash2(seed + 1, i), v = 2.5 + b * 9, [yy, tt] = toss(y, 5 + U.hash2(seed + 2, i) * 11, y + 0.10, 26, age), k = 0.13 + b * U.hash2(seed + 5, i) * 0.62; F.rock(x + cos(a) * (s * 0.25 + v * tt), yy, z + sin(a) * (s * 0.25 + v * tt), k * end, k * 0.75 * end, k * 1.1 * end, tt * 7, tt * 5, a, STONE[i % 3]); if (age < 0.9 && tt === age && i % 3 === 0) F.smoke(x + cos(a) * (s * 0.25 + v * tt), yy, z + sin(a) * (s * 0.25 + v * tt), 0.28 + k * 0.5, DUST, 0.3 + age * 0.7, i, 0, 0.8); }
    if (age < 2) { const k = age / 2, o = U.outCubic(k * 1.4); for (let i = 0; i < 26; i++) { const a = (i / 26) * U.TAU + H(i + seed) * 0.3, r = s * (0.35 + o * (1.1 + H(i + 9) * 0.9)); F.smoke(x + cos(a) * r, y + 0.4 + o * (0.5 + H(i + 30) * 1.7), z + sin(a) * r, s * (0.19 + o * 0.16) * (0.7 + H(i) * 0.7), DUST, 0.06 + k * 0.94, i + seed); } }
    if (age < 0.7) { const k = age / 0.7; F.plate('wave', x, y + 0.06, z, s * (0.5 + U.outCubic(k) * 3.4), UP, [1.5, 1.35, 1.2], { u: k, a: (1 - k) * 0.9 }); sparks(x, y + 0.3, z, 24, 26, age, 0.7, 0.08, [3, 1.6, 0.6], seed, 20, 0.8); lightUp(x, y + 2, z, [2.6, 1.5, 0.7], 1.4 * (1 - k), 26); shock(x, y + 1, z, s * 0.6 + age * 34, 0.7 * (1 - k)); }
  }
  /** 필살기가 터지는 순간: 번쩍 → 불덩이 → 연기 */
  function burst(e, age, u) {
    const { x, y, z, size: s, seed } = e, out = U.outCubic(u), k = U.outCubic(u * 2.4); F.flash('glow', x, y, z, s * (1.0 + k * 2.4), [3.0, 1.6, 0.45], { a: Math.pow(1 - u, 2.6) * 0.8 }); if (age < 0.5) F.flash('star', x, y, z + 3, s * (0.9 + age * 2.4), GLOW.hero, { u: age / 0.5, seed, spin: 0.4 }); F.flash('lines', x, y, z, s * (1.3 + out * 2.2), [3, 2.4, 1.6], { u, seed, a: 1 - u }); if (age < 0.7) F.flash('glint', x, y, z, s * 3.6 * (1 - age), [2.6, 2.0, 1.3], { a: (1 - age / 0.7) * 0.8, sx: 1.7 });
    for (const [q, dx, dy, dz] of [[3.4, 0, 1, 0], [2.7, 0, 0, 1], [2.2, 0.8, 0.3, 0.5]]) ring3(x, y, z, s * (0.3 + out * q), v3.set(dx, dy, dz).normalize(), [2.6, 2.1, 1.5], u, seed + q, 1 - u); sparks(x, y, z, 70, 92, age, e.dur, 0.26, [3.4, 1.8, 0.5], seed, 16);
    for (let i = 0; i < 92; i++) { const a = H(i) * U.TAU, b = H(i + 60) * 2 - 1, q = Math.sqrt(1 - b * b), L = 0.35 + H(i + 9) * 0.65, r = s * (0.12 + k * 0.86 * L + out * 0.35 * L), w = u / (0.55 + H(i + 90) * 0.45); if (w < 1) F.smoke(x + cos(a) * q * r, y + b * r * 0.9 + u * 4, z + sin(a) * q * r, s * (0.17 + 0.17 * k) * (0.6 + H(i + 9) * 0.7), ASH, w * 0.98, i + seed, U.sat(1.15 - w * 1.5)); }
    for (let i = 0; i < 40; i++) { const a = H(i + 300) * U.TAU, b = H(i + 330) * 2 - 1, q = Math.sqrt(1 - b * b), v = 14 + H(i + 360) * 34, [yy, tt] = toss(y + b * 3, b * v * 0.6 + 8, 0.2, 20, age), g = (0.2 + H(i + 390) * 0.7) * (1 - U.smooth(0.7, 1, u)); F.rock(x + cos(a) * q * v * tt, yy, z + sin(a) * q * v * tt, g, g * 0.8, g, tt * 6, tt * 5, i, STONE[2]); if (i % 2 && age < 1.2) F.smoke(x + cos(a) * q * v * (tt - 0.06), yy + 0.4, z + sin(a) * q * v * (tt - 0.06), 0.5 + g, ASH, 0.2 + age * 0.6, i, 0.8 - age); }
    lightUp(x, y - 4, z + 8, [3.0, 1.55, 0.5], Math.pow(1 - u, 1.5) * 5, 130); shock(x, y, z, 6 + out * s * 3.4, 1.6 * (1 - u)); if (!S.calm) S.punch = max(S.punch, 0.9 * (1 - U.smooth(0.08, 0.24, age)));
  }

  function drawFinale(t, A, B, D) {
    const T = Fight.T, lift = U.smooth(47.6, 51, t) * (1 - U.smooth(T.burst, T.burst + 0.4, t));
    if (lift > 0) for (let i = 0; i < 64; i++) { const a = H(i) * U.TAU + t * 0.10 * (i % 2 ? 1 : -1), r = i % 3 ? 3 + H(i + 20) * 6 : 17 + H(i + 20) * 11, h = ((t * (0.8 + H(i + 5) * 1.3) + H(i + 33) * 8) % 8) * lift, k = (0.07 + H(i + 44) * H(i + 45) * 0.5) * min(1, h) * U.smooth(8, 6, h); F.rock(cos(a) * r, h, -550 + sin(a) * r, k, k * 0.8, k, t + i, t * 0.7 + i, i, STONE[i % 3]); }     // 떠오르는 돌조각
    const power = A.on && t > T.charge && t < T.burst ? U.smooth(T.charge, 51, t) : 0;
    if (power > 0) {
      for (let i = 0; i < 34; i++) { const k = (t * (1.1 + H(i + 7)) + H(i)) % 1, a = H(i + 90 + floor(t * (1.1 + H(i + 7)) + H(i))) * U.TAU, r = 1.1 + H(i + 3) * 2.6; F.flash('streak', A.x + cos(a) * r * (1 - k * 0.4), A.y + k * 6.4, A.z + sin(a) * r * (1 - k * 0.4), 0.055 * power, GLOW.hero, { a: sin(k * PI) * power, sx: 9, dir: [0, 1, 0] }); }
      arcs(A, t, 5, [3.2, 2.0, 0.5], 1.5 + power * 0.8, 0); arcs(B, t, 5, GLOW.vill, 1.7 + power, 77); const q = (t * 1.4) % 1; F.plate('wave', A.x, 0.09, A.z, 1.5 + q * 8, UP, [2.2, 1.1, 0.2], { u: q, a: (1 - q) * 0.45 * power }); for (let i = 0; i < 12; i++) { const k = (t * 1.3 + H(i)) % 1, a = (i / 12) * U.TAU + floor(t * 1.3 + H(i)); F.smoke(A.x + cos(a) * (2 + k * 5), 0.35 + k * 0.7, A.z + sin(a) * (2 + k * 5), 0.55 + k * 0.7, DUST, 0.25 + k * 0.75, i, 0, 0.7 * power); }
    }
    // 흑막의 검은 구슬
    const grow = U.smooth(48, 55.5, t) * (1 - U.smooth(T.burst - 0.3, T.burst, t)); F.orb.visible = grow > 0.01; S.orb = null;
    if (F.orb.visible) {
      const push = U.smooth(T.fire - 0.1, T.fire + 0.35, t), r = 4.4 * grow, by = U.lerp(B.y + 4.6 + r, B.y + 1.2, push), bz = B.z + (r + 1.4) * push; S.orb = { x: B.x, y: by, z: bz, r }; F.orb.position.set(B.x, by, bz); F.orb.scale.setScalar(r * (1 + sin(t * 21) * 0.012)); F.orb.u.uPow.value = 0.8 + 0.2 * sin(t * 17);
      F.flash('glow', B.x, by, bz, r * 3.6, [0.75, 0.16, 1.7], { a: 0.55, back: r }); const f = floor(t * 20); for (let i = 0; i < 6; i++) { const p = H(f + i * 9) * U.TAU, q = H(f + i * 5 + 2) * 2 - 1, w = Math.sqrt(1 - q * q), R = r * 1.02, g = p + 1 + H(f + i), h = q * 0.4 + (H(f + i + 60) - 0.5); F.bolt(B.x + cos(p) * w * R, by + q * R, bz + sin(p) * w * R, B.x + cos(g) * R * 1.35, by + h * R * 1.4, bz + sin(g) * R * 1.35, 0.42, 0.05 + r * 0.030, GLOW.vill, f + i * 3, 0.9); }
      for (let i = 0; i < 34; i++) { const k = (t * (0.9 + H(i + 5) * 0.8) + H(i)) % 1, n = floor(t * (0.9 + H(i + 5) * 0.8) + H(i)), a = H(i * 3 + n) * U.TAU, b = H(i * 5 + n) * 2 - 1, q = Math.sqrt(1 - b * b), R = r * (1 + (1 - k) * 3.2), d = [-cos(a) * q, -b, -sin(a) * q]; F.flash('streak', B.x - d[0] * R, by - d[1] * R, bz - d[2] * R, 0.05 + r * 0.02, GLOW.vill, { a: k * grow, sx: 10, dir: d }); } ring3(B.x, by, bz, r * (1.75 + 0.1 * sin(t * 6)), v3.set(sin(t * 1.3) * 0.5, 1, cos(t * 1.1) * 0.5).normalize(), [1.2, 0.32, 2.3], 0.45, floor(t * 12) % 9, 0.8);
    }
    const on = t > T.fire && t < T.burst + 0.25, R = Paint.u; F.beam.visible = on; R.uRayC.value.set(0, 0, 0);
    if (on) {
      const far = S.orb || { x: B.x, y: B.y + 1, z: B.z, r: 0 }, a = v1.set(A.x, A.y + 2.35, A.z - 1.1), full = v2.set(far.x, far.y, far.z).sub(a), len = max(0.1, full.length() * U.sat((t - T.fire) / 0.2) - 1), dir = full.normalize(), fade = 1 - U.smooth(T.burst, T.burst + 0.25, t), w = (1.25 + sin(t * 70) * 0.10) * fade * (1 + U.smooth(T.burst - 0.8, T.burst, t) * 0.9), ex = a.x + dir.x * len, ey = a.y + dir.y * len, ez = a.z + dir.z * len;
      F.beam.position.copy(a); F.beam.quaternion.setFromUnitVectors(UP, dir); F.beam.core.scale.set(w * 0.62, len, w * 0.62); F.beam.veil.scale.set(w * 1.45, len, w * 1.45); F.beam.u.uLen.value = len; F.beam.u.uPow.value = fade; R.uRayA.value.copy(a); R.uRayB.value.set(ex, ey, ez); R.uRayC.value.set(2.3, 1.15, 0.30).multiplyScalar(fade * (0.92 + 0.08 * sin(t * 43)));
      const f = floor(t * 24), side = v3.set(1, 0, 0).cross(dir).normalize(), over = v4.crossVectors(dir, side); for (let h = 0; h < 2; h++) { const p = []; for (let i = 0; i <= 34; i++) { const q = (i / 34) * len, g = q * 0.55 - t * 34 + h * PI, k = w * (1.55 + 0.35 * sin(q * 0.8 + t * 20)); p.push(a.x + dir.x * q + (side.x * cos(g) + over.x * sin(g)) * k, a.y + dir.y * q + (side.y * cos(g) + over.y * sin(g)) * k, a.z + dir.z * q + (side.z * cos(g) + over.z * sin(g)) * k); } F.ribbon(p, () => 0.42 * fade, GLOW.hero, (u) => min(1, u * 9) * 0.8 * fade, 0); }
      for (let i = 0; i < 6; i++) { const u0 = H(f + i * 3) * 0.8, q = u0 * len, r = (u0 + 0.14) * len, g = H(f + i) * U.TAU, k = w * 1.9; F.bolt(a.x + dir.x * q + (side.x * cos(g) + over.x * sin(g)) * w, a.y + dir.y * q + (side.y * cos(g) + over.y * sin(g)) * w, a.z + dir.z * q, a.x + dir.x * r + (side.x * cos(g + 1) + over.x * sin(g + 1)) * k, a.y + dir.y * r + (side.y * cos(g + 1) + over.y * sin(g + 1)) * k, a.z + dir.z * r, 0.34, 0.12, [3.4, 2.0, 0.6], f + i * 7, fade); }
      F.flash('star', a.x, a.y, a.z - 0.5, 2.1 + sin(t * 50) * 0.35, GLOW.hero, { u: 0.12, seed: f, spin: H(f) * 6, a: fade }); F.flash('glow', a.x, a.y, a.z, 6, GLOW.hero, { a: 0.30 * fade, back: 3 }); F.flash('glint', a.x, a.y, a.z, 7 + sin(t * 37), [1.9, 1.2, 0.5], { a: fade * 0.7, sx: 1.9 });
      if (t < T.burst) { const r = far.r + 0.6; F.flash('star', ex, ey, ez + r * 0.4, 6.2 + sin(t * 44), f % 2 ? GLOW.hero : GLOW.vill, { u: 0.14, seed: f + 5, spin: H(f + 5) * 6 }); F.flash('glow', ex, ey, ez, 16, [2.2, 1.0, 0.8], { a: 0.42 }); for (let i = 0; i < 40; i++) { const k = (t * 3.2 + H(i)) % 1, n = floor(t * 3.2 + H(i)), g = H(i * 3 + n) * U.TAU, c = 2 + k * 13, d = [cos(g), sin(g), 0.75 - k * 0.9]; F.flash('streak', ex + d[0] * c, ey + d[1] * c, ez + 1.5 + k * 3, 0.17, i % 3 ? GLOW.hero : GLOW.vill, { a: 1 - k, sx: 10, dir: d }); if (i % 3 === 0) F.smoke(ex + d[0] * c * 0.8, ey + d[1] * c * 0.8, ez + 2, 0.9 + k * 1.4, WHITE, 0.2 + k * 0.8, i + n, 0.8 - k); } shock(ex, ey, ez, 5 + ((t * 2.4) % 1) * 22, 0.45 * (1 - ((t * 2.4) % 1))); }
    }
    // 떨어지는 흑막의 연기
    if (t > T.fall && t < T.land + 1) for (let i = 0; i < 26; i++) { const k = i * 0.045; if (t - k < T.fall || t - k > T.land) continue; Fight.places(t - k, pa, pb); F.smoke(pb.x + (H(i + floor((t - k) * 20)) - 0.5), pb.y + 1.2 + k * 2, pb.z, 0.5 + k * 1.2, ASH, 0.1 + (i / 26) * 0.9, i, max(0, 0.55 - k * 1.6)); }
  }

  function drawFlashback(t, dt, eye) {
    const T = Fight.T, on = U.smooth(T.flash0, T.flash0 + 0.6, t) * (1 - U.smooth(T.flash1 - 0.5, T.flash1, t)); S.sage.root.visible = t > 30.6 && t < 36.8;
    if (S.sage.root.visible) { S.sage.mat.uniforms.uShow.value = U.smooth(30.6, 31.8, t) * (1 - U.smooth(35.9, 36.8, t)); S.sage.setFace(t > 33.6 && t < 35.7 ? 'shades' : 'relief'); { const y = -5.6 + sin(t * 0.9) * 0.4; S.sage.root.position.y = y; S.sage.mat.uniforms.uFoot.value.set(y + 12.5, y + 19.5); } S.sage.sway(0, t); }
    F.petals(t, on, eye.x, City.ROOF, eye.z); return on;
  }

  // ── 카메라맨 ────────────────────────────────────────────────
  // 달리기 한 바퀴: [시점, 허벅지, 무릎, 발목]. 0은 발이 땅에 닿는 순간, 각도는 땅 기준
  const GAIT = [[0, 0.58, -0.34, 0.10], [0.09, 0.36, -0.70, 0.22], [0.20, -0.06, -0.54, 0.40], [0.33, -0.52, -0.24, -0.30], [0.45, -0.44, -1.12, -0.62], [0.58, 0.14, -2.04, -0.40], [0.72, 0.82, -1.98, -0.10], [0.85, 1.24, -1.42, 0.12], [0.95, 0.94, -0.68, 0.18]];
  const gait = (() => {
    const n = GAIT.length, at = (c) => { c -= floor(c); let i = n - 1; while (i > 0 && GAIT[i][0] > c) i--; const p = (k) => { const w = ((k % n) + n) % n, q = GAIT[w]; return [q[0] + (k - w) / n, ...q.slice(1)]; }, [a, b, d, e] = [p(i - 1), p(i), p(i + 1), p(i + 2)], u = (c - b[0]) / (d[0] - b[0]); return [1, 2, 3].map((k) => { const m = (d[k] - a[k]) / (d[0] - a[0]) * (d[0] - b[0]), w = (e[k] - b[k]) / (e[0] - b[0]) * (d[0] - b[0]), s = u * u, r = s * u; return (2 * r - 3 * s + 1) * b[k] + (r - 2 * s + u) * m + (3 * s - 2 * r) * d[k] + (r - s) * w; }); };
    const N = 128, tab = Array.from({ length: N }, (_, i) => at(i / N)); return (c) => { c = (c - floor(c)) * N; const i = floor(c) % N, f = c - floor(c), a = tab[i], b = tab[(i + 1) % N]; return [U.lerp(a[0], b[0], f), U.lerp(a[1], b[1], f), U.lerp(a[2], b[2], f)]; };
  })();
  /** 두 마디 팔을 목표 지점까지 뻗는다 (몸통 기준 좌표) */
  const L1 = 0.29, L2 = 0.295, ax = new THREE.Vector3(), hx = new THREE.Vector3(), ox = new THREE.Vector3(), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), dq = new THREE.Quaternion();
  function reach(arm, fore, tx, ty, tz, px, py, pz, w) {
    ax.set(tx, ty, tz).sub(arm.position); const L = U.clamp(ax.length(), 0.12, L1 + L2 - 0.012); ax.normalize(); const bend = PI - Math.acos(U.clamp((L1 * L1 + L2 * L2 - L * L) / (2 * L1 * L2), -1, 1));
    hx.set(0, -L1 - L2 * cos(bend), -L2 * sin(bend)).normalize(); ox.set(0, -hx.z * -1, 0); ox.set(0, hx.z, -hx.y); M1.makeBasis(v4.set(1, 0, 0), hx.clone(), ox.clone());
    v3.set(px, py, pz); v3.addScaledVector(ax, -v3.dot(ax)).normalize(); M2.makeBasis(v4.crossVectors(v3, ax).clone(), ax.clone(), v3.clone()); dq.setFromRotationMatrix(M2.multiply(M1.transpose())); arm.quaternion.slerp(dq, w); fore.rotation.x = U.lerp(fore.rotation.x, bend, w);
  }
  const eyeQ = new THREE.Quaternion(), camQ = new THREE.Quaternion(); let sweat = 0, camDown = 0, lastYaw = 0, bank = 0, flip = 9, airT = 0, hold = 0, wallHand = 0;
  function drawStaff(s, dt, show) {
    const f = S.staff, g = goal, v = U.sat(s.speed / 15), c = s.phase / U.TAU, lp = gait(c), rp = gait(c + 0.5); g.fill(0); body(show); S.shade.visible = show && s.state !== 'ground' && s.state !== 'slide';
    const rel = U.wrap(s.filmYaw - s.yaw), twist = U.clamp(rel, -1.15, 1.15), low = s.hp < 28 || s.tired; g[K.spY] = twist * 0.58; g[K.hdY] = twist * 0.42; g[K.hdX] = U.clamp(s.filmPitch, -0.5, 0.7) * 0.75; g[K.aRx] = 1.3; g[K.aRz] = 0.42; g[K.eR] = 1.7;
    if (dt > 0) { const w = U.wrap(s.yaw - lastYaw) / dt; lastYaw = s.yaw; bank = U.damp(bank, U.clamp(w * s.speed * 0.016, -0.34, 0.34), 8, dt); flip += dt; } airT = s.state === 'air' ? airT + dt : 0;
    const run = (amp, lean) => {                                    // 다리 각도는 땅 기준이라 몸이 기운 만큼 되돌린다
      const mix = (p, k) => U.lerp([0.10, -0.24, 0.05][k], p[k], amp); g[K.lean] = lean; g[K.lLx] = mix(lp, 0) - lean; g[K.kL] = min(-0.02, mix(lp, 1)); g[K.fL] = mix(lp, 2); g[K.lRx] = mix(rp, 0) - lean; g[K.kR] = min(-0.02, mix(rp, 1)); g[K.fR] = mix(rp, 2);
      const foot = (p) => 0.45 * (1 - cos(mix(p, 0))) + 0.43 * (1 - cos(mix(p, 0) + mix(p, 1))) - 0.10 * U.smooth(0, -0.4, mix(p, 2)), w = (c * 2) % 1; g[K.y] = -min(foot(lp), foot(rp)) - 0.015 + sin(U.sat((w - 0.62) / 0.38) * PI) * 0.055 * amp;
      g[K.aLx] = 0.18 - (mix(lp, 0) - 0.25) * 1.05; g[K.aLz] = -0.20 - 0.10 * amp; g[K.eL] = 1.25 + 0.55 * U.sat(0.6 - mix(lp, 0)); g[K.roll] = sin(s.phase) * 0.030 * amp + bank; g[K.spZ] = -sin(s.phase) * 0.055 * amp - bank * 0.35; g[K.spX] = -0.05 * amp + cos(s.phase * 2) * 0.025 * amp;
    };
    const pose = (o) => { for (const k in o) g[K[k]] = o[k]; }; let snap = 20, film = 1;
    if (s.sitting) { const b = sin(S.now * 1.9); pose({ y: -0.8, lean: 0.12, spX: -0.3, spY: 0, hdX: 0.10 + b * 0.12, hdY: 0, lLx: 1.95, lLz: -0.22, kL: -1.95, lRx: 1.8, lRz: 0.25, kR: -1.7, aLx: 1.55 + b * 0.25, aLz: 0.25, eL: 1.75, aRx: 0.75, aRz: 0.15, eR: 0.4 }); snap = 9; film = 0; }
    else if (s.state === 'air') {
      const fall = U.smooth(3, -13, s.vy), k = sin(S.now * 19) * fall, side = floor(s.phase / PI) % 2, [a, b] = [[U.lerp(1.50, 0.75, fall) + k * 0.35, U.lerp(-1.85, -0.55, fall)], [U.lerp(-0.62, 0.22, fall) - k * 0.35, U.lerp(-0.55, -0.42, fall)]], [l, r] = side ? [a, b] : [b, a];
      pose({ lLx: l[0], kL: l[1], lRx: r[0], kR: r[1], lLz: -0.08, lRz: 0.08, fL: -0.45, fR: -0.45, aLx: U.lerp(1.9, 2.55, fall) + k * 0.7, aLz: -0.55 - fall * 0.35, eL: 0.55, lean: U.lerp(-0.30, 0.10, fall), roll: bank }); snap = airT < 0.12 ? 30 : 16;
    } else if (s.state === 'wallrun') { run(1.05, -0.22); g[K.roll] = s.side * 0.50; g[K.spZ] = -s.side * 0.12; if (s.side > 0) g[K.aLz] = -1.0; g[K.aLx] = U.lerp(g[K.aLx], 0.5, 0.4); snap = 40; }
    else if (s.state === 'climb') { run(1.05, 0.10); g[K.aLx] = 2.5 + sin(s.phase) * 0.6; g[K.eL] = 0.5; snap = 40; }
    else if (s.state === 'slide') { pose({ y: -0.68, lean: 1.04, spX: -0.42, spZ: 0.10, lLx: 0.40, kL: -0.10, fL: 0.2, lRx: 1.25, kR: -1.80, aLx: -0.55, aLz: -0.80, eL: 0.25, roll: 0.10 }); snap = 28; }
    else if (s.state === 'vault') { pose({ lean: -0.45, roll: 0.55, lLx: 1.85, kL: -1.75, lRx: 1.55, kR: -1.35, lRz: 0.30, aLx: 0.45, aLz: -0.30, eL: 0.05 }); snap = 32; }
    else if (s.state === 'mantle') { pose({ lean: -0.60, lLx: 1.85, kL: -2.1, lRx: 0.1, kR: -0.5, fR: -0.5, aLx: 0.7, eL: 0.9 }); snap = 30; }
    else if (s.speed > 0.8) { run(U.lerp(0.42, 1.04, v), -0.08 - 0.30 * v); snap = 46; }
    else { const b = sin(S.now * (low ? 7 : 2.4)); pose({ lLx: 0.16, lLz: -0.16, kL: -0.24, fL: 0.08, lRx: -0.10, lRz: 0.16, kR: -0.14, fR: 0.22, aLx: 0.20, aLz: -0.18, eL: 0.55, spX: b * (low ? 0.07 : 0.02), y: -0.022 }); snap = 14; }
    if (low && !s.sitting && s.state === 'ground') { g[K.spX] -= 0.28; g[K.hdX] += 0.1; g[K.aLx] *= 0.5; }
    if (s.finder && !s.sitting && s.state === 'ground') { g[K.y] -= 0.07; g[K.lLx] += 0.22; g[K.kL] -= 0.36; g[K.fL] += 0.14; g[K.lRx] += 0.14; g[K.kR] -= 0.32; g[K.fR] += 0.16; }
    if (s.land > 0 && s.state === 'ground') { const k = U.sat(s.land * 4); g[K.y] -= 0.26 * k; g[K.kL] -= 0.72 * k; g[K.kR] -= 0.72 * k; g[K.lLx] += 0.42 * k; g[K.lRx] += 0.42 * k; g[K.lean] -= 0.16 * k; }
    const spin = flip < 0.46 && (s.state === 'air' || flip < 0.1) ? U.inOut(flip / 0.46) : 0; if (spin > 0) { const k = sin(spin * PI); for (const [a, b] of [['lLx', 1.75], ['lRx', 1.75], ['kL', -2.15], ['kR', -2.15], ['aLx', 1.1], ['eL', 1.5], ['spX', -0.42]]) g[K[a]] = U.lerp(g[K[a]], b, k); snap = 34; }

    const off = s.state === 'wallrun' ? s.side * 0.12 : 0; f.root.position.set(s.x + cos(s.yaw) * off, s.y, s.z - sin(s.yaw) * off); f.root.rotation.y = s.yaw; f.ease(g, snap, dt); if (spin > 0) f.tilt.rotation.x -= spin * U.TAU;   // 공중에서 한 번 더 뛸 때는 앞으로 한 바퀴 돈다
    f.setFace(s.sitting ? 'relief' : low || (s.state === 'air' && s.vy < -14) ? 'panic' : 'focus'); S.bottle.visible = s.sitting;

    // 어깨 위의 카메라는 언제나 촬영 방향을 본다 (쉴 때는 바닥에 내려놓는다)
    f.root.updateMatrixWorld(true); camDown = U.damp(camDown, s.sitting ? 1 : 0, 10, dt); f.root.worldToLocal(f.spine.localToWorld(v1.set(0.200, 0.655, -0.035))).lerp(v2.set(0.62, 0.142, -0.1), camDown); S.cam.position.copy(v1);
    eyeQ.setFromEuler(e1.set(s.filmPitch * (1 - camDown), s.filmYaw, 0, 'YXZ')); S.cam.quaternion.copy(camQ.copy(f.root.quaternion).invert().multiply(eyeQ)); S.cam.lamp.visible = !s.sitting && floor(S.now * 2.5) % 5 !== 0;
    // 오른손은 손잡이, 왼손은 조준할 때 렌즈를 받친다
    S.cam.updateMatrixWorld(true); hold = U.damp(hold, film ? 1 : 0, 12, dt); const grip = (x, y, z) => f.spine.worldToLocal(S.cam.localToWorld(v1.set(x, y, z))); if (hold > 0.01) { grip(0.105, -0.085, -0.225); reach(f.aR, f.eR, v1.x, v1.y, v1.z, 0.55, -1, 0.25, hold); }
    const aim = s.finder && !s.sitting ? 1 : 0; wallHand = U.damp(wallHand, aim, 14, dt); if (wallHand > 0.01) { grip(-0.045, -0.105, -0.315); reach(f.aL, f.eL, v1.x, v1.y, v1.z, -0.5, -1, 0.1, wallHand); } else if (s.state === 'wallrun' && s.side < 0) reach(f.aL, f.eL, -0.52, 0.46 + sin(s.phase) * 0.06, -0.16, -0.2, -1, 0.5, 0.85);
    f.sway(dt, S.now, 0.6 + v * 0.9);
    if (S.shade.visible) { const y = City.groundAt(s.x, s.z, s.y + 0.4); S.shade.position.set(s.x, y + 0.05, s.z); S.shade.scale.setScalar(U.clamp(1.25 - (s.y - y) * 0.03, 0.5, 1.25)); }

    // 땀방울
    sweat += dt * (s.sitting ? 0 : low ? 26 : s.hp < 60 ? 11 : v > 0.7 ? 4 : 0);
    while (sweat > 1) { sweat--; const a = Math.random() * 6.3; dust.push({ kind: 'drop', x: s.x + cos(a) * 0.2, y: s.y + (s.state === 'slide' ? 0.8 : 1.75), z: s.z + sin(a) * 0.2, vx: s.vx * 0.86 + cos(a) * 1.5, vy: 2.2 + Math.random() * 2, vz: s.vz * 0.86 + sin(a) * 1.5, size: 0.028 + Math.random() * 0.028, life: 0.5, t: S.now, n: 0 }); }
  }

  /** 발먼지, 순간 가속 고리 */
  let dustN = 0;
  function react(e, s) {
    const add = (n, spread, size, up, life = 0.5) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, r = Math.random() * spread; dust.push({ kind: 'puff', x: e.x + cos(a) * 0.25, y: e.y + 0.12, z: e.z + sin(a) * 0.25, vx: cos(a) * r, vy: up * Math.random(), vz: sin(a) * r, size: size * (0.7 + Math.random() * 0.8), life, t: S.now, n: dustN++ }); } };
    if (e.type === 'step' && e.power > 0.6) add(2, 0.9, 0.17, 1.1, 0.42); if (e.type === 'jump') add(8, 2.8, 0.24, 1); if (e.type === 'jump2') { add(7, 3, 0.20, 0.5); flip = 0; dust.push({ kind: 'ring', x: e.x, y: e.y + 0.1, z: e.z, vx: 0, vy: 0, vz: 0, dx: 0, dz: 0, size: 1.5, life: 0.3, t: S.now, n: dustN++ }); }
    if (e.type === 'land') add(Math.round(7 + e.power * 15), 3 + e.power * 4.5, 0.26 + e.power * 0.24, 1.2, 0.6); if (e.type === 'slide' || e.type === 'bounce') add(12, 4, 0.30, 1.6, 0.6); if (e.type === 'wall' || e.type === 'vault') add(6, 1.6, 0.20, 1.4); if (e.type === 'hurt') add(12, 6, 0.34, 4, 0.6);
    if (e.type === 'dash') { add(11, 3, 0.30, 1.2, 0.6); dust.push({ kind: 'ring', x: e.x, y: e.y + 1, z: e.z, vx: 0, vy: 0, vz: 0, dx: s.vx, dz: s.vz, size: 2.6, life: 0.34, t: S.now, n: dustN++ }); } if (dust.length > 260) dust.splice(0, dust.length - 260);
  }
  function drawDust(eye, s) {
    dust = dust.filter((d) => S.now - d.t < d.life && S.now >= d.t);
    for (const d of dust) { const a = S.now - d.t, u = a / d.life, k = d.kind === 'puff' ? (1 - Math.exp(-4 * a)) / 4 : a, x = d.x + d.vx * k, z = d.z + d.vz * k; if (d.kind === 'puff') F.smoke(x, d.y + d.vy * k + u * 0.1, z, d.size * (0.7 + U.outCubic(u) * 1.0), DUST, 0.12 + u * 0.88, d.n, 0, 0.85); else if (d.kind === 'drop') F.drop(x, d.y + d.vy * a - 7 * a * a, z, d.size * (1 - u * u)); else ring3(x, d.y, z, d.size * (0.25 + U.outCubic(u)), d.dx || d.dz ? v3.set(d.dx, 0, d.dz + 0.001).normalize() : UP, [1.5, 1.7, 2.0], u, d.n % 9, 1 - u); }
    // 미끄러질 때 튀는 불꽃과 긴 먼지
    if (s && s.state === 'slide') { const f = floor(S.now * 40); for (let i = 0; i < 9; i++) { const k = H(f + i * 3), a = (k - 0.5) * 1.3, v = 3 + H(f + i) * 5, q = H(f + i + 9) * 0.12, sy = sin(s.yaw + a), cy = cos(s.yaw + a); F.flash('streak', s.x + sy * v * q, s.y + 0.06 + H(f + i * 5) * 2 * q, s.z + cy * v * q, 0.022, [3.4, 1.9, 0.6], { a: 0.9, sx: 9, dir: [sy, 0.35, cy] }); } }
  }

  function drawJobs(t, D) {
    const q = D && D.shots.find((e) => e.state === 'show' && (e.s.spot || e.s.guide) && t < e.s.to); S.spot.visible = !!q;                      // 명장면 위치
    if (q) { const p = q.s.spot || q.s.guide; S.spot.position.set(p.x, p.y + 0.06, p.z); S.spot.children[0].scale.set(p.r, q.here ? 2.6 : 14, p.r); S.spot.children[1].scale.set(p.r, 1, p.r); for (const m of S.spot.children) m.material.uniforms.uHere.value = q.here ? 1 : 0; }
    for (const s of D ? D.strays : []) {                                                                                                     // 유탄
      const u = (t - s.t) / (s.hit - s.t), after = t - s.hit; if (u < 0 || after > 0.9) continue;
      if (u < 1) {
        F.plate('danger', s.x, s.y + 0.08, s.z, 2.9, UP, RED, { u, a: min(1, u * 9) }); const at = (k) => [U.lerp(s.fx, s.x, k), U.lerp(s.fy, s.y, k * k) + sin(k * PI) * 3, U.lerp(s.fz, s.z, k)], [x, y, z] = at(u), pts = []; for (let i = 0; i < 16; i++) pts.push(...at(max(0, u - i * 0.016)));
        F.ribbon(pts, (k) => 1.5 * (1 - k), GLOW.vill, (k) => 1 - k, 0); F.flash('glow', x, y, z, 3.4, GLOW.vill, { a: 0.8 }); F.flash('star', x, y, z, 1.15 + sin(t * 60) * 0.12, GLOW.vill, { u: 0.1, seed: floor(t * 30), spin: t * 9 }); lightUp(x, y, z, GLOW.vill, 0.7, 12);
      } else {
        const k = after / 0.9, o = U.outCubic(k); if (after < 0.22) F.flash('star', s.x, s.y + 1.2, s.z, 3.3 + after * 6, GLOW.vill, { u: after / 0.22, seed: floor(s.t * 10), spin: s.t }); F.flash('glow', s.x, s.y + 1, s.z, 7, GLOW.vill, { a: (1 - k) * (1 - k) }); F.plate('crack', s.x, s.y + 0.04, s.z, 2.6 * U.outCubic(after * 6), UP, [1.6, 0.4, 3], { u: Math.exp(-after * 4), seed: floor(s.t) % 9, a: 1 - k }); ring3(s.x, s.y + 0.2, s.z, 1 + o * 5, UP, [1.5, 0.8, 2.4], k, 1, 1 - k); sparks(s.x, s.y + 0.6, s.z, 20, 24, after, 0.8, 0.07, GLOW.vill, floor(s.t) * 3, 16, 0.7); lightUp(s.x, s.y + 1.4, s.z, GLOW.vill, 1.8 * (1 - k), 18); shock(s.x, s.y + 1, s.z, 1 + after * 20, 0.5 * (1 - k));
        for (let i = 0; i < 16; i++) { const a = (i / 16) * U.TAU + H(i), r = 0.6 + o * (1.8 + H(i + 4) * 1.8); F.smoke(s.x + cos(a) * r, s.y + 0.4 + o * (0.4 + H(i + 8) * 1.6), s.z + sin(a) * r, 0.55 + o * 0.6, F.VSMOKE, 0.08 + k * 0.92, i, 0); } F.say(s.x, s.y + 3.4, s.z, 1.8 * (after < 0.08 ? 0.5 + after * 9 : 1.2), '펑!', 'vill', floor(s.t), U.sat(2.2 - after * 2.6));
      }
    }
  }
  F.VSMOKE = F.lin('#a98fd6');

  // ── 한 장면 그리기 ───────────────────────────────────────────
  const DAY = [[0.97, 0.885, 0.74], [0.365, 0.465, 0.665], [0.335, 0.325, 0.345]], EVE = [[0.42, 0.20, 0.13], [0.115, 0.085, 0.21], [0.14, 0.075, 0.105]];
  /**
   * s: 카메라맨 상태, A/B: 주인공과 흑막, t: 전투 시간, eye: 촬영 카메라 위치
   * D: 명장면 표시와 유탄 정보, show: 카메라맨을 보일지, viewPos: 보는 카메라 위치
   * again: 같은 순간을 다른 카메라에 맞춰 한 번 더 그릴 때. 그림자는 방금 것을 그대로 쓴다
   */
  S.draw = (dt, t, s, A, B, eye, D, show, viewPos, again) => {
    S.now += dt; const P = Paint.u; P.uTime.value = S.now % 600; P.uSpin.value.x = (S.now * 0.00035) % 1; best = null; Post.shocks.length = 0; S.punch = S.big = 0; F.day = U.lerp(0.25, 0.8, Fight.dark(t)); S.wn = 0; for (const w of S.waves) w.visible = false; F.begin(viewPos);
    drawActor(S.hero, A, t, dt, 0, eye); drawActor(S.vill, B, t, dt, 1, eye); drawTrail(0, t, A); drawTrail(1, t, B);
    const bz = hypot(viewPos.x - S.boss.root.position.x, viewPos.z - S.boss.root.position.z) < 90; S.boss.root.visible = bz; if (bz) { goal.set(Rig.POSES.chair); goal[K.aRx] = 0.95 + sin(S.now * 9) * 0.05; goal[K.aRy] = 0.35; goal[K.aRz] = -0.32; goal[K.eR] = 1.95; goal[K.hdY] = sin(S.now * 1.3) * 0.22; S.boss.ease(goal, 8, dt); S.boss.setFace('shout'); S.boss.sway(dt, S.now); }
    drawStaff(s, dt, show); drawEvents(t); drawFinale(t, A, B, D); drawJobs(t, D); drawDust(viewPos, show ? s : null); const flash = drawFlashback(t, dt, s); S.plugFront.visible = t < Fight.T.kick + 0.07; S.plugBack.visible = t < Fight.T.exit; if (S.both) { S.shade.visible = true; S.shade.position.set(s.x, s.y + 0.05, s.z); F.drop(s.x + 0.6, s.y + 1.8, s.z, 0.05); } F.end(viewPos);

    // 결전에서는 하늘이 어두워지고, 기운이 주변을 비춘다
    const k = Fight.dark(t), mix = (c, i) => c.setRGB(...DAY[i].map((v, j) => U.lerp(v, EVE[i][j], k))); P.uDark.value = k; mix(P.uSunC.value, 0); mix(P.uUp.value, 1); mix(P.uDown.value, 2); Object.assign(Post.grade, { dark: k, flash, punch: S.punch, calm: S.calm });
    const lamp = (i, x, y, z, r, c, p) => { P.uLamp.value[i].set(x, y, z, p > 0.01 ? r : 0); P.uLampC.value[i].set(c[0] * p, c[1] * p, c[2] * p); }, ha = A.on ? max(0, A.aura - 0.3) : 0, va = B.on ? max(0, B.aura - 0.3) : 0, O = S.orb, day = U.lerp(0.22, 1, k);
    lamp(0, A.x, A.y + 1.8, A.z + 0.4, 26, [1, 0.62, 0.16], ha * U.lerp(0.25, 1.7, k) * (0.94 + 0.06 * sin(S.now * 31))); if (O) lamp(1, O.x, O.y, O.z, 60, [0.55, 0.16, 1], 2.4 * (0.95 + 0.05 * sin(S.now * 23))); else lamp(1, B.x, B.y + 1.8, B.z + 0.4, 26, [0.55, 0.2, 1], va * U.lerp(0.22, 1.9, k)); if (best) lamp(2, best.x, best.y, best.z, best.r, best.c, best.k * 0.62 * day); else lamp(2, 0, 0, 0, 0, HOT, 0);
    if (!again) Paint.shadows(renderer, scene, s.x - sin(s.filmYaw || 0) * 9, s.y, s.z - cos(s.filmYaw || 0) * 9); return flash;
  };

  /** 촬영 카메라 화면을 작은 해상도로 그려 둔다. 광장 전광판에도 같은 화면이 나온다. */
  S.shoot = (camera) => { const seen = S.parts[0].layers.isEnabled(0), shade = S.shade.visible, spot = S.spot.visible; town.screen.material.uniforms.uArt.value = film[filmAt].texture; filmAt = 1 - filmAt; body(false); F.sweat(false); pick(camera, 360); S.shade.visible = S.spot.visible = false; Post.film(scene, camera, film[filmAt]); body(seen); F.sweat(true); S.shade.visible = shade; S.spot.visible = spot; town.screen.material.uniforms.uArt.value = film[filmAt].texture; };
  /** 카메라맨 없이 그릴 때 */
  S.hide = (on) => { S.staff.root.visible = !on; F.sweat(!on); if (on) S.shade.visible = false; };
  /** 화면 전체 또는 일부분에 그린다. area는 화면 비율 [왼쪽, 아래, 너비, 높이] */
  S.render = (camera, area) => { const V = S.view; pick(camera, S.h * S.ratio * (area ? area[3] : 1)); Post.render(scene, camera, S.w, S.h, S.ratio, S.now, { area, focus: V.focus, deep: V.deep, blur: V.blur, rush: V.rush, motion: V.motion }); };
  /** 영상으로 뽑을 때: 화면 대신 종이(out)에 그린다. area는 종이 안의 자리 */
  S.print = (camera, out, area) => { const V = S.view; pick(camera, out.height * (area ? area[3] : 1)); Post.render(scene, camera, out.width, out.height, 1, S.now, { area, out, focus: V.focus, deep: V.deep, blur: V.blur, rush: V.rush, motion: V.motion }); };
  /** 화면을 한 가지 색으로 비운다 */
  S.blank = (r, g, b) => { renderer.setRenderTarget(null); renderer.setClearColor(new THREE.Color().setRGB(r / 255, g / 255, b / 255), 1); renderer.clear(); };
  /** 작은 모니터(rect: 화면 픽셀)와 속도선을 덧그린다 */
  S.overlay = (rect, lines) => {
    monitor.visible = !!rect; rush.visible = lines > 0.02; if (!monitor.visible && !rush.visible) return;
    if (rect) { monitor.scale.set(rect.w, rect.h, 1); monitor.position.set(rect.x + rect.w / 2, S.h - rect.y - rect.h / 2, 0); monitor.material.uniforms.map.value = film[filmAt].texture; monitor.material.uniforms.time.value = S.now; }
    if (rush.visible) { rush.scale.set(S.w, S.h, 1); rush.position.set(S.w / 2, S.h / 2, 0); const u = rush.material.uniforms; u.power.value = lines; u.time.value = S.now; u.ratio.value = S.w / S.h; }
    renderer.setRenderTarget(null); renderer.render(hud, hudCam);
  };
  S.resize = (w, h, ratio) => { S.w = w; S.h = h; S.ratio = ratio; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); hudCam.right = w; hudCam.top = h; hudCam.updateProjectionMatrix(); };
  S.clearDust = () => { dust = []; flip = 9; for (const f of [S.hero, S.vill, S.staff]) f.settle(); };
  /** 효과 글자를 미리 만들어 그래픽 메모리에 올린다 */
  S.letters = () => { for (const e of Fight.events) if (e.text) renderer.initTexture(F.word(e.text, e.tint).map); renderer.initTexture(F.word('펑!', 'vill').map); for (const [f, list] of [[S.hero, ['angry', 'shout', 'hurt', 'sad', 'tired', 'blank']], [S.vill, ['smirk', 'shout', 'hurt', 'blank']], [S.staff, ['focus', 'panic', 'relief']], [S.sage, ['relief', 'shades']], [S.boss, ['shout']]]) for (const k of list) renderer.initTexture(Models.face(k, f.spec.id, f.spec.face)); };
  S.react = react; S.info = () => renderer.info; S.free = (key = 'half') => Post.free(key);

  // ── 화질 ───────────────────────────────────────────────────
  /** 그래픽 장치 이름을 보고 알맞은 단계를 고른다 */
  S.guess = () => { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); S.gpu = n; S.shared = /intel|uhd|iris/i.test(n) && !/arc/i.test(n); return /swiftshader|llvmpipe|basic render/i.test(n) || /mali|adreno|powervr/i.test(n) || S.shared ? 'low' : /rtx|gtx|radeon rx|radeon pro|apple m|arc/i.test(n) ? 'high' : 'mid'; };
  S.quality = (name) => {
    if (Post.name === name && S.ready) return; Post.setLevel(name); const L = Post.level; if (L.soft) Paint.defines.SOFT = 1; else delete Paint.defines.SOFT; Paint.setShadows(L.near, L.far);
    if (S.ready) scene.traverse((o) => { const m = o.material; if (!m || !m.defines || !('uNear' in (m.uniforms || {}))) return; if (!!m.defines.SOFT !== !!L.soft) { if (L.soft) m.defines.SOFT = 1; else delete m.defines.SOFT; m.needsUpdate = true; } });
  };

  function buildMarks() {
    const wave = () => Paint.make('varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', `varying vec2 vUv; varying vec3 vW; uniform float uFade, uR; ${Paint.LIGHT} void main() { float n = texture2D(uNoise, vec2(vUv.x * uR * 0.55, vUv.y * 0.35 - uTime * 1.5)).r, m = texture2D(uNoise, vec2(vUv.x * uR * 1.4, vUv.y * 0.6 - uTime * 2.6)).b, y = vUv.y, f = smoothstep(0.02, 0.10, 1.0 - y - (n * 0.55 + m * 0.35) * y * 1.1), hot = exp(-y * 5.0); vec3 c = mix(vec3(2.8, 0.22, 0.04), vec3(4.2, 2.1, 0.45), hot + (m - 0.4) * 0.5); gl_FragColor = vec4(c * f, f * 0.55) * uFade; }`, { uFade: { value: 1 }, uR: { value: 1 } }, F.MIX), tube = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, 0.5, 0);
    S.waves = [0, 1, 2].map(() => { const m = Rig.show(new THREE.Mesh(tube, wave()), 1); m.renderOrder = 6; m.visible = false; scene.add(m); return m; });
    // 명장면 위치 표시: 빛기둥과 바닥 고리
    S.spot = new THREE.Group(); const O = { uHere: { value: 0 } }, vs = 'varying vec2 vUv; varying vec3 vL, vW; void main() { vUv = uv; vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
    const column = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 64, 1, true).translate(0, 0.5, 0), Paint.make(vs, `varying vec2 vUv; varying vec3 vL, vW; uniform float uHere; ${Paint.LIGHT} void main() { float h = vW.y, y = clamp(vUv.y, 0.0, 1.0), k = fract(vUv.x * 16.0), v = abs(k - 0.5) * 2.0, c = fract(y * 7.0 - uTime * 0.9 + v * 0.28), arrow = smoothstep(0.02, 0.06, c) * smoothstep(0.26, 0.20, c) * step(v, 0.62), a = pow(max(0.0, 1.0 - y), 2.0); vec3 g = mix(vec3(2.4, 1.05, 0.05), vec3(0.35, 2.2, 0.75), uHere); float l = (a * (0.16 + arrow * 0.70) + pow(max(0.0, 1.0 - y), 14.0) * 0.6) * mix(0.05, 1.0, smoothstep(4.0, 17.0, length(vW - uEye))); gl_FragColor = vec4(g * l, l * 0.30); }`, O, F.MIX));
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1).rotateX(-PI / 2), Paint.make(vs, `varying vec2 vUv; varying vec3 vL, vW; uniform float uHere; ${Paint.LIGHT} void main() { float r = length(vL.xz), a = atan(vL.z, vL.x) / 6.2831853, aa = fwidth(r); float ring = smoothstep(0.022 + aa, 0.022 - aa, abs(r - 0.975)), dash = smoothstep(0.030 + aa, 0.030 - aa, abs(r - 0.90)) * step(0.5, fract(a * 24.0 + uTime * 0.25)), fill = smoothstep(1.0, 0.3, r) * 0.0 + smoothstep(0.55, 0.98, r) * step(r, 0.98) * 0.16; vec2 q = abs(vL.xz); float cr = smoothstep(0.014 + aa, 0.014 - aa, min(q.x, q.y)) * step(r, 0.20); vec3 g = mix(vec3(2.7, 1.25, 0.06), vec3(0.4, 2.5, 0.85), uHere); float l = max(max(ring, dash), max(cr, fill)); gl_FragColor = vec4(g * l, l * 0.55); }`, O, { ...F.MIX, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    S.spot.add(column, disc); for (const m of S.spot.children) { m.layers.set(1); m.frustumCulled = false; m.renderOrder = 4; } scene.add(S.spot);
    S.shade = new THREE.Mesh(new THREE.CircleGeometry(0.72, 36).rotateX(-PI / 2), Paint.make('varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', 'varying vec2 vUv; void main() { float r = length(vUv - 0.5) * 2.0, a = smoothstep(1.0, 0.35, r) * 0.42 + smoothstep(0.10, 0.03, abs(r - 0.88)) * 0.35; gl_FragColor = vec4(vec3(0.008, 0.012, 0.03) * a, a); }', {}, { ...F.MIX, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })); S.shade.layers.set(1); S.shade.renderOrder = 1; scene.add(S.shade);
  }
  function buildHud() {
    const vs = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'; hud = new THREE.Scene(); hudCam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
    monitor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ depthTest: false, uniforms: { map: { value: null }, time: { value: 0 } }, vertexShader: vs, fragmentShader: 'varying vec2 vUv; uniform sampler2D map; uniform float time; void main() { vec3 c = texture2D(map, vUv).rgb; c *= 0.955 + 0.045 * sin(vUv.y * 620.0); c *= 1.0 - 0.32 * pow(length(vUv - 0.5) * 1.25, 3.0); c += 0.02 * step(0.985, fract(vUv.y - time * 0.21)); gl_FragColor = vec4(c, 1.0); }' }));
    rush = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ depthTest: false, transparent: true, uniforms: { power: { value: 0 }, time: { value: 0 }, ratio: { value: 1.7 } }, vertexShader: vs, fragmentShader: `varying vec2 vUv; uniform float power, time, ratio; float h(float n) { return fract(sin(n * 91.7) * 4375.5); }
      void main() { vec2 p = (vUv - 0.5) * vec2(ratio, 1.0); float t = atan(p.y, p.x), r = length(p) / (0.5 * length(vec2(ratio, 1.0))), f = floor(time * 24.0), v = 0.0; for (float s = 0.0; s < 2.0; s++) { float a = t * (24.0 + s * 21.0), i = floor(a), k = h(i + f * 7.3 + s * 51.0), e = abs(fract(a) - 0.5) * 2.0, in0 = 0.58 + 0.34 * h(i * 1.7 + f + s * 9.0); v = max(v, step(0.60, k) * smoothstep(in0, 1.05, r) * smoothstep(smoothstep(in0 - 0.05, 1.2, r), 0.0, e) * (1.0 - s * 0.35)); } gl_FragColor = vec4(1.0, 1.0, 1.0, v * 0.70 * power); }` }));
    monitor.renderOrder = 2; rush.renderOrder = 1; monitor.frustumCulled = rush.frustumCulled = false; hud.add(rush, monitor);
  }

  /** 셰이더를 한꺼번에 맡겨 둔다. 그래픽 쪽이 뒤에서 만드는 동안 이쪽은 배우를 빚는다 */
  function brew() {
    const cam = new THREE.PerspectiveCamera(), box = new THREE.BoxGeometry(), set = new THREE.Scene(), bones = new THREE.Skeleton([new THREE.Bone()]), add = (mat, kind) => { const m = kind === 'skin' ? new THREE.SkinnedMesh(box, mat) : kind === 'many' ? new THREE.InstancedMesh(box, mat, 1) : new THREE.Mesh(box, mat); if (kind === 'skin') m.bind(bones); set.add(m); };
    for (const k in Post.mats) add(Post.mats[k]); for (const k of ['one', 'skin', 'many']) add(k === 'one' ? Paint.castMat : Paint.castMat.clone(), k); for (const m of [Paint.toon(), Paint.ink(), echoMat([1, 1, 1]), ...Rig.ghosts()]) add(m, 'skin'); add(Paint.toon()); add(Paint.ink()); S.brewed = set;
    return Promise.all([renderer.compileAsync(set, cam), renderer.compileAsync(scene, cam)]);
  }

  /** say: 지금 하는 일을 알리고 화면이 바뀔 틈을 준다 */
  S.init = async (canvas, wish, say) => {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = false; S.renderer = renderer;
    S.auto = S.guess(); Post.init(renderer); S.quality(Post.LEVELS[wish] ? wish : S.auto); const L = Post.level; Models.coarse({ high: 1, mid: 1.35, low: 1.75 }[Post.name]);
    await say('하늘 칠하는 중'); Sky.bake(renderer, L.sky, L.steps); scene = S.scene = new THREE.Scene(); scene.add(Sky.dome(), Post.aoQuad); Paint.u.uSun.value.copy(Sky.DAY_SUN);
    await say('도시 세우는 중'); town = Town.build(scene, L.detail, renderer.capabilities.getMaxAnisotropy()); S.plugFront = town.plugFront; S.plugBack = town.plugBack; F.init(renderer, scene); buildMarks(); const ready = brew(); await buildCast(say); buildHud(); await say('조명 켜는 중'); await ready;
    film = [0, 1].map(() => { const t = new THREE.WebGLRenderTarget(640, 360, { depthBuffer: false, generateMipmaps: false }); return t; }); town.screen.material.uniforms.uArt.value = film[0].texture; S.ready = true;
  };
  return S;
})();
