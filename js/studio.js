'use strict';
/* 편집실: 찍은 판에서 장면을 골라 영상 파일(MP4)로 뽑습니다. 미리보기와 파일을 같은 코드(film)가 그려서 보이는 그대로 나옵니다. */
const Studio = (() => {
  const $ = Hud.$, T = Fight.T, FPS = 60;
  const INK = '#141b33', PAPER = '#fbfdff', SUN = '#ffc21a', RED = '#e8281a';
  const BIG = '"Black Han Sans", "Malgun Gothic", sans-serif', PEN = '"Nanum Pen Script", "Malgun Gothic", cursive', TEXT = '"IBM Plex Sans KR", "Malgun Gothic", sans-serif';
  let desk, take, leave, intro, cuts = [], todo = [], made = [], madeOf = null, run = null, busy = false, stop = false;

  // ── 장면 찾기 ───────────────────────────────────────────────
  const F = () => take.tape;
  /** 다시 찍기를 눌러 자리가 바뀐 곳 */
  const jump = (i) => { const a = F()[i - 1], b = F()[i]; return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 3; };
  /** 찍은 판에서 뽑을 만한 장면을 찾는다 */
  function scout() {
    const f = F(), at = (time) => desk.frameAt(f, time), out = [];
    const add = (name, cut, a, key, b, first, lead) => {          // first: 카메라맨을 찍을 때 먼저 써 볼 각도, lead: 방송 화면만 뽑을 때 여기 앞의 뛰어가는 부분을 뺀다
      a = Math.max(1, Math.floor(a)); b = Math.min(f.length - 1, Math.ceil(b)); key = U.clamp(Math.round(key), a, b);
      for (let i = key; i > a; i--) if (jump(i)) { a = i; break; }
      for (let i = key + 1; i <= b; i++) if (jump(i)) { b = i - 1; break; }
      if (b - a > 45) out.push({ name, cut, from: a, key, to: b, angle: desk.freeAngle(f, a, b, first), air: lead ? desk.steady(f, a, lead) : a, on: true });
    };
    // 벽 타기: 가장 오래 탄 곳. 뷰파인더로 찍으면서 탔으면 두 배로 쳐 준다
    let wall = null;
    for (let i = 0; i < f.length && f[i].t < T.charge; i++) { const a = i; let got = 0; while (i < f.length && f[i].state === 'wallrun') got += f[i++].finder ? 2 : 1; if (got > (wall ? wall.got : 12)) wall = { a, b: i, got }; }
    if (wall) { const c = (wall.a + wall.b) / 2, half = Math.max(95, (wall.b - wall.a) / 2 + 55); add('벽 타며 촬영', '008', c - half, c, f[Math.floor(c)].t < T.clash ? Math.min(c + half, at(T.clash - 1.7)) : c + half, 3); }

    const hit = at(T.clash); add('정면 충돌', '012', hit - 100, hit + 6, hit + 105, 0);
    const out0 = at(T.exit), come = take.shots[1].arrive, here = come === null ? -1 : at(come);
    add('건물 관통', '027', here > out0 - 190 ? Math.min(here - 70, out0 - 130) : out0 - 130, out0 + 12, at(28.8), 2, out0);       // 막 도착했으면 달려오는 것부터
    add('회상', '031', at(31.1), at(34.4), at(37.2), 1);

    // 회전샷: 주인공 둘레를 가장 많이 돈 5초
    const hero = Fight.HERO_SPOT, turn = (i) => Math.atan2(f[i].x - hero.x, f[i].z - hero.z); let spin = null;
    for (let i = at(T.charge + 0.3), end = at(55.6) - 300; i < end; i += 10) { let sum = 0; for (let k = i; k < i + 300; k += 5) sum += U.wrap(turn(k + 5) - turn(k)); sum = Math.abs(sum); if (!spin || sum > spin.sum) spin = { i, sum }; }
    if (spin) add('회전샷', '051', spin.i, spin.i + 150, spin.i + 300, 1);
    add('필살기', '058', at(55.7), at(57.6), at(61.2), 5);
    add('그런데 넌 누구냐', '064', at(T.notice - 0.62), at(T.notice + 1), f.length - 1, 4);
    return out.sort((a, b) => a.from - b.from);
  }

  /** 여는 카드 옆에서 달릴 구간: 계속 뛰면서 앞이 트인 곳을 찾는다 */
  function runUp() {
    const f = F(), n = OPEN * FPS, a = desk.frameAt(f, 0.4), end = desk.frameAt(f, 13) - n; let best = { at: a, angle: 1, got: -1 };
    for (const k of [1, 0, 3, 2]) {
      const good = []; for (let i = a; i < end + n; i += 6) good.push(jump(i) ? -9 : desk.roomy(f[i], k) ? (f[i].speed > 7 ? 1 : 0.5) : 0);
      for (let j = 0; a + j * 6 < end; j++) { let got = k < 2 ? 0.7 : 0; for (let q = j; q < j + n / 6; q++) got += good[q] || 0; if (got > best.got) best = { at: a + j * 6, angle: k, got }; }
    }
    return best;
  }

  const slowAt = (t) => { const s = Fight.slows.find(([, a, b]) => t >= a && t < b); return s ? s[3] : 1; };
  /** 한 장 뒤의 자리. 결정적인 순간에는 조금씩만 나아간다. q: { speed, step(이번에 흐른 전투 시간) } */
  function pace(c, at, q, dt) {
    const f = F(), i = Math.floor(at), want = slowAt(U.lerp(f[i].t, f[Math.min(i + 1, f.length - 1)].t, at - i));
    q.slow = want < 1; q.speed = U.damp(q.speed, want, want < q.speed ? 40 : 7, dt); q.step = dt * q.speed; return Math.min(c.to, at + q.step * 60);
  }
  const OPEN = 3.6, TITLE = 2.25, CLOSE = 4, DUSK = 0.7;         // 앞뒤 노란 카드의 길이, 제목이 나오는 때, 방송 화면만 뽑을 때 끝에서 어두워지는 시간(초)
  /** 방송 화면만 뽑는지. 무전, 컷 번호, 발소리, 노란 카드처럼 카메라맨 쪽에만 있는 것은 모두 뺀다 */
  const pure = (o) => o.view === 'air', start = (c, o) => (pure(o) ? c.air : c.from), size = (c, o) => (pure(o) ? c.m : c.n);
  /** 느린 화면까지 셈한 장 수 */
  function count(c, at) { const q = { speed: 1 }; let n = 0; while (at < c.to) { at = pace(c, at, q, 1 / FPS); n++; } return n; }

  // ── 영상 위 글자 ─────────────────────────────────────────────
  const pad = document.createElement('canvas'), g = pad.getContext('2d'); let sheet = null, shown = '', u = 1;       // u: 짧은 변 1080을 기준으로 한 크기
  function lay(w, h) {
    if (sheet && pad.width === w && pad.height === h) return; if (sheet) sheet.dispose();
    pad.width = w; pad.height = h; u = Math.min(w, h) / 1080; shown = ''; sheet = new THREE.CanvasTexture(pad); sheet.premultiplyAlpha = true; sheet.generateMipmaps = false; sheet.minFilter = THREE.LinearFilter;
  }
  const font = (size, face) => { g.font = `${face === TEXT ? 600 : 400} ${size * u}px ${face}`; }, wide = (text) => g.measureText(text).width;
  const slab = (x, y, w, h, r, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r * u); g.fill(); };
  const put = (text, x, y, color, side = 0) => { g.textAlign = ['left', 'center', 'right'][side * 2]; g.textBaseline = 'alphabetic'; g.fillStyle = color; g.fillText(text, x, y); };
  /** 색판 위의 글자. side: x가 왼쪽 끝(0)인지 가운데(0.5)인지 오른쪽 끝(1)인지 */
  function chip(text, x, y, size, face, back, color, side = 0) { font(size, face); const w = wide(text) + size * u, h = size * 1.5 * u; slab(x - w * side, y, w, h, 6, back); put(text, x - w * side + size * 0.5 * u, y + h * 0.5 + size * 0.36 * u, color); return h; }
  /** 톡 튀어나오는 크기. at초에 나타난다 */
  const pop = (age, at) => { const x = (age - at) / 0.24; return x < 0 ? 0 : x >= 1 ? 1 : x < 0.6 ? U.lerp(0.8, 1.06, x / 0.6) : U.lerp(1.06, 1, (x - 0.6) / 0.4); };
  const bump = (x, y, k, draw) => { if (k <= 0) return; g.save(); g.translate(x, y); g.scale(k, k); g.translate(-x, -y); draw(); g.restore(); };

  /** 대사: 방송에 나가는 말은 자막으로, 감독 말은 무전으로 */
  function speak(line, box, low, size) {
    const radio = line.who === '감독', room = box.w - 100 * u, rows = ['']; font(size, TEXT);
    for (const w of line.text.split(' ')) { const k = rows.length - 1, more = rows[k] ? `${rows[k]} ${w}` : w; if (rows[k] && wide(more) > room) rows.push(w); else rows[k] = more; }
    const step = size * 1.32 * u, x = box.x + box.w / 2, bottom = box.y + box.h - low, top = bottom - rows.length * step, most = Math.max(...rows.map(wide));
    if (radio) slab(x - most / 2 - 30 * u, top - 12 * u, most + 60 * u, rows.length * step + 26 * u, 8, 'rgba(20, 27, 51, 0.95)');
    rows.forEach((r, i) => { const y = top + step * (i + 0.78); if (!radio) { g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = size * 0.26 * u; g.strokeStyle = INK; g.strokeText(r, x, y); } put(r, x, y, '#fff', 0.5); });
    chip(radio ? '감독 무전' : line.who, x, top - size * (radio ? 1.02 : 0.98) * u, size * 0.58, TEXT, Hud.COLOR[line.who], '#fff', 0.5);
  }

  /** 노란 콘티 용지: 가로 영상은 왼쪽, 세로 영상은 아래쪽을 덮는다 */
  function paper(o, w, h) { g.fillStyle = SUN; g.beginPath(); for (const [x, y] of o.tall ? [[0, h * 0.425], [w, h * 0.385], [w, h], [0, h]] : [[0, 0], [w * 0.655, 0], [w * 0.6, h], [0, h]]) g.lineTo(x, y); g.fill(); }
  function opening(o, age, w, h) {
    paper(o, w, h); const x = (o.tall ? 84 : 116) * u, y = o.tall ? h * 0.425 : 0;
    if (age < TITLE) {                                            // 먼저 묻고, 한 박자 쉬고 답한다
      const s = o.tall ? 148 : 158, q = y + (o.tall ? 300 : 440) * u, a = q + s * 2.05 * u; font(s, PEN); put('Q. 이 애니에서', x, q, INK); put('누가 제일 빠른가요?', x + s * 0.62 * u, q + s * 0.98 * u, INK);
      bump(x + 420 * u, a, pop(age, 1.05), () => { font(o.tall ? 104 : 114, PEN); put('↳ 저걸 찍고 있는 카메라맨이요.', x, a, RED); });
    } else {
      const s = o.tall ? 84 : 86, q = y + (o.tall ? 210 : 270) * u, a = q + s * 1.22 * u, t = a + (o.tall ? 250 : 270) * u, z = o.tall ? 186 : 190; font(s, PEN); put('Q. 이 애니에서 누가 제일 빠른가요?', x, q, INK); put('↳ 저걸 찍고 있는 카메라맨이요.', x + s * 0.75 * u, a, INK);
      bump(x + 400 * u, t, pop(age, TITLE - 0.06), () => { font(z, BIG); put('카메라맨이', x - 6 * u, t, INK); put('제일 빠르다', x - 6 * u, t + z * 1.02 * u, INK); });
    }
  }
  function closing(o, age, w, h) {
    paper(o, w, h); const x = (o.tall ? 84 : 116) * u, top = o.tall ? h * 0.425 : 0, q = top + (o.tall ? 170 : 200) * u, wideRow = (o.tall ? 912 : 960) * u, high = 118 * u, first = q + 96 * u, list = desk.race(take.lead);
    font(o.tall ? 82 : 84, PEN); put('Q. 그래서 누가 제일 빨랐나요?', x, q, INK); font(32, TEXT); put('건물 관통 지점 도착 순서', x + 4 * u, q + 62 * u, INK);
    list.forEach(([name, how, gap], i) => bump(x + wideRow / 2, first + high * (i + 0.5), pop(age, [1.55, 1.0, 0.5][i]), () => {
      const y = first + high * i, me = name === '카메라맨', color = me ? SUN : INK, line = y + high * 0.66; if (me) slab(x - 14 * u, y + 5 * u, wideRow + 28 * u, high - 10 * u, 8, INK); else slab(x, y + high - 4 * u, wideRow, 4 * u, 0, INK);
      font(58, BIG); put(String(i + 1), x + 10 * u, line, color); put(name, x + 78 * u, line, color); const e = x + 78 * u + wide(name) + 26 * u; font(38, TEXT); put(how, e, line - 2 * u, color); font(54, BIG); put(gap, x + wideRow - 12 * u, line, color, 1);
    }));
    font(o.tall ? 64 : 60, BIG); put('카메라맨이 제일 빠르다', x, first + high * 3 + (o.tall ? 130 : 140) * u, INK);
  }

  /** 한 장에 얹을 글자. 바뀐 것이 없으면 다시 그리지 않는다. now: { open }, { close } 또는 { cut, name, age, say, dark } */
  function letter(o, now) {
    const w = pad.width, h = pad.height, key = JSON.stringify([now, o.view, o.tall]); if (key === shown) return; shown = key; g.clearRect(0, 0, w, h); sheet.needsUpdate = true;
    if (now.open !== undefined) return opening(o, now.open, w, h);
    if (now.close !== undefined) return closing(o, now.close, w, h);
    const two = o.view === 'both', half = two && !o.tall ? w / 2 : w, low = two && o.tall ? h / 2 : h, air = { x: 0, y: 0, w: half, h: low }, crew = two ? { x: w - half, y: h - low, w: half, h: low } : air;
    if (two) { g.fillStyle = INK; if (o.tall) g.fillRect(0, h / 2 - 4 * u, w, 8 * u); else g.fillRect(w / 2 - 4 * u, 0, 8 * u, h); }
    if (!o.words) return;
    const m = 34 * u, head = o.tall ? 120 * u : m;                // 세로 영상은 위아래를 앱 단추가 가리므로 넉넉히 비운다
    if (two) { chip('방송에 나간 화면', m, head, 36, BIG, PAPER, INK); chip('그때 카메라맨', o.tall ? m : w - m, o.tall ? h / 2 + m : m, 36, BIG, SUN, INK, o.tall ? 0 : 1); }
    if (now.say) { const radio = now.say.who === '감독'; speak(now.say, radio ? crew : air, o.tall && (radio || !two) ? 300 * u : 64 * u, two ? 46 : 56); }
    if (now.age < 1.75) {
      const y = two && o.tall ? h / 2 : head + 46 * u; g.globalAlpha = U.sat((1.75 - now.age) / 0.2);
      bump(w / 2, y, pop(now.age, 0), () => { font(54, BIG); const a = wide(now.name); font(30, TEXT); const b = wide(`컷 ${now.cut}`), all = a + b + 22 * u, x = w / 2 - all / 2; slab(x - 30 * u, y - 46 * u, all + 60 * u, 92 * u, 8, INK); put(`컷 ${now.cut}`, x, y + 16 * u, SUN); font(54, BIG); put(now.name, x + b + 22 * u, y + 19 * u, '#fff'); });
      g.globalAlpha = 1;
    }
    if (now.dark) { g.fillStyle = `rgba(0, 0, 0, ${now.dark})`; g.fillRect(0, 0, w, h); }
  }

  // ── 필름 돌리기 ──────────────────────────────────────────────
  const HUSH = { play() {}, beam() {}, muffle() {}, tune() {} }, nowhere = () => {};
  /** 필름을 from에 걸고, 몸과 머리카락이 제자리를 찾도록 조금 앞에서부터 조용히 돌려 둔다 */
  function thread(from, angle, rolls = 36) {
    let back = 0; while (back < rolls && from - back > 1 && !jump(from - back)) back++;
    const p = { take, angle, at: from - back, head: F()[from - back].yaw, fresh: true }, dt = 1 / FPS, roll = (to) => desk.playback(p, desk.wind(p, to, dt), dt, 0, { crew: [0, 0, 1, 1] }, 1, nowhere);
    Stage.clearDust(); for (let i = back; i < Math.min(24, rolls); i++) roll(p.at); while (p.at < from) roll(p.at + 1);
    return p;
  }
  /**
   * 장면들을 차례로 그려 나간다. next(흐른 시간)을 부를 때마다 한 장을 그리고 지금 장면의 이름을 내준다
   * o: { view, tall, words }, cards: 앞뒤 카드를 붙일지, print(카메라, 자리): 그리는 방법, ear: 소리를 낼 곳, w, h: 영상의 크기
   */
  function* film(list, cards, o, print, ear, w, h, fine) {
    const both = o.view === 'both', seats = both ? (o.tall ? { air: [0, 0.5, 1, 0.5], crew: [0, 0, 1, 0.5] } : { air: [0, 0, 0.5, 1], crew: [0.5, 0, 0.5, 1] }) : { [o.view]: [0, 0, 1, 1] }, asp = (w / h) * (both ? (o.tall ? 2 : 0.5) : 1);
    const pose = o.tall ? [0, 0.30, 74] : [0.32, 0, 50], air = pure(o); let dt = yield, p = null;              // 카드 옆에 서는 자리와 화각
    if (cards && !air) {
      p = thread(intro.at, intro.angle); p.fresh = true;
      for (let age = 0; age < OPEN - 1e-4; age += dt, dt = yield '여는 카드') {
        const s = desk.wind(p, p.at + dt * 60, dt, ear); ear.tune(desk.song(s.t)); for (const [at, name] of [[1.05, 'stamp'], [TITLE, 'big']]) if (age >= at && age - dt < at) ear.play(name);
        desk.solo(p, s, dt, print, ...pose, w, h); letter(o, { open: +Math.min(age, 2.6).toFixed(3) });
      }
    }
    for (const c of list) {
      const q = { speed: 1 }; let age = 0; p = thread(start(c, o), c.angle, fine ? 36 : 12); p.quiet = air; if (!air) ear.play('clap');
      while (p.at < c.to) {
        const to = pace(c, p.at, q, dt), s = desk.wind(p, to, q.step, ear), say = Fight.lines.find((l) => s.t >= l.t && s.t < l.t + l.dur && !(air && l.who === '감독')) || null; ear.muffle(q.slow); ear.tune(desk.song(s.t));
        desk.playback(p, s, q.step, dt, seats, asp, print, fine); letter(o, air ? { say } : { cut: c.cut, name: c.name, age: age > 0.24 && age < 1.55 ? 1 : +Math.min(age, 1.75).toFixed(3), say });
        age += dt; dt = yield c.name;
      }
      ear.beam(false); ear.muffle(false);
    }
    if (cards && air) for (let age = 0; age < DUSK - 1e-4; age += dt, dt = yield '마무리') { desk.playback(p, desk.wind(p, p.at, 0), dt, dt, seats, asp, print, fine); letter(o, { say: null, dark: +U.sat(age / (DUSK - 0.1)).toFixed(2) }); }
    if (cards && !air) {
      const n = F().length - 1; p = { take, angle: 0, at: n, head: F()[n].yaw, fresh: true }; const rest = { ...desk.wind(p, n, 0), speed: 0, vx: 0, vy: 0, vz: 0, state: 'ground', sitting: true, ev: null }, turn = p.head; Stage.clearDust(); ear.tune('rest');
      for (let i = 0; i < 24; i++) desk.solo(p, rest, 1 / FPS, nowhere, ...pose, w, h);
      for (let age = 0; age < CLOSE - 1e-4; age += dt, dt = yield '닫는 카드') {
        p.head = turn + Math.sin(0.4 + age * 0.12) * 0.5; for (const [at, name] of [[0.5, 'next'], [1, 'next'], [1.55, 'stamp']]) if (age >= at && age - dt < at) ear.play(name);
        desk.solo(p, rest, dt, print, ...pose, w, h); letter(o, { close: +Math.min(age, 1.9).toFixed(3) });
      }
    }
  }

  // ── 영상 만들기 ──────────────────────────────────────────────
  /** 이 컴퓨터가 할 수 있는 압축 방식. 소프트웨어 쪽을 먼저 쓴다. 속도는 비슷하고, 색 범위가 표준이라 어디서 틀어도 색이 같다 */
  async function codec(width, height) {
    const big = width * height > 3e6;
    for (const [profile, hardwareAcceleration, framerate] of [['6400', 'prefer-software', 60], ['6400', 'no-preference', 60], ['6400', 'no-preference', 30], ['4d00', 'no-preference', 60], ['42e0', 'no-preference', 60], ['42e0', 'no-preference', 30]]) {
      const c = { codec: `avc1.${profile}${big ? '34' : '2a'}`, width, height, framerate, bitrate: big ? 48e6 : 20e6, hardwareAcceleration, latencyMode: 'quality', avc: { format: 'avc' } };
      try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c; } catch (e) { /* 다음 방식으로 */ }
    }
    return null;
  }
  const pipe = new MessageChannel(), breathe = () => new Promise((r) => { pipe.port1.onmessage = r; pipe.port2.postMessage(0); });      // 다른 탭을 보고 있어도 느려지지 않는 쉼표
  /** 소리를 내지 않고 [시각, 할 일, 이름, 세기]로 적어 둔다 */
  function scribe() {
    const s = { now: 0, notes: [], songs: [], hot: false, dull: false, play(name, power) { s.notes.push([s.now, 'play', name, power]); }, beam(on) { if (on !== s.hot) s.notes.push([s.now, 'beam', (s.hot = on)]); }, muffle(on) { if (on !== s.dull) s.notes.push([s.now, 'muffle', (s.dull = on)]); },
      tune(name) { const last = s.songs[s.songs.length - 1]; if (last && last[0] === name) return; if (last) last[2] = s.now; s.songs.push([name, s.now, 0]); } };
    return s;
  }
  async function voice(notes, seconds) {
    if (!window.AudioEncoder || !window.OfflineAudioContext) return null;
    if (notes.songs.length) notes.songs[notes.songs.length - 1][2] = seconds;
    const wave = await Sound.bounce(seconds, (pen) => { for (const [at, what, a, b] of notes.notes) { pen.at(at); pen[what](a, b); } for (const [name, a, b] of notes.songs) if (name) pen.song(name, a, b); pen.fade(Math.max(0, seconds - 0.7), seconds); });
    const rate = wave.sampleRate, L = wave.getChannelData(0), R = wave.getChannelData(1); let peak = 0.01; for (const x of [L, R]) for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
    const gain = Math.min(1.4, 0.87 / peak); for (const x of [L, R]) for (let i = 0; i < x.length; i++) x[i] *= gain;             // 가장 큰 폭발이 찢어지지 않을 만큼까지 키운다
    for (const [kind, name, bitrate, step] of [['aac', 'mp4a.40.2', 192000, 1024], ['opus', 'opus', 160000, 960]]) {
      const c = { codec: name, sampleRate: rate, numberOfChannels: 2, bitrate }; try { if (!(await AudioEncoder.isConfigSupported(c)).supported) continue; } catch (e) { continue; }
      const chunks = []; let setup = null, bad = null; const enc = new AudioEncoder({ output(k, m) { const data = new Uint8Array(k.byteLength); k.copyTo(data); chunks.push({ data, at: chunks.length * step }); if (m && m.decoderConfig && m.decoderConfig.description) setup = new Uint8Array(m.decoderConfig.description); }, error(e) { bad = e; } });
      enc.configure(c);
      for (let i = 0; i < L.length; i += rate) { const n = Math.min(rate, L.length - i), data = new Float32Array(n * 2); data.set(L.subarray(i, i + n)); data.set(R.subarray(i, i + n), n); const a = new AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / rate) * 1e6), data }); enc.encode(a); a.close(); }
      await enc.flush(); enc.close(); if (bad) throw bad;
      return { chunks: chunks.filter((k) => k.at < seconds * rate), rate, step, kind, setup, bitrate };
    }
    return null;
  }

  /** 영상 한 편: 한 장씩 그려 압축하고 소리를 입혀 묶는다. tell(장면 이름)은 한 장이 끝날 때마다 불린다 */
  async function bake(f, o, tell) {
    const k = o.big ? 2 : 1, W = (o.tall ? 1080 : 1920) * k, H = (o.tall ? 1920 : 1080) * k, fat = o.big || Stage.shared ? 1 : 1.5, setup = await codec(W, H); if (!setup) throw new Error('codec');
    const R = Stage.renderer, gl = R.getContext(), size = W * H * 1.5, flat = { depthBuffer: false, generateMipmaps: false }, shot = new THREE.WebGLRenderTarget(W * fat, H * fat, flat), out = new THREE.WebGLRenderTarget(W / 4, H * 1.5, { ...flat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), bytes = new Uint8Array(size);
    const color = { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false }, chunks = [], wait = []; let conf = null, bad = null, n = 0, last = 0;
    const enc = new VideoEncoder({ output(c, m) { const data = new Uint8Array(c.byteLength); c.copyTo(data); chunks.push({ data, at: Math.round((c.timestamp * FPS) / 1000), key: c.type === 'key' }); if (m && m.decoderConfig) conf = m.decoderConfig; }, error(e) { bad = e; } }); enc.configure(setup);
    // 그림은 두 장 뒤에 거둔다. 바로 읽으면 그래픽 장치가 다 그릴 때까지 멍하니 기다리게 된다
    const nets = [0, 1, 2].map(() => { const b = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, size, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); return b; });
    const pull = () => { const i = wait.shift(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, nets[i % 3]); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, bytes); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); const v = new VideoFrame(bytes, { format: 'NV12', codedWidth: W, codedHeight: H, timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS), colorSpace: color }); enc.encode(v, { keyFrame: i % (FPS * 2) === 0 }); v.close(); };
    const ear = scribe(), roll = film(f.clips, f.cards, o, (cam, seat) => Stage.print(cam, shot, seat), ear, W, H, true);
    try {
      lay(W, H); roll.next();
      for (;;) {
        ear.now = n / FPS; const now = roll.next(1 / FPS); if (now.done || stop) break; if (bad) throw bad; if (gl.isContextLost()) throw new Error('lost');
        Post.separate(shot, sheet, out, W, H); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, nets[n % 3]); gl.readPixels(0, 0, W / 4, H * 1.5, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.flush(); wait.push(n++);
        if (wait.length > 2) pull();
        if (performance.now() - last > 120) { last = performance.now(); show(shot); }      // 만드는 모습을 보여 준다
        tell(now.value); await breathe(); while (enc.encodeQueueSize > 6 && !bad && !stop) await new Promise((r) => { enc.addEventListener('dequeue', r, { once: true }); setTimeout(r, 200); });
      }
      if (stop) return null; while (wait.length) pull();
      await enc.flush(); if (bad) throw bad; tell('소리 입히는 중');
      const audio = await voice(ear, n / FPS); if (stop) return null;
      const blob = Mp4.pack({ chunks, rate: FPS * 1000, step: 1000, width: W, height: H, setup: new Uint8Array(conf.description), color: conf.colorSpace && conf.colorSpace.matrix ? conf.colorSpace : color }, audio);
      return { name: `카메라맨이 제일 빠르다 - ${f.name}${{ both: '', air: ' 방송 화면', crew: ' 카메라맨' }[o.view]}${o.tall ? ' 세로' : ''}.mp4`, title: f.name, blob, url: URL.createObjectURL(blob), seconds: n / FPS, W, H, mute: !audio, saved: false };
    } finally {
      if (enc.state !== 'closed') enc.close(); roll.return(); for (const b of nets) gl.deleteBuffer(b); shot.dispose(); out.dispose();
    }
  }

  // ── 화면 ───────────────────────────────────────────────────
  const value = (name) => document.querySelector(`#opts input[name=${name}]:checked`).value, chosen = () => cuts.filter((c) => c.on);
  const options = () => ({ view: value('view'), tall: value('shape') === 'tall', words: value('words') === 'on', apart: value('files') === 'apart', big: value('size') === 'big' });
  const long = (s) => (s < 60 ? `${Math.max(1, Math.round(s))}초` : `${Math.floor(Math.round(s) / 60)}분 ${Math.round(s) % 60}초`), heavy = (b) => `${b < 1e7 ? (b / 1e6).toFixed(1) : Math.round(b / 1e6)}MB`;
  const plan = (o, list) => (o.apart ? list.map((c) => ({ name: c.name, clips: [c], cards: false })) : [{ name: list.length > 1 ? '명장면 모음' : list[0].name, clips: list, cards: o.words }]);
  const frames = (f, o) => f.clips.reduce((a, c) => a + size(c, o), 0) + (f.cards ? (pure(o) ? DUSK : OPEN + CLOSE) * FPS : 0);
  const stepTo = (name) => { $('studio').dataset.step = name; };
  /** 미리보기 자리. 화면 픽셀, 왼쪽 아래 기준 */
  function spot() { const r = $('pane').getBoundingClientRect(); return { x: r.left, y: innerHeight - r.bottom, w: r.width, h: r.height }; }

  /** 고른 것이 바뀌면 미리보기를 처음부터 다시 튼다 */
  function change() {
    const o = options(), list = chosen(); run = null; $('pane').classList.toggle('tall', o.tall); $('cook').disabled = !list.length || !window.VideoEncoder; $('every').textContent = list.length === cuts.length ? '모두 빼기' : '모두 고르기'; for (const c of cuts) c.tag.textContent = long(size(c, o) / FPS);
    if (!window.VideoEncoder) $('guess').textContent = '영상 만들기는 크롬이나 엣지에서 할 수 있어요.';
    else if (!list.length) $('guess').textContent = '넣을 장면을 하나 이상 골라 주세요.';
    else { const s = plan(o, list).reduce((a, f) => a + frames(f, o), 0) / FPS; $('guess').textContent = `${o.apart && list.length > 1 ? `${list.length}개, 모두 ` : ''}약 ${long(s)}, ${heavy((s * (o.big ? 48 : 20) * 1e6) / 8)} 안팎`; }
  }
  /** 장면마다 필름 한 칸 */
  function strip() {
    const box = $('cuts'); for (const e of box.querySelectorAll('.cut')) e.remove();
    for (const c of cuts) {
      const e = document.createElement('label'), i = document.createElement('input'), p = document.createElement('canvas'), b = document.createElement('b'), s = document.createElement('span');
      e.className = 'cut'; i.type = 'checkbox'; i.checked = c.on; p.width = 320; p.height = 180; b.textContent = c.name; i.addEventListener('change', () => { c.on = i.checked; change(); }); e.title = c.name; e.append(i, p, b, s); $('every').before(e); c.box = i; c.pic = p; c.tag = s;
    }
  }
  let tiny = null, screen = null;
  function thumb(c) {
    const w = 320, h = 180, p = thread(c.key, c.angle, 14), px = new Uint8Array(w * h * 4), pic = new ImageData(w, h); tiny = tiny || new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
    desk.playback(p, desk.wind(p, c.key, 0), 0, 0, { air: [0, 0, 1, 1] }, 16 / 9, (cam, seat) => Stage.print(cam, tiny, seat)); Stage.renderer.readRenderTargetPixels(tiny, 0, 0, w, h, px);
    for (let y = 0; y < h; y++) pic.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); c.pic.getContext('2d').putImageData(pic, 0, 0);
  }

  /** 매 프레임: 필름 칸의 그림을 하나씩 채우고, 다 채우면 고른 장면을 미리 튼다 */
  function frame(dt) {
    if (busy) return; Stage.blank(20, 27, 51); if (!take || $('studio').dataset.step !== 'pick') return;
    if (todo.length) return thumb(todo.shift());
    const list = chosen(); if (!list.length) return;
    const r = spot(), o = options(), k = Math.min(2, devicePixelRatio || 1), w = Math.max(2, Math.round(r.w * k)), h = Math.max(2, Math.round(r.h * k)), fat = Stage.shared ? 1 : k > 1.2 ? 1.25 : 2; if (r.w < 40) return; lay(w, h);
    if (!screen || screen.width !== Math.round(w * fat) || screen.height !== Math.round(h * fat)) { if (screen) screen.dispose(); screen = new THREE.WebGLRenderTarget(Math.round(w * fat), Math.round(h * fat), { depthBuffer: false }); }
    if (!run) { run = film(list, o.words && !o.apart, o, (cam, seat) => Stage.print(cam, screen, seat), HUSH, w, h, false); run.next(); }
    if (run.next(dt).done) run = null; else show(screen);
  }
  /** 그린 그림과 글자를 미리보기 자리에 붙인다 */
  function show(shot) { const r = spot(); Stage.blank(20, 27, 51); Post.paste(shot.texture, r.x, r.y, r.w, r.h); Post.paste(sheet, r.x, r.y, r.w, r.h); }

  async function cook() {
    const o = options(), list = chosen(); if (busy || !list.length) return; const files = plan(o, list), all = files.reduce((a, f) => a + frames(f, o), 0), was = Post.name; let n = 0, t0 = 0, drawn = 0;
    clear(); busy = true; stop = false; run = null; stepTo('cook'); $('halt').focus({ preventScroll: true }); $('doneBar').style.transform = 'scaleX(0)'; $('doing').textContent = '장비 챙기는 중'; $('left').textContent = '';
    const tell = (name) => {
      n++; if (n === 40) t0 = performance.now(); const now = performance.now(); if (now - drawn < 200 && name !== '소리 입히는 중') return; drawn = now;
      $('doing').textContent = name === '소리 입히는 중' ? name : `${name} 만드는 중`; $('doneBar').style.transform = `scaleX(${U.sat(n / all).toFixed(3)})`;
      $('left').textContent = `${Math.min(99, Math.floor((n / all) * 100))}%${n > 100 ? `, ${long((((now - t0) / (n - 40)) * Math.max(0, all - n)) / 1000 + 1)} 남음` : ''}`;
    };
    try {
      await new Promise((r) => setTimeout(r, 60)); Stage.quality('high'); Stage.free('full');
      for (const f of files) { const v = await bake(f, o, tell); if (stop) break; made.push(v); }
      madeOf = take; if (made.length) serve(); else stepTo('pick');
    } catch (e) { console.error(e); if (made.length) serve(); else { stepTo('pick'); $('guess').textContent = e.message === 'codec' ? '이 브라우저로는 이 크기의 영상을 만들 수 없어요. 크롬이나 엣지에서 열어 주세요.' : '만들다가 멈췄어요. 1080p로 다시 해 보세요.'; } }
    finally { Stage.quality(was); Stage.free(); busy = false; run = null; }
  }

  function clear() { const v = $('play'); v.pause(); v.removeAttribute('src'); v.load(); for (const m of made) URL.revokeObjectURL(m.url); made = []; }
  /** 다 만든 영상을 보여 주고 저장하게 한다 */
  function serve() {
    stepTo('done'); const box = $('files'); box.textContent = '';
    for (const m of made) {
      const li = document.createElement('li'), see = document.createElement('button'), s = document.createElement('button'), em = document.createElement('em');
      see.className = 'see'; see.textContent = m.title; em.textContent = `${long(m.seconds)}, ${heavy(m.blob.size)}`; see.append(em); s.className = 'main'; s.textContent = m.saved ? '저장됨' : '저장'; m.button = s; m.see = see;
      see.addEventListener('click', () => watch(m)); s.addEventListener('click', () => save(m)); li.append(see, s); box.append(li);
    }
    $('saveNote').textContent = made.some((m) => m.mute) ? '이 브라우저는 소리를 넣지 못해서 그림만 담았어요.' : ''; watch(made[0]); made[0].button.focus({ preventScroll: true });
  }
  function watch(m) { const v = $('play'); $('pane').classList.toggle('tall', m.H > m.W); if (v.src !== m.url) v.src = m.url; for (const k of made) k.see.setAttribute('aria-pressed', k === m); }

  let saver = null;
  /** claude.ai 안에서는 페이지가 파일을 바로 내려받지 못해서 저장 기능을 빌려 쓴다 */
  const borrow = () => (saver = saver || (window.claude && window.claude.use ? window.claude.use('downloads').catch(() => null) : null));
  async function save(m) {
    const say = (text) => { $('saveNote').textContent = text; }, done = () => { m.saved = true; m.button.textContent = '저장됨'; };
    if (!borrow()) { const a = document.createElement('a'); a.href = m.url; a.download = m.name; document.body.append(a); a.click(); a.remove(); done(); return say('내려받기 폴더에 저장했어요.'); }
    m.button.disabled = true; say('저장할 곳을 묻고 있어요.');
    try { const d = await borrow(); if (!d) { saver = null; return say('여기서는 저장할 수 없어요. 잠시 뒤에 다시 눌러 보세요.'); } await d.save({ filename: m.name, data: m.blob }); done(); say('저장했어요.'); }
    catch (e) { say({ declined: '저장을 취소했어요. 다시 누르면 다시 물어봐요.', rate_limited: '조금 뒤에 다시 눌러 주세요.', too_large: '파일이 너무 커요. 장면마다 따로 만들거나 1080p로 만들어 보세요.', host_unavailable: '이 앱에서는 저장할 수 없어요. 컴퓨터의 크롬이나 엣지에서 열어 주세요.' }[e && e.code] || '저장하지 못했어요. 다시 눌러 보세요.'); }
    finally { m.button.disabled = false; }
  }

  /** d: main.js가 빌려주는 도구, back: 나갈 때 부를 일 */
  async function open(d, back) {
    desk = d; leave = back; borrow(); $('sizes').hidden = Stage.shared; if (Stage.shared) document.querySelector('#opts input[value=full]').checked = true;
    const had = take; take = null; run = null; stepTo('load'); $('loading').textContent = '필름 거는 중';
    const got = await desk.fetchTake((k) => { $('loading').textContent = `자동 촬영으로 한 판 찍어 오는 중 ${Math.round(k * 100)}%`; return new Promise((r) => setTimeout(r)); }); take = got;
    if (got !== had) { intro = runUp(); cuts = scout(); for (const c of cuts) { c.n = count(c, c.from); c.m = c.air === c.from ? c.n : count(c, c.air); } strip(); }
    todo = got !== had ? [...cuts] : []; $('studioNote').textContent = got.auto ? '아직 찍은 판이 없어서 자동 촬영으로 한 판 찍어 왔어요. 넣을 장면을 고르세요.' : '방금 찍은 판에서 넣을 장면을 고르세요.';
    change(); if (made.length && madeOf === got) serve(); else stepTo('pick');
  }
  function wire() {
    const on = (id, fn) => $(id).addEventListener('click', () => { Sound.wake(); Sound.play('ui'); fn(); });
    on('cook', cook); on('halt', () => { stop = true; }); on('redo', () => { $('play').pause(); change(); stepTo('pick'); });
    on('every', () => { const all = chosen().length < cuts.length; for (const c of cuts) c.on = c.box.checked = all; change(); });
    for (const id of ['leave', 'leave2']) on(id, () => { $('play').pause(); run = null; leave(); });
    $('opts').addEventListener('change', change);
    $('play').addEventListener('play', () => Sound.tune(null)); $('play').addEventListener('pause', () => { if (document.body.dataset.scene === 'studio') Sound.tune('rest'); });      // 만든 영상을 보는 동안에는 배경음악을 끈다
  }
  return { open, frame, wire };
})();
