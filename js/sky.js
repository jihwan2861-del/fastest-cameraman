'use strict';
/*
  하늘.
  뭉게구름을 부피째 계산해서 시작할 때 파노라마 두 장(낮, 결전의 노을)으로 구워 둡니다.
  게임 중에는 그림만 읽으므로 빠르고, 유리창 반사와 안개 색도 같은 그림에서 가져옵니다.
*/
const Sky = (() => {
  const DAY_SUN = new THREE.Vector3(-0.62, 0.64, -0.45).normalize(), DUSK_SUN = new THREE.Vector3(0.16, 0.10, -0.98).normalize();
  const CLOUD_SUN = new THREE.Vector3(-0.80, 0.56, 0.16).normalize();        // 구름은 옆에서 비춰야 앞면이 하얗게 산다

  /** 구름 모양을 깎는 3D 잡음: R 둥근 덩어리, G 중간 알갱이, B 잔 알갱이, A 부드러운 흐름 */
  function volume(n = 64) {
    const d = new Uint8Array(n * n * n * 4), sets = [4, 9, 18].map((p, s) => { const a = new Float32Array(p * p * p * 3); for (let i = 0; i < a.length; i++) a[i] = U.hash2(i + 1, s + 3); return { p, a }; });
    const cell = ({ p, a }, x, y, z) => {
      const X = x * p, Y = y * p, Z = z * p, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z); let best = 9;
      for (let c = -1; c <= 1; c++) { const kk = ((k + c + p) % p) * p * p; for (let b = -1; b <= 1; b++) { const jj = ((j + b + p) % p) * p; for (let e = -1; e <= 1; e++) { const q = (kk + jj + ((i + e + p) % p)) * 3, dx = i + e + a[q] - X, dy = j + b + a[q + 1] - Y, dz = k + c + a[q + 2] - Z, m = dx * dx + dy * dy + dz * dz; if (m < best) best = m; } } }
      return 1 - Math.sqrt(best);
    };
    const soft = (() => {                                  // 이어 붙일 수 있는 부드러운 잡음
      const p = 5, a = new Float32Array(p * p * p); for (let i = 0; i < a.length; i++) a[i] = U.hash2(i + 7, 91);
      const at = (i, j, k) => a[((k + p) % p) * p * p + ((j + p) % p) * p + ((i + p) % p)], s = (v) => v * v * (3 - 2 * v);
      return (x, y, z) => { const X = x * p, Y = y * p, Z = z * p, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z), u = s(X - i), v = s(Y - j), w = s(Z - k); return U.lerp(U.lerp(U.lerp(at(i, j, k), at(i + 1, j, k), u), U.lerp(at(i, j + 1, k), at(i + 1, j + 1, k), u), v), U.lerp(U.lerp(at(i, j, k + 1), at(i + 1, j, k + 1), u), U.lerp(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), u), v), w); };
    })();
    for (let k = 0, q = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++, q += 4) { const x = i / n, y = j / n, z = k / n; for (let s = 0; s < 3; s++) d[q + s] = U.sat(cell(sets[s], x, y, z)) * 255; d[q + 3] = soft(x, y, z) * 255; }
    const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.needsUpdate = true;
    return t;
  }

  // 큰 적란운: [방위각(도, 앞이 0), 거리 km, 너비 km, 꼭대기 km]
  const TOWERS = [[-33, 11, 3.4, 5.8], [-20, 13, 3.0, 4.4], [-47, 14, 3.4, 4.8], [17, 10.5, 3.3, 6.5], [29, 12, 3.2, 5.0], [6, 14, 3.0, 3.9], [66, 14, 4.2, 6.2], [104, 12, 3, 4.6], [152, 15, 4, 6], [-88, 14, 3.4, 5.2], [-132, 13, 4, 6], [-168, 16, 3.4, 4.6], [84, 17, 3, 5]];

  const FRAG = `
    precision highp sampler3D;
    varying vec2 vUv; uniform sampler3D uVol; uniform vec3 uS, uL; uniform float uNight; uniform vec4 uT[${TOWERS.length}]; uniform float uSteps;
    const float BASE = 1.05, TOP = 6.6, RP = 220.0;
    vec4 vol(vec3 p) { return texture(uVol, p); }
    float high(vec3 p) { return length(p + vec3(0.0, RP, 0.0)) - RP; }
    /** 구름 짙기 (0보다 크면 구름) */
    float dens(vec3 p, bool fine) {
      float h = high(p); if (h < BASE - 0.15 || h > TOP) return 0.0;
      float s = -1.0;
      for (int i = 0; i < ${TOWERS.length}; i++) {                // 솟아오른 탑
        vec2 q = (p.xz - uT[i].xy) / uT[i].z; float r = dot(q, q); if (r > 1.0) continue; r = min(1.0, r * (0.72 + 0.75 * vol(vec3(p.xz * 0.05, float(i) * 0.37)).a));
        float topAt = mix(BASE, uT[i].w, pow(max(0.0, 1.0 - r), 0.62)); s = max(s, min((topAt - h) * 0.95, (1.0 - sqrt(r)) * 1.5));
      }
      vec4 big = vol(p * vec3(0.045, 0.02, 0.045) + 0.13);        // 낮게 깔린 작은 구름
      float low = smoothstep(0.52, 0.80, big.a * 0.62 + big.r * 0.38) * 1.5 * smoothstep(5.0, 9.0, length(p.xz));   // 머리 위는 비워 둔다
      s = max(s, min(low * 1.25 - (h - BASE) * 1.15, low * 1.4 - 0.12));
      s = min(s, (h - BASE + 0.06) * 3.2);                         // 밑면은 평평하게
      if (s < -0.85) return 0.0;
      vec4 a = vol(p * 0.115 + vec3(0.0, 0.31, 0.0)); float puff = a.r * 0.52 + a.g * 0.48;
      s += (puff - 0.58) * 1.95;
      if (fine) { vec4 b = vol(p * 0.40 + 0.27); s += (b.r * 0.5 + b.g * 0.32 + b.b * 0.18 - 0.52) * 0.85; vec4 c = vol(p * 1.35); s += (c.r * 0.6 + c.g * 0.4 - 0.5) * 0.20; }
      return clamp(s * 5.5, 0.0, 1.0);
    }
    vec3 ramp(float h, vec3 a, vec3 b, vec3 c, vec3 d) { return h < 0.10 ? mix(a, b, smoothstep(-0.03, 0.10, h)) : h < 0.42 ? mix(b, c, smoothstep(0.10, 0.42, h)) : mix(c, d, smoothstep(0.42, 1.0, h)); }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      float az = (vUv.x - 0.5) * 6.2831853, el = vUv.y / 0.5914373 - 0.12, ce = cos(el); vec3 d = vec3(sin(az) * ce, sin(el), -cos(az) * ce);
      float mu = dot(d, uS);
      vec3 day = ramp(d.y, vec3(0.50, 0.76, 0.96), vec3(0.24, 0.56, 0.95), vec3(0.055, 0.27, 0.78), vec3(0.012, 0.085, 0.42));
      day += vec3(1.0, 0.90, 0.72) * (0.22 * pow(max(mu, 0.0), 10.0) + 0.5 * pow(max(mu, 0.0), 90.0));
      vec3 dusk = ramp(d.y, vec3(1.25, 0.40, 0.13), vec3(0.62, 0.13, 0.17), vec3(0.085, 0.030, 0.17), vec3(0.010, 0.010, 0.060));
      dusk = mix(dusk, ramp(d.y, vec3(0.16, 0.08, 0.26), vec3(0.09, 0.045, 0.19), vec3(0.03, 0.02, 0.11), vec3(0.010, 0.010, 0.060)), 1.0 - smoothstep(-0.75, 0.75, dot(normalize(d.xz + 1e-4), normalize(uS.xz))));
      dusk += vec3(1.6, 0.62, 0.20) * (0.5 * pow(max(mu, 0.0), 14.0) + 1.2 * pow(max(mu, 0.0), 160.0));
      vec3 sky = mix(day, dusk, uNight);

      // 높은 새털구름
      if (uNight < 0.5 && d.y > 0.02) {
        vec2 q = d.xz / (d.y + 0.16) * 0.55; vec3 w = vec3(q.x * 0.35 + q.y * 0.12, 0.4, q.y * 0.9); float f = vol(w * 0.42).a * 0.6 + vol(w * vec3(1.1, 1.0, 2.6)).a * 0.28 + vol(w * vec3(2.3, 1.0, 6.5)).a * 0.12;
        float c = smoothstep(0.52, 0.80, f) * smoothstep(0.05, 0.30, d.y) ;
        sky = mix(sky, vec3(0.92, 0.96, 1.05), c * 0.40);
      }
      // 뭉게구름: 부피를 따라가며 빛을 모은다
      vec4 acc = vec4(0.0); float t0, t1;
      if (d.y > -0.02) {
        float b = d.y * RP; t0 = -b + sqrt(b * b + BASE * (2.0 * RP + BASE)); t1 = min(-b + sqrt(b * b + TOP * (2.0 * RP + TOP)), 34.0); t0 = max(t0 - 0.2, 0.0);
        if (t0 < t1) {
          float n = uSteps, st = (t1 - t0) / n, t = t0 + st * hash(gl_FragCoord.xy) * 0.6; st = min(st, 0.30); float hit = 0.0;
          vec3 lit = mix(vec3(1.24, 1.17, 1.06), vec3(1.90, 0.62, 0.22), uNight), mid = mix(vec3(0.60, 0.72, 0.95), vec3(0.24, 0.070, 0.165), uNight), low = mix(vec3(0.27, 0.41, 0.74), vec3(0.036, 0.022, 0.095), uNight);
          for (float i = 0.0; i < 240.0; i++) {
            if (t > t1 || acc.a > 0.985) break;
            vec3 p = d * t; float k = dens(p, true);
            if (k > 0.004) {
              if (hit < 0.5) { hit = 1.0; t -= st * 0.5; st *= 0.42; p = d * t; k = dens(p, true); }
              float sh = 0.0, q = 0.09; for (int j = 0; j < 6; j++) { sh += dens(p + uL * q, j < 3) * q; q *= 1.7; }
              float sun = exp(-sh * 2.5), h = clamp((high(p) - BASE) / 3.4, 0.0, 1.0), up = 1.0 - dens(p + vec3(0.0, 0.22, 0.0), true) * 0.42 - dens(p + vec3(0.0, 0.62, 0.0), false) * 0.34;
              float l = smoothstep(mix(0.08, 0.30, uNight), mix(0.58, 0.88, uNight), sun), m = smoothstep(0.06, 1.0, h * 0.42 + up * 0.62);
              vec3 c = mix(mix(low, mid, m), lit, l * mix(0.95, 0.86, uNight)); c += lit * pow(max(mu, 0.0), 6.0) * sun * (1.0 - k * 0.6) * 0.45;
              float far = 1.0 - exp(-t * 0.040); c = mix(c, sky * 1.02 + 0.02, far * 0.62);
              float a = 1.0 - exp(-k * st * 9.0); acc.rgb += c * a * (1.0 - acc.a); acc.a += a * (1.0 - acc.a);
            }
            t += st;
          }
        }
      }
      sky = sky * (1.0 - acc.a) + acc.rgb;
      if (d.y < 0.0) sky = mix(sky, mix(vec3(0.60, 0.80, 0.95), vec3(0.45, 0.16, 0.17), uNight), smoothstep(0.0, -0.08, d.y) * 0.4);
      gl_FragColor = vec4(max(sky, 0.0), 1.0);
    }`;

  let dome;
  const api = { DAY_SUN, DUSK_SUN };
  /** 파노라마 두 장을 굽는다. 그래픽 카드가 오래 붙잡히지 않게 조각으로 나눠 그린다 */
  api.bake = (renderer, w, steps) => {
    const h = w / 4, vol = volume(), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), T = TOWERS.map(([a, d, r, top]) => new THREE.Vector4(Math.sin(a * Math.PI / 180) * d, -Math.cos(a * Math.PI / 180) * d, r, top));
    const mat = new THREE.ShaderMaterial({ uniforms: { uVol: { value: vol }, uS: { value: DAY_SUN }, uL: { value: CLOUD_SUN }, uNight: { value: 0 }, uT: { value: T }, uSteps: { value: steps } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FRAG, depthTest: false, depthWrite: false });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; scene.add(quad);
    const out = [0, 1].map((night) => {
      const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, depthBuffer: false });
      mat.uniforms.uNight.value = night; mat.uniforms.uS.value = night ? DUSK_SUN : DAY_SUN; mat.uniforms.uL.value = night ? DUSK_SUN : CLOUD_SUN;
      const nx = 8, ny = 2, auto = renderer.autoClear; renderer.autoClear = false; t.scissorTest = true;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { t.scissor.set((i * w) / nx, (j * h) / ny, w / nx, h / ny); renderer.setRenderTarget(t); renderer.render(scene, cam); renderer.getContext().flush(); }
      renderer.autoClear = auto; t.scissorTest = false; renderer.setRenderTarget(null);
      return t;
    });
    // 구름 가장자리에 남는 모래알 같은 점을 걸러 낸다 (3×3 가운데 값)
    const clean = new THREE.ShaderMaterial({ uniforms: { uMap: { value: null }, uPx: { value: new THREE.Vector2(1 / w, 1 / h) } }, vertexShader: mat.vertexShader, depthTest: false, depthWrite: false, fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uPx;
      #define S(a, b) t = a; a = min(a, b); b = max(t, b);
      vec3 g(float x, float y) { return textureLod(uMap, vUv + vec2(x, y) * uPx, 0.0).rgb; }
      void main() { vec3 a = g(-1., -1.), b = g(0., -1.), c = g(1., -1.), d = g(-1., 0.), e = g(0., 0.), f = g(1., 0.), h = g(-1., 1.), i = g(0., 1.), j = g(1., 1.), t, m = (a + b + c + d + e + f + h + i + j) / 9.0;
        S(b, c) S(e, f) S(i, j) S(a, b) S(d, e) S(h, i) S(b, c) S(e, f) S(i, j) S(a, d) S(f, j) S(e, i) S(d, h) S(b, e) S(c, f) S(e, i) S(e, c) S(h, e) S(e, c) gl_FragColor = vec4(mix(e, m, 0.35), 1.0); }` });
    quad.material = clean; const auto = renderer.autoClear; renderer.autoClear = false;
    for (let i = 0; i < 2; i++) { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, depthBuffer: false }); clean.uniforms.uMap.value = out[i].texture; renderer.setRenderTarget(t); renderer.render(scene, cam); renderer.setRenderTarget(null); out[i].dispose(); out[i] = t; }
    renderer.autoClear = auto; clean.dispose();
    Paint.u.uSky.value = out[0].texture; Paint.u.uDusk.value = out[1].texture; vol.dispose(); mat.dispose(); api.maps = out;
  };
  api.dome = () => {
    dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: Paint.u,
      vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; ${Paint.LIGHT}
        void main() {
          vec3 d = normalize(vD), c = skyAt(d, 0.0); float mu = dot(d, uSun);
          c += uSunC * (1.0 - uDark) * (smoothstep(0.99930, 0.99965, mu) * 9.0 + pow(max(mu, 0.0), 900.0) * 1.6);
          if (uDark > 0.01 && d.y > 0.12) {                           // 결전 하늘: 흑막 머리 위로 휘감기는 소용돌이 구름
            vec3 A = vec3(0.0, 0.7431, -0.6691), U_ = vec3(0.0, 0.6691, 0.7431); float w = dot(d, A) + 0.35; vec2 q = vec2(d.x, dot(d, U_)) / max(w, 0.05); float r = length(q) + 0.02;
            float lr = log(r), a = (atan(q.y, q.x) + lr * 1.9 + uTime * 0.16) * 0.15915494;
            float n1 = texture2D(uNoise, vec2(a * 2.0, lr * 0.30 - uTime * 0.012)).a, n2 = texture2D(uNoise, vec2(a * 4.0 + 0.3, lr * 0.62 - uTime * 0.02)).r, n3 = texture2D(uNoise, vec2(a * 9.0, lr * 1.5)).r, n4 = texture2D(uNoise, vec2(a * 4.0 + 0.335, lr * 0.62 - 0.03 - uTime * 0.02)).r;
            float arm = 0.5 + 0.5 * sin((a * 3.0) * 6.2831853 + n1 * 5.0), k = smoothstep(0.42, 0.80, n1 * 0.46 + n2 * 0.34 + n3 * 0.12 + arm * 0.20), rim = clamp((n2 - n4) * 5.0 + 0.25, 0.0, 1.0);
            float show = uDark * smoothstep(0.12, 0.42, d.y) * smoothstep(0.03, 0.16, r) * (1.0 - smoothstep(1.3, 2.4, r));
            vec3 body = mix(vec3(0.010, 0.010, 0.042), vec3(0.070, 0.034, 0.118), n2 * n2 * 1.6), hot = mix(vec3(0.95, 0.30, 0.10), vec3(0.42, 0.16, 0.90), smoothstep(0.75, 0.12, r));
            c = mix(c, body + hot * rim * rim * rim * (0.28 + 0.75 * smoothstep(0.8, 0.08, r)), smoothstep(0.0, 1.0, k) * show);
            c += vec3(0.42, 0.18, 0.95) * show * exp(-r * 7.0) * (0.7 + 0.3 * sin(uTime * 3.0));
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    dome.frustumCulled = false; dome.renderOrder = 50;
    return dome;
  };
  return api;
})();
