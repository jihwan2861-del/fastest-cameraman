'use strict';
/*
  도시 재질: 외벽, 유리창, 옥상 바닥, 도로, 나뭇잎, 간판.
  창틀의 깊이, 창 안의 방, 유리에 비친 하늘은 모두 셰이더가 계산합니다. 실제 면은 평평합니다.
*/
const TownPaint = (() => {
  // 재질 번호 (aK.x)
  const KIND = { plain: 0, punch: 1, ribbon: 2, glass: 3, home: 4, roof: 5, wall: 6, metal: 7, dark: 8, light: 9, shop: 10, case: 11, go: 12, stripe: 13, fan: 14, mat: 15, hazard: 16, shutter: 17, stone: 18, chevron: 19 };

  const COMMON = `
    float h21(vec2 p) { vec3 a = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
    float box2(vec2 p, vec2 b) { vec2 d = abs(p) - b; return max(d.x, d.y); }
    float cov(float d, float w) { return clamp(0.5 - d / w, 0.0, 1.0); }
    /** 구름 그림자가 천천히 지나간다 */
    float cloudy(vec3 p) { return mix(0.60, 1.0, smoothstep(0.40, 0.56, texture2D(uNoise, (p.xz + p.y * 0.6 + vec2(uTime * 1.6, uTime * 0.7)) * 0.0021).a)); }
    /** 번들거리는 바닥에 비친 기운과 광선 */
    vec3 mirrored(vec3 p, vec3 r, float rough) {
      vec3 c = vec3(0.0);
      for (int i = 0; i < 3; i++) if (uLamp[i].w > 0.0) { vec3 l = uLamp[i].xyz - p; float t = max(dot(l, r), 0.0); vec3 q = l - r * t; q.y *= 0.25; float s = 1.4 + t * rough; c += uLampC[i] * 0.10 * exp(-dot(q, q) / (s * s)); }
      if (uRayC.x + uRayC.z > 0.0) for (int i = 0; i < 5; i++) { vec3 l = mix(uRayA, uRayB, (float(i) + 0.5) / 5.0) - p; float t = max(dot(l, r), 0.0); vec3 q = l - r * t; q.y *= 0.3; float s = 3.0 + t * rough; c += uRayC * 0.10 * exp(-dot(q, q) / (s * s)); }
      return c;
    }`;

  // ── 건물과 소품 ─────────────────────────────────────────────
  const VERT = `
    attribute vec4 aC, aG, aK; varying vec3 vP, vN; varying vec4 vC, vG; flat out vec4 vK;
    void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * normal; vC = aC; vG = aG; vK = aK; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const FRAG = `
    varying vec3 vP, vN; varying vec4 vC, vG; flat in vec4 vK;
    ${Paint.LIGHT} ${COMMON}
    vec3 base, glow, spec; float ao, gloss;

    #if DETAIL > 0
    /** 창 안쪽의 네모난 방 */
    vec3 room(vec2 q, vec2 cell, vec3 v, float r, float deep) {
      vec3 hs = vec3(cell * 0.5, deep), o = vec3(q, 0.0); v = mix(v, vec3(1e-4), step(abs(v), vec3(1e-4)));
      vec3 t = vec3((sign(v.x) * hs.x - o.x) / v.x, (sign(v.y) * hs.y - o.y) / v.y, -deep / v.z); float m = min(t.x, min(t.y, t.z)); vec3 h = o + v * m, w = mix(vec3(0.80, 0.72, 0.60), vec3(0.52, 0.66, 0.78), r), c;
      if (m == t.z) { c = w * 0.62; c = mix(c, w * vec3(0.42, 0.30, 0.26), step(box2(h.xy - vec2((r - 0.5) * cell.x * 0.5, -cell.y * 0.22), vec2(0.62, 0.55)), 0.0)); c = mix(c, vec3(0.75, 0.42, 0.24), step(box2(h.xy - vec2((0.5 - r) * cell.x * 0.55, cell.y * 0.10), vec2(0.30, 0.22)), 0.0)); }
      else if (m == t.y) c = v.y > 0.0 ? vec3(0.86) + step(abs(h.x), 0.5) * step(0.3, fract(-h.z * 0.6)) * 1.1 : vec3(0.34, 0.25, 0.18); else c = w * 0.80;
      return c * mix(1.0, 0.42, clamp(-h.z / deep, 0.0, 1.0));
    }
    #endif

    void facade(int kind, vec3 N, vec3 V, float px, float sun) {
      vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N)), vt = vec3(dot(V, T), V.y, dot(V, N)), st = vec3(dot(uSun, T), uSun.y, dot(uSun, N));
      vec2 cell = vG.zw, g = vG.xy / cell, id = floor(g), q = (fract(g) - 0.5) * cell, hw = vK.zw / 255.0 * cell * 0.5; float seed = vK.y, r1 = h21(id + seed * 7.31), r2 = h21(id.yx + seed * 3.17 + 41.0), near = 1.0 - smoothstep(0.03, 0.12, px);
      bool shop = kind == 10; if (shop) q.y += cell.y * 0.13;
      // 외벽 무늬
      float n = texture2D(uNoise, vG.xy * 0.045 + seed * 0.13).a, dirt = texture2D(uNoise, vec2(vG.x * 0.21, vG.y * 0.021) + seed).r;
      base *= 0.94 + 0.11 * n; base *= 1.0 - 0.13 * smoothstep(0.50, 0.78, dirt) * near;
      vec2 joint = abs(fract(vec2(g.x, g.y)) - 0.5) * cell; float jl = max(cov(cell.y * 0.5 - joint.y - 0.018, px), kind == 2 ? 0.0 : cov(cell.x * 0.5 - joint.x - 0.012, px) * step(0.5, h21(vec2(seed, 3.0)))); base *= 1.0 - 0.16 * jl * near;
      float d0 = box2(q, hw), win = cov(d0, max(px, 0.004)); if (win <= 0.0) { base *= 1.0 - 0.13 * near * smoothstep(0.55, 0.0, box2(q + vec2(0.0, hw.y + 0.5), vec2(hw.x * 0.92, 0.5))) * smoothstep(0.35, 0.65, dirt); return; }
      float deep = (kind == 3 ? 0.06 : shop ? 0.16 : 0.24) * near; vec2 k = vt.xy / max(-vt.z, 0.10), p = q + k * deep; float d1 = box2(p, hw), inside = near > 0.0 ? step(d1, 0.0) : 1.0;
      vec3 frame = h21(vec2(seed, 9.0)) > 0.55 ? vec3(0.055, 0.07, 0.10) : vec3(0.80, 0.83, 0.87); if (shop) frame = mix(vec3(0.05, 0.06, 0.08), vec3(0.30, 0.13, 0.06), step(0.6, r2));
      vec3 wallC = base;
      if (inside < 0.5) {                                         // 창틀 옆면
        vec2 e = abs(p) - hw; float top = step(e.x, e.y); base = wallC * mix(0.78, p.y > 0.0 ? 0.50 : 1.06, top); ao *= mix(0.80, p.y > 0.0 ? 0.62 : 1.0, top); return;
      }
      // 유리
      float bar = kind == 3 ? 0.045 : 0.055, f = cov(-d1 - bar, max(px, 0.004));   // 1이면 창살
      if (!shop) { float m = abs(p.x); if (kind == 1 && hw.x > 0.85 || kind == 4) f = max(f, cov(abs(p.x) - 0.035, max(px, 0.004))); if (kind == 1 && r1 > 0.2 || kind == 2) f = max(f, cov(abs(p.y - hw.y * 0.42) - 0.028, max(px, 0.004))); }
      else { f = max(f, cov(abs(abs(p.x) - hw.x * 0.33) - 0.045, max(px, 0.004))); f = max(f, cov(abs(p.y - hw.y * 0.55) - 0.05, max(px, 0.004))); }
      f *= mix(0.35, 1.0, near);
      float slab = kind == 3 ? step(0.40 * cell.y, abs(p.y)) : 0.0;                            // 통유리 건물의 층 사이
      vec3 Vw = reflect(V, N); Vw += (vec3(h21(id + 5.0), h21(id + 9.0), 0.0) - 0.5) * 0.035; Vw = normalize(Vw);
      float c = max(0.0, -vt.z), fr = (kind == 3 ? 0.42 : 0.24) + 0.62 * pow(max(0.0, 1.0 - c), 3.0);
      vec3 sky = skyAt(normalize(vec3(Vw.x, max(Vw.y, 0.05), Vw.z)), 2.2), town = mix(uUp * 0.72, uDown, 0.35); float up = smoothstep(-0.02, 0.20, Vw.y + (texture2D(uNoise, vec2(atan(Vw.x, Vw.z) * 1.9, 0.3)).r - 0.5) * 0.35); sky = mix(town, sky, up);
      float lit = step(shop ? 0.10 : 0.46, r2) * uDark; vec3 warm = mix(vec3(1.0, 0.66, 0.30), vec3(0.72, 0.86, 1.0), step(0.80, r1)); if (shop) lit = max(lit, 0.62);
      vec3 in_ = vec3(0.10, 0.13, 0.19);
      #if DETAIL > 0
        if (near > 0.02) { vec3 rm = room(p, cell * vec2(0.98, 0.96), vec3(vt.xy, min(vt.z, -0.02)), r1, shop ? 5.0 : 3.6); in_ = mix(in_, rm * mix(0.30, 0.9, lit), near); }
      #endif
      float cur = 0.0; if (!shop && kind != 3) {                   // 커튼과 블라인드
        float open = mix(0.42, 1.0, h21(id + 77.0)), fold = 0.86 + 0.14 * sin(p.x * 34.0 + r1 * 9.0) * near; if (r1 < 0.46) cur = step(hw.x * open, abs(p.x)); else if (r1 < 0.62) { cur = step(hw.y * (1.0 - open * 1.5), p.y); fold = 0.82 + 0.18 * step(0.35, fract(p.y * 13.0)) * near; }
        in_ = mix(in_, mix(vec3(0.72, 0.70, 0.64), vec3(0.42, 0.55, 0.66), step(0.7, r2)) * fold * mix(0.55, 1.0, lit), cur * 0.85);
      }
      float shade = 1.0; if (st.z > 0.02 && near > 0.0) { vec2 s = p + st.xy / st.z * deep; shade = step(box2(s, hw), 0.0); }   // 창틀이 드리운 그늘
      vec3 glassC = in_ * (0.7 + uSunC * sun * shade * 0.5); if (slab > 0.5) glassC = mix(vec3(0.16, 0.24, 0.34), vec3(0.10, 0.14, 0.20), r1);
      base = mix(vec3(0.0), frame, f); ao = mix(1.0, ao, f); spec = (1.0 - f) * (glassC * (1.0 - fr) + sky * fr * (0.72 + 0.28 * shade) + uSunC * sun * shade * 1.6 * smoothstep(0.9975, 0.9995, dot(Vw, uSun)));
      glow = (1.0 - f) * warm * lit * (shop ? 0.9 : 1.15) * (0.55 + 0.45 * r1) * mix(1.0, 0.75, cur) * (in_ * 1.6 + 0.12) * (1.0 - slab);
      base *= mix(0.62, 1.0, shade); base = mix(wallC, base, win); spec *= win; glow *= win;
    }

    void main() {
      int kind = int(vK.x + 0.5); vec3 N = normalize(vN), V = normalize(vP - uEye); if (!gl_FrontFacing) N = -N;
      vec2 fw = fwidth(vG.xy); float px = max(fw.x, fw.y), nl = dot(N, uSun), sun = sunlight(vP, N) * cloudy(vP);
      base = pow(vC.rgb, vec3(2.2)); glow = spec = vec3(0.0); gloss = 0.0; ao = vC.a; bool wally = kind >= 1 && kind <= 4 || kind == 6 || kind == 10 || kind == 17;
      if (wally) ao = 1.0 - (1.0 - vC.a) * exp(-vP.y / 7.0);
      if (kind >= 1 && kind <= 4 || kind == 10) facade(kind, N, V, px, sun * (0.35 + 0.65 * nl));
      else if (kind == 5) {                                        // 옥상: 테두리는 콘크리트, 안쪽은 방수 칠
        vec2 q = vG.xy, s = vG.zw; float e = min(min(q.x, s.x - q.x), min(q.y, s.y - q.y)), n = texture2D(uNoise, vP.xz * 0.05).a, m = texture2D(uNoise, vP.xz * 0.31).r, g = texture2D(uNoise, vP.xz * 1.9).b;
        vec3 coat = base * (0.90 + 0.18 * n) * (0.95 + 0.09 * m), curb = vec3(0.60, 0.63, 0.68) * (0.86 + 0.22 * m);
        coat *= 1.0 - 0.20 * smoothstep(0.60, 0.80, texture2D(uNoise, vP.xz * 0.017 + 0.4).r); float ln = min(abs(fract(q.x / 5.2) - 0.5), abs(fract(q.y / 6.0) - 0.5)) * 5.4; coat *= 1.0 - 0.17 * cov(ln - 0.02, max(px, 0.01));
        base = mix(curb, coat, cov(0.75 - e, max(px, 0.02))); base *= 1.0 - 0.35 * cov(abs(e - 0.75) - 0.03, max(px, 0.02)); base *= 0.96 + 0.08 * g;
        float wet = smoothstep(0.66, 0.74, texture2D(uNoise, vP.xz * 0.023 + 0.17).a) * step(0.9, e); if (wet > 0.0) { vec3 r = reflect(V, N); spec = skyAt(r, 2.5) * wet * (0.12 + 0.75 * pow(max(0.0, 1.0 - max(0.0, -V.y)), 4.0)); base *= 1.0 - 0.35 * wet; }
        ao *= mix(0.72, 1.0, smoothstep(0.0, 2.2, min(q.x, s.x - q.x)));
      } else if (kind == 6) {                                      // 민벽
        float n = texture2D(uNoise, vG.xy * 0.05 + vK.y * 0.11).a, dirt = texture2D(uNoise, vec2(vG.x * 0.2, vG.y * 0.02) + vK.y).r; base *= (0.93 + 0.12 * n) * (1.0 - 0.10 * smoothstep(0.5, 0.8, dirt));
        vec2 j = abs(fract(vG.xy / vec2(3.0, 1.7)) - 0.5) * vec2(3.0, 1.7); base *= 1.0 - 0.12 * max(cov(0.85 - j.y - 0.014, max(px, 0.004)), cov(1.5 - j.x - 0.014, max(px, 0.004))) * (1.0 - smoothstep(0.05, 0.2, px)) * vK.z / 255.0;
      } else if (kind == 7) { gloss = 0.5; base *= 0.94 + 0.12 * texture2D(uNoise, vP.xy * 0.4 + vP.z * 0.3).r; }
      else if (kind == 8) { vec3 r = reflect(V, N); float c = max(0.0, -dot(V, N)); spec = mix(uUp * 0.6, skyAt(normalize(vec3(r.x, max(r.y, 0.03), r.z)), 1.8), smoothstep(-0.05, 0.2, r.y)) * (0.22 + 0.70 * pow(max(0.0, 1.0 - c), 3.0)); gloss = 0.9; }
      else if (kind == 9) { glow = base * mix(0.35, 3.4, uDark); base *= 0.8; }
      else if (kind == 11) {                                       // 장비 상자
        vec2 q = abs(vG.xy - vG.zw * 0.5), e = vG.zw * 0.5 - q; float r = min(e.x, e.y), rim = cov(r - 0.13, max(px, 0.01)), mid = cov(abs(e.y - vG.w * 0.5 + 0.0) - 0.05, max(px, 0.01)); base = mix(base * (0.9 + 0.15 * texture2D(uNoise, vG.xy * 0.6).r), vec3(0.46, 0.50, 0.58), max(rim, mid)); gloss = 0.55 * max(rim, mid); base *= 1.0 - 0.3 * cov(abs(r - 0.13) - 0.012, max(px, 0.008));
        base = mix(base, vec3(0.62, 0.65, 0.72), cov(length(e) - 0.30, max(px, 0.01)));
      } else if (kind == 12) {                                     // 달리는 길 표시: 주황 칠
        float n = texture2D(uNoise, vP.xz * 0.33 + vP.y * 0.21).r, m = texture2D(uNoise, vP.xz * 0.06 + vP.y * 0.05).a; base *= 0.90 + 0.18 * m; base = mix(base, base * 0.55 + vec3(0.10), smoothstep(0.75, 0.80, n) * 0.30 * (1.0 - smoothstep(0.02, 0.1, px))); gloss = 0.28;
      } else if (kind == 13) { float s = fract(vG.x / 0.55); base = mix(base, vec3(0.90, 0.90, 0.88), cov(abs(s - 0.5) * 0.55 - 0.14, max(px, 0.01))); base += base * max(0.0, dot(V, uSun)) * 0.25; }
      else if (kind == 14) {                                       // 실외기 앞면
        vec2 q = vG.xy - vG.zw * 0.5; float R = min(vG.z, vG.w) * 0.44, l = length(q), a = atan(q.y, q.x) + uTime * 9.0 * (0.6 + fract(vK.y * 0.37)); vec3 dark = vec3(0.05, 0.06, 0.08); float in_ = cov(l - R, max(px, 0.008)), blade = smoothstep(-0.2, 0.2, sin(a * 5.0 + l * 6.0)); base = mix(base, mix(dark, vec3(0.20, 0.22, 0.26), blade), in_);
        float wire = cov(abs(fract(l / 0.075) - 0.5) * 0.075 - 0.009, max(px, 0.006)); base = mix(base, vec3(0.62, 0.65, 0.70), in_ * max(wire * (1.0 - smoothstep(0.01, 0.05, px)), cov(l - R * 0.18, max(px, 0.008))));
      } else if (kind == 15) {                                     // 에어매트
        vec2 q = vG.xy - vG.zw * 0.5, e = vG.zw * 0.5 - abs(q); float l = length(q); if (N.y > 0.5) { vec3 y = vec3(1.0, 0.66, 0.05); base = mix(base, y, cov(abs(l - 1.55) - 0.16, max(px, 0.01))); base = mix(base, y, cov(l - 0.55, max(px, 0.01))); base = mix(base, vec3(0.88), cov(min(e.x, e.y) - 0.16, max(px, 0.01))); } else base *= 1.0 - 0.35 * cov(abs(fract(vG.y / 0.37) - 0.5) * 0.37 - 0.02, max(px, 0.01));
        gloss = 0.35; float w = texture2D(uNoise, vP.xz * 0.5 + vP.y).r; base *= 0.9 + 0.2 * w;
      } else if (kind == 16) { float s = fract((vG.x + vG.y) / 0.9); base = mix(vec3(0.95, 0.95, 0.93), base, cov(abs(s - 0.5) * 0.9 - 0.225, max(px, 0.01))); base *= 0.86 + 0.2 * texture2D(uNoise, vP.xz * 0.5 + vP.y).r; }
      else if (kind == 17) { float s = fract(vG.y / 0.11); base *= 0.72 + 0.34 * mix(s, 0.5, smoothstep(0.02, 0.08, px)); gloss = 0.25; }
      else if (kind == 18) { float n = texture2D(uNoise, vG.xy * 0.11 + vP.xz * 0.05).a, m = texture2D(uNoise, vP.xz * 0.7 + vP.y * 0.6).b; base *= (0.88 + 0.2 * n) * (0.95 + 0.1 * m); }
      else if (kind == 19) { float s = fract((vG.x + abs(vG.y - vG.w * 0.5) * 0.9) / 4.0); base = mix(base, vec3(1.0, 0.80, 0.70), 0.62 * cov(abs(s - 0.5) * 4.0 - 0.42, max(px, 0.01)) * cov(abs(vG.y - vG.w * 0.5) - vG.w * 0.36, max(px, 0.01))); base = mix(base, vec3(0.95), cov(vG.w * 0.5 - abs(vG.y - vG.w * 0.5) - 0.16, max(px, 0.01))); base *= 0.9 + 0.16 * texture2D(uNoise, vG.xy * 0.09).a; }

      vec3 col = base * (around(N) * ao + uSunC * sun * (0.30 + 0.70 * max(nl, 0.0)));
      col += base * vec3(1.0, 0.90, 0.76) * uSunC * 0.085 * max(0.0, 0.5 - N.y * 0.5) * ao;                 // 땅에서 튕겨 오른 볕
      if (gloss > 0.0) { vec3 H = normalize(uSun - V); col += uSunC * sun * gloss * smoothstep(0.55, 0.95, pow(max(0.0, dot(N, H)), 40.0)) * 0.9; float fr = pow(max(0.0, 1.0 - max(0.0, -dot(V, N))), 4.0); vec3 r = reflect(V, N); col += skyAt(normalize(vec3(r.x, max(r.y, 0.02), r.z)), 4.0) * fr * gloss * 0.6 * ao; }
      col += base * lamps(vP, N, 0.12) + spec + glow;
      gl_FragColor = vec4(fogged(col, vP), 1.0);
    }`;

  // ── 바닥: 도로, 보도, 골목, 광장 ─────────────────────────────────
  const GROUND = `
    varying vec3 vP; ${Paint.LIGHT} ${COMMON}
    float dash(float v, float len, float gap) { return step(fract(v / (len + gap)), len / (len + gap)); }
    void main() {
      float x = vP.x, d = -vP.z, ax = abs(x), px = max(length(vec2(dFdx(vP.x), dFdx(vP.z))), length(vec2(dFdy(vP.x), dFdy(vP.z)))), w = max(px, 0.01), fine = 1.0 - smoothstep(0.02, 0.12, px);
      vec3 V = normalize(vP - uEye), N = vec3(0.0, 1.0, 0.0); vec2 p = vP.xz;
      float n = texture2D(uNoise, p * 0.021).a, m = texture2D(uNoise, p * 0.13).r, g = texture2D(uNoise, p * 0.93).b, g2 = texture2D(uNoise, p * 3.1).b, wear = smoothstep(0.30, 0.62, texture2D(uNoise, p * 0.37).r + (g - 0.5) * 0.5);
      vec3 tar = vec3(0.225, 0.250, 0.305) * (0.78 + 0.42 * n) * (0.90 + 0.20 * m); tar *= 1.0 + (g2 - 0.5) * 0.55 * fine; float crack = abs(texture2D(uNoise, p * 0.047 + (m - 0.5) * 0.02).r - 0.5); tar *= 1.0 - 0.20 * cov(crack - 0.002, 0.005 + px * 0.02) * fine * smoothstep(0.52, 0.62, n);
      vec3 slab = vec3(0.60, 0.62, 0.66) * (0.90 + 0.16 * n); vec2 tile = p / vec2(0.62, 0.62); tile.x += floor(tile.y) * 0.5; vec2 tj = abs(fract(tile) - 0.5) * 0.62; slab *= 0.93 + 0.13 * h21(floor(tile)); slab *= 1.0 - 0.30 * max(cov(0.31 - tj.x - 0.008, max(px, 0.006)), cov(0.31 - tj.y - 0.008, max(px, 0.006))) * (1.0 - smoothstep(0.05, 0.22, px));
      vec3 c = tar, white = vec3(0.86, 0.87, 0.88), gold = vec3(0.90, 0.56, 0.06); float rough = 0.55, shine = 0.0, curbAo = 1.0;
      bool street = d > -26.0 && d < 118.0, gap = d > 188.0 && d < 214.0, cross_ = d > 246.0 && d < 290.0 || gap, alley = d > 408.0 && d < 480.0, square = d >= 480.0;
      if (street || cross_) {
        float s = street ? ax : abs(d - (gap ? 201.0 : 268.0)), l = street ? d : x, H = street ? 8.3 : gap ? 8.2 : 11.2;      // s: 길 가운데에서 떨어진 거리, l: 길을 따라간 거리
        float paint = 0.0, warm = 0.0;
        paint = max(paint, cov(s - 0.09, w) * dash(l, 4.0, 4.0)); paint = max(paint, cov(abs(s - (H - 0.55)) - 0.07, w)); if (!street && !gap) paint = max(paint, cov(abs(s - 5.5) - 0.07, w) * dash(l, 3.0, 5.0));
        if (street) { if (d > 9.0 && d < 21.0) paint = cov(abs(d - 13.2) - 2.1, w) * cov(abs(fract(x / 1.2) - 0.5) * 1.2 - 0.32, w) * step(ax, 7.4); paint = max(paint, cov(abs(d - 17.4) - 0.22, w) * step(x, -0.3) * step(ax, 7.6)); }
        else if (abs(ax - 17.5) < 2.4 && s < 10.4) paint = cov(abs(ax - 17.5) - 2.1, w) * cov(abs(fract(d / 1.2) - 0.5) * 1.2 - 0.32, w);
        c = mix(tar, white, paint * (0.55 + 0.40 * wear)); shine = smoothstep(0.60, 0.72, texture2D(uNoise, p * 0.031 + 0.23).a) * (1.0 - paint * 0.6);
        float walk = cov(H - s, w), curb = cov(abs(s - H - 0.10) - 0.13, w); vec3 path = mix(slab, gold * (0.85 + 0.25 * m) * (1.0 - 0.25 * cov(0.11 - length(fract(p * 6.0) - 0.5) * 0.17 - 0.06, 0.02) * fine), cov(abs(s - H - 1.05) - 0.16, w)); c = mix(c, path, walk); c = mix(c, vec3(0.74, 0.76, 0.80), curb); c *= 1.0 - 0.45 * cov(abs(s - H + 0.10) - 0.05, w); shine *= 1.0 - walk;
        if (street) curbAo = mix(0.55, 1.0, smoothstep(13.2, 9.8, ax));
      } else if (alley) {
        float s = ax; vec2 t2 = p / vec2(1.6, 0.8); t2.y += floor(t2.x) * 0.5; vec2 j = abs(fract(t2) - 0.5) * vec2(1.6, 0.8); c = vec3(0.36, 0.38, 0.43) * (0.80 + 0.4 * n) * (0.92 + 0.14 * h21(floor(t2))); c *= 1.0 - 0.35 * max(cov(0.8 - j.x - 0.012, w), cov(0.4 - j.y - 0.012, w)) * (1.0 - smoothstep(0.06, 0.2, px)); c = mix(c, vec3(0.13, 0.14, 0.17), cov(abs(s - 6.6) - 0.16, w)); c = mix(c, gold, cov(abs(s) - 0.07, w) * dash(d, 3.0, 5.0) * 0.8); shine = smoothstep(0.52, 0.66, texture2D(uNoise, p * 0.043 + 0.6).a); curbAo = mix(0.50, 1.0, smoothstep(8.2, 5.0, ax));
      } else if (square) {                                          // 광장: 둥글게 깐 돌
        vec2 q = vec2(x, vP.z + 550.0); float r = length(q), a = atan(q.x, -q.y), ringW = r < 13.0 ? 1.3 : 2.4, ri = floor(r / ringW), na = max(8.0, floor(6.2831853 * (ri + 0.5) * ringW / 2.2)), ta = (a / 6.2831853 + 0.5) * na + fract(ri * 0.5); vec2 j = vec2((0.5 - abs(fract(ta) - 0.5)) * 6.2831853 * r / na, (0.5 - abs(fract(r / ringW) - 0.5)) * ringW); float hh = h21(vec2(floor(ta), ri));
        vec3 st = mix(vec3(0.355, 0.375, 0.435), vec3(0.435, 0.425, 0.445), hh) * (0.86 + 0.24 * n) * (0.95 + 0.1 * m); st = mix(st, vec3(0.255, 0.275, 0.345), step(r, 12.6) * step(4.0, r) * step(0.5, fract(ri * 0.5 + 0.25)) + step(abs(r - 23.0), 1.2) + step(abs(r - 38.4), 1.2)); st = mix(st, vec3(0.80, 0.79, 0.76), cov(abs(r - 13.1) - 0.16, w) + cov(abs(r - 24.3) - 0.12, w));
        float star = abs(fract(a / 6.2831853 * 8.0 + 0.5) - 0.5) * r * 0.785; st = mix(st, vec3(0.74, 0.60, 0.40), cov(star - 0.22, w) * step(13.4, r) * step(r, 36.0) * 0.85); st *= 1.0 - 0.38 * max(cov(j.x - 0.014, w), cov(j.y - 0.014, w)) * (1.0 - smoothstep(0.08, 0.30, px)); c = r < 57.0 && d < 612.0 ? st : slab; shine = 0.35 + 0.65 * smoothstep(0.42, 0.62, texture2D(uNoise, p * 0.027 + 0.1).a); rough = 0.30;
      } else if (ax < 60.0) curbAo = 0.72;
      else c = mix(tar, slab, step(0.5, fract(floor((d + 40.0) / 34.0) * 0.5)) * 0.4);

      float sun = sunlight(vP, N) * cloudy(vP); vec3 col = c * (around(N) * curbAo + uSunC * sun * (0.30 + 0.70 * uSun.y));
      vec3 rn = normalize(vec3((g - 0.5) * 0.05, 1.0, (m - 0.5) * 0.05)), r = reflect(V, rn); float fr = 0.05 + 0.75 * pow(max(0.0, 1.0 - max(0.0, -V.y)), 4.0); float ground = square ? 0.55 : 0.0;
      col = mix(col, col * 0.62 + skyAt(r, 2.6) * fr * curbAo, shine * mix(0.55, 0.85, uDark)); col += mirrored(vP, r, rough) * mix(0.25, 1.0, max(shine, ground)) * (0.35 + fr * 2.0);
      col += c * lamps(vP, N, 0.05); gl_FragColor = vec4(fogged(col, vP), 1.0);
    }`;

  // ── 간판과 벽그림 ───────────────────────────────────────────
  const SIGN = `
    varying vec3 vP, vN; varying vec2 vUv; varying float vGlow; uniform sampler2D uArt; ${Paint.LIGHT} ${COMMON}
    void main() {
      vec4 t = texture2D(uArt, vUv); vec3 N = normalize(vN), base = pow(t.rgb / max(t.a, 0.02), vec3(2.2)); float n = texture2D(uNoise, vP.xz * 0.4 + vP.y * 0.4).r, a = t.a;
      if (vGlow < -0.5) { a *= smoothstep(0.16, 0.40, n + texture2D(uNoise, vP.xz * 1.9).b * 0.2); }                   // 도로 글씨는 닳아 있다
      a = clamp((a - 0.5) / max(fwidth(a), 0.02) + 0.5, 0.0, 1.0); if (a < 0.03) discard;
      float sun = sunlight(vP, N) * cloudy(vP); vec3 V = normalize(vP - uEye); base *= 0.92 + 0.10 * n; vec3 col = base * (around(N) + uSunC * sun * (0.30 + 0.70 * max(0.0, dot(N, uSun))) + lamps(vP, N, 0.1)); vec3 r = reflect(V, N); if (vGlow > 0.0) col += skyAt(normalize(vec3(r.x, max(r.y, 0.05), r.z)), 3.0) * 0.45 * pow(max(0.0, 1.0 - max(0.0, -dot(V, N))), 4.0);
      col += base * max(0.0, vGlow) * mix(0.10, 1.5, uDark); gl_FragColor = vec4(fogged(col, vP), a);
    }`;
  const LEAF = `
    varying vec3 vP, vN, vC; varying vec2 vUv; uniform sampler2D uArt; ${Paint.LIGHT} ${COMMON}
    void main() {
      vec4 t = texture2D(uArt, vUv); float a = clamp((t.a - 0.45) / max(fwidth(t.a), 0.02) + 0.5, 0.0, 1.0); if (a < 0.04) discard;
      vec3 N = normalize(vN), V = normalize(vP - uEye); float sun = sunlight(vP, N) * cloudy(vP), h = dot(N, uSun) * 0.5 + 0.5, l = smoothstep(0.42, 0.60, h + (t.r - 0.6) * 0.35) * smoothstep(0.1, 0.8, sun + 0.12), hot = smoothstep(0.72, 0.86, h + (t.r - 0.6) * 0.3) * l;
      vec3 b = vC * (0.72 + 0.5 * t.r), col = b * vec3(0.72, 0.90, 1.0) * around(N) + b * uSunC * l * 0.95 + b * vec3(1.3, 1.15, 0.45) * uSunC * hot * 0.45; col += b * vec3(1.4, 1.5, 0.35) * uSunC * pow(max(0.0, dot(V, uSun)), 3.0) * 0.8 * sun; col += b * lamps(vP, N, 0.35);
      gl_FragColor = vec4(fogged(col, vP), a);
    }`;

  const api = { KIND };
  api.town = (detail) => Paint.make(VERT, FRAG, {}, { defines: { ...Paint.defines, DETAIL: detail } });
  api.ground = () => Paint.make('varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', GROUND);
  api.sign = (art) => Paint.make('attribute float aGlow; varying vec3 vP, vN; varying vec2 vUv; varying float vGlow; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normal; vUv = uv; vGlow = aGlow; gl_Position = projectionMatrix * viewMatrix * w; }', SIGN, { uArt: { value: art } }, { alphaToCoverage: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  api.leaf = (art) => Paint.make('attribute vec3 aC; varying vec3 vP, vN, vC; varying vec2 vUv; uniform float uTime; void main() { vec4 w = modelMatrix * vec4(position, 1.0); float k = uTime * 1.7 + w.x * 0.35 + w.z * 0.27; w.xyz += vec3(sin(k), sin(k * 1.7) * 0.4, cos(k * 1.3)) * 0.05 * clamp(position.y * 0.3, 0.0, 1.5); vP = w.xyz; vN = normal; vC = aC; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }'.replace('uniform float uTime; ', 'uniform float uTime; '), LEAF, { uArt: { value: art } }, { side: THREE.DoubleSide, alphaToCoverage: true });
  return api;
})();
