'use strict';
/*
  카메라맨의 몸: 달리기, 점프, 벽 타기, 벽 오르기, 타넘기, 슬라이딩, 순간 가속.
  화면과 상관없이 숫자만으로 돌아갑니다.
*/
class Runner {
  constructor() { this.r = 0.42; this.ev = []; this.reset(0, 0, 0); }

  reset(x, y, d) {
    Object.assign(this, {
      x, y, z: -d, vx: 0, vy: 0, vz: 0, h: 1.8,
      state: 'ground', stT: 0, yaw: 0, phase: 0,
      wx: 0, wz: 0, push: 0,                       // 가고 싶은 방향과 세기
      jumps: 0, jbuf: 0, coyote: 0, airDash: true, climbUsed: false,
      dashT: 0, dashCd: 0, dashX: 0, dashZ: -1,
      wall: null, wallCd: 0, wallSide: 0, path: null, slideAuto: false,
      hp: 100, tired: 0, hurtT: 0, safeT: 0, idleT: 0, landT: 0, sitting: false, finder: false,
      dist: 0, wallDist: 0, top: 0, vaults: 0,
    });
    this.ev.length = 0;
  }

  get speed() { return Math.hypot(this.vx, this.vz); }
  say(type, power = 1) { this.ev.push({ type, power, x: this.x, y: this.y, z: this.z }); }
  to(state) { this.state = state; this.stT = 0; }

  tick(dt, inp, mode) {
    const T = TUNE;
    this.ev.length = 0;
    const ox = this.x, oz = this.z;
    this.stT += dt;
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.wallCd = Math.max(0, this.wallCd - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.safeT = Math.max(0, this.safeT - dt);
    this.landT = Math.max(0, this.landT - dt);
    this.coyote = Math.max(0, this.coyote - dt);
    this.jbuf = inp.jump ? T.jump.buffer : Math.max(0, this.jbuf - dt);
    this.finder = !!inp.finder;

    const s = Math.sin(inp.yaw), c = Math.cos(inp.yaw);
    let wx = -s * inp.f + c * inp.r, wz = -c * inp.f - s * inp.r;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) { wx /= wl; wz /= wl; }
    if (this.hurtT > 0) { wx = 0; wz = 0; }
    this.wx = wx; this.wz = wz; this.push = Math.hypot(wx, wz);

    this.breathe(dt, mode);
    const max = T.run.speed * (this.finder && this.state === 'ground' ? T.run.finder : 1) * (this.tired > 0 ? T.run.tired : 1);

    if (this.path) this.followPath(dt);
    else {
      if (inp.dash) this.dash();
      if (this.dashT > 0) {
        this.dashT -= dt;
        if (this.state === 'ground' || this.state === 'air' || this.state === 'slide') {
          this.vx = this.dashX * T.dash.speed; this.vz = this.dashZ * T.dash.speed;
          if (this.state === 'air') this.vy = 0;
          if (this.dashT <= 0) { this.vx = this.dashX * max * 1.2; this.vz = this.dashZ * max * 1.2; }
        }
      }
      if (this.state === 'ground') this.onGround(dt, inp, max);
      else if (this.state === 'slide') this.onSlide(dt, inp);
      else if (this.state === 'air') this.onAir(dt, inp, max);
      else if (this.state === 'wallrun') this.onWall(dt);
      else if (this.state === 'climb') this.onClimb(dt);
      if (!this.path) this.move(dt);
    }

    this.x = U.clamp(this.x, -City.BOUND.x, City.BOUND.x);
    this.z = U.clamp(this.z, -City.BOUND.d1, -City.BOUND.d0);

    // 몸이 향하는 쪽, 발걸음, 기록
    const sp = this.speed, moved = Math.hypot(this.x - ox, this.z - oz);
    if (this.finder) this.yaw = U.dampAngle(this.yaw, inp.yaw, 18, dt);
    else if (sp > 1.5) this.yaw = U.dampAngle(this.yaw, U.yawTo(this.vx, this.vz), 16, dt);
    const old = this.phase;
    if (this.state === 'climb') this.phase += dt * 22;
    else if (this.state !== 'air') this.phase += sp * dt * (sp > 10 ? 0.78 : 0.95);
    if ((this.state === 'ground' && sp > 3) || this.state === 'wallrun') {
      if (Math.floor(old / Math.PI) !== Math.floor(this.phase / Math.PI)) this.say('step', U.sat(sp / 15));
    }
    this.dist += moved;
    if (this.state === 'wallrun') this.wallDist += moved;
    this.top = Math.max(this.top, moved / dt);
  }

