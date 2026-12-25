'use strict';
/*
  전투 연출표.
  모든 장면은 "전투 시간 t"만 넣으면 똑같이 나오게 되어 있습니다.
  그래서 느린 화면, 다시보기, 메이킹 영상이 전부 같은 코드로 돌아갑니다.
*/
const Fight = (() => {
  const at = (x, y, d) => ({ x, y, z: -d });
  const SIZE = 1.5;                       // 배우 키 배율
  const HERO_SPOT = at(0, 0.35, 550), VILL_SPOT = at(0, 24, 590);

  // 중요한 순간들
  const T = {
    clash: 18.6,
    move: 19.5, kick: 26.4, exit: 26.95, pass: 27.22, crash: 27.77,
    flash0: 29, flash1: 37,
    tele: 39.6,
    charge: 47, windup: 56, fire: 56.6, burst: 58.8,
    fall: 59.3, land: 61, notice: 64.2, end: 68.6,
  };

  const beats = [
    { type: 'hover',  t0: -5,   t1: 0,    a: at(0, 7, 30) },
    { type: 'flurry', t0: 0,    t1: 2.4,  a: at(0, 7, 30),    b: at(1, 8, 38),     ang: 0.1,  spin: 0.5 },
    { type: 'zoom',   t0: 2.4,  t1: 2.9,  a: at(1, 8, 38),    b: at(5, 9, 66),     arc: 5 },
    { type: 'flurry', t0: 2.9,  t1: 5,    a: at(5, 9, 66),    b: at(-3, 10, 76),   ang: -0.3, spin: 0.7 },
    { type: 'zoom',   t0: 5,    t1: 5.5,  a: at(-3, 10, 76),  b: at(-4, 14, 112),  arc: -6 },
    { type: 'flurry', t0: 5.5,  t1: 8,    a: at(-4, 14, 112), b: at(3, 15, 126),   ang: 0.4,  spin: -0.6 },
    { type: 'zoom',   t0: 8,    t1: 8.5,  a: at(3, 15, 126),  b: at(-3, 17, 158),  arc: 7 },
    { type: 'flurry', t0: 8.5,  t1: 10.8, a: at(-3, 17, 158), b: at(4, 17, 172),   ang: -0.2, spin: 0.6 },
    { type: 'zoom',   t0: 10.8, t1: 11.3, a: at(4, 17, 172),  b: at(2, 18, 202),   arc: -5 },
    { type: 'flurry', t0: 11.3, t1: 13.8, a: at(2, 18, 202),  b: at(-2, 18, 212),  ang: 0.2,  spin: 0.5 },
    { type: 'zoom',   t0: 13.8, t1: 14.3, a: at(-2, 18, 212), b: at(0, 19, 268),   arc: 4 },
    { type: 'clash',  t0: 14.3, t1: 19.5, a: at(0, 19, 268),  spread: 14 },
    { type: 'zoom',   t0: 19.5, t1: 20,   a: at(0, 19, 268),  b: at(0, 27, 278),   arc: 3 },
    { type: 'flurry', t0: 20,   t1: 26.1, a: at(0, 27, 278),  b: at(0, 27, 282),   ang: 0.2,  spin: 0.55 },
    { type: 'pierce', t0: 26.1, t1: 29,   a: at(0, 26, 284) },
    { type: 'flash',  t0: 29,   t1: 37 },
    { type: 'zoom',   t0: 37,   t1: 37.6, a: at(0, 11, 393),  b: at(0, 19, 430),   arc: 4, blend: 0.3 },
    { type: 'flurry', t0: 37.6, t1: 39.6, a: at(0, 19, 430),  b: at(0, 18, 440),   ang: 0,    spin: 0.6 },
    { type: 'tele',   t0: 39.6, t1: 44.6, step: 1, spots: [at(-4.2, 15, 452), at(4.2, 20, 462), at(-3.8, 12, 472), at(3.8, 17, 484), at(0, 10, 497)] },
    { type: 'split',  t0: 44.6, t1: 45.4, a: at(0, 10, 497) },
    { type: 'duel',   t0: 45.4, t1: 59.3 },
    { type: 'ending', t0: 59.3, t1: 80 },
  ];

  const beatAt = (t) => {
    let i = 0;
    while (i < beats.length - 1 && t >= beats[i + 1].t0) i++;
    return i;
  };
  const mix = (o, a, b, u) => { o.x = U.lerp(a.x, b.x, u); o.y = U.lerp(a.y, b.y, u); o.z = U.lerp(a.z, b.z, u); };
  const put = (o, x, y, z) => { o.x = x; o.y = y; o.z = z; };
  const c0 = at(0, 0, 0), c1 = at(0, 0, 0);

  // 건물을 뚫고 날아가는 길: 앞에서 s미터 갔을 때의 높이
  const pierceY = (s) => 26 - 0.0708 * s - 0.000587 * s * s;
  const PIERCE_SPEED = 83;

  function along(b, u, o) {               // zoom 경로 (옆으로 휘는 곡선)
    const k = 4 * u * (1 - u);
    mix(o, b.a, b.b, u);
    o.x += b.arc * k; o.y += Math.abs(b.arc) * 0.35 * k;
  }

  const CYCLE = 1.3;                      // 주먹다짐 한 바퀴: 치고받다가 한 번 크게 튕겨 나간다
  const cycle = (b, t) => (((t - b.t0) + 0.35) % CYCLE) / CYCLE;
  const apart = (q) => (q < 0.6 ? 0 : Math.sin(((q - 0.6) / 0.4) * Math.PI));

  function clinch(b, t, c, H, V) {
    const s = t - b.t0, g = 1.1 + 3 * apart(cycle(b, t));
    const a = (b.ang || 0) + (b.spin || 0) * s, dx = Math.cos(a) * g, dz = Math.sin(a) * g;
    const wob = Math.sin(s * 5) * 0.3;
    put(H, c.x - dx, c.y + wob, c.z - dz);
    put(V, c.x + dx, c.y - wob * 0.8, c.z + dz);
  }

  function raw(b, t, H, V) {
    const u = U.inv(b.t0, b.t1, t);
    switch (b.type) {
      case 'hover': {
        const y = Math.sin(t * 2) * 0.25;
        put(H, b.a.x - 3.4, b.a.y + y, b.a.z); put(V, b.a.x + 3.4, b.a.y - y, b.a.z);
        break;
      }
      case 'flurry': mix(c0, b.a, b.b, u); clinch(b, t, c0, H, V); break;
      case 'zoom': {
        along(b, U.inOut(u * 1.16), V); V.x += 0.7;
        along(b, U.inOut(u * 1.16 - 0.16), H); H.x -= 0.7;
        break;
      }
      case 'clash': {
        const out = U.outCubic(U.inv(b.t0, b.t0 + 0.9, t)), rush = U.inCubic(U.inv(T.clash - 0.26, T.clash, t));
        const push = t > T.clash ? Math.sin(t * 60) * 0.06 : 0;
        const g = U.lerp(1, b.spread, out * (1 - rush)) + push, y = b.a.y + Math.sin(t * 2.4) * 0.3 * (1 - rush);
        put(H, b.a.x - g, y, b.a.z); put(V, b.a.x + g, y, b.a.z);
        break;
      }
      case 'pierce': {
        const wind = U.inv(b.t0, T.kick, t);
        if (t < T.kick) {
          put(V, 0, 26, b.a.z);
          put(H, 0, 26 + 2.4 * (1 - wind), b.a.z + U.lerp(6, 1.7, U.inCubic(wind)));
        } else {
          const s = Math.min(114, (t - T.kick) * PIERCE_SPEED), skid = t > T.crash ? 2 * (1 - Math.exp(-(t - T.crash) * 5)) : 0;
          put(V, 0, t > T.crash ? U.damp(10.3, City.ROOF, 12, t - T.crash) : pierceY(s), -(284 + s + skid));
          const k = U.inOut(U.inv(T.kick + 0.25, 28.35, t)), hs = k * 102;
          put(H, 0, U.lerp(pierceY(hs) + 0.4, City.ROOF, U.smooth(0.8, 1, k)), -(284 + hs));
        }
        break;
      }
      case 'flash': put(H, 0, City.ROOF, -386); put(V, 0, City.ROOF, -400); break;
      case 'tele': {
        const i = Math.min(b.spots.length - 1, Math.floor((t - b.t0) / b.step));
        const s = { t0: b.t0 + i * b.step, ang: i % 2 ? 0.5 : -0.4, spin: i % 2 ? 0.8 : -0.8 };
        clinch(s, t, b.spots[i], H, V);
        break;
      }
      case 'split':
        mix(H, b.a, HERO_SPOT, U.inOut(u)); mix(V, b.a, VILL_SPOT, U.inOut(u * 1.1));
        break;
      case 'duel': {
        const lift = 0.5 * U.smooth(49, 54, t) * (1 - U.smooth(T.windup, T.windup + 0.4, t));
        const tremble = t > T.charge && t < T.burst ? Math.sin(t * 47) * 0.025 : 0;
        put(H, HERO_SPOT.x + tremble, HERO_SPOT.y + lift, HERO_SPOT.z);
        put(V, VILL_SPOT.x, VILL_SPOT.y + Math.sin(t * 1.7) * 0.5, VILL_SPOT.z);
        if (t > T.fire + 0.3 && t < T.burst) V.x += Math.sin(t * 53) * 0.12;
        break;
      }
      case 'ending': {
        put(H, HERO_SPOT.x, HERO_SPOT.y, HERO_SPOT.z);
        const k = U.inv(b.t0, T.land, t);
        put(V, U.lerp(0, 5.5, k), U.lerp(24, 0, k * k), U.lerp(-590, -557, k));
        break;
      }
    }
  }

  const h0 = at(0, 0, 0), v0 = at(0, 0, 0), h1 = at(0, 0, 0), v1 = at(0, 0, 0);
  /** 두 사람의 위치. 앞 장면의 끝과 다음 장면의 시작이 어긋나면 그 차이를 잠깐 동안 부드럽게 지운다. */
  function places(t, H, V) {
    const i = beatAt(t), b = beats[i], span = b.blend || 0.2;
    raw(b, t, H, V);
    if (i > 0 && t - b.t0 < span) {
      raw(beats[i - 1], b.t0, h0, v0); raw(b, b.t0, h1, v1);
      const k = 1 - U.outCubic((t - b.t0) / span);
      H.x += (h0.x - h1.x) * k; H.y += (h0.y - h1.y) * k; H.z += (h0.z - h1.z) * k;
      V.x += (v0.x - v1.x) * k; V.y += (v0.y - v1.y) * k; V.z += (v0.z - v1.z) * k;
    }
    return b;
  }

  // ── 연기: 자세, 표정, 기운 ────────────────────────────────────
  const HITS = ['punchR', 'punchL', 'kickR', 'punchR', 'upper', 'punchL', 'kickL'];
  function actor() { return { x: 0, y: 0, z: 0, yaw: 0, tilt: 0, act: 'hover', face: 'angry', aura: 0, on: true, vx: 0, vy: 0, vz: 0, watch: 0, power: 0 }; }

  function play(b, t, H, V) {
    H.on = V.on = true; H.aura = V.aura = 0.25; H.face = 'angry'; V.face = 'smirk';
    H.watch = V.watch = 0; H.power = 0; H.tilt = V.tilt = 0;
    const toV = U.yawTo(V.x - H.x, V.z - H.z), toH = U.yawTo(H.x - V.x, H.z - V.z);
    H.yaw = toV; V.yaw = toH;

    const brawl = (s, seed) => {
      const q = cycle(s, t), n = Math.floor((t - s.t0) / 0.14) + seed;
      if (q > 0.6) {
        const heroWins = U.hash(Math.floor((t - s.t0 + 0.35) / CYCLE) + seed) > 0.42;
        const [win, lose] = heroWins ? [H, V] : [V, H];
        lose.act = 'hurt'; lose.face = 'hurt'; win.act = q > 0.84 ? 'rush' : HITS[n % HITS.length]; win.face = 'shout';
      } else {
        const heroHits = U.hash(n * 1.7) > 0.4, pick = HITS[Math.floor(U.hash(n * 3.1) * HITS.length)];
        H.act = heroHits ? pick : U.hash(n) > 0.5 ? 'block' : 'punchL';
        V.act = heroHits ? (U.hash(n + 9) > 0.45 ? 'block' : 'punchR') : pick;
        if (U.hash(n + 5) > 0.6) H.face = 'shout';
      }
    };
    const fly = (o) => { o.act = 'dash'; o.yaw = U.yawTo(o.vx, o.vz); o.tilt = U.pitchTo(o.vx, o.vy, o.vz); o.aura = 0.6; };

    switch (b.type) {
      case 'hover': H.act = V.act = 'hover'; break;
      case 'flurry': brawl(b, Math.floor(b.t0 * 10)); break;
      case 'zoom': fly(H); fly(V); break;
      case 'clash':
        if (t < b.t0 + 0.9) { H.act = V.act = 'hurt'; }
        else if (t < T.clash - 0.26) { H.act = V.act = 'charge'; H.aura = V.aura = U.smooth(15, 17.6, t); H.face = V.face = 'shout'; }
        else if (t < T.clash) { H.act = V.act = 'rush'; H.aura = V.aura = 1; H.face = V.face = 'shout'; }
        else { H.act = V.act = 'punchR'; H.aura = V.aura = 1; H.face = V.face = 'shout'; }
        break;
      case 'pierce':
        if (t < T.kick) { H.act = 'kickR'; H.face = 'shout'; H.yaw = 0; V.yaw = Math.PI; V.act = 'hurt'; V.face = 'hurt'; H.yaw = 0; }
        else {
          H.yaw = 0; V.yaw = Math.PI; H.act = t < T.kick + 0.3 ? 'kickR' : t < 28.2 ? 'dash' : 'land';
          if (H.act === 'dash') H.tilt = -0.12;
          V.act = t < T.crash ? 'blast' : t < 28.4 ? 'lie' : 'land'; V.face = 'hurt';
        }
        break;
      case 'flash': H.yaw = 0; V.yaw = Math.PI; H.act = 'sad'; H.face = 'sad'; V.act = 'stand'; V.face = t > 34 ? 'blank' : 'smirk'; H.aura = V.aura = 0; break;
      case 'tele': {
        const i = Math.floor((t - b.t0) / b.step), s = b.t0 + i * b.step;
        H.on = V.on = t - s < b.step - 0.18 || i >= b.spots.length - 1;
        brawl({ t0: s }, i * 7 + 3);
        break;
      }
      case 'split': fly(H); fly(V); break;
      case 'duel': {
        H.yaw = 0; V.yaw = Math.PI; V.act = 'hover'; H.act = 'guard';
        const k = U.smooth(T.charge, 54, t);
        H.power = U.smooth(48.5, 50, t) * (1 - U.smooth(T.burst, T.burst + 0.5, t));
        if (t >= T.charge) { H.act = 'charge'; H.face = 'shout'; H.aura = 0.45 + 0.55 * k; V.aura = 0.3 + 0.7 * k; V.act = 'raise'; }
        if (t >= T.windup) H.act = 'draw';
        if (t >= T.fire) { H.act = 'beam'; V.act = t < T.burst - 0.6 ? 'push' : 'hurt'; V.face = t < T.burst - 0.9 ? 'shout' : 'hurt'; H.aura = 1; }
        break;
      }
      case 'ending': {
        H.yaw = U.yawTo(V.x - H.x, V.z - H.z); V.yaw = Math.PI * 0.86; H.aura = V.aura = 0;
        H.act = t < 61.5 ? 'pant' : 'stand'; H.face = t > T.notice ? 'blank' : 'tired';
        V.act = t < T.land ? 'blast' : t < 62 ? 'lie' : t < T.notice + 1.2 ? 'sit' : 'point'; V.face = t < T.notice ? 'hurt' : 'blank';
        V.watch = U.smooth(T.notice - 0.5, T.notice, t); H.watch = U.smooth(65.6, 66.2, t);
        break;
      }
    }
  }

  const pa = at(0, 0, 0), pb = at(0, 0, 0);
  /** 전투 시간 t의 모든 상태를 H(주인공)와 V(흑막)에 채운다 */
  function evaluate(t, H, V) {
    const b = places(t, H, V);
    places(t - 0.02, pa, pb);
    H.vx = (H.x - pa.x) / 0.02; H.vy = (H.y - pa.y) / 0.02; H.vz = (H.z - pa.z) / 0.02;
    V.vx = (V.x - pb.x) / 0.02; V.vy = (V.y - pb.y) / 0.02; V.vz = (V.z - pb.z) / 0.02;
    play(b, t, H, V);
    return b;
  }

  // ── 효과표: 불꽃, 충격파, 파편, 글자 ──────────────────────────
  const events = [];
  const fx = (t, type, dur, p, o = {}) => events.push({ t, type, dur, x: p.x, y: p.y, z: p.z, size: 1, tint: 'white', seed: events.length + 1, quake: 0, back: 0, ...o });
  const mid = (t) => { places(t, pa, pb); return { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 + 1.5, z: (pa.z + pb.z) / 2 }; };
  const chest = (p, up = 1.5) => ({ x: p.x, y: p.y + up, z: p.z });

  const WORDS = ['퍽!', '빡!', '파앗!', '탁!', '콰직!'];
  function brawlFx(t0, t1, origin) {
    for (let t = t0 + 0.08, n = 0; t < t1 - 0.05; t += 0.13 + U.hash(t) * 0.08, n++) {
      const q = ((t - origin + 0.35) % CYCLE) / CYCLE;
      if (q > 0.6) continue;
      const p = mid(t);
      p.x += (U.hash(t * 3) - 0.5) * 1.4; p.y += (U.hash(t * 5) - 0.5) * 1.8; p.z += (U.hash(t * 7) - 0.5) * 1;
      fx(t, 'spark', 0.16, p, { size: 0.7 + U.hash(t * 11) * 0.7, tint: n % 2 ? 'hero' : 'vill' });
    }
    for (let k = 0; ; k++) {              // 크게 튕겨 나가는 순간
      const t = origin - 0.35 + CYCLE * (k + 0.6);
      if (t > t1) break;
      if (t < t0) continue;
      const p = mid(t);
      fx(t, 'hit', 0.42, p, { size: 2.1, tint: k % 2 ? 'hero' : 'vill', quake: 0.16 });
      fx(t, 'word', 0.55, chest(p, 1.6), { text: WORDS[(k + Math.floor(origin)) % WORDS.length], size: 2.1, tint: k % 2 ? 'hero' : 'vill' });
    }
  }

  for (const b of beats) {
    if (b.type === 'flurry') brawlFx(b.t0, b.t1, b.t0);
    if (b.type === 'zoom' || b.type === 'split') {
      const p = mid(b.t0 + 0.06), q = mid(b.t0 + 0.2);
      fx(b.t0 + 0.05, 'boom', 0.5, p, { size: 5, dx: q.x - p.x, dy: q.y - p.y, dz: q.z - p.z });
    }
    if (b.type === 'tele') {
      b.spots.forEach((p, i) => {
        const t = b.t0 + i * b.step;
        fx(t, 'pop', 0.32, chest(p), { size: 3 });
        fx(t, 'word', 0.45, chest(p, 5), { text: '슉!', size: 1.7, tint: 'white' });
        brawlFx(t, t + b.step - 0.2, t);
        if (i > 0) fx(t - 0.9, 'next', 0.9, chest(p), { size: 3.4 });
      });
    }
  }
  const C = at(0, 20.5, 268);
  fx(T.clash - 0.02, 'big', 1.1, C, { size: 8, quake: 0.9, back: -3.5 });
  fx(T.clash, 'word', 1, at(0, 15.2, 268), { text: '콰앙!!', size: 5, tint: 'hero' });
  for (let i = 0; i < 7; i++) fx(T.clash + 0.1 + i * 0.1, 'spark', 0.16, { x: (U.hash(i) - 0.5) * 3, y: 20.5 + (U.hash(i + 9) - 0.5) * 3, z: -268 }, { size: 2, tint: i % 2 ? 'hero' : 'vill' });

  fx(T.kick, 'hit', 0.5, at(0, 27.5, 284), { size: 4, tint: 'hero', quake: 0.4 });
  fx(T.kick, 'word', 0.7, at(0, 32, 282), { text: '뻐엉!', size: 4.5, tint: 'hero' });
  fx(T.kick + 0.07, 'wall', 4, at(0, 26, 290), { w: 10, h: 10, floor: 0, push: -1, count: 46, quake: 0.3 });
  fx(T.exit, 'wall', 6, at(0, 21.7, 330), { w: 10, h: 9.5, floor: City.ROOF, push: 1, count: 84, quake: 0.8 });
  fx(T.exit, 'big', 0.9, at(0, 22, 331), { size: 6.5, back: 0.4 });
  fx(T.exit + 0.03, 'word', 0.9, at(-6.4, 25.6, 332), { text: '콰아앙!!', size: 4.4, tint: 'vill' });
  fx(T.crash, 'crash', 60, at(0, City.ROOF, 398), { size: 5, count: 34, quake: 0.7 });
  fx(T.crash, 'word', 0.8, at(0, 15.5, 398), { text: '쿵!!', size: 5, tint: 'vill' });
  fx(28.3, 'dust', 0.8, at(0, City.ROOF, 386), { size: 2.4, quake: 0.12 });

  fx(45.35, 'crash', 60, at(0, 0.35, 550), { size: 4.4, count: 26, quake: 0.6 });
  fx(45.35, 'word', 0.7, at(0, 6, 550), { text: '쿵!', size: 3.4, tint: 'hero' });
  const RINGS = [49.6, 52, 54.2], RING_SPEED = 21;
  for (const t of RINGS) fx(t, 'quakeRing', 2.2, at(0, 0.1, 550), { speed: RING_SPEED, quake: 0.35 });
  fx(T.fire, 'big', 0.7, chest(HERO_SPOT, 2), { size: 6, quake: 0.5, flat: true });
  fx(T.burst, 'burst', 2, at(0, 25.5, 590), { size: 26, quake: 1 });
  fx(T.burst + 0.05, 'word', 1.3, at(0, 23, 566), { text: '콰아아앙!!!', size: 6.5, tint: 'hero' });
  fx(T.land, 'crash', 60, at(5.5, 0, 557), { size: 2.6, count: 14, quake: 0.3 });
  fx(T.land, 'word', 0.7, at(5.5, 4.4, 557), { text: '털썩', size: 1.8, tint: 'white' });
  events.sort((a, b) => a.t - b.t);

  /** 화면 흔들림 세기 */
  function quake(t) {
    let q = 0;
    for (const e of events) {
      if (e.t > t) break;
      if (e.quake && t - e.t < 0.9) q = Math.max(q, e.quake * Math.pow(1 - (t - e.t) / 0.9, 2));
    }
    if (t > T.charge && t < T.fire) q = Math.max(q, 0.1 * U.smooth(T.charge, 54, t));
    if (t > T.fire && t < T.burst) q = Math.max(q, 0.28);
    return q;
  }
  const dark = (t) => U.smooth(47.3, 52, t) * (1 - U.smooth(T.burst + 0.4, 61, t));

  // ── 대사와 무전 ─────────────────────────────────────────────
  const lines = [
    [0.3, 2.6, '흑막', '크하하! 내 움직임은 아무도 볼 수 없다!'],
    [3.3, 2.2, '주인공', '그래도 나는… 포기하지 않아!'],
    [5.6, 2.4, '감독', '카메라! 옥상으로 올라가!'],
    [8.8, 2.4, '흑막', '이 속도를 따라올 자는 세상에 없다!'],
    [11.4, 2.4, '감독', '벽 타! 광판 보이지? 벽 타라고!'],
    [15, 2.8, '주인공', '이 한 방에… 전부를 건다!'],
    [19.6, 3, '감독', '다음 컷 건물 관통! 반대편에 먼저 가 있어!'],
    [23.2, 2, '감독', '안 찍어도 되니까 일단 뛰어!!'],
    [26.1, 1, '주인공', '날아가라앗!!'],
    [29.4, 2, '주인공', '그날… 스승님은 말씀하셨지…'],
    [31.6, 1.9, '스승님', '제자야. 싸울 때는 말이다…'],
    [33.7, 2, '스승님', '절대… 카메라를 보면 안 된다.'],
    [35.8, 1.4, '감독', '회상 끝난다! 일어나!'],
    [38, 2, '흑막', '순간이동이다! 이건 절대 못 따라온다!'],
    [40.4, 2.2, '감독', '파란 원 보이지? 거기로 나온다!'],
    [45.7, 1.6, '주인공', '내 모든 힘을… 이 한 방에…!'],
    [47.6, 2.6, '감독', '기 모은다! 한 바퀴 돌아! 회전샷!'],
    [50.4, 1.8, '감독', '충격파는 점프로 넘어!'],
    [55, 1.7, '감독', '둘 다 한 화면에 넣어! 지금!!'],
    [56.7, 2, '주인공', '받아라아아아아!!!'],
    [62.1, 1.8, '흑막', '크윽… 내가… 졌다…'],
    [64.3, 2.4, '흑막', '…그런데 아까부터 따라오는 넌 누구냐?'],
    [66.8, 1.8, '주인공', '…스승님이 카메라 보지 말랬는데.'],
  ].map(([t, dur, who, text]) => ({ t, dur, who, text }));

  // ── 콘티: 꼭 찍어야 하는 명장면 ───────────────────────────────
  // spot은 반드시 서 있어야 하는 자리, guide는 찍기 좋은 자리, soon은 앞 컷을 일찍 끝냈을 때 미리 알려 줄 수 있는 시간
  const shots = [
    { id: 'clash', cut: '012', title: '정면 충돌', todo: '두 사람이 부딪히는 순간을 한 화면에', show: 14.4, hit: T.clash, from: T.clash - 0.1, to: T.clash + 0.75, need: 'both', spot: { x: 0, y: City.ROOF, z: -238, r: 7 } },
    { id: 'pierce', cut: '027', title: '건물 관통', todo: '반대편에 먼저 도착해서, 뚫고 나오는 순간을 정면으로', show: T.move, hit: T.exit, from: T.exit - 0.05, to: T.exit + 0.6, need: 'vill', spot: { x: 0, y: City.ROOF, z: -352, r: 7 } },
    { id: 'orbit', cut: '051', title: '회전샷', todo: '기를 모으는 주인공 둘레를 한 방향으로 한 바퀴', show: T.charge, hit: 55.8, from: T.charge + 0.3, to: 55.8, need: 'hero', turn: Math.PI * 1.6 },
    { id: 'beam', cut: '058', title: '필살기', todo: '주인공과 흑막을 한 화면에', show: 55.9, soon: T.charge + 1, hit: T.fire, from: T.fire, to: T.burst + 0.3, need: 'both', guide: { x: -6, y: 0, z: -529, r: 7 } },
  ];

  // 결정적인 순간의 느린 화면: [명장면, 시작, 끝, 속도]
  const slows = [['clash', T.clash, 18.95, 0.3], ['pierce', T.exit - 0.02, 27.3, 0.28], ['beam', T.fire, 56.85, 0.35], ['beam', T.burst, 59.1, 0.4]];

  /** 지금이 어떤 구간인지. 촬영 판정과 무전이 이걸 따른다. */
  function mode(t) {
    if (t < 0) return 'ready';
    if (t >= T.move && t < T.exit) return 'move';
    if (t >= T.flash0 && t < T.flash1) return 'flash';
    if (t >= T.tele && t < 44.6) return 'tele';
    if (t >= 45.4 && t < T.windup) return 'orbit';
    if (t >= T.fall) return 'end';
    return 'live';
  }

  /** 카메라가 봐야 할 곳 */
  function focus(t, H, V, out) {
    if (mode(t) === 'orbit' && t >= T.charge) { out.x = H.x; out.y = H.y + 1.7; out.z = H.z; }
    else if (t >= 25.9 && t < T.exit) { out.x = 0; out.y = 21.5; out.z = -330; }
    else if (t >= T.exit && t < 27.9) { out.x = V.x; out.y = V.y + 1.2; out.z = V.z; }
    else if (t >= T.fall) { out.x = U.lerp(H.x, V.x, 0.6); out.y = Math.max(1.5, V.y * 0.7 + 1.1); out.z = U.lerp(H.z, V.z, 0.6); }
    else { out.x = (H.x + V.x) / 2; out.y = (H.y + V.y) / 2 + 1.4; out.z = (H.z + V.z) / 2; }
    return out;
  }

  const strays = [6.3, 9.6, 12.2, 21.4, 23.6, 38.4, 41.6, 43.2];   // 흑막의 유탄이 카메라맨에게 날아오는 시간

  return { SIZE, T, beats, events, lines, shots, slows, strays, RINGS, RING_SPEED, actor, evaluate, places, mode, focus, quake, dark, HERO_SPOT, VILL_SPOT };
})();
