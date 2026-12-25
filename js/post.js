'use strict';
/*
  화면 만들기.
  밝기 범위가 넓은 그림을 먼저 그린 뒤 구석 그늘, 빛 번짐, 초점 흐림, 잔상, 충격파 왜곡, 색 보정을 얹습니다.
  층(layer): 0 = 물체, 1 = 효과(반투명), 2와 3 = 그림자용
*/
const Post = (() => {
  // 화질 단계. msaa: 계단 현상 제거, ao: 구석 그늘, dof: 초점 흐림, blur: 잔상, rays: 빛줄기
  const LEVELS = {
    high: { msaa: 4, ao: true, dof: true, blur: true, rays: true, mips: 6, near: 2048, far: 4096, sky: 4096, steps: 96, soft: true, detail: 2, film: 4 },
    mid: { msaa: 4, ao: false, dof: true, blur: false, rays: false, mips: 5, near: 2048, far: 2048, sky: 2048, steps: 70, soft: false, detail: 1, film: 0 },
    low: { msaa: 0, ao: false, dof: false, blur: false, rays: false, mips: 4, near: 1024, far: 2048, sky: 2048, steps: 60, soft: false, detail: 0, film: 0 },
  };
  const P = { LEVELS, level: LEVELS.high, name: 'high', grade: { flash: 0, invert: 0, at: null, calm: false, punch: 0, bloom: 1, dark: 0 }, shocks: [] };
  let R, one, quad, qcam, sets = {}, mats, now = 0;
  const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const mat = (frag, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, ...o });
  const HDR = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false };

  function make(w, h) {
    const L = P.level, rt = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, Math.round(a)), Math.max(1, Math.round(b)), { ...HDR, ...o }), s = { w, h };
    s.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: L.msaa, generateMipmaps: false }); s.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    if (L.ao) s.ao = [0, 1].map(() => rt(w / 2, h / 2, { format: THREE.RGFormat, type: THREE.HalfFloatType }));
    if (L.dof) s.dof = [0, 1].map(() => rt(w / 2, h / 2));
    if (L.rays) s.rays = [0, 1].map(() => rt(w / 4, h / 4));
    s.mips = []; for (let i = 0, a = w / 2, b = h / 2; i < L.mips; i++, a /= 2, b /= 2) s.mips.push(rt(a, b));
    return s;
  }
  function drop(s) { if (!s) return; s.main.depthTexture.dispose(); s.main.dispose(); for (const t of [...(s.ao || []), ...(s.dof || []), ...(s.rays || []), ...s.mips]) t.dispose(); }
  function run(m, target) { quad.material = m; R.setRenderTarget(target); R.render(one, qcam); }

  const DEPTH = 'uniform sampler2D uDepth; uniform vec4 uLens; float lin(float z) { return uLens.z * uLens.w / (uLens.w - z * (uLens.w - uLens.z)); } float far(vec2 p) { return lin(textureLod(uDepth, p, 0.0).r); }';
  function build() {
    mats = {
      // 구석 그늘: 둘레의 깊이를 나선으로 읽어 움푹한 곳을 찾는다
      ao: mat(`varying vec2 vUv; uniform vec2 uPx; ${DEPTH}
        vec3 at(vec2 p) { float z = far(p); return vec3((p * 2.0 - 1.0) * uLens.xy * z, -z); }
        void main() {
          vec3 p = at(vUv); float z = -p.z; if (z > 170.0) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
          vec3 a = at(vUv + vec2(uPx.x, 0.0)) - p, b = p - at(vUv - vec2(uPx.x, 0.0)), c = at(vUv + vec2(0.0, uPx.y)) - p, d = p - at(vUv - vec2(0.0, uPx.y));
          vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
          float R = 0.9 + z * 0.012, r = min(R / (z * uLens.y * 2.0), 0.16), phi = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853, s = 0.0;
          for (float i = 0.5; i < 11.0; i++) { float k = i / 11.0, q = i * 2.39996 + phi; vec3 v = at(vUv + vec2(cos(q) * uPx.x / uPx.y, sin(q)) * k * r) - p; float vv = dot(v, v), f = max(0.0, 1.0 - vv / (R * R)); s += f * f * max(0.0, dot(v, n) - 0.012 - z * 0.0009) / (0.02 + vv) * R; }
          gl_FragColor = vec4(clamp(1.0 - s * 0.30, 0.0, 1.0), z, 0.0, 1.0);
        }`, { uDepth: null, uLens: new THREE.Vector4(), uPx: new THREE.Vector2() }),
      aoBlur: mat(`varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uDir;
        void main() { vec2 c = texture2D(uMap, vUv).rg; float s = c.r, w = 1.0; for (float i = -3.0; i < 3.5; i++) { if (i == 0.0) continue; vec2 q = textureLod(uMap, vUv + uDir * i, 0.0).rg; float k = exp(-i * i * 0.13) * max(0.0, 1.0 - abs(q.g - c.g) / (0.25 + c.g * 0.02)); s += q.r * k; w += k; } gl_FragColor = vec4(s / w, c.g, 0.0, 1.0); }`, { uMap: null, uDir: new THREE.Vector2() }),
      // 빛 번짐
      down: mat(`varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uPx; uniform float uFirst;
        vec3 g(float x, float y) { vec3 c = min(texture2D(uMap, vUv + vec2(x, y) * uPx).rgb, 24.0); if (uFirst > 0.5) { float b = max(c.r, max(c.g, c.b)), s = clamp(b - 0.98, 0.0, 0.5); c *= max(s * s, b - 1.23) / max(b, 1e-4); } return c; }
        void main() { vec3 a = g(-2., 2.), b = g(0., 2.), c = g(2., 2.), d = g(-2., 0.), e = g(0., 0.), f = g(2., 0.), h = g(-2., -2.), i = g(0., -2.), j = g(2., -2.), k = g(-1., 1.), l = g(1., 1.), m = g(-1., -1.), n = g(1., -1.);
          if (uFirst > 0.5) { vec3 s = vec3(0.0); float w = 0.0, q; q = 1.0 / (1.0 + max(e.r, max(e.g, e.b))); s += e * q; w += q; q = 0.7 / (1.0 + max(k.r, max(k.g, k.b))); s += k * q; w += q; q = 0.7 / (1.0 + max(l.r, max(l.g, l.b))); s += l * q; w += q; q = 0.7 / (1.0 + max(m.r, max(m.g, m.b))); s += m * q; w += q; q = 0.7 / (1.0 + max(n.r, max(n.g, n.b))); s += n * q; w += q; gl_FragColor = vec4(s / w, 1.0); return; }
          gl_FragColor = vec4(e * 0.125 + (a + c + h + j) * 0.03125 + (b + d + f + i) * 0.0625 + (k + l + m + n) * 0.125, 1.0); }`, { uMap: null, uPx: new THREE.Vector2(), uFirst: 0 }),
      up: mat(`varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uPx; uniform float uGain;
        vec3 g(float x, float y) { return texture2D(uMap, vUv + vec2(x, y) * uPx).rgb; }
        void main() { gl_FragColor = vec4((g(0., 0.) * 4.0 + (g(1., 0.) + g(-1., 0.) + g(0., 1.) + g(0., -1.)) * 2.0 + g(1., 1.) + g(-1., 1.) + g(1., -1.) + g(-1., -1.)) / 16.0 * uGain, 1.0); }`, { uMap: null, uPx: new THREE.Vector2(), uGain: 1 }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true }),
      // 해에서 뻗는 빛줄기
      sunMask: mat(`varying vec2 vUv; uniform sampler2D uMap, uDepth; uniform vec2 uAt; uniform float uRatio; void main() { float d = length((vUv - uAt) * vec2(uRatio, 1.0)); vec3 c = min(texture2D(uMap, vUv).rgb, 3.0); gl_FragColor = vec4(c * step(0.99999, texture2D(uDepth, vUv).r) * smoothstep(0.75, 0.0, d), 1.0); }`, { uMap: null, uDepth: null, uAt: new THREE.Vector2(), uRatio: 1 }),
      ray: mat(`varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uAt; uniform float uLen; void main() { vec2 v = (uAt - vUv) * uLen; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); vec3 c = vec3(0.0); for (float i = 0.0; i < 12.0; i++) c += texture2D(uMap, vUv + v * (i + j) / 12.0).rgb * (1.0 - i / 14.0); gl_FragColor = vec4(c / 7.5, 1.0); }`, { uMap: null, uAt: new THREE.Vector2(), uLen: 0.5 }),
      // 초점 흐림
      coc: mat(`varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uPx; uniform vec4 uFocus; ${DEPTH}
        float blur(float z) { float d = z < uFocus.x ? 1.0 - uFocus.x / z : z > uFocus.w ? 1.0 - uFocus.w / z : 0.0; return clamp(uFocus.y * d, -uFocus.z, uFocus.z); }      // uFocus: (또렷한 범위의 앞, 세기, 최대, 뒤)
        void main() { vec3 c = vec3(0.0); float m = -99.0, n = 99.0; for (int i = 0; i < 4; i++) { vec2 q = vUv + (vec2(i & 1, i >> 1) - 0.5) * uPx; c += min(texture2D(uMap, q).rgb, 12.0); float b = blur(far(q)); m = max(m, b); n = min(n, b); } gl_FragColor = vec4(c * 0.25, abs(n) > abs(m) ? n : (n < 1.0 ? n : m)); }`, { uMap: null, uDepth: null, uLens: new THREE.Vector4(), uPx: new THREE.Vector2(), uFocus: new THREE.Vector4() }),
      bokeh: mat(`varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uPx; uniform float uMax;
        void main() {
          vec4 c = texture2D(uMap, vUv); float w = 1.0, my = max(0.0, c.a), nearW = 0.0; vec3 s = c.rgb;
          for (float i = 1.0; i < 34.0; i++) { float r = sqrt(i / 33.0) * uMax, a = i * 2.39996; vec4 q = textureLod(uMap, vUv + vec2(cos(a), sin(a)) * r * uPx, 0.0); float k = q.a > 0.0 ? smoothstep(r - 1.0, r + 0.5, min(q.a, my * 1.6)) : smoothstep(r - 1.0, r + 0.5, -q.a); if (q.a < 0.0) nearW += k; float g = 1.0 + max(q.r, max(q.g, q.b)) * 0.35; s += q.rgb * k * g; w += k * g; }
          gl_FragColor = vec4(s / w, clamp(max(smoothstep(0.35, 1.7, my), nearW / 13.0), 0.0, 1.0));
        }`, { uMap: null, uPx: new THREE.Vector2(), uMax: 7 }),
      fill: mat(`varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uPx; uniform float uPre; void main() { vec4 m = texture2D(uMap, vUv), c = m * 2.0; float w = 2.0; for (int i = 0; i < 8; i++) { float a = float(i) * 0.785398 + 0.39; vec4 q = texture2D(uMap, vUv + vec2(cos(a), sin(a)) * uPx); float k = uPre > 0.5 ? step(abs(q.a - m.a), 1.0 + abs(m.a) * 0.3) : 1.0; c += q * k; w += k; } gl_FragColor = uPre > 0.5 ? vec4(c.rgb / w, m.a) : c / w; }`, { uMap: null, uPx: new THREE.Vector2(), uPre: 0 }),
      // 마지막 합치기
      final: mat(`varying vec2 vUv; uniform sampler2D uMap, uBloom, uDof, uRay; uniform vec4 uShock[3]; uniform vec4 uOn; uniform vec4 uGrade; uniform vec4 uMix; uniform float uTime, uRatio, uCa; uniform vec2 uHit; uniform mat4 uBack; ${DEPTH}
        float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        vec4 grab(vec2 p) { vec4 c = clamp(textureLod(uMap, p, 0.0), 0.0, 60.0); if (uOn.x > 0.5) { vec4 b = textureLod(uDof, p, 0.0); c.rgb = mix(c.rgb, b.rgb, b.a); } return c; }
        #ifdef SMOOTH
        float lum(vec3 c) { float y = dot(c, vec3(0.30, 0.59, 0.11)); return sqrt(y / (1.0 + y)); }
        vec3 at(vec2 p) { return clamp(texture2D(uMap, p).rgb, 0.0, 60.0); }
        vec3 edges(vec2 p, vec3 c) {                                     // 계단처럼 보이는 경계를 선을 따라 다듬는다
          vec2 t = 1.0 / vec2(textureSize(uMap, 0)); float m = lum(c), a = lum(at(p + vec2(-1.0, -1.0) * t)), b = lum(at(p + vec2(1.0, -1.0) * t)), d = lum(at(p + vec2(-1.0, 1.0) * t)), e = lum(at(p + t)), lo = min(m, min(min(a, b), min(d, e))), hi = max(m, max(max(a, b), max(d, e)));
          if (hi - lo < max(0.045, hi * 0.11)) return c; vec2 dir = vec2(d + e - a - b, a + d - b - e); dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((a + b + d + e) * 0.031, 0.0078)), -8.0, 8.0) * t;
          vec3 A = 0.5 * (at(p - dir / 6.0) + at(p + dir / 6.0)), B = A * 0.5 + 0.25 * (at(p - dir * 0.5) + at(p + dir * 0.5)); float l = lum(B); return l < lo || l > hi ? A : B;
        }
        #endif
        vec3 tone(vec3 c) { float x = min(c.r, min(c.g, c.b)), o = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= o; float p = max(c.r, max(c.g, c.b)); const float s = 0.72; if (p < s) return c; float d = 1.0 - s, n = 1.0 - d * d / (p + d - s); c *= n / p; return mix(c, vec3(n), 1.0 - 1.0 / (0.10 * (p - n) + 1.0)); }
        void main() {
          vec2 uv = vUv; float haze = 0.0;
          for (int i = 0; i < 3; i++) if (uShock[i].w > 0.0) { vec2 d = (vUv - uShock[i].xy) * vec2(uRatio, 1.0); float l = length(d), w = 0.045 + uShock[i].z * 0.20, e = (l - uShock[i].z) / w, k = exp(-e * e) * min(1.0, uShock[i].w); uv -= d / max(l, 1e-3) / vec2(uRatio, 1.0) * k * w * 0.32; haze += k; }
          vec2 mid = uv - 0.5; vec4 c0 = grab(uv); vec3 c = c0.rgb;
          #ifdef SMOOTH
          c = edges(uv, c);
          #endif
          vec2 v = vec2(0.0);
          if (uOn.y > 0.0) {                                             // 잔상: 직전 프레임에서 이 점이 어디 있었는지
            float z = texture2D(uDepth, uv).r; vec4 p = uBack * vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); vec2 was = p.xy / p.w * 0.5 + 0.5; v = (uv - was) * uOn.y * step(0.5, c0.a); float l = length(v); v *= min(1.0, 0.024 / max(l, 1e-5));
          }
          v += mid * uMix.w * dot(mid, mid) * 4.0;                       // 빠를 때 가장자리가 밀려나는 느낌
          vec2 ca = mid * dot(mid, mid) * (uCa + haze * 0.06);
          if (dot(v, v) > 1e-7 || dot(ca, ca) > 2e-7) {
            float j = hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5; vec3 s = vec3(0.0), w = vec3(0.0);
            for (float i = 0.0; i < 10.0; i++) { float k = (i + 0.5 + j * 0.8) / 10.0 - 0.5; vec4 q = grab(uv - v * (k + 0.5) + ca * k * 2.0); vec3 g = vec3(clamp(0.5 - k * 2.2, 0.0, 1.0), 1.0 - abs(k) * 1.7, clamp(0.5 + k * 2.2, 0.0, 1.0)) * (step(0.5, c0.a) * step(q.a, 0.5) > 0.5 && dot(v, v) > 1e-6 ? 0.02 : 1.0); s += q.rgb * g; w += g; }
            c = s / max(w, 1e-3);
          }
          vec3 bloom = texture2D(uBloom, uv).rgb * uMix.x; bloom /= 1.0 + dot(bloom, vec3(0.7, 1.2, 0.7)); c += bloom; if (uOn.z > 0.0) c += texture2D(uRay, uv).rgb * uOn.z;
          c *= uMix.y; c = tone(max(c, 0.0));
          c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(0.41667)) - 0.055, step(0.0031308, c));
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, uMix.z); c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
          c += mix(vec3(-0.008, -0.002, 0.022), vec3(0.016, 0.006, -0.012), smoothstep(0.15, 0.85, l));
          c *= 1.0 - dot(mid, mid) * 0.36;
          if (uGrade.x > 0.0) {                                          // 회상: 오래된 필름
            float f = floor(uTime * 12.0), g = hash(floor(gl_FragCoord.xy / 1.5) + f * 7.7), k = 0.94 + 0.06 * hash(vec2(f, 3.0)); vec3 old = mix(vec3(0.20, 0.125, 0.085), vec3(1.0, 0.945, 0.80), smoothstep(0.02, 0.92, l + bloom.g * 0.8)) * k;
            float x = hash(vec2(floor(vUv.x * 420.0), floor(f / 3.0))), line = step(0.9975, x) * step(0.35, hash(vec2(f, x))); old += (g - 0.5) * 0.055 + line * 0.14; old = mix(old, vec3(1.0, 0.95, 0.83), smoothstep(0.16, 0.62, dot(mid, mid) * 1.7) * 0.75);
            c = mix(c, old, uGrade.x);
          }
          c = mix(c, vec3(1.0, 0.985, 0.95), uGrade.z);
          if (uGrade.y > 0.0) {                                          // 임팩트 프레임: 검은 바탕에 흰 실루엣과 집중선, 다음 장은 뒤집힌 색
            vec2 d = (vUv - uHit) * vec2(uRatio, 1.0); float r = length(d), a = atan(d.y, d.x) / 6.2831853 + 0.5, raw = dot(c0.rgb, vec3(0.2126, 0.7152, 0.0722)), line = 0.0, red = 0.0;
            for (float s = 0.0; s < 2.0; s++) { float n = 47.0 + s * 38.0, i = floor(a * n), h = hash(vec2(i, s * 7.0 + 3.0 + uGrade.y)), e = abs(fract(a * n) - 0.5) * 2.0, g = step(0.30, hash(vec2(i, s + 11.0))) * step(e, smoothstep(0.14 + 0.50 * h, 1.05, r) * 0.95); line = max(line, g); red = max(red, g * step(0.86, h)); }
            float who = step(c0.a, 0.5) * step(0.035, raw), hot = step(1.25, raw) * step(0.5, c0.a), wall = smoothstep(0.30, 0.34, raw) * 0.10, k = max(max(line, who), hot); vec3 e = mix(mix(vec3(0.03, 0.02, 0.07) + wall, vec3(0.99, 0.98, 0.96), k), vec3(0.95, 0.10, 0.06), red * (1.0 - who)); c = uGrade.y < 1.5 ? e : mix(vec3(0.99, 0.98, 0.96) - e, vec3(0.95, 0.10, 0.06), red * (1.0 - who));
          }
          gl_FragColor = vec4(c + (hash(gl_FragCoord.xy + 0.7) - 0.5) / 255.0, 1.0);
        }`, { uMap: null, uBloom: null, uDof: null, uRay: null, uDepth: null, uLens: new THREE.Vector4(), uShock: [0, 1, 2].map(() => new THREE.Vector4()), uOn: new THREE.Vector4(), uGrade: new THREE.Vector4(), uMix: new THREE.Vector4(0.10, 1, 1.08, 0), uTime: 0, uRatio: 1.78, uCa: 0.006, uHit: new THREE.Vector2(0.5, 0.5), uBack: new THREE.Matrix4() }),
      film: mat(`varying vec2 vUv; uniform sampler2D uMap; uniform vec4 uMix; vec3 tone(vec3 c) { float x = min(c.r, min(c.g, c.b)), o = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= o; float p = max(c.r, max(c.g, c.b)); const float s = 0.72; if (p < s) return c; float d = 1.0 - s, n = 1.0 - d * d / (p + d - s); c *= n / p; return mix(c, vec3(n), 1.0 - 1.0 / (0.10 * (p - n) + 1.0)); }
        void main() { vec3 c = tone(max(texture2D(uMap, vUv).rgb * uMix.y, 0.0)); c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(0.41667)) - 0.055, step(0.0031308, c)); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, uMix.z); c = mix(c, c * c * (3.0 - 2.0 * c), 0.22); if (uMix.x > 0.0) c = mix(c, mix(vec3(0.20, 0.125, 0.085), vec3(1.0, 0.945, 0.80), smoothstep(0.02, 0.92, l)), uMix.x); gl_FragColor = vec4(c, 1.0); }`, { uMap: null, uMix: new THREE.Vector4(0, 1, 1.08, 0) }),
    };
    // 구석 그늘은 효과를 그리기 직전에 곱한다
    P.aoQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat('varying vec2 vUv; uniform sampler2D uMap; void main() { float a = texture2D(uMap, vUv).r; gl_FragColor = vec4(mix(vec3(0.30, 0.31, 0.52), vec3(1.0), a), 1.0); }', { uMap: null }, { transparent: true, blending: THREE.MultiplyBlending }));
    P.mats = mats; P.aoQuad.frustumCulled = false; P.aoQuad.renderOrder = -100; P.aoQuad.layers.set(1);
  }

  const was = new Map(), v = new THREE.Vector3(), q = new THREE.Vector3(), M = new THREE.Matrix4(), I = new THREE.Matrix4(), W = new THREE.Vector4();
  P.init = (renderer) => {
    R = renderer; R.autoClear = false; one = new THREE.Scene(); qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; one.add(quad); one.matrixWorldAutoUpdate = false; build();
  };
  let still = false;
  P.setLevel = (name) => { P.name = name; P.level = still && name === 'low' ? { ...LEVELS.low, msaa: 4, dof: true } : LEVELS[name]; const f = mats.final, on = !P.level.msaa; if (!!f.defines.SMOOTH !== on) { if (on) f.defines.SMOOTH = 1; else delete f.defines.SMOOTH; f.needsUpdate = true; } for (const k in sets) drop(sets[k]); sets = {}; if (P.filmRT) { P.filmRT.depthTexture?.dispose(); P.filmRT.dispose(); P.filmRT = null; } };
  /** 타이틀과 결과처럼 멈춰 있는 화면에서는 낮음 화질이어도 계단 제거와 초점 흐림을 켠다 */
  P.still = (on) => { if (on === still) return; still = on; if (P.name === 'low') P.setLevel('low'); };
  const want = (key, w, h) => { let s = sets[key]; if (s && (s.w !== w || s.h !== h)) { drop(s); s = null; } return (sets[key] = s || make(w, h)); };
  /** 메이킹 영상처럼 화면을 나눠 쓰는 장면이 끝나면 그 몫의 메모리를 돌려준다 */
  P.free = (key) => { if (sets[key]) { drop(sets[key]); delete sets[key]; } };
  const lens = (c, m) => { const t = Math.tan((c.fov * Math.PI) / 360); m.uniforms.uLens.value.set(t * c.aspect, t, c.near, c.far); };

  /**
   * o.area: 화면에서 그릴 자리 [왼쪽, 아래, 너비, 높이] (비율), o.focus: 초점 거리(m), o.blur: 흐림 세기, o.rush: 가장자리 밀림, o.motion: 잔상 세기
   */
  P.render = (scene, cam, W0, H0, ratio, time, o = {}) => {
    const area = o.area || [0, 0, 1, 1], w = Math.max(2, Math.round(W0 * ratio * area[2])), h = Math.max(2, Math.round(H0 * ratio * area[3])), L = P.level, s = want(o.area ? 'half' : 'full', w, h), G = P.grade; now = time;
    Paint.u.uPix.value = h; Paint.u.uEye.value.copy(cam.position); cam.layers.set(0); R.setRenderTarget(s.main); R.setClearColor(0x000000, 1); R.clear(); P.aoQuad.visible = false; R.render(scene, cam);
    if (L.ao && s.ao) {
      const m = mats.ao; m.uniforms.uDepth.value = s.main.depthTexture; lens(cam, m); m.uniforms.uPx.value.set(2 / w, 2 / h); run(m, s.ao[0]);
      const b = mats.aoBlur; b.uniforms.uMap.value = s.ao[0].texture; b.uniforms.uDir.value.set(2 / w, 0); run(b, s.ao[1]); b.uniforms.uMap.value = s.ao[1].texture; b.uniforms.uDir.value.set(0, 2 / h); run(b, s.ao[0]);
      P.aoQuad.visible = true; P.aoQuad.material.uniforms.uMap.value = s.ao[0].texture;
    }
    const E = Paint.soft; if (L.msaa) { E.uScene.value = s.main.depthTexture; E.uEdge.value.set(cam.near, cam.far, 0, 1); }
    cam.layers.set(1); R.setRenderTarget(s.main); R.render(scene, cam); cam.layers.set(0); E.uEdge.value.w = 0; E.uScene.value = null;

    // 빛 번짐
    const D = mats.down, N = s.mips.length; for (let i = 0; i < N; i++) { const src = i ? s.mips[i - 1] : s.main; D.uniforms.uMap.value = src.texture; D.uniforms.uPx.value.set(1 / src.width, 1 / src.height); D.uniforms.uFirst.value = i ? 0 : 1; run(D, s.mips[i]); }
    for (let i = N - 2; i >= 0; i--) { const src = s.mips[i + 1], u = mats.up.uniforms; u.uMap.value = src.texture; u.uPx.value.set(1 / src.width, 1 / src.height); u.uGain.value = 1.0; run(mats.up, s.mips[i]); }

    const f = mats.final.uniforms, on = f.uOn.value.set(0, 0, 0, 0);
    // 빛줄기: 해가 화면 근처에 있을 때만
    if (L.rays && s.rays && G.dark < 0.5) {
      v.copy(Paint.u.uSun.value).multiplyScalar(500).add(cam.position).project(cam); cam.getWorldDirection(q); const face = q.dot(Paint.u.uSun.value);
      if (face > 0.25 && Math.abs(v.x) < 1.8 && Math.abs(v.y) < 1.8) { const at = [v.x * 0.5 + 0.5, v.y * 0.5 + 0.5], a = mats.sunMask.uniforms, b = mats.ray.uniforms; a.uMap.value = s.main.texture; a.uDepth.value = s.main.depthTexture; a.uAt.value.set(...at); a.uRatio.value = w / h; run(mats.sunMask, s.rays[0]); b.uAt.value.set(...at); b.uMap.value = s.rays[0].texture; b.uLen.value = 0.75; run(mats.ray, s.rays[1]); b.uMap.value = s.rays[1].texture; b.uLen.value = 0.18; run(mats.ray, s.rays[0]); on.z = 0.34 * U.smooth(0.25, 0.6, face) * (1 - G.dark * 2); f.uRay.value = s.rays[0].texture; }
    }
    // 초점 흐림
    if (L.dof && s.dof && o.blur > 0.05) {
      const a = mats.coc.uniforms, b = mats.bokeh.uniforms, most = Math.min(9, 7.5 * h / 1080) , k = (o.blur * h) / 2160;
      a.uMap.value = s.main.texture; a.uDepth.value = s.main.depthTexture; lens(cam, mats.coc); a.uPx.value.set(1 / w, 1 / h); a.uFocus.value.set(o.focus, k, most, Math.max(o.focus, o.deep || 0)); run(mats.coc, s.dof[0]);
      b.uPx.value.set(2 / w, 2 / h); b.uMax.value = Math.max(1.5, Math.min(most, k * 1.15)); const c = mats.fill.uniforms, q = Math.max(1, b.uMax.value * 0.26), blurOnce = (from, to, pre) => { c.uMap.value = from.texture; c.uPx.value.set((2 / w) * q, (2 / h) * q); c.uPre.value = pre; run(mats.fill, to); };
      blurOnce(s.dof[0], s.dof[1], 1); b.uMap.value = s.dof[1].texture; run(mats.bokeh, s.dof[0]); blurOnce(s.dof[0], s.dof[1], 0); on.x = 1; f.uDof.value = s.dof[1].texture;
    }
    // 잔상
    M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const old = was.get(cam);
    if (L.blur && !G.calm && old && old.p.distanceTo(cam.position) < 2.5 && o.motion > 0) { on.y = o.motion; f.uBack.value.multiplyMatrices(old.m, I.copy(M).invert()); }
    if (old) { old.m.copy(M); old.p.copy(cam.position); } else was.set(cam, { m: M.clone(), p: cam.position.clone() });
    // 충격파
    for (let i = 0; i < 3; i++) {
      const e = P.shocks[i], u = f.uShock.value[i]; u.w = 0; if (!e || G.calm) continue;
      v.set(e.x, e.y, e.z); const z = v.clone().applyMatrix4(cam.matrixWorldInverse).z; if (z > -1) continue; v.project(cam); u.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, (e.r / (-z * Math.tan((cam.fov * Math.PI) / 360) * 2)), e.k);
    }
    f.uHit.value.set(0.5, 0.5); if (G.invert && G.at) { v.copy(G.at).project(cam); if (Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2 && v.z < 1) f.uHit.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5); }
    f.uMap.value = s.main.texture; f.uBloom.value = s.mips[0].texture; f.uDepth.value = s.main.depthTexture; f.uTime.value = time % 100; f.uRatio.value = w / h;
    f.uMix.value.set(U.lerp(0.055, 0.075, G.dark) * G.bloom, U.lerp(1, 0.95, G.dark), U.lerp(1.10, 1.06, G.dark), G.calm ? 0 : o.rush || 0); f.uGrade.value.set(G.flash, G.invert, G.punch, 0); f.uCa.value = G.calm ? 0 : 0.008 + (o.rush || 0) * 0.05;
    if (o.out) { o.out.viewport.set(area[0] * W0, area[1] * H0, area[2] * W0, area[3] * H0); run(mats.final, o.out); return; }      // 영상으로 뽑을 때는 화면 대신 종이에
    quad.material = mats.final; R.setRenderTarget(null); R.getViewport(W); R.setViewport(area[0] * W0, area[1] * H0, area[2] * W0, area[3] * H0); R.render(one, qcam); R.setViewport(W);
  };

  /**
   * 영상 파일에 넣을 한 장: 그림(shot) 위에 글자(words)를 얹고 밝기와 색으로 나눈다(NV12, BT.709, 제한 범위).
   * 네 점을 한 칸에 담으므로 out은 가로 1/4, 세로 1.5배이고, 그대로 읽으면 파일에 넣을 순서가 된다.
   */
  let sep = null;
  P.separate = (shot, words, out, w, h) => {
    sep = sep || mat(`uniform sampler2D uShot, uWords; uniform vec4 uSize; uniform float uText;
      vec3 px(vec2 p) {                                                // p: 완성본의 점 자리(왼쪽 위가 0). 크게 그린 그림이면 네 번 나눠 읽어 곱게 줄인다
        vec2 q = vec2(p.x, uSize.y - p.y) / uSize.xy; vec3 c; if (uSize.z > 1.01) { vec2 o = 0.25 / uSize.xy; c = (textureLod(uShot, q + o, 0.0).rgb + textureLod(uShot, q - o, 0.0).rgb + textureLod(uShot, q + vec2(o.x, -o.y), 0.0).rgb + textureLod(uShot, q + vec2(-o.x, o.y), 0.0).rgb) * 0.25; } else c = textureLod(uShot, q, 0.0).rgb;
        if (uText > 0.5) { vec4 t = textureLod(uWords, q, 0.0); c = t.rgb + c * (1.0 - t.a); } return c; }
      const vec3 K = vec3(0.2126, 0.7152, 0.0722);
      float luma(float x, float y) { return (16.0 + 219.0 * dot(px(vec2(x, y) + 0.5), K)) / 255.0; }
      vec2 tint(float x, float y) { vec3 c = vec3(0.0); for (float j = 0.0; j < 2.0; j++) c += (px(vec2(max(x - 1.0, 0.0), y + j) + 0.5) + px(vec2(x, y + j) + 0.5) * 2.0 + px(vec2(x + 1.0, y + j) + 0.5)) * 0.125; float l = dot(c, K); return (128.0 + 224.0 * vec2((c.b - l) / 1.8556, (c.r - l) / 1.5748)) / 255.0; }
      void main() { vec2 f = floor(gl_FragCoord.xy); float x = f.x * 4.0; if (f.y < uSize.y) gl_FragColor = vec4(luma(x, f.y), luma(x + 1.0, f.y), luma(x + 2.0, f.y), luma(x + 3.0, f.y)); else { float y = (f.y - uSize.y) * 2.0; gl_FragColor = vec4(tint(x, y), tint(x + 2.0, y)); } }`, { uShot: null, uWords: null, uSize: new THREE.Vector4(), uText: 0 });
    const u = sep.uniforms; u.uShot.value = shot.texture; u.uWords.value = words; u.uText.value = words ? 1 : 0; u.uSize.value.set(w, h, shot.width / w, 0); run(sep, out);
  };

  /** 다 그린 그림이나 글자를 화면 한 자리에 붙인다. x, y, w, h는 왼쪽 아래에서 잰 화면 픽셀 */
  let glue = null;
  P.paste = (map, x, y, w, h) => { glue = glue || mat('varying vec2 vUv; uniform sampler2D uMap; void main() { gl_FragColor = texture2D(uMap, vUv); }', { uMap: null }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); glue.uniforms.uMap.value = map; quad.material = glue; R.setRenderTarget(null); R.getViewport(W); R.setViewport(x, y, w, h); R.render(one, qcam); R.setViewport(W); };

  /** 작은 모니터와 전광판에 쓸 화면 */
  P.film = (scene, cam, out) => {
    if (!P.filmRT) P.filmRT = new THREE.WebGLRenderTarget(out.width, out.height, { type: THREE.HalfFloatType, samples: P.level.film, generateMipmaps: false });
    const G = P.grade, x = mats.film.uniforms; P.aoQuad.visible = false; Paint.u.uPix.value = out.height; Paint.u.uEye.value.copy(cam.position); R.setRenderTarget(P.filmRT); R.setClearColor(0x000000, 1); R.clear(); cam.layers.set(0); R.render(scene, cam); cam.layers.set(1); R.render(scene, cam); cam.layers.set(0);
    x.uMap.value = P.filmRT.texture; x.uMix.value.set(G.flash, U.lerp(1, 0.95, G.dark), 1.08, 0); run(mats.film, out); R.setRenderTarget(null);
  };
  return P;
})();
