'use strict';
/* 자동 플레이: 타이틀 화면의 시연과 코스 점검에 씁니다. */
const Bot = (() => {
  // [앞으로 간 거리 d, 그때 있어야 할 x]
  const way = [[0, 0], [60, 2], [92, 0], [118, 0], [150, 1], [186, -7.1], [212, -7.1], [222, 0], [240, 0], [292, 0], [298, 0.1], [306, 0], [316, 0.6], [330, 0], [352, 0], [395, 5], [413, -7], [436, -4.4], [445, 7.1], [474, 7.1], [500, 6], [536, 9]];
  const xAt = (d) => {
    for (let i = 1; i < way.length; i++) if (d < way[i][0]) return U.lerp(way[i - 1][1], way[i][1], U.inv(way[i - 1][0], way[i][0], d));
    return way[way.length - 1][1];
  };
  const inp = { f: 0, r: 0, yaw: 0, pitch: 0, fov: 40, jump: false, jumpHeld: true, dash: false, slide: false, finder: false };
  let hold = 0;

  function drive(dt, t, R, D, look) {
    const d = -R.z, m = Fight.mode(t);
    inp.jump = inp.dash = inp.finder = false; inp.jumpHeld = true;
    hold = Math.max(0, hold - dt);
    let gx = 0, gz = 0;
    const stopAt = t < 19.45 ? 238 : t < 28.6 ? 352 : t < 36.4 ? 372 : 9999;

    if (t < 0) { /* 액션을 기다린다 */ }
    else if (t >= 45.4 && d > 528) {                      // 주인공 둘레 돌기
      const cx = R.x, cz = R.z + 550, dist = Math.hypot(cx, cz) || 1;
      if (t < 55.3) {
        const pull = U.clamp((dist - 13) * 0.35, -1, 1);
        gx = cz / dist - (cx / dist) * pull; gz = -cx / dist - (cz / dist) * pull;
        for (const t0 of Fight.RINGS) { const edge = (t - t0) * Fight.RING_SPEED; if (edge > 0 && dist - edge < 4.2 && dist - edge > 2.5 && R.state === 'ground') inp.jump = true; }
      } else if (t < 60) {
        const tx = -7 - R.x, tz = -530 - R.z, l = Math.hypot(tx, tz);
        if (l > 1.5) { gx = tx / l; gz = tz / l; } else inp.finder = true;
      } else { const tx = -1.5 - R.x, tz = -546 - R.z, l = Math.hypot(tx, tz); if (l > 1) { gx = tx / l; gz = tz / l; } }
    } else if (d < stopAt) {
      const ahead = d + 7, dx = xAt(ahead) - R.x, l = Math.hypot(dx, 7);
      gx = dx / l; gz = -7 / l;
      if (stopAt - d < 3) { gx *= 0.4; gz *= 0.4; }
      const near = City.groundAt(R.x + gx * 1.3, R.z + gz * 1.3, R.y + 0.6), far = City.groundAt(R.x + gx * 5, R.z + gz * 5, R.y + 0.6);
      if (R.state === 'ground' && R.y - near > 2 && hold <= 0) { inp.jump = true; hold = 0.2; }
      if (R.state === 'air' && R.vy < -3 && R.jumps < 2 && R.y - far > 1.6 && hold <= 0) { inp.jump = true; hold = 0.2; }
      if (R.state === 'wallrun' && R.stT > 1.35) { inp.jump = true; hold = 0.15; }
      if (R.hp > 45 && R.state === 'ground' && R.dashCd <= 0 && R.y - far < 1 && (m === 'move' || D.look.z < R.z - 40)) inp.dash = true;
      for (const s of D.strays) if (!s.done && s.hit - t < 0.55 && Math.hypot(s.x - R.x, s.z - R.z) < 11 && R.dashCd <= 0 && R.state === 'ground') { gx = R.x > 0 ? -0.75 : 0.75; gz = -0.66; inp.dash = true; }
    }

    // 시선
    const cy = R.y + 1.6, onSpot = D.shots.some((q) => q.state === 'show' && q.s.spot && q.inside);
    let yaw = U.yawTo(D.look.x - R.x, D.look.z - R.z), pitch = U.pitchTo(D.look.x - R.x, D.look.y - cy, D.look.z - R.z), k = 5;
    if (m === 'move' && !onSpot && d < 346) { yaw = U.yawTo(gx, gz || -1); pitch = 0.1; }
    if (onSpot && R.speed < 3) { inp.finder = true; k = 9; }
    if (!inp.finder) pitch = U.clamp(pitch - TUNE.film.roadView, -0.35, 0.5);
    look.yaw = U.dampAngle(look.yaw, yaw, k, dt); look.pitch = U.damp(look.pitch, U.clamp(pitch, -1, 1.2), k, dt);
    let need = 0.2;
    if (m !== 'orbit') for (const e of [D.see.hero, D.see.vill]) need = Math.max(need, Math.abs(e.sx) / 0.62, Math.abs(e.sy) / 0.62);
    look.fov = U.clamp(look.fov * (1 + (U.clamp(need, 0.5, 1.6) - 1) * 2.2 * dt), 20, 56);

    inp.yaw = look.yaw; inp.pitch = look.pitch; inp.fov = look.fov;
    const s = Math.sin(look.yaw), c = Math.cos(look.yaw);
    inp.f = -s * gx - c * gz; inp.r = c * gx - s * gz;
    return inp;
  }
  return { drive };
})();