  // ── 체력 ────────────────────────────────────────────────────
  breathe(dt, mode) {
    const H = TUNE.hp, still = this.speed < 1 && this.push < 0.1 && this.state === 'ground';
    this.idleT = still ? this.idleT + dt : 0;
    this.sitting = mode === 'flash' && this.idleT > 0.45;
    if (mode === 'flash') { this.tired = 0; this.hp += (this.sitting ? H.flashIdle : H.flashMove) * dt; }
    else if (this.tired > 0) {
      this.tired -= dt;
      if (this.tired <= 0) this.hp = 24;
    } else if (this.state === 'wallrun') this.hp -= H.wall * dt;
    else if (still) this.hp += H.idle * dt;
    else if (this.speed > 4) this.hp -= H.run * dt;
    this.spend(0);
  }
  spend(n) {
    this.hp = U.clamp(this.hp - n, 0, 100);
    if (this.hp <= 0 && this.tired <= 0) { this.tired = TUNE.hp.tiredTime; this.say('tired'); }
  }
  hurt(damage, fromX, fromZ) {
    if (this.safeT > 0) return false;
    this.safeT = 1.1; this.hurtT = 0.34; this.path = null; this.dashT = 0; this.h = 1.8;
    const dx = this.x - fromX, dz = this.z - fromZ, l = Math.hypot(dx, dz) || 1;
    this.vx = (dx / l) * 8; this.vz = (dz / l) * 8; this.vy = 7.5;
    this.to('air'); this.jumps = 1;
    this.say('hurt'); this.spend(damage);
    return true;
  }

  // ── 동작 ────────────────────────────────────────────────────
  toward(tx, tz, step) {
    const dx = tx - this.vx, dz = tz - this.vz, l = Math.hypot(dx, dz);
    if (l <= step || l === 0) { this.vx = tx; this.vz = tz; } else { this.vx += (dx / l) * step; this.vz += (dz / l) * step; }
  }

  onGround(dt, inp, max) {
    if (this.jbuf > 0) return this.jump(TUNE.jump.first);
    if (inp.slide && this.speed > 5) return this.startSlide(false);
    if (this.dashT <= 0) this.toward(this.wx * max, this.wz * max, (this.speed > max + 0.5 ? 38 : TUNE.run.accel) * dt);
    this.vy = -2;
  }

  jump(power) {
    this.vy = power; this.jbuf = 0; this.coyote = 0; this.jumps = 1; this.dashT = 0;
    if (this.state === 'slide') this.stand();
    this.to('air'); this.say('jump');
  }

  onAir(dt, inp, max) {
    const J = TUNE.jump;
    if (this.jbuf > 0) {
      if (this.coyote > 0) return this.jump(J.first);
      if (this.jumps < 2) {
        this.jumps = 2; this.jbuf = 0; this.vy = J.second; this.dashT = 0;
        if (this.push > 0.2) { const v = Math.max(this.speed, max * 0.85); this.vx = this.wx * v; this.vz = this.wz * v; }
        this.say('jump2');
      }
    }
    if (this.dashT > 0) return;
    if (this.push > 0.1) {
      const v = Math.max(max, Math.min(this.speed, max * 1.25));
      this.toward(this.wx * v, this.wz * v, TUNE.run.airAccel * dt);
    }
    let g = J.gravity;
    if (this.vy > 0 && !inp.jumpHeld && this.jumps > 0 && this.vy < J.first) g *= J.early;
    this.vy = Math.max(-40, this.vy - g * dt);
    this.leanToWall(dt);
    if (this.stT > 0.1) this.catchWall();
  }

  /** 벽 타는 구간에서 벽 가까이로 뛰면 벽 쪽으로 몸이 끌린다. 반대쪽으로 방향을 틀면 놓아준다. */
  leanToWall(dt) {
    if (this.push < 0.3 || Math.abs(this.wz) < 0.6 || this.tired > 0 || this.hurtT > 0 || this.wallCd > 0) return;
    for (const w of City.runWalls) {
      const gap = (this.x - w.x) * w.n;
      if (-this.z < w.d0 || -this.z > w.d1 || this.y + 1 < w.y0 || this.y + 1 > w.y1 || gap < 0 || gap > TUNE.wall.magnet || this.wx * w.n > 0.4) continue;
      this.vx = U.damp(this.vx, -w.n * 9, 10, dt);
    }
  }

