'use strict';
/*
  감독: 카메라에 무엇이 잡혔는지 판정하고 방송 게이지, 시청률, 명장면을 관리합니다.
  판정 기준은 세 가지뿐입니다. 화면 안에 있는가, 가려지지 않았는가, 충분히 크게 잡혔는가.
*/
class Director {
  constructor() {
    this.cam = { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 45 };
    this.look = { x: 0, y: 0, z: 0 };           // 카메라가 봐야 할 곳
    this.see = { hero: this.blank(), vill: this.blank(), both: false, any: false, text: '', finder: false, stunt: false };
    this.reset();
  }
  blank() { return { ok: false, framed: false, hidden: false, far: false, size: 0, sx: 0, sy: 0, front: false }; }

  reset() {
    this.air = 100; this.missT = 0; this.lostTotal = 0; this.warned = 0;
    this.rating = 5; this.peak = 5; this.sum = 0; this.time = 0;
    this.shots = Fight.shots.map((s) => ({ s, state: 'wait', got: 0, turn: 0, angle: null, arrive: null, inside: false, here: false }));
    this.strays = []; this.strayNext = 0; this.rings = Fight.RINGS.map(() => false);
    this.hits = 0; this.stunt = 0; this.ev = []; this.over = false; this.lead = null;
  }

  /** 카메라 위치와 방향을 정한다 */
  aim(dt, t, R, view, H, V) {
    const cam = this.cam, F = Fight.focus(t, H, V, this.look), rad = Math.PI / 180;
    const up = R.h < 1.2 ? 0.95 : R.sitting ? 0.9 : 1.66;
    cam.x = R.x + Math.cos(view.yaw) * 0.18; cam.z = R.z - Math.sin(view.yaw) * 0.18;
    cam.y = U.damp(cam.y, R.y + up, 26, dt);
    if (Math.abs(cam.y - R.y - up) > 1) cam.y = R.y + up;
    cam.roll = U.damp(cam.roll, R.state === 'wallrun' ? R.wallSide * 0.16 : R.state === 'slide' ? 0.07 : 0, 9, dt);
    if (R.finder) { cam.yaw = view.yaw; cam.pitch = view.pitch; cam.fov = view.fov; return; }

    const cone = TUNE.film.cone * rad;
    const dx = F.x - cam.x, dy = F.y - cam.y, dz = F.z - cam.z;
    const yaw = view.yaw + U.clamp(U.wrap(U.yawTo(dx, dz) - view.yaw), -cone, cone);
    const pitch = U.clamp(U.pitchTo(dx, dy, dz), view.pitch - cone, view.pitch + cone);
    cam.yaw = U.dampAngle(cam.yaw, yaw, TUNE.film.follow, dt);
    cam.pitch = U.damp(cam.pitch, U.clamp(pitch, -1.3, 1.45), TUNE.film.follow, dt);

    // 둘 다 들어오도록 화각을 알아서 넓히거나 좁힌다
    let need = 0;
    const solo = Fight.mode(t) === 'orbit' && t >= Fight.T.charge;
    for (const p of solo ? [H] : [H, V]) {
      const px = p.x - cam.x, py = p.y + 1.4 - cam.y, pz = p.z - cam.z, dist = Math.hypot(px, py, pz) || 1, pad = 2.6 / dist;
      need = Math.max(need, Math.abs(U.pitchTo(px, py, pz) - cam.pitch) + pad, (Math.abs(U.wrap(U.yawTo(px, pz) - cam.yaw)) + pad) / 1.6);
    }
    cam.fov = U.damp(cam.fov, U.clamp((need * 2) / rad, 24, 58), 5, dt);
  }

