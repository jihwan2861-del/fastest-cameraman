'use strict';
/*
  빛과 색.
  도시, 캐릭터, 파편이 모두 같은 해, 그림자, 안개, 조명을 쓰도록 공용 값과 셰이더 조각을 모아 두었습니다.
*/
const Paint = (() => {
  const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

  // ── 무늬용 잡음 한 장: R 구름, G 세포, B 고운 알갱이, A 큰 얼룩 ────────
  function noiseTexture(n = 256) {
    const data = new Uint8Array(n * n * 4), T = [];
    const table = (p, s) => { if (T[s] && T[s].p === p) return T[s]; const t = (T[s] = { p, c: new Float32Array(p * p), s: new Float32Array(p * p) }); for (let k = 0; k < p; k++) for (let m = 0; m < p; m++) { const g = U.hash2(k + s * 17.3, m + s * 5.1) * U.TAU; t.c[k * p + m] = Math.cos(g); t.s[k * p + m] = Math.sin(g); } return t; };
    const perlin = (x, y, p, s) => {
      const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10);
      const t = table(p, s), a = (i % p) * p, b = ((i + 1) % p) * p, c = j % p, d = (j + 1) % p, p0 = t.c[a + c] * f + t.s[a + c] * g, p1 = t.c[b + c] * (f - 1) + t.s[b + c] * g, p2 = t.c[a + d] * f + t.s[a + d] * (g - 1), p3 = t.c[b + d] * (f - 1) + t.s[b + d] * (g - 1);
      const q = p0 + (p1 - p0) * u; return q + (p2 + (p3 - p2) * u - q) * v;
    };
    const fbm = (x, y, p, oct, s) => { let a = 0, k = 1, w = 0; for (let o = 0; o < oct; o++) { a += perlin(x * p, y * p, p, s + o) * k; w += k; p *= 2; k *= 0.5; } return a / w; };
    const cell = (x, y, p, s) => {
      const i = Math.floor(x * p), j = Math.floor(y * p); let best = 9;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = (i + a + p) % p, m = (j + b + p) % p, dx = i + a + U.hash2(k + s, m) - x * p, dy = j + b + U.hash2(k, m + s) - y * p; best = Math.min(best, dx * dx + dy * dy); }
      return Math.sqrt(best);
    };
    for (let j = 0, q = 0; j < n; j++) for (let i = 0; i < n; i++, q += 4) {
      const x = i / n, y = j / n;
      data[q] = U.sat(fbm(x, y, 8, 4, 1) * 1.1 + 0.5) * 255; data[q + 1] = U.sat(1 - cell(x, y, 14, 3)) * 255; data[q + 2] = U.sat(fbm(x, y, 48, 2, 20) * 1.3 + 0.5) * 255; data[q + 3] = U.sat(fbm(x, y, 3, 5, 40) * 1.2 + 0.5) * 255;
    }
    const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
    return t;
  }

  // ── 모두가 나눠 쓰는 값 ───────────────────────────────────────
  const u = {
    uTime: { value: 0 }, uDark: { value: 0 }, uEye: { value: v3() }, uSun: { value: v3(-0.6, 0.66, -0.42).normalize() },
    uSunC: { value: new THREE.Color(1, 1, 1) }, uUp: { value: new THREE.Color(0.4, 0.5, 0.7) }, uDown: { value: new THREE.Color(0.3, 0.3, 0.35) },
    uFog: { value: new THREE.Vector4(45, 1 / 760, 0.010, 0.90) },                // 시작 거리, 짙기, 높이에 따라 옅어지는 정도, 최대
    uSky: { value: null }, uDusk: { value: null }, uSpin: { value: new THREE.Vector2() }, uNoise: { value: noiseTexture() },
    uNear: { value: null }, uFar: { value: null }, uNearM: { value: new THREE.Matrix4() }, uFarM: { value: new THREE.Matrix4() }, uMapSize: { value: new THREE.Vector2(2048, 4096) },
    uLamp: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uLampC: { value: [v3(), v3(), v3()] },
    uRayA: { value: v3() }, uRayB: { value: v3(0, 1, 0) }, uRayC: { value: v3() },
    uPix: { value: 1080 },                                                       // 지금 그리는 화면의 세로 점 수
  };

  /** 조각 셰이더 공통부: 하늘, 그림자, 둘레 빛, 조명, 안개 */
  const LIGHT = `
    uniform float uTime, uDark; uniform vec3 uEye, uSun, uSunC, uUp, uDown; uniform vec4 uFog; uniform vec2 uSpin, uMapSize;
    uniform sampler2D uSky, uDusk, uNoise; uniform sampler2DShadow uNear, uFar; uniform mat4 uNearM, uFarM;
    uniform vec4 uLamp[3]; uniform vec3 uLampC[3]; uniform vec3 uRayA, uRayB, uRayC;
    vec2 skyUV(vec3 d) { return vec2(atan(d.x, -d.z) * 0.15915494 + 0.5, (asin(clamp(d.y, -1.0, 1.0)) + 0.12) * 0.5914373); }
    vec3 skyAt(vec3 d, float lod) {
      vec2 q = skyUV(d); vec3 a = textureLod(uSky, q + vec2(uSpin.x, 0.0), lod).rgb;
      return uDark < 0.002 ? a : mix(a, textureLod(uDusk, q + vec2(uSpin.y, 0.0), lod).rgb, uDark);
    }
    float pcf(sampler2DShadow m, vec3 c, float size) {
      vec2 uv = c.xy * size, base = floor(uv + 0.5); float s = uv.x + 0.5 - base.x, t = uv.y + 0.5 - base.y; base = (base - 0.5) / size; float k = 1.0 / size;
      #ifdef SOFT
        vec3 uw = vec3(4.0 - 3.0 * s, 7.0, 1.0 + 3.0 * s), vw = vec3(4.0 - 3.0 * t, 7.0, 1.0 + 3.0 * t);
        vec3 a = (vec3((3.0 - 2.0 * s) / uw.x - 2.0, (3.0 + s) / uw.y, s / uw.z + 2.0)) * k + base.x, b = (vec3((3.0 - 2.0 * t) / vw.x - 2.0, (3.0 + t) / vw.y, t / vw.z + 2.0)) * k + base.y;
        float r = uw.x * vw.x * texture(m, vec3(a.x, b.x, c.z)) + uw.y * vw.x * texture(m, vec3(a.y, b.x, c.z)) + uw.z * vw.x * texture(m, vec3(a.z, b.x, c.z));
        r += uw.x * vw.y * texture(m, vec3(a.x, b.y, c.z)) + uw.y * vw.y * texture(m, vec3(a.y, b.y, c.z)) + uw.z * vw.y * texture(m, vec3(a.z, b.y, c.z));
        r += uw.x * vw.z * texture(m, vec3(a.x, b.z, c.z)) + uw.y * vw.z * texture(m, vec3(a.y, b.z, c.z)) + uw.z * vw.z * texture(m, vec3(a.z, b.z, c.z));
        return r / 144.0;
      #else
        vec2 uw = vec2(3.0 - 2.0 * s, 1.0 + 2.0 * s), vw = vec2(3.0 - 2.0 * t, 1.0 + 2.0 * t), a = vec2((2.0 - s) / uw.x - 1.0, s / uw.y + 1.0) * k + base.x, b = vec2((2.0 - t) / vw.x - 1.0, t / vw.y + 1.0) * k + base.y;
        return (uw.x * vw.x * texture(m, vec3(a.x, b.x, c.z)) + uw.y * vw.x * texture(m, vec3(a.y, b.x, c.z)) + uw.x * vw.y * texture(m, vec3(a.x, b.y, c.z)) + uw.y * vw.y * texture(m, vec3(a.y, b.y, c.z))) / 16.0;
      #endif
    }
    /** 햇빛이 닿는 정도: 가까운 곳은 촘촘한 지도, 먼 곳은 넓은 지도 */
    float sunlight(vec3 p, vec3 n) {
      float nl = dot(n, uSun); if (nl <= 0.0) return 0.0;
      vec3 a = (uNearM * vec4(p + n * 0.045, 1.0)).xyz; float e = max(abs(a.x - 0.5), abs(a.y - 0.5)), f = smoothstep(0.42, 0.48, e), r = 1.0;
      if (f < 1.0) r = pcf(uNear, a, uMapSize.x);
      if (f > 0.0) { vec3 b = (uFarM * vec4(p + n * 0.16, 1.0)).xyz; float g = max(abs(b.x - 0.5), abs(b.y - 0.5)); r = mix(r, g < 0.495 ? pcf(uFar, b, uMapSize.y) : 1.0, f); }
      return r * smoothstep(0.0, 0.08, nl);
    }
    vec3 around(vec3 n) { return mix(uDown, uUp, n.y * 0.5 + 0.5); }
    /** 기운, 구슬, 광선에서 나오는 빛 */
    vec3 lamps(vec3 p, vec3 n, float soft) {
      vec3 c = vec3(0.0);
      for (int i = 0; i < 3; i++) { float r = uLamp[i].w; if (r > 0.0) { vec3 l = uLamp[i].xyz - p; float d = dot(l, l), a = max(0.0, 1.0 - d / (r * r)); c += uLampC[i] * (a * a / (1.0 + d * 0.012) * max(0.0, mix(dot(n, l) / sqrt(d + 0.01), 1.0, soft))); } }
      if (uRayC.x + uRayC.z > 0.0) { vec3 ab = uRayB - uRayA, l = uRayA + ab * clamp(dot(p - uRayA, ab) / max(dot(ab, ab), 0.01), 0.0, 1.0) - p; float d = dot(l, l); c += uRayC * (max(0.0, mix(dot(n, l) / sqrt(d + 0.01), 1.0, soft)) / (1.0 + d * 0.02)); }
      return c;
    }
    vec3 fogged(vec3 c, vec3 p) {
      vec3 v = p - uEye; float d = length(v); vec3 dir = v / max(d, 0.001);
      float f = 1.0 - exp(-pow(max(0.0, d - uFog.x) * uFog.y, 1.25)); f *= uFog.w * mix(0.55, 1.0, exp(-max(0.0, p.y) * uFog.z));
      if (f < 0.004) return c;
      return mix(c, skyAt(normalize(vec3(dir.x, 0.045 + max(0.0, dir.y) * 0.6, dir.z)), 5.0), f);
    }`;

  // ── 캐릭터와 소품: 두 톤 만화 명암 ──────────────────────────────
  // aFx: x 구석 그늘, y 재질(0 천, 0.25 피부, 0.5 머리카락, 0.75 금속·고무, 1 스스로 빛남), z 하이라이트 세기
  const VERT = `
    attribute vec3 aC; attribute vec3 aFx; attribute vec3 aUv; varying vec3 vP, vN, vC, vFx, vUv;
    #include <common>
    #include <skinning_pars_vertex>
    void main() {
      vec3 transformed = position, objectNormal = normal; vC = aC; vFx = aFx; vUv = aUv;
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <skinning_vertex>
      mat4 M = modelMatrix;
      #ifdef USE_INSTANCING
        M = modelMatrix * instanceMatrix;
      #endif
      #ifdef USE_INSTANCING_COLOR
        vC *= instanceColor;
      #endif
      vec4 w = M * vec4(transformed, 1.0); vP = w.xyz; vN = mat3(M) * objectNormal;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const TOON = `
    varying vec3 vP, vN, vC, vFx, vUv; uniform vec3 uGlow; uniform float uGold, uMask; uniform sampler2D uFace;
    ${LIGHT}
    void main() {
      vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
      vec3 V = normalize(uEye - vP), H = normalize(V + uSun), base = vC; if (vUv.z > 0.5) base = pow(texture2D(uFace, vUv.xy).rgb, vec3(2.2));
      float kind = vFx.y, skin = step(abs(kind - 0.25), 0.1), hair = step(abs(kind - 0.5), 0.1), hard = step(abs(kind - 0.75), 0.1), nv = max(0.0, dot(N, V));
      base = mix(base, vec3(1.0, 0.72, 0.10), uGold * hair);
      float half_ = dot(N, uSun) * 0.5 + 0.5, sun = sunlight(vP, N);
      float lit = min(smoothstep(0.50, 0.56, half_ * mix(0.86, 1.0, vFx.x)), smoothstep(0.25, 0.75, sun));
      vec3 tint = mix(vec3(0.80, 0.80, 1.02), vec3(1.10, 0.78, 0.74), skin), amb = around(N) * mix(0.62, 1.0, vFx.x);
      vec3 col = base * (amb * tint + uSunC * lit);
      col += base * smoothstep(0.80, 0.86, half_) * lit * uSunC * 0.10;                      // 가장 밝은 면
      float sp = pow(max(0.0, dot(N, H)), mix(24.0, 60.0, hard));
      col += uSunC * smoothstep(0.35, 0.5, sp) * vFx.z * (0.25 + 0.75 * lit) * mix(vec3(1.0), base * 1.4, 0.45);
      if (hair > 0.5) { float b = N.y * 0.75 + dot(N, V) * 0.35; col += mix(base, vec3(1.0), 0.35) * smoothstep(0.64, 0.68, b) * (1.0 - smoothstep(0.79, 0.83, b)) * (0.14 + 0.30 * lit + uGold * 0.5); }
      float rim = smoothstep(0.52, 0.74, 1.0 - nv) * vFx.x, back = max(0.0, dot(-V, uSun)) * 0.8 + 0.35 + 0.65 * max(0.0, dot(N, uSun));
      col += (uSunC * 0.62 + uUp * 0.35) * mix(base, vec3(1.0), 0.45) * rim * back * mix(0.35, 1.0, smoothstep(0.1, 0.6, max(sun, 0.25)));
      vec3 lp = lamps(vP, N, 0.18), lr = lamps(vP, normalize(N + V * -0.4), 0.0);
      col += base * lp + lr * rim * 0.7;
      col = mix(col, vC * 2.2, step(0.9, kind));
      col += uGlow * (0.25 + 1.6 * pow(max(0.0, 1.0 - nv), 2.5));
      gl_FragColor = vec4(fogged(col, vP), uMask);
    }`;
  const make = (vert, frag, uniforms = {}, o = {}) => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { ...u, ...uniforms }, defines: { ...P.defines }, ...o });
  // 연기가 벽이나 바닥과 만나는 곳을 부드럽게 하려고 이미 그린 화면의 깊이를 읽는다. uEdge: (가까운 끝, 먼 끝, 0, 켜짐)
  const soft = { uScene: { value: null }, uEdge: { value: new THREE.Vector4(0.1, 1500, 0, 0) } };
  const P = { u, LIGHT, VERT, make, soft, defines: {} };

  P.toon = (o = {}) => make(VERT, TOON, { uGlow: { value: v3() }, uGold: { value: 0 }, uMask: { value: 0 }, uFace: { value: null } }, o);
  /** 외곽선: 겉면을 법선 쪽으로 살짝 부풀려 뒷면만 그린다. 선 색은 바탕색을 어둡게 한 것 */
  P.ink = (o = {}) => new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { ...u, uWidth: { value: 1 }, uMask: { value: 0 }, uTint: { value: new THREE.Color('#0d1230') } },
    vertexShader: `
      attribute vec3 aN, aC; attribute vec3 aFx; varying vec3 vC, vP; uniform float uWidth;
      #include <common>
      #include <skinning_pars_vertex>
      void main() {
        vec3 transformed = position, objectNormal = aN; vC = aC;
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>
        mat4 M = modelMatrix;
        #ifdef USE_INSTANCING
          M = modelMatrix * instanceMatrix;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vC *= instanceColor;
        #endif
        vec4 w = M * vec4(transformed, 1.0), mv = viewMatrix * w; vP = w.xyz;
        vec3 n = normalize(mat3(viewMatrix) * mat3(M) * objectNormal);
        mv.xyz += n * clamp(0.0030 * -mv.z / projectionMatrix[1][1], 0.0030, 0.085) * uWidth;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec3 vC, vP; uniform vec3 uTint; uniform float uMask; ${LIGHT}
      void main() { vec3 c = mix(uTint * 0.6, vC * vC * 0.16, 0.55); c += vC * lamps(vP, vec3(0.0, 1.0, 0.0), 1.0) * 0.10; gl_FragColor = vec4(fogged(c, vP), uMask); }`, ...o,
  });

  // ── 그림자 지도 ─────────────────────────────────────────────
  // 가까운 지도는 매 프레임, 넓은 지도는 멀리 움직였을 때만 다시 그린다. 층 0 = 보이는 것, 2 = 그림자를 만드는 것, 3 = 그중 움직이지 않는 것
  const shadow = { near: null, far: null, dirty: true, nearR: 27, farR: 150 };
  const sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 620), bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), sunQ = new THREE.Matrix4(), right = v3(), up = v3(), c0 = v3(), last = v3(1e9, 0, 0);
  function shadowTarget(n) {
    const t = new THREE.WebGLRenderTarget(n, n, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    t.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); t.depthTexture.compareFunction = THREE.LessEqualCompare; t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.LinearFilter;
    return t;
  }
  const castMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.6, polygonOffsetUnits: 2,
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      void main() {
        vec3 transformed = position;
        #include <skinbase_vertex>
        #include <skinning_vertex>
        mat4 M = modelMatrix;
        #ifdef USE_INSTANCING
          M = modelMatrix * instanceMatrix;
        #endif
        gl_Position = projectionMatrix * viewMatrix * M * vec4(transformed, 1.0);
      }`, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
  });
  function cast(renderer, scene, target, x, y, z, r, layer, mat) {
    const S = u.uSun.value, tex = (2 * r) / target.width;
    sunCam.left = sunCam.bottom = -r; sunCam.right = sunCam.top = r; sunCam.updateProjectionMatrix();
    right.set(0, 1, 0).cross(S).normalize(); up.copy(S).cross(right);
    c0.set(x, y, z); const a = c0.dot(right), b = c0.dot(up);                       // 격자에 맞춰 떨림을 없앤다
    c0.addScaledVector(right, Math.round(a / tex) * tex - a).addScaledVector(up, Math.round(b / tex) * tex - b);
    sunCam.position.copy(c0).addScaledVector(S, 300); sunQ.makeBasis(right, up, S); sunCam.quaternion.setFromRotationMatrix(sunQ); sunCam.updateMatrixWorld(true);
    sunCam.layers.set(layer);
    const bg = scene.background, over = scene.overrideMaterial, auto = renderer.autoClear; scene.overrideMaterial = castMat; renderer.autoClear = true;
    renderer.setRenderTarget(target); renderer.render(scene, sunCam); renderer.setRenderTarget(null);
    scene.overrideMaterial = over; renderer.autoClear = auto; scene.background = bg;
    mat.value.multiplyMatrices(bias, sunCam.projectionMatrix).multiply(sunCam.matrixWorldInverse);
  }
  P.setShadows = (near, far) => {
    for (const k of ['near', 'far']) if (shadow[k]) { shadow[k].depthTexture.dispose(); shadow[k].dispose(); }
    shadow.near = shadowTarget(near); shadow.far = shadowTarget(far); u.uNear.value = shadow.near.depthTexture; u.uFar.value = shadow.far.depthTexture; u.uMapSize.value.set(near, far); shadow.dirty = true;
  };
  P.shadows = (renderer, scene, x, y, z) => {
    cast(renderer, scene, shadow.near, x, y, z, shadow.nearR, 2, u.uNearM);
    const gx = Math.round(x / 24) * 24, gz = Math.round((z - 40) / 24) * 24;
    if (shadow.dirty || gx !== last.x || gz !== last.z) { shadow.dirty = false; last.set(gx, 0, gz); cast(renderer, scene, shadow.far, gx, 10, gz, shadow.farR, 3, u.uFarM); }
  };
  P.redoFar = () => { shadow.dirty = true; };
  P.castMat = castMat;
  return P;
})();