  // ── 벽 타기 ─────────────────────────────────────────────────
  wallNear(nx, nz, reach) {
    const r = this.r, x = this.x - nx * reach, z = this.z - nz * reach;
    return City.hit(x - r, x + r, this.y + 0.5, this.y + 1.3, z - r, z + r, (b) => b.y1 > this.y + 1.3 && b.y0 < this.y + 0.6);
  }
  catchWall() {
    if (this.tired > 0 || this.hurtT > 0 || this.wallCd > 0 || this.push < 0.3 || this.speed < 6) return;
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const out = this.vx * nx + this.vz * nz;
      if (out > 1.5) continue;
      const ax = nz, az = -nx, along = this.vx * ax + this.vz * az;
      if (Math.abs(along) < 6 || Math.abs(this.wx * ax + this.wz * az) < 0.35) continue;
      if (!this.wallNear(nx, nz, TUNE.wall.reach)) continue;
      const k = Math.sign(along);
      this.wall = { nx, nz, ax: ax * k, az: az * k };
      // 진행 방향 기준으로 벽이 오른쪽이면 +1
      this.wallSide = Math.sign(this.wall.az * nx - this.wall.ax * nz) || 1;
      this.vy = Math.max(this.vy * 0.4, TUNE.wall.lift);
      this.jumps = 0; this.airDash = true; this.climbUsed = false; this.dashT = 0;
      this.to('wallrun'); this.say('wall');
      return;
    }
  }
  onWall(dt) {
    const T = TUNE.wall, W = this.wall, along = this.wx * W.ax + this.wz * W.az, out = this.wx * W.nx + this.wz * W.nz;
    if (this.jbuf > 0) return this.kick(T.kickOut);
    if (!this.wallNear(W.nx, W.nz, TUNE.wall.reach + 0.15)) { this.vy = Math.max(this.vy, 3.5); return this.letGo(); }
    if (this.stT > T.time || along < 0.15 || out > 0.75 || this.tired > 0) return this.letGo();
    const v = U.damp(this.vx * W.ax + this.vz * W.az, T.speed, 6, dt) * (this.dashT > 0 ? 1.6 : 1);
    this.vx = W.ax * v - W.nx * 6; this.vz = W.az * v - W.nz * 6;     // 벽 쪽으로 살짝 끌어당긴다
    this.vy = Math.max(-9, this.vy - TUNE.jump.gravity * T.gravity * dt);
  }
  letGo() { this.wallCd = 0.35; this.jumps = 1; this.to('air'); }
  kick(power) {
    const W = this.wall, T = TUNE.wall;
    const along = W.ax === undefined ? 0 : this.vx * W.ax + this.vz * W.az;
    this.vx = (W.ax || 0) * along + W.nx * power; this.vz = (W.az || 0) * along + W.nz * power;
    this.vy = T.kickUp; this.jbuf = 0; this.jumps = 1; this.wallCd = 0.22; this.airDash = true;
    this.to('air'); this.say('jump2');
  }

  // ── 벽 오르기, 타넘기 ────────────────────────────────────────
  startClimb(nx, nz) {
    if (this.climbUsed || this.finder || this.tired > 0 || this.hurtT > 0) return;
    this.climbUsed = true; this.wall = { nx, nz }; this.dashT = 0;
    this.spend(TUNE.hp.climb);
    this.to('climb'); this.say('wall');
  }
  onClimb(dt) {
    const W = this.wall, T = TUNE.climb, into = -(this.wx * W.nx + this.wz * W.nz);
    if (this.jbuf > 0) return this.kick(9);
    const r = this.r, x = this.x - W.nx * 0.2, z = this.z - W.nz * 0.2;
    let top = -1;
    City.hit(x - r, x + r, this.y + 0.2, this.y + 2.6, z - r, z + r, (b) => { top = Math.max(top, b.y1); return false; });
    if (top < 0) { this.vx = -W.nx * 7; this.vz = -W.nz * 7; this.vy = 4; return this.to('air'); }
    if (top - this.y <= TUNE.vault.reach && this.climbOnto(top, W.nx, W.nz)) return;
    if (this.stT > T.time || into < 0.2) { this.vy = 1; this.wallCd = 0.1; return this.to('air'); }
    this.vx = -W.nx * 0.5; this.vz = -W.nz * 0.5;
    this.vy = T.speed * (1 - 0.45 * (this.stT / T.time));
  }
  climbOnto(top, nx, nz) {
    const go = this.r * 2 + 0.35, x = this.x - nx * go, z = this.z - nz * go;
    if (!City.free(x, top, z, this.r * 0.9, 1.7)) return false;
    const rise = top - this.y, keep = Math.max(8, Math.min(this.speed, 13));
    this.path = { kind: 'mantle', u: 0, dur: 0.14 + rise * 0.05, x0: this.x, y0: this.y, z0: this.z, x1: x, y1: top, z1: z, peak: 0, vx: -nx * keep, vz: -nz * keep };
    this.to('mantle'); this.say('vault');
    return true;
  }
  vaultOver(b, nx, nz) {
    const thick = nx ? b.x1 - b.x0 : b.z1 - b.z0, v = Math.max(10.5, this.speed);
    const go = thick + this.r * 2 + 0.3, dur = go / v;
    if (thick <= TUNE.vault.thick) {
      const sx = (nx ? 0 : this.vx) * dur, sz = (nz ? 0 : this.vz) * dur;
      for (const k of [1, 0]) {
        const x = this.x - nx * go + sx * k, z = this.z - nz * go + sz * k;
        if (!City.free(x, this.y, z, this.r, 1.7)) continue;
        this.path = {
          kind: 'vault', u: 0, dur, x0: this.x, y0: this.y, z0: this.z, x1: x, y1: this.y, z1: z,
          peak: b.y1 - this.y + 0.12, vx: -nx * v + (nx ? 0 : this.vx * k), vz: -nz * v + (nz ? 0 : this.vz * k),
        };
        this.vaults++;
        this.to('vault'); this.say('vault');
        return true;
      }
    }
    return this.climbOnto(b.y1, nx, nz);
  }
  followPath(dt) {
    const p = this.path;
    p.u = Math.min(1, p.u + dt / p.dur);
    const u = p.u;
    if (p.kind === 'vault') {
      this.x = U.lerp(p.x0, p.x1, u); this.z = U.lerp(p.z0, p.z1, u);
      this.y = U.lerp(p.y0, p.y1, u) + p.peak * Math.min(1, 3.2 * Math.min(u, 1 - u));
    } else {
      this.y = U.lerp(p.y0, p.y1, U.outCubic(u * 1.25));
      const k = U.smooth(0.35, 1, u);
      this.x = U.lerp(p.x0, p.x1, k); this.z = U.lerp(p.z0, p.z1, k);
    }
    this.vx = p.vx; this.vz = p.vz; this.vy = 0;
    if (u >= 1) { this.path = null; this.h = 1.8; this.jumps = 0; this.airDash = true; this.climbUsed = false; this.coyote = 0.12; this.to('ground'); }
  }

  // ── 슬라이딩, 순간 가속 ──────────────────────────────────────
  startSlide(auto) {
    const sp = this.speed || 1, v = auto ? Math.max(sp, 13) : Math.max(sp + 1.5, TUNE.slide.speed);
    this.vx *= v / sp; this.vz *= v / sp; this.h = 0.9; this.slideAuto = auto;
    this.to('slide'); this.say('slide');
  }
  stand() { this.h = 1.8; }
  onSlide(dt, inp) {
    const T = TUNE.slide, room = City.free(this.x, this.y, this.z, this.r, 1.75), sp = this.speed || 0.001;
    if (this.jbuf > 0 && room) return this.jump(TUNE.jump.first);
    if (room && (this.stT > T.time || (this.stT > (this.slideAuto ? 0.12 : 0.3) && !inp.slide))) { this.stand(); return this.to('ground'); }
    if (this.dashT <= 0) {
      const v = Math.max(room ? T.end : 9, sp - 9 * dt);
      let dx = this.vx / sp, dz = this.vz / sp;
      if (this.push > 0.1) { dx += this.wx * 2.2 * dt; dz += this.wz * 2.2 * dt; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
      this.vx = dx * v; this.vz = dz * v;
    }
    this.vy = -2;
  }
  dash() {
    const T = TUNE.dash;
    if (this.dashCd > 0 || this.tired > 0 || this.hurtT > 0 || this.state === 'climb' || (this.state === 'air' && !this.airDash)) return;
    if (this.push > 0.1) { this.dashX = this.wx / this.push; this.dashZ = this.wz / this.push; } else { this.dashX = -Math.sin(this.yaw); this.dashZ = -Math.cos(this.yaw); }
    this.dashT = T.time; this.dashCd = T.cooldown;
    if (this.state === 'air') this.airDash = false;
    this.spend(T.cost); this.say('dash');
  }

  // ── 이동과 충돌 ─────────────────────────────────────────────
  move(dt) {
    const n = Math.max(1, Math.ceil((Math.hypot(this.vx, this.vy, this.vz) * dt) / 0.2)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.shift('x', this.vx * h); if (this.path) return;
      this.shift('z', this.vz * h); if (this.path) return;
      this.fall(this.vy * h);
    }
  }

  shift(axis, delta) {
    if (!delta) return;
    const r = this.r;
    this[axis] += delta;
    City.hit(this.x - r, this.x + r, this.y + 0.02, this.y + this.h, this.z - r, this.z + r, (b) => {
      const rise = b.y1 - this.y;
      if (rise <= 0.02) return false;
      if (rise <= TUNE.run.step && this.vy <= 0.5 && City.free(this.x, b.y1, this.z, r, this.h)) { this.y = b.y1; return false; }
      const n = delta > 0 ? -1 : 1, nx = axis === 'x' ? n : 0, nz = axis === 'z' ? n : 0;
      const into = -(this.wx * nx + this.wz * nz);
      // 머리만 걸리는 낮은 틈은 알아서 미끄러져 들어간다
      if (this.state === 'ground' && b.y0 - this.y > 0.95 && into > 0.3 && this.speed > 4) { this.startSlide(true); return b.y0 - this.y < this.h; }
      this[axis] = delta > 0 ? b[axis + '0'] - r - 0.001 : b[axis + '1'] + r + 0.001;
      if (into > 0.45 && this.hurtT <= 0 && this.state !== 'climb' && this.state !== 'wallrun') {
        const low = this.state === 'air' ? TUNE.vault.reach : TUNE.vault.low;
        if (rise <= low && b.y0 - this.y < 0.6 && this.vaultOver(b, nx, nz)) return true;
        if (rise <= TUNE.vault.reach && this.climbOnto(b.y1, nx, nz)) return true;
        if (into > 0.75 && rise > TUNE.vault.reach) { this['v' + axis] = 0; this.startClimb(nx, nz); return true; }
      }
      this['v' + axis] = 0;
      if (this.state !== 'wallrun' && this.dashT > 0) this.dashT = 0;
      return true;
    });
  }

  fall(dy) {
    const before = this.y, r = this.r - 0.03;
    let on = false;
    this.y += dy;
    const slope = City.rampAt(this.x, this.z);
    const walking = this.state === 'ground' || this.state === 'slide';
    if (slope >= 0 && dy <= 0 && before >= slope - 0.7 && (this.y <= slope || (walking && this.y - slope < 0.45))) { this.y = slope; on = true; }
    City.hit(this.x - r, this.x + r, this.y, this.y + this.h, this.z - r, this.z + r, (b) => {
      if (dy <= 0 && before >= b.y1 - 0.3) { this.y = Math.max(this.y, b.y1); on = true; }
      else if (dy > 0 && before + this.h <= b.y0 + 0.3) { this.y = b.y0 - this.h - 0.002; this.vy = 0; }
      return false;
    });
    if (this.y <= 0) { this.y = 0; on = true; }

    if (on && dy <= 0) this.land();
    else if (walking && !on) { this.coyote = TUNE.jump.coyote; this.vy = 0; this.jumps = 1; if (this.state === 'slide') this.stand(); this.to('air'); }
  }

  land() {
    this.jumps = 0; this.airDash = true; this.climbUsed = false;
    if (City.matAt(this.x, this.z, this.y)) {
      this.vy = TUNE.jump.matBounce; this.jumps = 1; if (this.state === 'slide') this.stand();
      this.to('air'); this.stT = -0.2; this.say('bounce');
      return;
    }
    if (this.state === 'air' || this.state === 'wallrun') {
      const hard = U.sat(-this.vy / 30);
      if (hard > 0.12) this.say('land', hard);
      this.landT = hard > 0.6 ? 0.4 : 0.12;
      this.to('ground');
    }
    this.vy = 0;
  }
}
