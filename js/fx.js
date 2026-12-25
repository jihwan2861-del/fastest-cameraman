'use strict';
/*
  효과 재료: 섬광, 연기, 바닥 고리, 띠(궤적과 번개), 돌과 유리 파편, 꽃잎, 기운, 광선, 효과 글자.
  같은 종류는 한 번에 묶어 그려서 수백 개가 나와도 가볍습니다. 무엇을 언제 그릴지는 stage.js가 정합니다.
*/
const Fx = (() => {
  const F = {}, LIGHT = Paint.LIGHT, v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), e1 = new THREE.Euler(), col = new THREE.Color(), FRONT = new THREE.Vector3(0, 0, 1);
  const lin = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.pow(v / 255, 2.2)); };
  // 색은 그대로 더하고, 알파만큼 뒤를 가린다. 잔상용 표시(알파 채널)는 건드리지 않는다
  const MIX = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
  const SOFT = 'uniform sampler2D uScene; uniform vec4 uEdge; float gap(float z) { if (uEdge.w < 0.5) return 99.0; float d = texelFetch(uScene, ivec2(gl_FragCoord.xy), 0).r; return uEdge.x * uEdge.y / (uEdge.y - d * (uEdge.y - uEdge.x)) - z; }';
  const soft = Paint.soft; F.MIX = MIX;
  let scene;
  const put = (m, order = 0, ...layers) => { m.frustumCulled = false; m.renderOrder = order; m.layers.set(layers.length ? layers[0] : 1); layers.slice(1).forEach((l) => m.layers.enable(l)); scene.add(m); return m; };

  class Batch {
    constructor(geo, mat, cap, spec, order) {
      const g = (this.geo = new THREE.InstancedBufferGeometry()); g.setIndex(geo.index); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
      this.at = {}; this.cap = cap; this.n = 0; for (const k in spec) { const b = new THREE.InstancedBufferAttribute(new Float32Array(cap * spec[k]), spec[k]); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); this.at[k] = b; }
      this.mesh = put(new THREE.Mesh(g, mat), order);
    }
    set(k, i, ...v) { this.at[k].array.set(v, i * v.length); }
    end() { this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) for (const k in this.at) { const a = this.at[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; } this.n = 0; }
  }

  // ── 섬광: 늘 화면을 보는 판 ───────────────────────────────────────
  const KIND = { star: 0, glow: 1, ring: 2, streak: 3, slash: 4, lines: 5, glint: 6 };
  const FLASH_V = `
    attribute vec4 iP, iQ, iB; attribute vec3 iA, iD; attribute vec2 iS; varying vec2 vP; varying vec4 vQ, vB; varying vec3 vA, vW;
    void main() {
      vP = position.xy; vQ = iQ; vA = iA; vB = iB; vec4 mv = viewMatrix * vec4(iP.xyz, 1.0); mv.xyz += normalize(mv.xyz) * iS.y; vec2 q = position.xy; float c = cos(iQ.x), s = sin(iQ.x);
      if (dot(iD, iD) > 0.0) { vec3 d = mat3(viewMatrix) * iD; float l = length(d.xy); vec2 x = l > 1e-4 ? d.xy / l : vec2(1.0, 0.0); c = x.x; s = x.y; q.x *= max(0.12, iS.x * l / length(iD)); } else q.x *= iS.x;
      mv.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y) * iP.w; vW = iP.xyz; gl_Position = projectionMatrix * mv;
    }`;
  const FLASH_F = `
    varying vec2 vP; varying vec4 vQ, vB; varying vec3 vA, vW; ${LIGHT}
    float h1(float n) { return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
    void main() {
      float r = length(vP), a = atan(vP.y, vP.x), kind = vQ.y, u = vQ.z, sd = vQ.w, turn = a / 6.2831853 + 0.5; vec4 o = vec4(0.0); if (r > 1.0 && kind != 3.0 && kind != 6.0) discard;
      if (kind < 0.5) {                                                  // 충격 별: 하얀 심지, 색 테, 먹선
        float n = 9.0 + floor(h1(sd) * 5.0), k = turn * n, i = mod(floor(k), n), f = fract(k), tri = 1.0 - abs(f - 0.5) * 2.0, len = mix(0.46, 0.96, h1(i + sd * 3.7)), R = mix(0.24, len, pow(tri, 2.1)) * mix(0.62, 1.0, smoothstep(0.0, 0.22, u)), aa = fwidth(r) + 0.003;
        float hole = R * smoothstep(0.32, 1.0, u) * 1.02, body = smoothstep(-aa, aa, R - r) * smoothstep(hole - aa, hole + aa, r), ink = smoothstep(-aa, aa, R + 0.040 - r) * smoothstep(hole - 0.035 - aa, hole - 0.035 + aa, r), core = smoothstep(-aa, aa, mix(0.68, 0.50, u) * R - r + 0.03);
        vec3 c = mix(vA, mix(vA, vec3(1.0), 0.86) * 3.4, core); o = vec4(mix(vec3(0.010, 0.008, 0.030), c, body), max(body, ink * vB.a));
      } else if (kind < 1.5) { float g = max(0.0, exp(-r * r * 4.6) - 0.0101); o = vec4(vA * (g + 0.6 * pow(max(0.0, 1.0 - r), 6.0)) * vB.a, 0.0); }
      else if (kind < 2.5) {                                             // 둥근 충격파
        float n = textureLod(uNoise, vec2(turn * 2.0, sd * 0.37), 3.0).r, w = mix(0.16, 0.012, u) * (0.35 + 1.1 * n), d = abs(r - 0.90 + w * 0.5), aa = fwidth(r); o = vec4(vA, 0.55) * smoothstep(w + aa, w - aa, d) * vB.a; o.rgb *= 1.0 + 1.4 * smoothstep(w, 0.0, d);
      } else if (kind < 3.5) { float w = 1.0 - abs(vP.x), y = abs(vP.y) / (0.04 + 0.9 * w * w), g = exp(-y * y * 6.0) * smoothstep(0.0, 0.25, w); o = vec4(mix(vA, vec3(2.6), smoothstep(0.55, 1.0, g) * 0.8) * g * vB.a, g * 0.25 * vB.a); }
      else if (kind < 4.5) {                                             // 발차기, 주먹의 휘두른 자국
        float k = a / 2.15, w = 0.42 * pow(max(0.0, 1.0 - k * k), 1.3), n = texture2D(uNoise, vec2(r * 1.3 + sd, a * 0.05)).b, e = 0.95 - r, aa = fwidth(r), band = smoothstep(-aa, aa, e) * smoothstep(w + aa, w - aa, e), cut = smoothstep(u * 1.3 - 0.35, u * 1.3 - 0.1, 0.5 + 0.5 * k + (n - 0.5) * 0.9); float s = smoothstep(w, 0.0, e); o = vec4(mix(vA * 0.7, vec3(2.8), s * s) * band * cut, band * cut * 0.7 * (0.3 + 0.7 * s)) * vB.a;
      } else if (kind < 5.5) {                                           // 사방으로 뻗는 선
        float n = 46.0, k = turn * n, i = floor(k), f = abs(fract(k) - 0.5) * 2.0, z = h1(i + sd), s0 = 0.18 + 0.55 * u + z * 0.22, e = s0 + (0.16 + 0.3 * h1(i * 1.7 + sd)) * (1.0 - u * 0.6), g = step(0.42, z) * smoothstep(s0, s0 + 0.04, r) * smoothstep(e, e - 0.12, r) * smoothstep(0.55, 0.1, f * (0.6 + 0.6 * z)); o = vec4(vA * g, g * 0.4) * vB.a;
      } else { vec2 q = abs(vP); float g = 0.010 / (q.y + 0.010) * pow(max(0.0, 1.0 - q.x), 2.0) + 0.010 / (q.x + 0.010) * pow(max(0.0, 1.0 - q.y * 1.7), 2.0) + exp(-r * r * 38.0) * 1.2; g = max(0.0, g - 0.012) * step(max(q.x, q.y), 1.0); o = vec4(vA * g * vB.a, 0.0); }
      if (o.a < 0.002 && max(o.r, max(o.g, o.b)) < 0.002) discard; float d = length(vW - uEye), k = 1.0 - (1.0 - exp(-pow(max(0.0, d - uFog.x) * uFog.y, 1.25))) * 0.7; gl_FragColor = vec4(o.rgb * k, o.a);
    }`;
  let flashes;
  /** kind: 모양, c: 색(HDR), o: {spin, u, seed, a, sx, back, dir} */
  F.day = 1;                                                              // 낮에는 뿌연 번짐을 줄여 형태가 또렷하게 (stage가 매 프레임 정한다)
  F.flash = (kind, x, y, z, size, c, o = {}) => {
    const b = flashes, i = b.n; if (i >= b.cap || size <= 0) return; const dim = kind === 'glow' ? F.day : 1; b.n++; b.set('iP', i, x, y, z, size); b.set('iQ', i, o.spin || 0, KIND[kind], o.u || 0, o.seed || 0); b.set('iA', i, c[0], c[1], c[2]); b.set('iB', i, 0, 0, 0, (o.a ?? 1) * dim); b.set('iS', i, o.sx || 1, o.back || 0); const d = o.dir; b.set('iD', i, d ? d[0] : 0, d ? d[1] : 0, d ? d[2] : 0);
  };

  // ── 연기: 뭉게구름 모양 네 가지를 구워 두고, 해를 받는 쪽만 밝게 칠한다 ─────────────
  function bakePuffs(renderer) {
    const n = 1024, t = new THREE.WebGLRenderTarget(n, n, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }), s = new THREE.Scene(), m = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv; float h(float n) { return fract(sin(n * 78.233 + 1.3) * 43758.5453); }
        void main() { vec4 sum = vec4(0.0); vec2 cell = floor(vUv * 2.0); float s = cell.x * 31.0 + cell.y * 67.0 + 5.0;
          for (int k = 0; k < 4; k++) { vec2 p = (fract(vUv * 2.0 + (vec2(k & 1, k >> 1) - 0.5) / ${n}.0) - 0.5) * 2.16; float best = -1.0; vec3 N = vec3(0.0, 0.0, 1.0);
            for (float i = 0.0; i < 40.0; i++) { float a = h(i + s) * 6.2831853, q = sqrt(h(i * 1.7 + s + 9.0)) * 0.66, r = mix(0.40, 0.15, q / 0.66) * (0.75 + 0.6 * h(i * 2.3 + s)); vec2 d = p - vec2(cos(a), sin(a)) * q; float e = r * r - dot(d, d); if (e > 0.0) { float z = sqrt(e) + (0.66 - q) * 0.62; if (z > best) { best = z; N = normalize(vec3(d + vec2(cos(a), sin(a)) * q * 0.45, sqrt(e) + 0.05)); } } }
            if (best > 0.0) sum += vec4(N.xy * 0.5 + 0.5, best / 1.05, 1.0); }
          gl_FragColor = sum.a > 0.0 ? vec4(sum.rgb / sum.a, sum.a * 0.25) : vec4(0.5, 0.5, 0.0, 0.0); }` });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; s.add(q); renderer.setRenderTarget(t); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(null); return t.texture;
  }
  const SMOKE_V = `
    attribute vec4 iP, iQ; attribute vec4 iA; varying vec2 vP, vUv2; varying vec4 vQ, vA; varying vec3 vW; varying float vZ, vS, vL; varying vec2 vR; uniform sampler2DShadow uNear, uFar; uniform mat4 uNearM, uFarM;
    float sunAt(vec3 p) { vec3 a = (uNearM * vec4(p, 1.0)).xyz, b = (uFarM * vec4(p, 1.0)).xyz; return max(abs(a.x - 0.5), abs(a.y - 0.5)) < 0.47 ? texture(uNear, a) : max(abs(b.x - 0.5), abs(b.y - 0.5)) < 0.49 ? texture(uFar, b) : 1.0; }
    void main() { vP = position.xy; vQ = iQ; vA = iA; vS = iP.w; vL = (sunAt(iP.xyz) + sunAt(iP.xyz + vec3(0.0, iP.w * 0.8, 0.0))) * 0.5; vec4 mv = viewMatrix * vec4(iP.xyz, 1.0); float c = cos(iQ.x), s = sin(iQ.x); vR = vec2(c, s); mv.xy += vec2(c * position.x - s * position.y, s * position.x + c * position.y) * iP.w; vZ = -mv.z; vW = (inverse(viewMatrix) * mv).xyz; float k = floor(iQ.w * 4.0); vUv2 = (vec2(mod(k, 2.0), floor(k * 0.5)) + position.xy * 0.5 + 0.5) * 0.5; gl_Position = projectionMatrix * mv; }`;
  const SMOKE_F = `
    varying vec2 vP, vUv2; varying vec4 vQ, vA; varying vec3 vW; varying float vZ, vS, vL; varying vec2 vR; uniform sampler2D uPuff; ${LIGHT} ${SOFT}
    void main() {
      vec4 t = texture2D(uPuff, vUv2); if (t.a < 0.02) discard; float u = vQ.y, heat = vQ.z, n = texture2D(uNoise, vP * 0.15 + vQ.w * 7.0).r * 0.62 + texture2D(uNoise, vP * 0.36 + vQ.w * 3.0).r * 0.38, k = t.b * 0.85 + n * 0.55, th = mix(-0.05, 1.12, u), al = smoothstep(th, th + 0.05, k) * smoothstep(0.35, 0.65, t.a); if (al < 0.01) discard;
      vec2 q = t.rg * 2.0 - 1.0; q = vec2(vR.x * q.x - vR.y * q.y, vR.y * q.x + vR.x * q.y); vec3 N = vec3(q, sqrt(max(0.0, 1.0 - dot(q, q)))), W = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * N.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * N.y + vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) * N.z);
      float d = dot(W, uSun) * 0.5 + 0.5, lit = smoothstep(0.50, 0.58, d + (n - 0.5) * 0.12), top = smoothstep(0.76, 0.84, d); vec3 c = vA.rgb * (around(W) * mix(0.75, 1.0, t.b) + uSunC * (lit * 0.80 + top * 0.18) * vL); c += vA.rgb * lamps(vW, W, 0.45) * 0.8;
      float edge = smoothstep(th + 0.16, th + 0.05, k); if (heat > 0.0) { float h = clamp(heat * 1.55 - (1.0 - t.b) * 0.75 + (n - 0.5) * 0.9 + edge * 0.25, 0.0, 1.0); vec3 f = mix(vec3(0.75, 0.06, 0.01), vec3(3.2, 0.95, 0.12), smoothstep(0.15, 0.55, h)); f = mix(f, vec3(4.6, 3.4, 1.7), smoothstep(0.55, 0.95, h)); c = mix(c, f, smoothstep(0.02, 0.22, h)); }
      al *= vA.a * smoothstep(0.0, 0.55, gap(vZ) / max(0.25, vS * 0.7)) * smoothstep(0.35, 1.1, vZ); if (al < 0.12) discard; gl_FragColor = vec4(fogged(c, vW) * al, al);
    }`;
  let smokes, puffN = 0; const CAP = 460, pool = Array.from({ length: CAP }, () => ({ x: 0, y: 0, z: 0, s: 0, r: 0, u: 0, h: 0, sd: 0, c: null, a: 1, d: 0 })), order = [];
  /** u: 흩어진 정도(0~1), heat: 불길, c: 색(선형) */
  F.smoke = (x, y, z, s, c, u = 0, seed = 0, heat = 0, a = 1) => { if (puffN >= CAP || s <= 0.01 || u >= 1) return; const p = pool[puffN++]; p.x = x; p.y = y; p.z = z; p.s = s; p.u = u; p.h = heat; p.sd = U.hash(seed * 1.37 + 2); p.r = U.hash(seed + 11) * 6.28; p.c = c; p.a = a; };
  function flushSmoke(eye) {
    order.length = 0; for (let i = 0; i < puffN; i++) { const p = pool[i], dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z; p.d = dx * dx + dy * dy + dz * dz; const near = Math.sqrt(p.d) - p.s * 0.6; if (near < 0.7) p.a *= U.smooth(-0.3, 0.7, near); if (p.a > 0.01) order.push(p); }   // 렌즈 코앞은 비워 둔다
    order.sort((a, b) => b.d - a.d); for (const p of order) { const i = smokes.n++; smokes.set('iP', i, p.x, p.y, p.z, p.s); smokes.set('iQ', i, p.r, p.u, p.h, p.sd); smokes.set('iA', i, p.c[0], p.c[1], p.c[2], p.a); } puffN = 0; smokes.end();
  }

  // ── 방향이 있는 판: 충격 고리, 바닥 균열, 표시 ────────────────────────────
  const PLATE = { ring: 0, crack: 1, danger: 2, blob: 3, wave: 4 };
  const PLATE_F = `
    varying vec2 vP; varying vec4 vQ, vA; varying vec3 vW; ${LIGHT}
    float h1(float n) { return fract(sin(n * 91.7 + 1.1) * 43758.5453); }
    void main() {
      float r = length(vP), a = atan(vP.y, vP.x), turn = a / 6.2831853 + 0.5, kind = vQ.x, u = vQ.y, sd = vQ.z, aa = min(fwidth(r), 0.3) + 1e-4; vec4 o = vec4(0.0); if (r > 1.0) discard;
      if (kind < 0.5) { float n = textureLod(uNoise, vec2(turn * 3.0, sd * 0.31 + u * 0.1), 3.0).r, w = mix(0.17, 0.012, sqrt(u)) * (0.3 + 1.2 * n) * vQ.w, d = 0.98 - r, g = smoothstep(-aa, aa, d) * smoothstep(w + aa, w - aa, d); o = vec4(vA.rgb, 0.5) * g; o.rgb *= 1.0 + smoothstep(w, 0.0, d); o += vec4(vA.rgb * 0.10 * smoothstep(0.55, 1.0, r) * (1.0 - u), 0.0); }
      else if (kind < 1.5) {                                             // 움푹 꺼진 자국과 갈라진 틈
        float n = texture2D(uNoise, vP * 0.35 + sd).r, w = 0.0; for (float i = 0.0; i < 3.0; i++) { float k = turn * (7.0 + i * 5.0) + (texture2D(uNoise, vec2(r * 0.55 + i * 0.3, sd + i)).r - 0.5) * 2.6 + h1(i + sd), f = abs(fract(k) - 0.5) * 6.2831853 * r / (7.0 + i * 5.0), lim = 0.55 + 0.42 * h1(floor(k) + i * 9.0); w = max(w, smoothstep(0.020 * (1.0 - r / lim) + aa, 0.0, f) * step(r, lim)); }
        float hole = smoothstep(0.42, 0.20, r + (n - 0.5) * 0.3), dust = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.35) * 0.35, k = max(w * 0.92, max(hole * 0.72, dust)); vec3 c = mix(vec3(0.12, 0.12, 0.15), vec3(0.035, 0.035, 0.05), max(w, hole)); o = vec4(c * k, k); o.rgb += vA.rgb * max(w, hole * 0.6) * u; }
      else if (kind < 2.5) { float ring = smoothstep(0.050 + aa, 0.050 - aa, abs(r - 0.93)), in2 = smoothstep(0.035 + aa, 0.035 - aa, abs(r - 0.93 * (1.0 - u))), t = fract(turn * 12.0 + uTime * 0.7), dash = smoothstep(0.060 + aa, 0.060 - aa, abs(r - 0.79)) * step(0.5, t), cr = smoothstep(0.030 + aa, 0.030 - aa, min(abs(vP.x), abs(vP.y))) * step(r, 0.30) * step(0.10, r), g = max(max(ring, in2), max(dash * 0.75, cr)); o = vec4(vA.rgb * (g + 0.16 + 0.10 * sin(uTime * 22.0)), g * 0.6 + 0.18); }
      else if (kind < 3.5) { float g = smoothstep(1.0, 0.25, r); o = vec4(vec3(0.006, 0.008, 0.02) * g, g * g); }
      else { float n = texture2D(uNoise, vec2(turn * 5.0, r * 0.4 - uTime * 0.3)).r, d = (1.0 - r) / 0.10, g = smoothstep(0.0, 0.10, d) * exp(-max(0.0, d) * (1.2 + n * 2.0)); o = vec4(vA.rgb * g * (1.0 + 2.5 * exp(-d * 9.0)), g * 0.5); }
      gl_FragColor = clamp(vec4(kind > 0.5 && kind < 1.5 ? fogged(o.rgb / max(o.a, 0.01), vW) * o.a : o.rgb, o.a) * vA.a, 0.0, 30.0);
    }`;
  let plates;
  /** dir: 판이 바라보는 방향 */
  F.plate = (kind, x, y, z, r, dir, c, o = {}) => { const b = plates, i = b.n; if (i >= b.cap || r <= 0) return; b.n++; q1.setFromUnitVectors(FRONT, dir); b.set('iP', i, x, y, z, r); b.set('iR', i, q1.x, q1.y, q1.z, q1.w); b.set('iQ', i, PLATE[kind], o.u || 0, o.seed || 0, Math.min(1, 9 / Math.max(r, 1))); b.set('iA', i, c[0], c[1], c[2], o.a ?? 1); };

  // ── 띠: 궤적, 번개, 유탄 꼬리 ─────────────────────────────────────
  const RV = 9000; let ribbon, rn = 0, ri = 0;
  /**
   * pts: [x, y, z, ...], w(u) 너비, c 색, a(u) 진하기, kind: 0 매끈한 빛, 1 번개, 2 바람 자국
   */
  F.ribbon = (pts, w, c, a, kind) => {
    const n = pts.length / 3; if (n < 2 || rn + n * 2 > RV) return; const P = ribbon.geometry.attributes.position.array, T = ribbon.geometry.attributes.aT.array, G = ribbon.geometry.attributes.aD.array, C = ribbon.geometry.attributes.aC.array, I = ribbon.geometry.index.array, b0 = rn;
    for (let i = 0; i < n; i++) {
      const k = i * 3, p = Math.max(0, i - 1) * 3, q = Math.min(n - 1, i + 1) * 3, u = i / (n - 1), W = w(u) * 0.5, A = a(u); v1.set(pts[p] - pts[q], pts[p + 1] - pts[q + 1], pts[p + 2] - pts[q + 2]).normalize();
      for (let s = 0; s < 2; s++) { const o = rn * 3, e = rn * 4; P[o] = pts[k]; P[o + 1] = pts[k + 1]; P[o + 2] = pts[k + 2]; G[e] = v1.x; G[e + 1] = v1.y; G[e + 2] = v1.z; G[e + 3] = s ? -W : W; T[o] = u; T[o + 1] = s; T[o + 2] = kind; C[e] = c[0]; C[e + 1] = c[1]; C[e + 2] = c[2]; C[e + 3] = A; rn++; }
      if (i) { const j = b0 + i * 2; I[ri++] = j - 2; I[ri++] = j - 1; I[ri++] = j; I[ri++] = j - 1; I[ri++] = j + 1; I[ri++] = j; }
    }
  };
  /** 번개 한 줄기 */
  F.bolt = (ax, ay, az, bx, by, bz, rough, w, c, seed, a = 1, seg = 11) => {
    const pts = [], l = Math.hypot(bx - ax, by - ay, bz - az), k0 = l * rough; for (let i = 0; i <= seg; i++) { const u = i / seg, k = Math.sin(u * Math.PI) * k0 * 0.75 + (i % seg ? k0 * 0.35 : 0); pts.push(U.lerp(ax, bx, u) + (U.hash(seed + i * 3.1) - 0.5) * k, U.lerp(ay, by, u) + (U.hash(seed + i * 5.3 + 40) - 0.5) * k, U.lerp(az, bz, u) + (U.hash(seed + i * 7.7 + 80) - 0.5) * k); } F.ribbon(pts, (u) => w * (0.35 + 0.65 * Math.sin(Math.min(1, u * 1.15 + 0.12) * Math.PI)), c, () => a, 1);
    if (seg > 6) { const i = 2 + Math.floor(U.hash(seed + 9) * (seg - 4)), j = i * 3; F.bolt(pts[j], pts[j + 1], pts[j + 2], pts[j] + (U.hash(seed + 21) - 0.5) * l * 0.7, pts[j + 1] + (U.hash(seed + 22) - 0.3) * l * 0.6, pts[j + 2] + (U.hash(seed + 23) - 0.5) * l * 0.7, rough, w * 0.6, c, seed + 31, a * 0.8, 4); }
  };
  const RIBBON_F = `
    varying vec3 vT; varying vec4 vC; varying vec3 vW; ${LIGHT}
    void main() { float y = abs(vT.y * 2.0 - 1.0), g; vec4 o; if (vT.z < 0.5) { float n = texture2D(uNoise, vec2(vT.x * 0.9 - uTime * 1.6, vT.y * 0.28)).r; g = smoothstep(1.0, 0.0, y + (n - 0.5) * 1.1 * vT.x + vT.x * 0.12); float core = smoothstep(0.42, 0.0, y + vT.x * 0.45); o = vec4(vC.rgb * g * g * 1.1 + vec3(2.6, 2.5, 2.3) * core, g * 0.35 + core * 0.4); } else if (vT.z < 1.5) { g = smoothstep(1.0, 0.15, y); float core = smoothstep(0.42, 0.12, y); o = vec4(vC.rgb * g * 0.8 + vec3(3.4) * core, core); } else { float n = texture2D(uNoise, vec2(vT.x * 0.35 - uTime * 1.1, vT.y * 1.3)).b; g = smoothstep(0.52, 0.66, n) * (1.0 - y * y); o = vec4(vC.rgb * g, g * 0.5); } gl_FragColor = o * vC.a; }`;

  // ── 돌과 유리 ──────────────────────────────────────────────────
  let rocks = [], glass, gn = 0;
  function rockGeo(seed) {
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, n = p.count, aN = new Float32Array(n * 3), aC = new Float32Array(n * 3), fx = new Float32Array(n * 3), planes = Array.from({ length: 9 }, (_, i) => { const a = U.hash(seed + i) * U.TAU, b = U.hash(seed + i + 30) * 2 - 1, q = Math.sqrt(1 - b * b); return [Math.cos(a) * q, b, Math.sin(a) * q, 0.42 + U.hash(seed + i + 60) * 0.34]; });
    for (let i = 0; i < n; i++) { v1.fromBufferAttribute(p, i).normalize(); let r = 1; for (const [x, y, z, d] of planes) { const c = v1.x * x + v1.y * y + v1.z * z; if (c > 0.01) r = Math.min(r, d / c); } v1.multiplyScalar(r); p.setXYZ(i, v1.x, v1.y, v1.z); v1.normalize().toArray(aN, i * 3); aC.fill(1, i * 3, i * 3 + 3); fx[i * 3] = 1; }
    g.deleteAttribute('uv'); g.computeVertexNormals(); g.setAttribute('aN', new THREE.BufferAttribute(aN, 3)); g.setAttribute('aC', new THREE.BufferAttribute(aC, 3)); g.setAttribute('aFx', new THREE.BufferAttribute(fx, 3)); g.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); return g;
  }
  let rk = 0;
  F.rock = (x, y, z, sx, sy, sz, rx, ry, rz, c) => { const b = rocks[rk++ % rocks.length]; if (b.n >= b.cap || sx < 0.015) return; const e = F.eye, k = U.smooth(1.2, 4.5, Math.hypot(x - e.x, y - e.y, z - e.z) - sx * 5); if (k <= 0) return; if (k < 1) { sx *= k; sy *= k; sz *= k; } m1.compose(v1.set(x, y, z), q1.setFromEuler(e1.set(rx, ry, rz)), v2.set(sx, sy, sz)); b.m.setMatrixAt(b.n, m1); b.m.instanceColor.array.set(c, b.n * 3); b.n++; };
  F.shard = (x, y, z, s, rx, ry, rz) => { if (gn >= 200 || s < 0.02) return; m1.compose(v1.set(x, y, z), q1.setFromEuler(e1.set(rx, ry, rz)), v2.set(s, s * (0.6 + U.hash(gn) * 1.1), s)); glass.setMatrixAt(gn++, m1); };

  // ── 물방울, 꽃잎 ────────────────────────────────────────────────
  let drops, dn = 0, petals; F.drop = (x, y, z, s) => { if (dn >= 90) return; m1.makeScale(s * 0.75, s, s * 0.75).setPosition(x, y, z); drops.setMatrixAt(dn++, m1); };
  /** 카메라맨의 땀방울은 방송 화면에는 나오지 않는다 */
  F.sweat = (on) => { drops.visible = on && dn > 0; };
  F.petals = (t, on, x, y, z) => {
    petals.visible = on > 0; if (!petals.visible) return; for (let i = 0; i < petals.count; i++) { const w = 46, a = U.hash(i), px = ((a * w + t * (1 + U.hash(i + 9)) * 1.7) % w) - w / 2, py = 15 - ((U.hash(i + 200) * 15 + t * (0.8 + U.hash(i + 30) * 0.9)) % 15), pz = (U.hash(i + 400) - 0.5) * 54; m1.compose(v1.set(x + px + Math.sin(t * 1.3 + i) * 0.7, y + py, z - 12 + pz), q1.setFromEuler(e1.set(t * (1 + a) + i, i, t * 0.8 + i * 2)), v2.setScalar(on * (0.7 + a * 0.7))); petals.setMatrixAt(i, m1); } petals.instanceMatrix.needsUpdate = true;
  };

  // ── 기운: 몸을 감싸고 솟구치는 불꽃. 몸 뒤에 한 겹, 앞에 옅게 한 겹 ─────────────────
  const auraMat = (c, d) => Paint.make(`
      varying vec2 vP; varying vec3 vW; uniform vec3 uAt, uTilt; uniform vec2 uBig; uniform float uPush;
      void main() { vP = vec2(position.x, uv.y); vec4 mv = viewMatrix * vec4(uAt, 1.0); vec3 up = mat3(viewMatrix) * uTilt; float l = length(up.xy); vec2 y = l > 0.05 ? up.xy / l : vec2(0.0, 1.0), x = vec2(y.y, -y.x); mv.xyz += normalize(mv.xyz) * uPush; mv.xy += x * position.x * uBig.x + y * (uv.y - 0.16) * uBig.y * max(l, 0.45); vW = uAt; gl_Position = projectionMatrix * mv; }`, `
      varying vec2 vP; varying vec3 vW; uniform vec3 uHot, uDeep; uniform float uPower, uSeed, uFront; ${LIGHT}
      void main() {
        float y = vP.y, x = vP.x, t = uTime + uSeed; float a = texture2D(uNoise, vec2(x * 0.30 + uSeed, y * 0.34 - t * 0.95)).r, b = texture2D(uNoise, vec2(x * 0.75 - uSeed, y * 0.8 - t * 1.9)).r, c = texture2D(uNoise, vec2(x * 1.9, y * 1.3 - t * 2.9)).b;
        float X = x + (a - 0.5) * 0.85 * smoothstep(0.05, 0.9, y), W = 0.62 * pow(max(0.0, 1.0 - y), 0.62) * smoothstep(-0.02, 0.20, y) * (0.72 + 0.30 * uPower), tongue = abs(fract(X * 2.4 + a * 0.8) - 0.5) * 2.0, f = W * (0.72 + 0.75 * b) - abs(X) - tongue * 0.16 * y + (c - 0.5) * 0.12;
        float body = smoothstep(0.0, 0.055, f), rim = body * smoothstep(0.24, 0.02, f), hot = body * smoothstep(0.10, 0.36, f) * 0.35, veil = smoothstep(-0.34, 0.12, f) * 0.20 * (1.0 - y); vec3 k = uDeep * (rim * 1.5 + veil) + uHot * (rim * rim * 1.3 + hot); float al = (rim * 0.55 + hot * 0.25) * mix(1.0, 0.3, uFront);
        float s = uPower * mix(mix(0.75, 1.0, uDark), mix(0.07, 0.16, uDark), uFront); gl_FragColor = vec4(k * s, al * min(1.0, s)); }`,
    { uAt: { value: new THREE.Vector3() }, uTilt: { value: new THREE.Vector3(0, 1, 0) }, uBig: { value: new THREE.Vector2(1, 1) }, uPush: { value: 0 }, uHot: { value: new THREE.Vector3(...c) }, uDeep: { value: new THREE.Vector3(...d) }, uPower: { value: 0 }, uSeed: { value: 0 }, uFront: { value: 0 } }, MIX);
  let auras;
  /** who: 0 주인공, 1 흑막. dir: 불꽃이 뻗는 방향 */
  F.aura = (who, x, y, z, power, size, dir, seed) => auras[who].forEach((m, i) => { const u = m.material.uniforms; m.visible = power > 0.02; u.uAt.value.set(x, y, z); u.uTilt.value.copy(dir); u.uBig.value.set(size * 1.05, size * (1.9 + power * 0.5)); u.uPush.value = i ? -0.9 : 1.1; u.uPower.value = power; u.uSeed.value = seed + i * 0.37; u.uFront.value = i; });

  // ── 광선과 구슬 ────────────────────────────────────────────────
  const TUBE = 'varying vec2 vUv; varying vec3 vW, vN; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * vec3(position.x, 0.0, position.z)); gl_Position = projectionMatrix * viewMatrix * w; }';
  function beamParts() {
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0), g = (F.beam = new THREE.Group()), u = { uLen: { value: 1 }, uPow: { value: 1 } };
    const core = Paint.make(TUBE, `varying vec2 vUv; varying vec3 vW, vN; uniform float uLen, uPow; ${LIGHT} void main() { vec3 V = normalize(uEye - vW); float f = abs(dot(normalize(vN), V)), n = texture2D(uNoise, vec2(vUv.x * 2.0, vUv.y * uLen * 0.035 - uTime * 5.0)).r; vec3 c = mix(vec3(3.2, 1.7, 0.35), vec3(6.5, 6.0, 4.6), smoothstep(0.25, 0.75, f + (n - 0.5) * 0.5)); gl_FragColor = vec4(c * uPow, 1.0); }`, u, { side: THREE.FrontSide });
    const veil = Paint.make(TUBE, `varying vec2 vUv; varying vec3 vW, vN; uniform float uLen, uPow; ${LIGHT} void main() { vec3 V = normalize(uEye - vW); float f = abs(dot(normalize(vN), V)), q = vUv.y * uLen, a = texture2D(uNoise, vec2(vUv.x * 3.0 + q * 0.012, q * 0.022 - uTime * 3.4)).r, b = texture2D(uNoise, vec2(vUv.x * 6.0 - q * 0.02, q * 0.06 - uTime * 6.0)).b, s = smoothstep(0.50, 0.72, a * 0.6 + b * 0.5), g = pow(f, 1.6) * smoothstep(0.0, 0.02, vUv.y); gl_FragColor = vec4((vec3(2.4, 1.05, 0.14) * (0.35 + s * 1.3) + vec3(1.6, 1.3, 0.8) * s * s) * g * uPow, s * g * 0.25); }`, u, { ...MIX, side: THREE.FrontSide });
    F.beam.u = u; F.beam.core = put(new THREE.Mesh(cyl, core), 6); F.beam.veil = put(new THREE.Mesh(cyl, veil), 7); scene.remove(F.beam.core, F.beam.veil); g.add(F.beam.core, F.beam.veil); g.visible = false; scene.add(g);
    const O = { uPow: { value: 1 } }, BALL = 'varying vec3 vW, vN; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(position); gl_Position = projectionMatrix * viewMatrix * w; }';
    F.orb = new THREE.Group(); F.orb.u = O; const ball = new THREE.SphereGeometry(1, 48, 32);
    const dark = put(new THREE.Mesh(ball, Paint.make(BALL, `varying vec3 vW, vN; uniform float uPow; ${LIGHT} void main() { vec3 N = normalize(vN), V = normalize(uEye - vW); float f = max(0.0, 1.0 - max(0.0, dot(N, V))), a = atan(N.z, N.x) * 0.1592, n = texture2D(uNoise, vec2(a * 2.0 + uTime * 0.10 + N.y * 0.3, N.y * 0.5 + uTime * 0.05)).r, m = texture2D(uNoise, vec2(a * 5.0 - uTime * 0.25, N.y * 1.3)).g; vec3 c = vec3(0.012, 0.004, 0.035) + vec3(0.55, 0.10, 1.4) * smoothstep(0.52, 0.74, n) * (0.4 + f) + vec3(1.9, 0.75, 3.4) * pow(f, 3.2) + vec3(1.2, 0.35, 0.9) * smoothstep(0.80, 0.98, m) * 0.7; gl_FragColor = vec4(c * uPow, 1.0); }`, O, { side: THREE.FrontSide })), 3);
    const halo = put(new THREE.Mesh(ball, Paint.make(BALL, `varying vec3 vW, vN; uniform float uPow; ${LIGHT} void main() { vec3 N = normalize(vN), V = normalize(uEye - vW); float f = max(0.0, dot(N, V)), a = atan(N.z, N.x) * 0.1592, n = texture2D(uNoise, vec2(a * 3.0 - uTime * 0.35, N.y * 0.7 + uTime * 0.2)).r; float g = pow(f, 1.4) * smoothstep(0.35, 0.75, n + f * 0.25); gl_FragColor = vec4(vec3(1.0, 0.28, 2.1) * g * uPow * 0.85, g * 0.10); }`, O, { ...MIX, side: THREE.FrontSide })), 4); halo.scale.setScalar(1.28);
    scene.remove(dark, halo); F.orb.add(dark, halo); F.orb.visible = false; scene.add(F.orb);
  }

  // ── 효과 글자 ──────────────────────────────────────────────────
  const words = new Map(), INKS = { hero: ['#ffe14a', '#ff6a00'], vill: ['#d9a2ff', '#6a1be0'], white: ['#9fe3ff', '#1f63ff'], red: ['#ffb04a', '#f01f10'] };
  F.word = (text, tint) => {
    const key = text + tint; if (words.has(key)) return words.get(key); const c = document.createElement('canvas'), g = c.getContext('2d'), px = 210, font = `${px}px "Black Han Sans","Malgun Gothic",sans-serif`; g.font = font; const w = Math.ceil(g.measureText(text).width) + 150; c.width = w; c.height = 340;
    const [a, b] = INKS[tint]; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.transform(1, -0.07, -0.14, 1, 24, 12); const x = w / 2, y = 168; for (let i = 14; i >= 0; i -= 2) { g.lineWidth = 60; g.strokeStyle = '#0b0d1c'; g.strokeText(text, x + i, y + i); } g.lineWidth = 34; g.strokeStyle = '#ffffff'; g.strokeText(text, x, y); const G = g.createLinearGradient(0, y - 100, 0, y + 100); G.addColorStop(0, a); G.addColorStop(1, b); g.fillStyle = G; g.fillText(text, x, y);
    g.globalCompositeOperation = 'source-atop'; g.save(); g.beginPath(); g.rect(0, 0, w, 340); g.globalAlpha = 0.16; g.fillStyle = '#ffffff'; for (let j = 0; j < 13; j++) for (let i = 0; i < w / 14 + 6; i++) { const r = 5.2 * (1 - j / 13); g.beginPath(); g.arc(i * 15 + (j % 2) * 7.5 - 20, y - 100 + j * 13, r, 0, 7); g.fill(); } g.restore();
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; const o = { map: t, geo: new THREE.PlaneGeometry(w / 340, 1) }; words.set(key, o); return o;
  };
  const letterMat = () => new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthWrite: true, transparent: true, ...{ blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }, uniforms: { map: { value: null }, fade: { value: 1 }, spin: { value: 0 }, bend: { value: 0 } },
    vertexShader: 'varying vec2 vUv; uniform float spin, bend; void main() { vUv = uv; vec4 mv = viewMatrix * modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = length(modelMatrix[0].xyz), c = cos(spin), n = sin(spin); vec2 p = position.xy; p.y += (0.25 - p.x * p.x) * bend; p *= 1.0 + p.x * bend * 0.35; mv.xy += mat2(c, n, -n, c) * p * s; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec2 vUv; uniform sampler2D map; uniform float fade; void main() { vec4 c = texture2D(map, vUv); if (c.a < 0.35 || fade < 0.02) discard; gl_FragColor = vec4(pow(c.rgb, vec3(2.2)) * 1.12, c.a * fade); }' });
  let letters = [], ln = 0;
  F.say = (x, y, z, size, text, tint, seed, fade, bend = 0.1) => { const w = F.word(text, tint); if (ln === letters.length) letters.push(put(new THREE.Mesh(w.geo, letterMat()), 20)); const m = letters[ln++], u = m.material.uniforms; m.visible = true; m.geometry = w.geo; u.map.value = w.map; u.spin.value = (U.hash(seed + 5) - 0.5) * 0.36; u.fade.value = fade; u.bend.value = bend; m.position.set(x, y, z); m.scale.setScalar(size); };

  // ── 준비와 마무리 ───────────────────────────────────────────────
  F.init = (renderer, s) => {
    scene = s; const quad = new THREE.PlaneGeometry(2, 2), puff = { value: bakePuffs(renderer) };
    flashes = new Batch(quad, Paint.make(FLASH_V, FLASH_F, {}, MIX), 420, { iP: 4, iQ: 4, iA: 3, iB: 4, iS: 2, iD: 3 }, 10);
    smokes = new Batch(quad, Paint.make(SMOKE_V, SMOKE_F, { uPuff: puff, ...soft }, { ...MIX, depthWrite: true }), CAP, { iP: 4, iQ: 4, iA: 4 }, 5);
    plates = new Batch(quad, Paint.make('attribute vec4 iP, iR, iQ, iA; varying vec2 vP; varying vec4 vQ, vA; varying vec3 vW; vec3 rot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); } void main() { vP = position.xy; vQ = iQ; vA = iA; vW = iP.xyz + rot(iR, vec3(position.xy, 0.0)) * iP.w; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }', PLATE_F, {}, { ...MIX, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 90, { iP: 4, iR: 4, iQ: 4, iA: 4 }, 2);
    const rg = new THREE.BufferGeometry(), D = (n, k) => { const b = new THREE.BufferAttribute(new Float32Array(n * k), k); b.setUsage(THREE.DynamicDrawUsage); return b; }; rg.setAttribute('position', D(RV, 3)); rg.setAttribute('aT', D(RV, 3)); rg.setAttribute('aD', D(RV, 4)); rg.setAttribute('aC', D(RV, 4)); const ix = new THREE.BufferAttribute(new Uint16Array(RV * 3), 1); ix.setUsage(THREE.DynamicDrawUsage); rg.setIndex(ix);
    ribbon = put(new THREE.Mesh(rg, Paint.make('attribute vec3 aT; attribute vec4 aC, aD; varying vec3 vT, vW; varying vec4 vC; uniform vec3 uEye; void main() { vT = aT; vC = aC; vec3 s = cross(aD.xyz, uEye - position); float l = length(s); vW = position + (l > 1e-5 ? s / l : vec3(0.0, 1.0, 0.0)) * aD.w; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }', RIBBON_F, {}, MIX)), 8);
    const inst = (geo, mat, n, order, ...layers) => { const m = put(new THREE.InstancedMesh(geo, mat, n), order, ...layers); m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; };
    rocks = [3, 19, 47].map((k) => { const n = 200, g = rockGeo(k), m = inst(g, Paint.toon(), n, 0, 0, 2), l = inst(g, Paint.ink(), n, 0, 0); m.instanceColor = l.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); l.instanceMatrix = m.instanceMatrix; m.material.uniforms.uMask.value = l.material.uniforms.uMask.value = 1; return { m, l, n: 0, cap: n }; });
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.45, 0, 0.55, -0.3, 0, -0.08, 0.62, 0, 0.55, -0.3, 0, 0.42, 0.40, 0, -0.08, 0.62, 0], 3)); tri.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    glass = inst(tri, Paint.make('varying vec3 vP, vN; void main() { mat4 M = modelMatrix * instanceMatrix; vec4 w = M * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(M) * normal); gl_Position = projectionMatrix * viewMatrix * w; }', `varying vec3 vP, vN; ${LIGHT} void main() { vec3 N = normalize(vN), V = normalize(uEye - vP); if (dot(N, V) < 0.0) N = -N; float f = pow(max(0.0, 1.0 - dot(N, V)), 3.0), g = pow(max(0.0, dot(reflect(-V, N), uSun)), 40.0); vec3 c = mix(vec3(0.10, 0.20, 0.30), skyAt(reflect(-V, N), 2.0), 0.45 + 0.55 * f) + uSunC * g * 5.0; gl_FragColor = vec4(fogged(c, vP), 1.0); }`, {}, { side: THREE.DoubleSide }), 200, 0, 0);
    drops = inst(new THREE.SphereGeometry(1, 10, 8), Paint.make('varying vec3 vP, vN; void main() { mat4 M = modelMatrix * instanceMatrix; vec4 w = M * vec4(position, 1.0); vP = w.xyz; vN = normalize(normal); gl_Position = projectionMatrix * viewMatrix * w; }', `varying vec3 vP, vN; ${LIGHT} void main() { vec3 V = normalize(uEye - vP); float f = pow(max(0.0, 1.0 - max(0.0, dot(vN, V))), 2.0); gl_FragColor = vec4(mix(vec3(0.35, 0.72, 1.0), vec3(1.3), f) + smoothstep(0.75, 0.85, dot(normalize(V + uSun), vN)), 1.0); }`), 90, 0, 0);
    petals = inst(new THREE.PlaneGeometry(0.30, 0.22, 2, 1), Paint.make('varying vec2 vUv; varying vec3 vP, vN; void main() { vUv = uv; mat4 M = modelMatrix * instanceMatrix; vec3 p = position; p.z += (0.25 - uv.x * (1.0 - uv.x)) * 0.35; vec4 w = M * vec4(p, 1.0); vP = w.xyz; vN = normalize(mat3(M) * vec3(0.0, 0.0, 1.0)); gl_Position = projectionMatrix * viewMatrix * w; }', `varying vec2 vUv; varying vec3 vP, vN; ${LIGHT} void main() { vec2 p = vUv * 2.0 - 1.0; float w = 0.95 * sqrt(max(0.0, 1.0 - p.x * p.x)) * (0.62 + 0.38 * p.x), cut = smoothstep(0.0, 0.05, abs(p.y) + (0.86 - p.x) * 1.2); if (abs(p.y) > w || cut < 0.5) discard; vec3 c = mix(vec3(1.0, 0.52, 0.62), vec3(1.0, 0.86, 0.86), p.x * 0.5 + 0.5); gl_FragColor = vec4(fogged(c * (around(vN) * 1.1 + uSunC * abs(dot(vN, uSun))), vP), 1.0); }`, {}, { side: THREE.DoubleSide }), 190, 0, 0); petals.count = 190; petals.visible = false;
    auras = [[[1.9, 1.75, 1.1], [2.1, 1.02, 0.10]], [[1.5, 1.1, 1.9], [1.05, 0.22, 2.2]]].map(([a, b]) => [0, 1].map((i) => put(new THREE.Mesh(new THREE.PlaneGeometry(2, 1), auraMat(a, b)), i ? 9 : -5)));
    beamParts();
  };
  F.eye = { x: 0, y: 0, z: 0 };
  F.begin = (eye) => { F.eye = eye; rk = 0; for (const r of rocks) r.n = 0; gn = dn = ln = 0; rn = ri = 0; };
  F.end = (eye) => {
    flashes.end(); plates.end(); flushSmoke(eye);
    for (const r of rocks) { r.m.count = r.l.count = r.n; r.m.visible = r.l.visible = r.n > 0; r.m.instanceMatrix.needsUpdate = r.m.instanceColor.needsUpdate = true; } glass.count = gn; glass.visible = gn > 0; glass.instanceMatrix.needsUpdate = true; drops.count = dn; drops.visible = dn > 0; drops.instanceMatrix.needsUpdate = true;
    ribbon.visible = ri > 0; const g = ribbon.geometry; g.setDrawRange(0, ri); if (ri) { for (const [a, n] of [[g.attributes.position, rn * 3], [g.attributes.aT, rn * 3], [g.attributes.aD, rn * 4], [g.attributes.aC, rn * 4], [g.index, ri]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; } }
    for (let i = ln; i < letters.length; i++) letters[i].visible = false;
  };
  F.lin = lin;
  return F;
})();
