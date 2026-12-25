'use strict';
/* 게임 진행: 입력, 시점, 장면 전환, 메이킹 영상, 결과 */
const Game = (() => {
  const STEP = 1 / 120, RAD = Math.PI / 180, $ = Hud.$;
  const canvas = $('view');
  const R = new Runner(), D = new Director(), H = Fight.actor(), V = Fight.actor();
  const cam = new THREE.PerspectiveCamera(TUNE.view.fov, 1, 0.08, 2200), lens = new THREE.PerspectiveCamera(45, 16 / 9, 0.08, 2200);
  const look = { yaw: 0, pitch: 0.12, fov: 42 }, last = { x: 0, y: 0, z: 0 };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, watch = matchMedia('(hover: none) and (pointer: coarse)').matches;   // watch: 키보드가 없으면 자동 촬영을 구경한다

  // 실패했을 때 다시 시작하는 지점
  const CHECKS = [{ t: -3, x: 0, y: 0, d: 0 }, { t: 8.2, x: 0, y: 8, d: 118 }, { t: 19.5, x: 0, y: City.ROOF, d: 240 }, { t: 28.9, x: 0, y: City.ROOF, d: 356 }, { t: 45.4, x: 0, y: 0, d: 512 }];

  let hold = false, gag = false, scene = 'title', t = -3, real = 0, acc = 0, ticks = 0, frames = 0, bot = true, scale = 1, fin = 0, idle = 9, jolt = 0, back = 5, roll = 0, invert = 0, check = 0;
  let tape = [], ghost = false, take = null, carry = { dist: 0, wall: 0, vaults: 0 }, monRect = null, ratio = 1, slowSum = 0, slowN = 0;
  const save = { sens: 1, mute: false, best: 0, quality: '' };      // quality가 비어 있으면 그래픽 장치를 보고 고른다
  try { Object.assign(save, JSON.parse(localStorage.getItem('cameraman') || '{}')); } catch (e) { /* 저장소를 못 쓰면 기본값으로 */ }
  const keep = () => { try { localStorage.setItem('cameraman', JSON.stringify(save)); } catch (e) { /* 무시 */ } };

  // ── 입력 ───────────────────────────────────────────────────
  const keys = new Set(), tap = { jump: false, dash: false }, mouse = { finder: false, x: 0.5, y: 0.5 };
  let locked = false, loose = false;            // loose: 마우스를 가둘 수 없는 환경
  function lock() {
    loose = true;
    try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* loose로 진행 */ }
  }
  document.addEventListener('pointerlockchange', () => {
    const was = locked; locked = document.pointerLockElement === canvas;
    if (locked) loose = false; else if (was && scene === 'play') pause();
  });
  addEventListener('mousemove', (e) => {
    mouse.x = e.clientX / innerWidth; mouse.y = e.clientY / innerHeight;
    if (scene !== 'play' || bot || gag || !(locked || loose)) return;
    const k = 0.0022 * save.sens * TUNE.view.sensitivity * (R.finder ? look.fov / 62 : 1);
    look.yaw -= U.clamp(e.movementX, -220, 220) * k; look.pitch = U.clamp(look.pitch - U.clamp(e.movementY, -220, 220) * k, -1.25, 1.35);
    if (e.movementX || e.movementY) idle = 0;
  });
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && scene === 'play' && !locked) return pause();
    if (e.code === 'KeyM') return setMute(!save.mute);
    if (scene === 'reel' && (e.code === 'Space' || e.code === 'Enter') && e.target.tagName !== 'BUTTON') { e.preventDefault(); return finishReel(); }
    if (scene !== 'play') return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'AltLeft'].includes(e.code)) e.preventDefault();
    if (!e.repeat) { if (e.code === 'Space') tap.jump = true; if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') tap.dash = true; }
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); mouse.finder = false; if (scene === 'play' && !bot) pause(); });
  canvas.addEventListener('mousedown', (e) => { if (scene !== 'play' || bot) return; if (!locked) lock(); if (e.button === 0) tap.dash = true; if (e.button === 2) mouse.finder = true; });
  addEventListener('mouseup', (e) => { if (e.button === 2) mouse.finder = false; });
  addEventListener('contextmenu', (e) => { if (scene === 'play') e.preventDefault(); });
  addEventListener('wheel', (e) => { if (scene === 'play') look.fov = U.clamp(look.fov * Math.exp(Math.sign(e.deltaY) * 0.11), TUNE.film.fovMin, TUNE.film.fovMax); }, { passive: true });

  const inp = { f: 0, r: 0, yaw: 0, jump: false, jumpHeld: false, dash: false, slide: false, finder: false };
  function read() {
    const on = (...c) => c.some((k) => keys.has(k)), go = t >= 0;
    inp.f = go ? on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') : 0; inp.r = go ? on('KeyD') - on('KeyA') : 0;
    inp.yaw = look.yaw; inp.jump = go && tap.jump; inp.jumpHeld = keys.has('Space'); inp.dash = go && tap.dash; inp.slide = on('KeyC'); inp.finder = mouse.finder || on('KeyF');
    tap.jump = tap.dash = false;
    return inp;
  }

  // ── 시간 한 칸 ──────────────────────────────────────────────
  const NOISE = { spark: 'spark', hit: 'hit', big: 'big', boom: 'whoosh', wall: 'glass', crash: 'boom', pop: 'pop', next: 'next', quakeRing: 'boom', burst: 'burst' };
  /** a초와 b초 사이에 나는 소리. to: 소리를 낼 곳(스피커, 또는 영상에 넣을 악보) */
  function sounds(a, b, to = Sound) {
    for (const e of Fight.events) {
      if (e.t > b) break;
      if (e.t <= a) continue;
      if (NOISE[e.type]) to.play(NOISE[e.type]);
      if (e.quake >= 0.75 && !calm) { invert = 0.092; Post.grade.at = e; }
    }
    to.beam(b > Fight.T.fire && b < Fight.T.burst);
    if (a < Fight.T.notice - 0.55 && b >= Fight.T.notice - 0.55) to.play('breeze');
    if (a < Fight.T.notice + 0.9 && b >= Fight.T.notice + 0.9) to.play('crow');
    if (a < 0 && b >= 0) to.play('clap');
  }
  function snapshot() {
    const c = D.cam;
    return { t, x: R.x, y: R.y, z: R.z, yaw: R.yaw, phase: R.phase, speed: R.speed, vx: R.vx, vy: R.vy, vz: R.vz, state: R.state, side: R.wallSide, filmYaw: c.yaw, filmPitch: c.pitch, fov: c.fov, cx: c.x, cy: c.y, cz: c.z, roll: c.roll, finder: R.finder, hp: R.hp, tired: R.tired > 0, sitting: R.sitting, land: R.landT, ev: R.ev.length ? R.ev.slice() : null };
  }
  let now = null;
  const STILL = { f: 0, r: 0, yaw: 0, jump: false, jumpHeld: false, dash: false, slide: false, finder: true };
  /** 마지막 장면: 자리를 옮겨 흑막의 얼굴을 잡고, 주인공까지 카메라를 쳐다보게 한다 */
  function stare(dt) {
    if (!gag) {
      gag = true; carry = { dist: carry.dist + R.dist, wall: carry.wall + R.wallDist, vaults: carry.vaults + R.vaults };
      const hp = R.hp; R.reset(13.6, City.groundAt(13.6, -545, 2), 545); R.hp = hp; fin = 1; Stage.clearDust();
      Object.assign(look, { yaw: U.yawTo(V.x - R.x, V.z - R.z), pitch: 0, fov: 26 });
    }
    const wide = t > 66.1, x = wide ? (V.x + H.x) / 2 : V.x, y = wide ? 1.5 : V.y + 1.2, z = wide ? (V.z + H.z) / 2 : V.z;
    look.yaw = U.dampAngle(look.yaw, U.yawTo(x - R.x, z - R.z), 7, dt); look.pitch = U.damp(look.pitch, U.pitchTo(x - R.x, y - R.y - 1.66, z - R.z), 7, dt);
    look.fov = U.damp(look.fov, wide ? 27 : t > Fight.T.notice ? 11 : 22, wide ? 8 : 5, dt); STILL.yaw = look.yaw;
    return STILL;
  }
  function tick() {
    const i = t > Fight.T.notice - 0.7 ? stare(STEP) : bot ? Bot.drive(STEP, t, R, D, look) : read();
    last.x = R.x; last.y = R.y; last.z = R.z;
    R.tick(STEP, i, Fight.mode(t));
    const old = t; t += STEP * D.pace(t, R); real += STEP;
    Fight.evaluate(t, H, V); D.aim(STEP, t, R, look, H, V); D.tick(STEP, t - old, t, R, H, V);
    if (scene === 'play') sounds(old, t);
    now = snapshot();
    for (const e of R.ev) {
      if (scene === 'play') Sound.play(e.type, e.power);
      Stage.react(e, now);
      if (e.type === 'land') jolt = Math.max(jolt, e.power * 0.5); if (e.type === 'hurt') jolt = 1;
    }
    if (scene === 'play') for (const e of D.ev) direct(e);
    if ((scene === 'play' || ghost) && ++ticks % 2 === 0) tape.push(now);
  }
  function direct(e) {
    if (e.type === 'shot') Sound.play('cut');
    if (e.type === 'arrive') Sound.play('rec');
    if (e.type === 'ok') { Hud.stamp(true, e.q.s.id === 'pierce' && D.lead > 0 ? `${D.lead.toFixed(1)}초 먼저 도착` : e.q.s.title); Sound.play('stamp'); }
    if (e.type === 'ng') { Hud.stamp(false, e.q.s.spot && e.q.arrive === null ? '늦었어요' : '화면에 안 잡혔어요'); Sound.play('ng'); }
    if (e.type === 'stray') Sound.play('stray');
    if (e.type === 'boom') { Sound.play('boom'); jolt = Math.max(jolt, 0.4); }
    if (e.type === 'warn') Sound.play('warn');
    if (e.type === 'over') over();
  }

  // ── 시점 ───────────────────────────────────────────────────
  const eye = new THREE.Vector3(), third = new THREE.Vector3(), p1 = new THREE.Vector3();
  const mix = { x: 0, y: 0, z: 0 };
  let raised = false, raiseT = 0, dropT = 0;
  const FRAME = 16 / 9;                         // 촬영 영역의 비율. 창 모양이 달라도 판정은 늘 같다
  const fit = (fov, asp) => (asp >= FRAME ? fov : (2 * Math.atan((Math.tan((fov * RAD) / 2) * FRAME) / asp)) / RAD);
  function steer(dt) {
    idle += dt;
    if (bot || gag) return;
    const up0 = mouse.finder || keys.has('KeyF');
    if (up0 && !raised) { look.fov = U.clamp(D.cam.fov, TUNE.film.fovMin, TUNE.film.fovMax); raiseT = 0.25; }   // 작은 모니터에 보이던 구도에서 시작한다
    if (!up0 && raised) dropT = 0.4;
    raised = up0; raiseT = Math.max(0, raiseT - dt); dropT = Math.max(0, dropT - dt);
    const turn = keys.has('ArrowRight') - keys.has('ArrowLeft');
    if (turn) { look.yaw -= turn * 2.2 * dt; idle = 0; }
    if (loose && !locked) {                      // 마우스가 화면 끝에 닿으면 계속 돌려 준다
      const e = mouse.x < 0.07 ? 1 : mouse.x > 0.93 ? -1 : 0; if (e) { look.yaw += e * 2.4 * dt; idle = 0; }
    }
    const F = D.look, y = R.y + 1.66, dy = U.wrap(U.yawTo(F.x - R.x, F.z - R.z) - look.yaw), up = U.pitchTo(F.x - R.x, F.y - y, F.z - R.z), dp = (R.finder ? up : U.clamp(up - TUNE.film.roadView, -0.35, 0.5)) - look.pitch, m = Fight.mode(t);
    const job = D.shots.find((q) => q.state === 'show' && (q.s.spot || q.s.guide)), solo = m === 'orbit' && t > Fight.T.charge;
    let k = 0;
    if (R.finder) { if (raiseT > 0 && Math.abs(dy) < 0.9 && Math.abs(dp) < 1) k = 16; else if (Math.abs(dy) < 0.5 && Math.abs(dp) < 0.5) k = TUNE.film.magnet * (idle > 0.1 ? 1.8 : 0.5); }
    else if (idle > 0.35 && !(m === 'move' && !(job && job.here))) k = solo || (job && job.here) ? 3.6 : TUNE.film.assist;
    const u = 1 - Math.exp(-k * dt);
    if (dropT > 0 && !R.finder) look.pitch += dp * (1 - Math.exp(-9 * dt));       // 카메라를 내리면 다시 앞길이 보이게
    look.yaw += dy * u; look.pitch = U.clamp(look.pitch + dp * u * (R.finder ? 1 : 0.8), -1.25, 1.35);
  }
  function viewFrom(dt, s) {
    const T = TUNE.view, sy = Math.sin(look.yaw), cy = Math.cos(look.yaw), sp = Math.sin(look.pitch), cp = Math.cos(look.pitch);
    fin = U.damp(fin, R.finder ? 1 : 0, 17, dt); if (fin < 0.002) fin = 0; if (fin > 0.998) fin = 1;
    const low = s.state === 'slide' ? 0.7 : 0;
    p1.set(s.x, s.y + T.height - low, s.z);
    const sd = City.ray(p1.x, p1.y, p1.z, cy, 0, -sy, T.side + 0.3, false) - 0.3; p1.x += cy * Math.max(0, sd); p1.z -= sy * Math.max(0, sd);
    const bx = sy * cp, by = -sp, bz = cy * cp, free = City.ray(p1.x, p1.y, p1.z, bx, by, bz, T.distance + 0.35, false) - 0.35;
    back = Math.min(U.damp(back, Math.max(0.5, free), free < back ? 40 : 5, dt), Math.max(0.5, free));
    third.set(p1.x + bx * back, Math.max(0.35, p1.y + by * back), p1.z + bz * back);
    eye.set(s.cx, s.cy, s.cz);
    const u = fin * fin * (3 - 2 * fin);
    cam.position.lerpVectors(third, eye, u);

    jolt = U.damp(jolt, 0, 6, dt);
    const far = 1 - 0.65 * U.smooth(35, 130, Math.hypot(D.look.x - s.x, D.look.z - s.z)), q = (Fight.quake(t) * far + jolt * 0.35) * (calm ? 0.15 : 1), n = real * 31;
    cam.position.x += U.noise(n) * q * 0.4; cam.position.y += U.noise(n + 90) * q * 0.4;
    const sway = R.finder ? 0.0022 + 0.011 * U.sat(s.speed / 12) + (R.hp < 28 ? 0.006 : 0) : 0;
    roll = U.damp(roll, s.state === 'wallrun' ? s.side * 0.13 : 0, 9, dt);
    cam.rotation.set(look.pitch + U.noise(real * 2.3 + 7) * sway + U.noise(n + 40) * q * 0.035, look.yaw + U.noise(real * 2 + 60) * sway + U.noise(n + 70) * q * 0.035, U.lerp(roll, D.cam.roll, u), 'YXZ');
    cam.fov = U.lerp(T.fov + U.smooth(13, 34, s.speed) * 15, fit(look.fov, cam.aspect), u); cam.clearViewOffset();
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }

  /** 카메라맨을 찍는 카메라 (타이틀과 메이킹 영상) */
  const ANGLES = [[-3, 0.75, -4.6], [3, 0.75, -4.6], [-5, 1.2, -0.6], [5, 1.2, -0.6], [-2.2, 0.5, 4.2], [2.2, 0.5, 4.2], [0.8, 2.4, 5.6]];
  const place = (s, k, yaw, out) => { const [r, up, f] = ANGLES[k], sy = Math.sin(yaw), cy = Math.cos(yaw); return out.set(s.x + cy * r + sy * f, s.y + up, s.z - sy * r + cy * f); };
  function follow(c, s, k, yaw, dt, shift = 0, fov = 52, lift = 0, w = innerWidth, h = innerHeight) {
    place(s, k, yaw, p1);
    const ox = s.x, oy = s.y + 1.2, oz = s.z, dx = p1.x - ox, dy = p1.y - oy, dz = p1.z - oz, l = Math.hypot(dx, dy, dz), d = Math.max(1.2, City.ray(ox, oy, oz, dx / l, dy / l, dz / l, l + 0.3, false) - 0.3) / l;
    p1.set(ox + dx * d, Math.max(0.3, oy + dy * d), oz + dz * d);
    if (dt === 0 || c.position.distanceTo(p1) > 14) c.position.copy(p1); else { const u = 1 - Math.exp(-13 * dt); c.position.lerp(p1, u); }
    c.lookAt(s.x, s.y + 1.12, s.z); c.fov = fov;
    if (shift || lift) c.setViewOffset(w, h, -shift * w, lift * h, w, h); else c.clearViewOffset();
    c.updateProjectionMatrix(); c.updateMatrixWorld();
  }

  // ── 플레이 화면 ─────────────────────────────────────────────
  const TIPS = [[0, 14, '<b>W A S D</b> 달리기'], [14, 30, '장애물은 그대로 달리면 타넘어요'], [36, 60, '<b>왼쪽 클릭</b> 순간 가속'], [66, 80, '<b>C</b> 슬라이딩'], [88, 112, '비탈길로 옥상까지'], [138, 158, '<b>Space</b> 점프, 공중에서 한 번 더'], [178, 200, '광고판에 붙듯이 점프하면 벽을 타요'], [226, 246, '<b>오른쪽 클릭</b>을 누르고 있으면 뷰파인더'], [414, 446, '벽을 타거나 뛰면서 <b>오른쪽 클릭</b>, 곡예 촬영은 시청률이 더 올라요']];
  function tipFor() {
    if (watch) return '';
    if (t < 0) return '두 사람을 화면에서 놓치지 마세요';
    const m = Fight.mode(t), d = -R.z;
    if (m === 'flash') return R.sitting ? '' : '회상 중에는 가만히 서면 체력이 빨리 차요';
    if (R.tired > 0) return '탈진! 잠깐 숨을 고르세요';
    const job = D.shots.find((q) => q.state === 'show');
    if (job && job.s.turn && job.got < 0.25) return '주인공을 보면서 <b>A</b>나 <b>D</b>를 계속 누르면 둘레를 돌아요';
    if (job && job.s.guide && !job.here) return '촬영 위치에 서면 두 사람이 한 화면에 들어와요';
    const s = TIPS.find(([a, b]) => d >= a && d < b);
    return s && real < 60 && check === 0 ? s[2] : '';
  }
  function project(x, y, z) {
    p1.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); const behind = p1.z > -0.1; p1.applyMatrix4(cam.projectionMatrix);
    return { x: behind ? -p1.x * 9 : p1.x, y: behind ? -Math.abs(p1.y) : p1.y, behind };
  }
  function drawHud() {
    const w = innerWidth, h = innerHeight, m = Fight.mode(t), finder = fin > 0.6;
    document.body.classList.toggle('finder', finder); document.body.classList.toggle('memory', m === 'flash'); document.body.classList.toggle('gag', gag);
    Hud.gauges(D, R); Hud.clock(real); Hud.tip(tipFor());
    const line = Fight.lines.find((l) => t >= l.t && t < l.t + l.dur);
    if (Hud.say(line || null) && line.who === '감독') Sound.play('radio');
    const job = D.shots.find((q) => q.state === 'show'); Hud.cut(job, t);
    Hud.text('call', t < -1.4 ? '레디' : t < 0 ? '레디…' : '액션!'); Hud.flag('call', 'on', t < 0.7); Hud.flag('call', 'go', t >= 0);

    const spot = job && !job.here ? job.s.spot || job.s.guide || null : null, F = spot ? { x: spot.x, y: spot.y + 2, z: spot.z } : D.look;
    const a = project(F.x, F.y, F.z), off = Math.abs(a.x) > 0.93 || Math.abs(a.y) > 0.9 || a.behind;
    Hud.arrow(off && m !== 'flash' && m !== 'end' && t > -2, a.x * w, -a.y * h, w, h, spot ? '촬영 위치' : t > 25.8 && t < Fight.T.exit ? '여기로 나온다' : '주인공들');
    if (spot) { const q = project(spot.x, spot.y + 5.5, spot.z), far = Math.hypot(R.x - spot.x, R.z - spot.z); Hud.mark(!q.behind && !off, ((q.x + 1) / 2) * w, U.clamp(((1 - q.y) / 2) * h, 120, h - 160), `촬영 위치 ${Math.round(far)}m`); } else Hud.mark(false);
    const tall = w / h >= FRAME ? h : w / FRAME; if (finder) { Hud.style('finder', '--fw', `${Math.round(tall * FRAME)}px`); Hud.style('finder', '--fh', `${Math.round(tall)}px`); }
    Hud.target('tgA', D.see.hero, finder && H.on, project(H.x, H.y + 1.5, H.z), tall); Hud.target('tgB', D.see.vill, finder && V.on, project(V.x, V.y + 1.5, V.z), tall);
    Hud.flag('stunt', 'on', finder && D.see.stunt);
    if (finder) Hud.style('zoom', '--z', U.inv(TUNE.film.fovMax, TUNE.film.fovMin, look.fov).toFixed(3));
  }
  /** 초점 거리, 초점 밖 흐림, 가장자리 밀림, 잔상. 큰 타격에는 몇 프레임만 흑백으로 뒤집는다 */
  /** 두 사람이 모두 또렷하게 나오는 거리 [앞, 뒤] */
  function both(c, spare) { let a = 1e9, b = 0; c.updateMatrixWorld(); for (const q of [H, V]) { const z = q.on ? -p1.set(q.x, q.y + 1, q.z).applyMatrix4(c.matrixWorldInverse).z : 0; if (z > 2) { a = Math.min(a, z); b = Math.max(b, z); } } return b ? [Math.max(2, a - 0.9), b + 0.9] : [spare, spare]; }
  function optics(dt, focus, blur, rush = 0, motion = 0.55) { const [near, deep] = Array.isArray(focus) ? focus : [focus, focus]; invert = Math.max(0, invert - dt); Post.grade.invert = invert > 0.045 ? 1 : invert > 0 ? 2 : 0; Object.assign(Stage.view, { focus: near, deep, blur: blur * (1 - 0.7 * Stage.big), rush: rush * 0.018, motion }); }
  const song = (t) => (t < 0 || (t > Fight.T.burst && t < 90) ? null : Fight.mode(t) === 'flash' ? 'flash' : t >= Fight.T.charge && t < Fight.T.fire + 9 ? 'charge' : 'fight');

  function playFrame(dt) {
    steer(dt);
    const want = D.slow(t); scale = U.damp(scale, want, want < scale ? 40 : 7, dt); Sound.muffle(want < 1);
    acc = Math.min(acc + dt * scale, STEP * 10);
    while (acc >= STEP && scene === 'play') { acc -= STEP; tick(); }
    if (scene !== 'play') return;
    const a = acc / STEP, s = now || snapshot();
    const sx = s.x, sy = s.y, sz = s.z; s.x = U.lerp(last.x, R.x, a); s.y = U.lerp(last.y, R.y, a); s.z = U.lerp(last.z, R.z, a);
    Sound.tune(song(t)); viewFrom(dt, s);
    Stage.draw(dt * scale, t, s, H, V, D.cam, D, fin < 0.55, cam.position);
    s.x = sx; s.y = sy; s.z = sz;
    if (filmDue(dt) && (fin < 0.9 || t > 44)) { aimLens(D.cam.x, D.cam.y, D.cam.z, D.cam.yaw, D.cam.pitch, D.cam.fov, 16 / 9, D.cam.roll); Stage.shoot(lens); }
    const lines = Fight.mode(t) === 'flash' ? 0 : Math.max(U.smooth(17, 32, R.speed), R.state === 'wallrun' ? 0.45 : 0, scale < 0.6 ? 0.8 : 0), F = D.look;
    optics(dt, both(cam, Math.max(3, cam.position.distanceTo(p1.set(F.x, F.y, F.z)))), fin * U.lerp(5, 13, U.inv(TUNE.film.fovMax, TUNE.film.fovMin, look.fov)), lines * (1 - fin * 0.6)); Stage.render(cam);
    Stage.overlay(fin < 0.5 ? monRect : null, calm ? 0 : lines * (1 - fin * 0.6)); drawHud();
    if (t >= Fight.T.end) finish();
  }
  let filmT = 0;
  const filmDue = (dt) => { filmT += dt; if (filmT < 0.048) return false; filmT = 0; return true; };   // 작은 모니터는 1초에 20장이면 충분하다
  function aimLens(x, y, z, yaw, pitch, fov, aspect, tilt = 0) { if (lens.view) lens.view.enabled = false; lens.position.set(x, y, z); lens.rotation.set(pitch, yaw, tilt, 'YXZ'); lens.fov = fov; lens.aspect = aspect; lens.updateProjectionMatrix(); lens.updateMatrixWorld(); }

  // ── 타이틀: 뒤에서 자동 플레이가 돌아간다 ───────────────────────
  let head = 0, angle = 4, angleT = 0;
  function titleFrame(dt) {
    acc = Math.min(acc + dt, STEP * 8);
    while (acc >= STEP) { acc -= STEP; tick(); }
    if (t > 44) begin(0, true);
    const s = now, wide = innerWidth > 820;
    head = U.dampAngle(head, s.speed > 3 ? U.yawTo(s.vx, s.vz) : head, 4, dt);
    angleT += dt; if (angleT > 5.5) { angleT = 0; angle = [4, 2, 5, 0][Math.floor(real / 5.5) % 4]; }
    follow(cam, s, angle, head, angleT === 0 ? 0 : dt, wide ? 0.22 : 0, wide ? 56 : 88, wide ? 0 : 0.33);
    Stage.draw(dt, t, s, H, V, D.cam, D, true, cam.position);
    if (t > 30 && filmDue(dt)) { aimLens(s.cx, s.cy, s.cz, s.filmYaw, s.filmPitch, s.fov, 16 / 9); Stage.shoot(lens); }
    const rush = U.smooth(20, 34, s.speed) * 0.7; optics(dt, cam.position.distanceTo(p1.set(s.x, s.y + 1.2, s.z)), 4, rush); Stage.render(cam); Stage.overlay(null, calm ? 0 : rush);
  }

  // ── 장면 전환 ───────────────────────────────────────────────
  function go(name) { scene = name; Post.still(name === 'title' || name === 'end' || name === 'studio'); Hud.show(name); layout(); if (name !== 'play' && locked) document.exitPointerLock(); }
  function begin(i = 0, demo = false) {
    const c = CHECKS[i];
    if (i === 0) { D.reset(); tape = []; carry = { dist: 0, wall: 0, vaults: 0 }; real = 0; }
    else {
      carry = { dist: carry.dist + R.dist, wall: carry.wall + R.wallDist, vaults: carry.vaults + R.vaults };
      const cut = tape.findIndex((s) => s.t >= c.t); if (cut >= 0) tape.length = cut;
      Object.assign(D, { air: 75, missT: 0, over: false, warned: 0, rating: 8, strays: D.strays.filter((x) => x.hit < c.t), strayNext: Fight.strays.filter((x) => x < c.t).length, rings: Fight.RINGS.map(() => false) });
      for (const q of D.shots) if (q.s.hit > c.t) Object.assign(q, { state: 'wait', got: 0, turn: 0, angle: null, arrive: null, inside: false });
    }
    check = i; R.reset(c.x, c.y, c.d); t = c.t; acc = 0; scale = 1; fin = 0; gag = false; back = 5; jolt = invert = 0; bot = demo; idle = 9; keys.clear(); mouse.finder = tap.jump = tap.dash = false;
    last.x = R.x; last.y = R.y; last.z = R.z; Object.assign(look, { yaw: 0, pitch: 0.12, fov: 42 });
    Fight.evaluate(t, H, V); Fight.focus(t, H, V, D.look); Object.assign(D.cam, { x: R.x, y: R.y + 1.66, z: R.z, yaw: 0, pitch: 0.15 });
    now = snapshot(); Stage.clearDust(); Hud.reset();
  }
  function start(i = 0) { Sound.wake(); if (ratio < sharp()) { ratio = Math.min(sharp(), ratio + 0.15); layout(); } begin(i, watch); go('play'); if (!watch) lock(); }      // 잠깐 느려서 낮췄던 해상도는 새로 찍을 때 조금 되돌린다
  function pause() { if (scene !== 'play') return; go('pause'); Sound.tune(null); Sound.beam(false); keys.clear(); mouse.finder = false; }
  function resume() { Sound.wake(); go('play'); acc = 0; if (!watch) lock(); }
  function home() { Sound.tune(null); begin(0, true); go('title'); }
  function over() {
    Sound.tune(null); Sound.beam(false); Sound.play('over'); go('over');
    let i = 0; CHECKS.forEach((c, k) => { if (c.t <= t - 1.5) i = k; });
    $('retry').onclick = () => start(i); $('retry').textContent = i ? '이 구간부터 다시' : '다시 찍기';
  }

  // ── 찍은 판 다시 틀기: 메이킹 영상과 편집실(studio.js)이 함께 쓴다 ─────────
  const making = new THREE.PerspectiveCamera(52, 1, 0.08, 2200);
  const frameAt = (T, time) => { const i = T.findIndex((s) => s.t >= time); return i < 0 ? T.length - 1 : i; };
  const NUM = ['t', 'x', 'y', 'z', 'cx', 'cy', 'cz', 'filmPitch', 'fov', 'phase', 'roll'];
  function between(T, f) {
    const i = Math.floor(f), a = T[i], b = T[Math.min(i + 1, T.length - 1)], u = f - i, o = { ...a };
    for (const k of NUM) o[k] = U.lerp(a[k], b[k], u);
    o.yaw = a.yaw + U.wrap(b.yaw - a.yaw) * u; o.filmYaw = a.filmYaw + U.wrap(b.filmYaw - a.filmYaw) * u;
    return o;
  }
  function dirTo(s, q) { return [q.x - s.x, q.y - s.y - 1.2, q.z - s.z, 1, false]; }
  /** 카메라맨이 벽에 가리지 않는 촬영 각도를 고른다. first: 먼저 써 볼 각도 */
  function freeAngle(T, from, to, first) {
    let best = -1, angle = first;
    ANGLES.forEach((_, k) => {
      let ok = 0; for (let j = 0; j <= 10; j++) { const s = T[Math.floor(U.lerp(from, to, j / 10))], q = place(s, k, s.yaw, p1); if (City.ray(s.x, s.y + 1.2, s.z, ...dirTo(s, q)) > 0.98) ok++; }
      ok += k === first ? 4 : -k * 0.2; if (ok > best) { best = ok; angle = k; }
    });
    return angle;
  }
  /** k번 각도에서 카메라맨이 훤히 보이는지. 카메라가 차 사이를 비집고 지나가지 않게 둘레의 여유도 본다 */
  function roomy(s, k) {
    place(s, k, s.yaw, p1); const dx = p1.x - s.x, dy = p1.y - s.y - 1.2, dz = p1.z - s.z, l = Math.hypot(dx, dz);
    return [-1, 0, 1].every((w) => City.ray(s.x, s.y + 1.2, s.z, (dx - (dz / l) * w) * 1.15, dy * 1.15, (dz + (dx / l) * w) * 1.15, 1, false) > 0.98);
  }
  /** 방송 화면만 볼 때 장면을 시작할 곳. 자리로 뛰어가느라 화면이 휘둘리는 앞부분은 건너뛴다. key: 놓치면 안 되는 순간 */
  function steady(T, from, key) {
    const swing = (i) => Math.hypot(U.wrap(T[i].filmYaw - T[i - 1].filmYaw) * Math.cos(T[i].filmPitch), T[i].filmPitch - T[i - 1].filmPitch);
    let i = Math.max(from, key - 50); while (i > from && swing(i) < 0.02) i--; return i;
  }
  /** 필름을 to번째 장까지 돌린다. p: { take, angle, at, head, fresh, quiet(카메라맨 소리 빼기) }, dt: 그사이 흐른 시간, sound: 소리를 낼 곳(없으면 조용히) */
  function wind(p, to, dt, sound) {
    const T = p.take.tape, old = p.at; p.at = to;
    for (let i = Math.floor(old) + 1; i <= to; i++) for (const e of T[i].ev || []) { Stage.react(e, T[i]); if (sound && e.type !== 'step' && !p.quiet) sound.play(e.type, e.power); }
    const s = between(T, to); if (sound) sounds(between(T, old).t, s.t, sound); t = s.t; Fight.evaluate(t, H, V);
    if (s.speed > 2) p.head = U.dampAngle(p.head, U.yawTo(s.vx, s.vz), 5, dt); else p.head = U.dampAngle(p.head, s.filmYaw, 1.5, dt);
    return s;
  }
  const HAT = [0, 24.2, -409];                  // 회상에서 하늘에 뜨는 스승님의 모자 끝
  /** 찍힌 화면(16:9)을 자리의 비율에 맞춰 잘라 담는다. 화면에 있던 주인공이 잘려 나가지 않게 자를 곳을 옮기고, 그래도 모자라면 넓게 담는다. 회상에서는 스승님 얼굴까지 담는다 */
  function crop(p, s, asp, dt) {
    aimLens(s.cx, s.cy, s.cz, s.filmYaw, s.filmPitch, s.fov, FRAME, s.roll); lens.matrixWorldInverse.copy(lens.matrixWorld).invert();
    const half = Math.tan((s.fov * RAD) / 2), full = half * FRAME, first = p.fresh || p.part === undefined; let tall = half, side = 0, up = 0;      // tall: 위아래로 담는 절반, side, up: 비켜 담는 정도
    let lo = 0, hi = 0, any = false; if (asp < FRAME) for (const q of Fight.mode(t) === 'orbit' && t >= Fight.T.charge ? [H] : [H, V]) {
      p1.set(q.x, q.y + 1.4, q.z).applyMatrix4(lens.matrixWorldInverse); const d = -p1.z, x = p1.x / d / full, m = Math.min(0.2, 1.7 / d / full);      // x: 화면 왼쪽 끝이 -1, 오른쪽 끝이 1
      if (q.on && d > 0.5 && Math.abs(x) < 1 && Math.abs(p1.y / d) < half * 1.1) { lo = any ? Math.min(lo, x - m) : x - m; hi = any ? Math.max(hi, x + m) : x + m; any = true; }
    }
    lo = Math.max(-1.1, lo); hi = Math.min(1.1, hi); const least = Math.max(asp / FRAME, asp < 0.7 ? 0.5 : 0.72), w = U.clamp((hi - lo) / 2, least, 1.1), c = U.clamp(0, hi - w, lo + w);
    if (first) { p.part = w; p.mid = c; } else { p.part = U.damp(p.part, w, 5, dt); p.mid = U.damp(p.mid, c, 7, dt); }
    if (asp < FRAME) { tall = Math.min(1.43, (full * p.part) / asp); side = p.mid * full; }
    p1.set(...HAT).applyMatrix4(lens.matrixWorldInverse); const d = -p1.z, low = tall * 0.9, top = U.clamp(p1.y / Math.max(1, d) + tall * 0.05, tall, half * 2.4), sage = U.smooth(30.6, 32.4, t) * (1 - U.smooth(35.8, 36.8, t));
    const seen = d > 1 && Math.abs(p1.x / d) < full && top > tall ? 1 : 0; p.rise = first ? seen : U.damp(p.rise, seen, 4, dt); if (sage > 0) { const k = sage * p.rise; up = ((top - low) / 2) * k; tall = U.lerp(tall, (top + low) / 2, k); }
    lens.aspect = asp; lens.fov = (2 * Math.atan(tall)) / RAD; lens.setViewOffset(asp, 1, side / (2 * tall), -up / (2 * tall), asp, 1); lens.updateMatrixWorld();
  }
  /**
   * 돌려 둔 장면을 그린다. seats: 방송 화면(air)과 카메라맨(crew)이 앉을 자리, asp: 자리의 비율, put(카메라, 자리): 그리는 방법
   * real: 느린 화면이어도 그대로 흐르는 시간, fine: 연기와 파편을 두 카메라에 따로 맞춘다. 두 번 그려서 느리지만 곱다
   */
  function playback(p, s, dt, real, seats, asp, put, fine) {
    const eye = { x: s.cx, y: s.cy, z: s.cz }, props = { shots: [], strays: p.take.strays }, { air, crew } = seats;
    if (t > 40 && filmDue(dt)) { aimLens(s.cx, s.cy, s.cz, s.filmYaw, s.filmPitch, s.fov, 16 / 9); Stage.shoot(lens); }
    crop(p, s, asp, dt);
    if (crew) {
      making.aspect = asp; follow(making, s, p.angle, p.head, p.fresh ? 0 : dt, 0, asp < 1 ? 60 : 48);
      Stage.draw(dt, t, s, H, V, eye, props, true, making.position); optics(real, making.position.distanceTo(p1.set(s.x, s.y + 1.2, s.z)), 3.5); put(making, crew);
    }
    if (air) {
      if (!crew || fine) Stage.draw(crew ? 0 : dt, t, s, H, V, eye, props, false, lens.position, !!crew);
      const F = Fight.focus(t, H, V, D.look) || D.look; optics(crew ? 0 : real, both(lens, Math.max(3, lens.position.distanceTo(p1.set(F.x, F.y, F.z)))), 6); Stage.hide(true); put(lens, air); Stage.hide(false);
    }
    p.fresh = false;
  }

  /** 카메라맨 하나만 크게 그린다. 영상 앞뒤의 노란 카드 옆에 선다. shift, lift: 가운데에서 옆과 위로 비켜 세우는 정도, w, h: 영상의 크기 */
  function solo(p, s, dt, put, shift, lift, fov, w, h) {
    if (!p.fresh) { making.position.x += (s.x - p.x) * 0.8; making.position.z += (s.z - p.z) * 0.8; } p.x = s.x; p.z = s.z;      // 같이 달려서 거리를 지킨다
    making.aspect = w / h; follow(making, s, p.angle, p.head, p.fresh ? 0 : dt, shift, fov, lift, w, h); p.fresh = false;
    Stage.draw(dt, t, s, H, V, { x: s.cx, y: s.cy, z: s.cz }, { shots: [], strays: p.take.strays }, true, making.position); optics(dt, making.position.distanceTo(p1.set(s.x, s.y + 1.2, s.z)), 5); put(making, [0, 0, 1, 1]);
  }

  // ── 편집실: 찍은 판을 영상 파일로 뽑는 곳 (studio.js) ──────────────
  /** 아직 찍은 판이 없으면 자동 촬영으로 한 판을 빨리 찍어 온다. say(0~1)로 얼마나 왔는지 알린다 */
  async function fetchTake(say) {
    if (take) return take;
    begin(0, true); ghost = true;
    try { for (let n = 1; t < Fight.T.end; n++) { tick(); if (n % 500 === 0) await say(U.sat((t + 3) / (Fight.T.end + 3))); } } finally { ghost = false; }
    Stage.clearDust(); return wrapUp(true);
  }
  const desk = { fetchTake, frameAt, freeAngle, roomy, steady, wind, playback, solo, song, race };
  function edit(from) {
    Sound.tune('rest'); go('studio');
    Studio.open(desk, () => { Stage.free(); Stage.clearDust(); if (from === 'end') { t = Fight.T.end; layout(); go('end'); } else home(); });
  }

  // ── 메이킹 영상: 왼쪽은 방송 화면, 오른쪽은 그걸 찍던 카메라맨. alone이면 방송 화면만 크게 튼다 ─────────
  let clips = [], clip = 0, alone = false, graded = false;
  const wrapUp = (auto) => (take = { tape, strays: D.strays, shots: D.shots, lead: D.lead, auto });
  function finish() { wrapUp(watch); graded = false; reel(false); }
  function onlyAir(v) { alone = v; Hud.flag('reel', 'alone', v); Hud.text('only', v ? '나란히 보기' : '방송 화면만 보기'); Hud.sub(null); if (!v) Sound.tune('rest'); }
  function reel(only) {
    go('reel'); Sound.muffle(false); onlyAir(only);
    const T = Fight.T, busy = D.shots[2].state === 'ok' ? 49.5 : 51;
    // [이름, 순간, 앞 프레임, 뒤 프레임, 먼저 써 볼 각도, 도착 장면부터 보여 줄 명장면 번호]
    clips = [['정면 충돌', T.clash, 95, 100, 0, 0], ['건물 관통', T.exit, 110, 110, 2, 1], ...(only ? [['회상', 32.5, 70, 195, 1]] : []), ['회전샷', busy, 70, 130, 1], ['필살기', T.burst, 70, 120, 5], ['그런데 넌 누구냐', T.notice + 0.8, 20, 150, 4]]
      .map(([name, time, a, b, first, n]) => {
        const i = frameAt(tape, time), here = n === undefined || D.shots[n].arrive === null ? -1 : frameAt(tape, D.shots[n].arrive), come = here > i - 170 ? Math.min(here - 75, i - a) : i - 70;   // 막 도착했으면 달려오는 것부터
        return { name, first, take, from: Math.max(0, come), to: Math.min(tape.length - 1, i + b) };
      }).filter((c) => c.to - c.from > 40);
    for (const c of clips) { c.angle = freeAngle(tape, c.from, c.to, c.first); c.air = c.name === '건물 관통' ? steady(tape, c.from, frameAt(tape, T.exit)) : c.from; }
    if (!clips.length) return finishReel();
    clip = -1; nextClip();
  }
  function nextClip() {
    if (++clip >= clips.length) return finishReel();
    const c = clips[clip], at = alone ? c.air : c.from; Object.assign(c, { at, head: tape[at].yaw, fresh: true }); Stage.clearDust();
    Hud.text('reelName', c.name); Hud.text('reelNo', `${clip + 1} / ${clips.length}`); Hud.again('reelCard', 'pop'); if (!alone) Sound.play('clap');
  }
  function reelFrame(dt) {
    const c = clips[clip]; c.quiet = alone; const s = wind(c, Math.min(c.to, c.at + dt * 60), dt, Sound), tall = innerWidth < innerHeight;
    if (alone) { playback(c, s, dt, dt, { air: true }, innerWidth / innerHeight, (view) => Stage.render(view)); Sound.tune(song(t)); Hud.sub(Fight.lines.find((l) => t >= l.t && t < l.t + l.dur)); }
    else playback(c, s, dt, dt, tall ? { air: [0, 0.5, 1, 0.5], crew: [0, 0, 1, 0.5] } : { air: [0, 0, 0.5, 1], crew: [0.5, 0, 0.5, 1] }, (innerWidth / innerHeight) * (tall ? 2 : 0.5), Stage.render);
    Hud.clock(c.at / 60);
    if (c.at >= c.to) nextClip();
  }
  function finishReel() { Sound.beam(false); Sound.tune('rest'); if (!graded) results(); graded = true; t = Fight.T.end; go('end'); Stage.free(); head = 0.5; }

  // ── 결과 ───────────────────────────────────────────────────
  /** 건물 관통 지점에 도착한 순서: [이름, 어떻게, 기준과의 차이] */
  function race(lead) {
    const gap = { 카메라맨: lead === null ? null : -lead, 흑막: 0, 주인공: 0.45 }, how = { 카메라맨: lead > 0 ? '뛰어서' : '뛰었지만', 흑막: '걷어차여서', 주인공: '쫓아가서' };
    return Object.keys(gap).sort((a, b) => (gap[a] ?? 99) - (gap[b] ?? 99)).map((n) => [n, how[n], gap[n] === null ? '도착 못 함' : gap[n] === 0 ? '기준' : (gap[n] < 0 ? '' : '+') + gap[n].toFixed(1) + '초']);
  }
  function results() {
    const r = D.report(R); r.dist += carry.dist; r.wall += carry.wall; r.vaults += carry.vaults;
    const first = r.lead !== null && r.lead > 0, best = save.best > 0 && r.avg > save.best; if (r.avg > save.best) { save.best = r.avg; keep(); }
    Hud.text('grade', r.grade); Hud.text('answer', first ? '저걸 찍고 있는 카메라맨이요.' : '오늘은 흑막이요. 카메라맨이 늦었어요.');
    $('race').innerHTML = race(r.lead).map(([n, how, gap], i) => `<li class="${n === '카메라맨' ? 'me' : ''}"><b>${i + 1}</b><span>${n}</span><em>${how}</em><strong>${gap}</strong></li>`).join('');
    $('stats').innerHTML = [['평균 시청률', r.avg.toFixed(1) + '%' + (best ? ' 신기록' : '')], ['순간 최고', r.peak.toFixed(1) + '%'], ['명장면', `${r.ok} / ${r.all}`], ['곡예 촬영', r.stunt.toFixed(1) + '초'], ['뛴 거리', Math.round(r.dist) + 'm'], ['벽 탄 거리', Math.round(r.wall) + 'm']].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    const say = [];
    if (r.stunt > 2.5) say.push('저 각도는 벽을 타면서 찍어야 나오는 각도인데'); else if (r.wall > 35) say.push('카메라맨 벽 타는 거 나만 신경 쓰임?');
    if (r.hits >= 2) say.push('화면이 왜 이렇게 흔들려요? 카메라맨 맞은 거 아님?'); else if (r.hits === 0) say.push('유탄을 다 피하면서 찍었네. 카메라맨 스핀오프 언제 나와요');
    if (D.shots[1].state === 'ok') say.push('건물 뚫고 나오는 거 정면에서 잡은 사람 누구야');
    if (D.shots[2].state === 'ok') say.push('기 모으는 동안 한 바퀴를 돈 거잖아 저 무거운 걸 들고');
    if (r.lost > 7) say.push('중간에 하늘만 몇 초 나온 거 저만 봤나요'); if (r.ok <= 1) say.push('중요한 장면마다 엉뚱한 데를 찍네');
    say.push('회상 장면에서 물 마시는 소리 들림');
    $('chat').innerHTML = say.slice(0, 3).map((x) => `<li>${x}</li>`).join('');
  }
  function endFrame(dt) {
    acc = 0; t = Math.min(t, Fight.T.end); const s = tape[tape.length - 1] || now, rest = { ...s, speed: 0, vx: 0, vy: 0, vz: 0, state: 'ground', sitting: true, ev: null };
    head += dt * 0.12; Fight.evaluate(t, H, V); cam.aspect = innerWidth / innerHeight; follow(cam, rest, 0, rest.yaw + Math.sin(head) * 0.5, dt, innerWidth > 820 ? 0.27 : 0, innerWidth > 820 ? 46 : 92, innerWidth > 820 ? 0 : 0.4);
    Stage.draw(dt, t, rest, H, V, { x: cam.position.x, y: cam.position.y, z: cam.position.z }, null, true, cam.position); optics(dt, cam.position.distanceTo(p1.set(rest.x, rest.y + 1, rest.z)), 6); Stage.render(cam);
  }

  // ── 매 프레임 ───────────────────────────────────────────────
  function step(dt) {
    frames++; Stage.info().reset();
    if (scene === 'title') titleFrame(dt); else if (scene === 'play') playFrame(dt); else if (scene === 'reel') reelFrame(dt); else if (scene === 'end') endFrame(dt); else if (scene === 'studio') Studio.frame(dt);
  }
  let prev = 0;
  function loop(time) {
    requestAnimationFrame(loop); if (scene !== 'play' && scene !== 'reel' && time - prev < 13) return;      // 멈춰 있는 화면은 초당 60~70장이면 충분하다
    const dt = Math.min(0.05, (time - prev) / 1000 || 0.016), gap = time - prev; prev = time;
    if (hold) return;
    step(dt);
    if (scene === 'play' && gap < 250) {          // 느리면 해상도를 낮추고, 그래도 느리면 화질 단계를 내린다
      slowSum += gap; if (++slowN >= 80) { if (slowSum / slowN > 20.5) ease(); slowSum = slowN = 0; }
    }
  }
  const TOP = { high: 1.5, mid: 1.25, low: 1 }, NAMES = { high: '높음', mid: '중간', low: '낮음' };
  /** 화질에 맞는 시작 해상도. 화면이 크면 픽셀 수를 먼저 제한한다 */
  const sharp = () => Math.min(devicePixelRatio || 1, TOP[Post.name], Math.sqrt({ high: 4.2e6, mid: 2.4e6, low: 1.25e6 }[Post.name] / (innerWidth * innerHeight)));
  function ease() {
    if (ratio > 1.05) ratio = Math.max(1, ratio - 0.25); else if (!save.quality && Post.name !== 'low') { Post.setLevel(Post.name === 'high' ? 'mid' : 'low'); label(); } else if (ratio > 0.62) ratio = Math.max(0.6, ratio - 0.15); else return; layout();
  }
  const label = () => document.querySelectorAll('.quality').forEach((b) => (b.textContent = `화질: ${NAMES[Post.name]}`));
  function setQuality(name) { Stage.quality(name); ratio = sharp(); layout(); label(); }
  function layout() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight); Stage.resize(w, h, ratio); cam.aspect = w / h; cam.updateProjectionMatrix();
    const b = $('monView').getBoundingClientRect(); monRect = b.width ? { x: b.left, y: b.top, w: b.width, h: b.height } : null;
  }
  function setMute(v) { save.mute = v; Sound.mute(v); keep(); document.querySelectorAll('.mute').forEach((b) => (b.textContent = v ? '소리 켜기' : '소리 끄기')); }

  /** 게임 중에 버벅이지 않도록 주요 장면을 한 번씩 미리 그려 둔다 */
  async function warm(say) {
    let n = 0; Stage.both = true; Stage.letters(); Object.assign(Stage.view, { focus: 12, blur: 8, rush: 0.01, motion: 0.5 });
    for (const [time, x, y, d] of [[1, 0, 0, 8], [6, 0, 0, 80], [13, -6, 11, 196], [18.75, 0, City.ROOF, 238], [27.05, 0, City.ROOF, 352], [27.95, 0, City.ROOF, 360], [33, 0, City.ROOF, 372], [41.2, 0, 0, 440], [45.5, 0, 0, 512], [50.6, 9, 0, 538], [57.2, -7, 0, 528], [58.95, -7, 0, 528], [61.2, 8, 0, 540], [65, 13, 0, 545]]) {
      Fight.evaluate(time, H, V); Fight.focus(time, H, V, D.look); R.reset(x, y, d);
      const F = D.look, ex = x, ey = y + 1.7, ez = -d, yaw = U.yawTo(F.x - ex, F.z - ez), pitch = U.pitchTo(F.x - ex, F.y - ey, F.z - ez);
      const stray = { t: time - 0.5, hit: time + 0.6, x, y, z: ez - 9, fx: V.x, fy: V.y, fz: V.z }, landed = { ...stray, hit: time - 0.1 };
      aimLens(ex - Math.sin(yaw) * -5, ey + 1, ez + Math.cos(yaw) * 5, yaw, pitch, 58, 16 / 9);
      Stage.draw(0.016, time, snapshot(), H, V, lens.position, { shots: [{ state: 'show', s: Fight.shots[1], inside: false }], strays: [stray, landed] }, true, lens.position);
      if (time < 2 || time > 58) Stage.shoot(lens); Stage.render(lens); Stage.overlay({ x: 0, y: 0, w: 90, h: 50 }, 1); if (n++ % 5 === 0) await say('리허설 중');
    }
    Stage.both = false; Stage.clearDust();
  }

  async function boot() {
    let looks = 0, more = true; const say = (text) => { $('bootText').textContent = text; more = Hud.dress(looks++); return new Promise((r) => { setTimeout(r, 90); requestAnimationFrame(() => setTimeout(r)); }); };
    try { await Promise.race([Promise.all(['Black Han Sans', 'IBM Plex Sans KR', 'Nanum Pen Script'].map((f) => document.fonts.load(`40px "${f}"`, '가카메라맨A1'))), new Promise((r) => setTimeout(r, 4000))]); } catch (e) { /* 기본 글꼴로 */ }
    try { await Stage.init(canvas, save.quality, say); } catch (e) { console.error(e); document.body.dataset.scene = 'fail'; return; }
    addEventListener('resize', () => { ratio = Math.min(ratio, sharp()); layout(); });
    const on = (id, fn) => $(id).addEventListener('click', () => { Sound.wake(); Sound.play('ui'); fn(); });
    on('start', () => start(0)); on('resume', resume); on('again', () => start(0)); on('quit', home); on('more', () => start(0)); on('home', home); on('home2', home); on('skip', finishReel); on('only', () => { onlyAir(!alone); if (!$('only').matches(':focus-visible')) $('only').blur(); }); on('airing', () => reel(true)); on('edit', () => edit('title')); on('edit2', () => edit('end'));
    Studio.wire(); document.querySelectorAll('.mute').forEach((b) => b.addEventListener('click', () => setMute(!save.mute)));
    document.querySelectorAll('.quality').forEach((b) => b.addEventListener('click', () => { Sound.play('ui'); save.quality = { high: 'mid', mid: 'low', low: 'high' }[Post.name]; keep(); setQuality(save.quality); }));
    $('gpu').hidden = !Stage.shared || watch;
    $('sens').value = save.sens; $('sens').addEventListener('input', (e) => { save.sens = +e.target.value; keep(); });
    if (watch) $('start').textContent = '자동 촬영 보기';
    setMute(save.mute); setQuality(Post.name); await warm(say); while (more) await say('리허설 중'); await say('촬영 준비 끝'); Hud.undress(); home(); requestAnimationFrame(loop);
  }
  boot();
  return { step, start, begin, go, finish, state: () => ({ scene, t, real, R, D, H, V, tape, clip, ratio, look, cam }), set: (o) => { if ('bot' in o) bot = o.bot; if ('t' in o) t = o.t; if ('hold' in o) hold = o.hold; } };
})();