  /** 배우 하나가 화면에 제대로 잡혔는지 */
  judge(o, p) {
    const c = this.cam, F = TUNE.film, tan = Math.tan((c.fov * Math.PI) / 360);
    const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), sp = Math.sin(c.pitch), cp = Math.cos(c.pitch);
    const fx = -sy * cp, fy = sp, fz = -cy * cp, ux = sy * sp, uy = cp, uz = cy * sp;
    const qx = p.x - c.x, qy = p.y + 1.5 - c.y, qz = p.z - c.z;
    const depth = qx * fx + qy * fy + qz * fz, dist = Math.hypot(qx, qy, qz);
    o.front = depth > 0.3;
    o.sx = (qx * cy - qz * sy) / (Math.max(0.3, Math.abs(depth)) * tan * (16 / 9));
    o.sy = (qx * ux + qy * uy + qz * uz) / (Math.max(0.3, Math.abs(depth)) * tan);
    if (c.roll) { const r = c.roll, x = o.sx * (16 / 9), y = o.sy; o.sx = (x * Math.cos(r) + y * Math.sin(r)) / (16 / 9); o.sy = y * Math.cos(r) - x * Math.sin(r); }
    o.size = (1.85 * Fight.SIZE) / (2 * Math.max(0.5, dist) * tan);
    o.framed = p.on && o.front && Math.abs(o.sx) < F.edge && Math.abs(o.sy) < F.edge;
    o.hidden = o.framed && !City.clear(c.x, c.y, c.z, p.x, p.y + 1.5, p.z) && !City.clear(c.x, c.y, c.z, p.x, p.y + 2.5, p.z);
    o.far = o.framed && o.size < F.minSize;
    o.ok = o.framed && !o.hidden && !o.far;
  }

  tick(dt, dtF, t, R, H, V) {
    this.ev.length = 0;
    const S = this.see, A = TUNE.air, G = TUNE.rating, m = Fight.mode(t);
    this.judge(S.hero, H); this.judge(S.vill, V);
    const solo = m === 'orbit' && t >= Fight.T.charge;
    S.both = S.hero.ok && (solo || S.vill.ok); S.any = S.hero.ok || S.vill.ok; S.finder = R.finder;
    // 곡예 촬영: 벽을 타거나 뛰거나 미끄러지면서 뷰파인더로 찍기
    S.stunt = S.finder && S.any && (R.state === 'wallrun' || R.state === 'slide' || R.state === 'vault' || (R.state === 'air' && R.stT > 0.12));
    const blink = !H.on && !V.on;                              // 순간이동으로 사라진 사이
    S.text = blink ? '어디로 나타날까' : S.both ? (solo ? '주인공 잡힘' : '둘 다 잡힘') : S.any ? '한 명만 잡힘'
      : S.hero.hidden || S.vill.hidden ? '건물에 가려짐' : S.hero.far || S.vill.far ? '너무 멀어요' : '화면에 없음';

    // 방송 게이지
    const live = m === 'live' || m === 'move' || m === 'tele' || m === 'orbit';
    if (S.any || blink) this.missT = 0; else if (live) this.missT += dt;
    if (live && this.missT > A.grace) {
      this.air -= A.lose * (m === 'move' ? A.moveLose : m === 'tele' ? 0.6 : 1) * dt;
      this.lostTotal += dt;
    } else if (S.both) this.air += (R.finder ? A.gainFinder : A.gain) * dt;
    else if (S.any) this.air += 1.5 * dt;
    this.air = U.clamp(this.air, 0, 100);
    if (this.air < 32 && !this.warned) { this.warned = 1; this.ev.push({ type: 'warn' }); }
    if (this.air > 55) this.warned = 0;

    // 시청률: 크게, 둘 다, 뷰파인더로 찍을수록 오른다
    if (live) {
      const close = U.smooth(TUNE.film.minSize, TUNE.film.goodSize, Math.max(S.hero.ok ? S.hero.size : 0, S.vill.ok ? S.vill.size : 0));
      const goal = S.both ? U.lerp(0.55, 1, close) * (R.finder ? G.finder : G.both) : S.any ? G.one : m === 'move' ? 9 : G.none;
      if (S.stunt) this.stunt += dt;
      const aim = S.stunt ? goal * G.stunt : goal;
      this.rating = U.damp(this.rating, aim, aim > this.rating ? (S.stunt ? 1.8 : 0.75) : 0.5, dt);
      this.sum += this.rating * dt; this.time += dt;
    }
    this.peak = Math.max(this.peak, this.rating);

    this.tickShots(dtF, t, R, H, S);
    if (live) this.tickStrays(t, R, V);
    if (t < Fight.T.fire) this.tickRings(t, R);
    if (this.air <= 0 && !this.over) { this.over = true; this.ev.push({ type: 'over' }); }
  }

  tickShots(dtF, t, R, H, S) {
    let before = null;
    for (const q of this.shots) {
      const s = q.s, free = s.soon && t > s.soon && before && (before.state === 'ok' || before.state === 'ng');
      before = q;
      if (q.state === 'ok' || q.state === 'ng' || (t < s.show && !free)) continue;
      if (q.state === 'wait') { q.state = 'show'; this.ev.push({ type: 'shot', q }); }
      const p = s.spot || s.guide;
      if (p) {
        q.here = Math.hypot(R.x - p.x, R.z - p.z) < p.r && Math.abs(R.y - p.y) < 4;
        if (q.here && q.arrive === null) {
          q.arrive = t; this.ev.push({ type: 'arrive', q });
          if (s.id === 'pierce') this.lead = Fight.T.pass - t;
        }
      }
      q.inside = s.spot ? q.here : true;
      const ok = q.inside && (s.need === 'both' ? S.both : s.need === 'vill' ? S.vill.ok : S.hero.ok);

      if (s.turn) {                                            // 한 방향으로 돈 각도를 모은다
        const dx = R.x - H.x, dz = R.z - H.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz);
        if (q.angle !== null && S.hero.ok && d > 5 && d < 36) q.turn += U.wrap(a - q.angle);
        q.angle = a;
        q.got = Math.abs(q.turn) / s.turn;
        if (q.got >= 1) this.finish(q, true); else if (t >= s.to) this.finish(q, false);
        continue;
      }
      if (t >= s.from && t < s.to && ok) q.got += dtF / (s.to - s.from);
      if (q.got >= 0.35) this.finish(q, true); else if (t >= s.to) this.finish(q, false);
    }
  }
  finish(q, ok) {
    q.state = ok ? 'ok' : 'ng';
    if (ok) { this.rating = Math.min(38, this.rating + TUNE.rating.shot); this.air = Math.min(100, this.air + 14); }
    else this.air = Math.max(4, this.air - TUNE.air.ng);
    this.peak = Math.max(this.peak, this.rating);
    this.ev.push({ type: ok ? 'ok' : 'ng', q });
  }

  /** 흑막의 유탄: 지금 뛰는 방향의 앞쪽에 떨어진다. 바닥에 뜨는 붉은 원을 보고 피한다. */
  tickStrays(t, R, V) {
    const FLY = 1.15;
    while (this.strayNext < Fight.strays.length && t >= Fight.strays[this.strayNext]) {
      const when = Fight.strays[this.strayNext++];
      if (t - when > 0.5) continue;
      const x = U.clamp(R.x + R.vx * 0.9, -12, 12), z = R.z + R.vz * 0.95, y = City.groundAt(x, z, R.y + 3);
      if (R.y - y > 5) continue;
      this.strays.push({ t, hit: t + FLY, x, y, z, fx: V.x, fy: V.y + 1.5, fz: V.z, done: false });
      this.ev.push({ type: 'stray' });
    }
    for (const s of this.strays) {
      if (s.done || t < s.hit) continue;
      s.done = true;
      const near = Math.hypot(R.x - s.x, R.z - s.z) < 2.9 && Math.abs(R.y - s.y) < 2.6;
      this.ev.push({ type: 'boom', near });
      if (near && R.hurt(TUNE.hp.stray, s.x, s.z)) this.hits++;
    }
  }
  tickRings(t, R) {
    const c = Fight.HERO_SPOT, d = Math.hypot(R.x - c.x, R.z - c.z);
    Fight.RINGS.forEach((t0, i) => {
      if (this.rings[i] || t < t0) return;
      const edge = (t - t0) * Fight.RING_SPEED;
      if (edge > d + 1) { this.rings[i] = true; return; }
      if (Math.abs(edge - d) < 0.8 && R.y < 0.7) { this.rings[i] = true; if (R.hurt(TUNE.hp.ring, c.x, c.z)) this.hits++; }
    });
  }

  /** 카메라맨이 많이 뒤처지면 싸움이 조금 기다려 준다 */
  pace(t, R) {
    const P = TUNE.pace, m = Fight.mode(t);
    if (m === 'ready' || m === 'flash' || m === 'end') return 1;
    if (t >= 45.4 && t < Fight.T.charge) return R.z > -505 ? 0.25 : 1;
    if (m === 'move') return U.lerp(1, 0.6, U.smooth(60, 120, R.z + 352 - (26.4 - t) * 10));
    const goal = t >= 14.3 && t < 18.3 ? -238 - 46 + (18.3 - t) * 9 : this.look.z;
    return U.lerp(1, P.slow, U.smooth(P.from, P.to, R.z - goal));
  }
  /** 명장면을 잘 잡고 있으면 그 순간이 느려진다 */
  slow(t) {
    for (const [id, a, b, k] of Fight.slows) {
      if (t < a || t >= b) continue;
      const q = this.shots.find((e) => e.s.id === id);
      if (q.state === 'ok' || (q.inside && this.see.any)) return k;
    }
    return 1;
  }

  report(R) {
    const ok = this.shots.filter((q) => q.state === 'ok').length, avg = this.time ? this.sum / this.time : 0;
    const G = TUNE.grade, grade = ok === 4 && avg >= G.S ? 'S' : (ok === 4 && avg >= G.A) || (ok === 3 && avg >= G.S) ? 'A' : ok >= 2 && avg >= G.B ? 'B' : 'C';
    return { ok, all: this.shots.length, avg, peak: this.peak, lost: this.lostTotal, hits: this.hits, stunt: this.stunt, lead: this.lead, dist: R.dist, wall: R.wallDist, vaults: R.vaults, grade };
  }
}
