'use strict';
/* 자주 쓰는 계산 */
const U = (() => {
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const inv = (a, b, v) => sat((v - a) / (b - a));
  const smooth = (a, b, v) => { const u = inv(a, b, v); return u * u * (3 - 2 * u); };
  const damp = (now, goal, k, dt) => goal + (now - goal) * Math.exp(-k * dt);
  const wrap = (a) => { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; };
  const dampAngle = (now, goal, k, dt) => now + wrap(goal - now) * (1 - Math.exp(-k * dt));
  const outCubic = (u) => 1 - Math.pow(1 - sat(u), 3);
  const inCubic = (u) => Math.pow(sat(u), 3);
  const inOut = (u) => { u = sat(u); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };

  // 같은 입력이면 언제나 같은 값이 나오는 난수. 다시보기에서 똑같은 장면이 나오게 해 준다.
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const hash2 = (a, b) => hash(a * 57.31 + b * 113.97 + 7.7);
  const noise = (x) => {
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    return lerp(hash(i), hash(i + 1), u) * 2 - 1;
  };

  // yaw 0은 앞(-z)을 보는 방향, pitch는 위가 +
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  const pitchTo = (dx, dy, dz) => Math.atan2(dy, Math.hypot(dx, dz));

  return { TAU, clamp, sat, lerp, inv, smooth, damp, wrap, dampAngle, outCubic, inCubic, inOut, hash, hash2, noise, yawTo, pitchTo };
})();
