'use strict';
/* 화면 위 글자와 게이지 */
const Hud = (() => {
  const $ = (id) => document.getElementById(id), last = new Map();
  const text = (id, v) => { if (last.get(id) !== v) { last.set(id, v); $(id).textContent = v; } };
  const style = (id, k, v) => { const key = id + k; if (last.get(key) !== v) { last.set(key, v); $(id).style.setProperty(k, v); } };
  const flag = (id, c, v) => { const key = id + '.' + c; if (last.get(key) !== !!v) { last.set(key, !!v); $(id).classList.toggle(c, !!v); } };
  const again = (id, c) => { const e = $(id); e.classList.remove(c); void e.offsetWidth; e.classList.add(c); };

  // 콘티 그림: 어떤 구도를 원하는지 연필로 슥슥
  const man = (x, y, s = 1, flip = 1) => `<g transform="translate(${x} ${y}) scale(${s * flip} ${s})"><circle cx="0" cy="-15" r="4"/><path d="M0-11 2 0M1-8 10-11M1-8-7-4M2 0 9 6M2 0-4 9"/></g>`;
  const SKETCH = {
    clash: `${man(36, 38, 1.15)}${man(84, 38, 1.15, -1)}<path class="r" d="m60 14 4 11 11-4-6 9 11 5-11 4 5 10-10-5-4 11-4-11-10 5 5-10-11-4 11-5-6-9 11 4z"/><path d="M4 8h14M4 14h9M116 58h-14M116 52h-9"/>`,
    pierce: `<path d="M22 4h76v58H22zM30 12h9v8h-9zM30 28h9v8h-9zM81 12h9v8h-9zM81 28h9v8h-9zM30 45h9v8h-9zM81 45h9v8h-9z"/><path class="r" d="m60 12 5 9 10-3-3 10 9 4-9 5 4 10-10-3-6 9-5-9-11 3 4-10-9-5 9-4-3-10 10 3z"/>${man(60, 40, 0.8)}<path class="r" d="M60 50v13m-4-5 4 5 4-5"/>`,
    orbit: `${man(60, 36, 1.2)}<ellipse cx="60" cy="46" rx="44" ry="13"/><path class="r" d="M101 41l4 7-9 1"/><path d="M50 12c-3 6-3 14 0 22M70 12c3 6 3 14 0 22"/><rect class="r" x="10" y="37" width="12" height="9"/><path class="r" d="m22 40 5-3v9l-5-3"/>`,
    beam: `${man(24, 52, 1.05)}<path class="r" d="M36 44 92 18M36 50 97 24"/><circle class="r" cx="99" cy="17" r="9"/>${man(108, 22, 0.8, -1)}<path d="M4 62h112"/>`,
  };
  const COLOR = { 주인공: '#ff8a00', 흑막: '#7d22f5', 감독: '#e8281a', 스승님: '#5b6b92' };

  /* 리허설: 크롬은 처음 보는 모양의 판을 그릴 때 0.1~0.5초 멈춘다. 촬영 중에 그러지 않도록 불러오는 동안 노란 막 뒤에서 미리 입어 본다.
     한 벌은 보통 속도로 갈아입고, 두 벌은 느린 동작(.slow)으로 돌린다. 바쁠 때는 짧은 움직임이 통째로 건너뛰어지기 때문이다 */
  function suit(c) {
    const e = document.createElement('div'), q = (id) => e.querySelector('#' + id);
    e.className = c; e.inert = true; e.setAttribute('aria-hidden', 'true'); e.append($('hud').cloneNode(true), $('reel').cloneNode(true)); e.firstChild.style.display = 'block'; $('boot').before(e);
    const o = { e, q, put(id, v) { q(id).textContent = v; }, wear(id, c, now) { q(id).className = c; if (now) { void q(id).offsetWidth; q(id).className = `${c} ${now}`; } },
      card(id, c, now) { q('sketch').innerHTML = SKETCH[id]; o.put('cutTodo', '두 사람이 부딪히는 순간을 한 화면에'); o.wear('cut', c, now); },
      speak(who, line) { o.put('who', who); q('who').style.background = COLOR[who]; o.put('line', line); o.wear('talk', 'on', 'pop'); },
      lens() { e.classList.add('finder'); o.wear('stunt', 'on'); for (const [id, x, c] of [['tgA', 40, 'tg on ok'], ['tgB', 55, 'tg on']]) { o.wear(id, c); Object.assign(q(id).style, { width: '90px', height: '120px', transform: `translate(${x}vw, 40vh) translate(-50%, -50%)` }); } } };
    return o;
  }
  let a = null, slow = [];
  const LOOKS = [
    () => { a = suit(''); a.wear('call', 'on'); a.q('tip').innerHTML = '<b class="k">W A S D</b> 달리기, <b>왼쪽 클릭</b> 순간 가속'; a.wear('tip', 'on'); a.wear('mon', 'good'); a.speak('감독', '일단 뛰어! 놓치면 방송 사고야!'); },
    () => {
      a.put('call', '액션!'); a.wear('call', 'on', 'go'); a.card('clash', '', 'on in'); a.wear('mon', 'bad'); a.wear('arrow', 'on'); a.q('arrow').style.transform = 'translate(70vw, 40vh) translate(-50%, -50%)'; a.q('arrowTip').style.transform = 'rotate(0.7rad)'; a.wear('mark', 'on'); a.q('mark').style.transform = 'translate(50vw, 40vh) translate(-50%, -100%)';
      const b = suit('slow'), c = suit('slow'); slow = [b, c]; b.put('call', '액션!'); b.card('clash', '', 'on in'); b.wear('call', 'on', 'go'); b.speak('흑막', '이 속도를 따라올 자는 세상에 없다!'); b.e.classList.add('memory');
      c.q('cut').style.transition = 'none'; c.card('pierce', 'on hot'); c.wear('mon', 'good', ' '); c.lens(); c.wear('stamp', '', 'hit'); c.wear('tv', '', 'pop');
    },
    () => { a.lens(); a.card('pierce', 'on hot'); a.speak('주인공', '받아라아아아!!!'); },
    () => { a.put('stampSub', '정면 충돌'); a.wear('stamp', '', 'hit'); a.wear('tv', '', 'pop'); },
    () => { a.e.className = 'memory'; a.put('stampBig', 'NG'); a.wear('stamp', 'ng', 'hit'); a.wear('air', 'low'); a.wear('hp', 'low'); a.speak('스승님', '제자야. 싸울 때는 말이다…'); },
    () => { a.card('orbit', 'on', 'in'); a.speak('흑막', '이 속도를 따라올 자는 세상에 없다!'); },
    () => { a.card('beam', 'on'); a.q('hud').style.display = 'none'; a.q('reel').style.display = 'block'; a.wear('reelCard', '', 'pop'); },
  ];

  let sayKey = '', stampT = -9999, tipKey = '';
  const api = {
    $, text, style, flag, again, COLOR,
    show(name) { document.body.dataset.scene = name; },
    /** k번째 판을 입어 본다. 더 남았으면 true */
    dress(k) { if (LOOKS[k]) LOOKS[k](); return k < LOOKS.length - 1; },
    undress() { for (const o of [a, ...slow]) if (o) o.e.remove(); a = null; slow = []; },
    /** 방송 자막. 감독 무전은 방송에 나가지 않는다 */
    sub(line) { const on = !!line && line.who !== '감독'; flag('sub', 'on', on); if (on && last.get('subLine') !== line.text) { text('subWho', line.who); text('subLine', line.text); $('subWho').style.background = COLOR[line.who]; } },
    say(line) {
      const key = line ? line.who + line.text : '';
      if (key === sayKey) return false;
      sayKey = key; flag('talk', 'on', !!line);
      if (line) { text('who', line.who === '감독' ? '감독 무전' : line.who); text('line', line.text); $('who').style.background = COLOR[line.who]; again('talk', 'pop'); }
      return !!line;
    },
    tip(v) { if (v === tipKey) return; tipKey = v; flag('tip', 'on', !!v); if (v) $('tip').innerHTML = v; },
    cut(q, t) {
      if (performance.now() - stampT < 1500) return;                  // 도장이 찍힌 카드는 잠깐 남겨 둔다
      if (stampT > 0) { stampT = -9999; $('stamp').classList.remove('hit'); }   // 다 보여 준 도장은 떼고 카드만 움직인다. 둘이 겹쳐 움직이면 크롬이 따로 합치느라 멈칫한다
      flag('cut', 'on', !!q);
      if (!q) return;
      const s = q.s;
      if (last.get('cutId') !== s.id) { last.set('cutId', s.id); again('cut', 'in'); text('cutNo', '컷 ' + s.cut); text('cutTitle', s.title); text('cutTodo', s.todo); $('sketch').innerHTML = SKETCH[s.id]; }
      const left = Math.max(0, s.hit - t);
      if (s.turn) { text('cutTime', Math.min(100, Math.round(q.got * 100)) + '%'); style('cutBar', 'transform', `scaleX(${U.sat(q.got).toFixed(3)})`); }
      else { text('cutTime', left > 0.05 ? left.toFixed(1) + '초' : '지금!'); style('cutBar', 'transform', `scaleX(${U.sat(left / (s.hit - s.show)).toFixed(3)})`); }
      flag('cut', 'hot', !s.turn && left < 1.6);
    },
    stamp(ok, sub) { text('stampBig', ok ? 'OK' : 'NG'); text('stampSub', sub); flag('stamp', 'ng', !ok); again('stamp', 'hit'); if (ok) again('tv', 'pop'); flag('cut', 'hot', false); stampT = performance.now(); },
    gauges(D, R) {
      style('airFill', 'transform', `scaleX(${(D.air / 100).toFixed(3)})`); flag('air', 'low', D.air < 32); text('airText', D.air < 32 ? '방송 사고 직전' : '방송 중');
      style('hpFill', 'transform', `scaleX(${(R.hp / 100).toFixed(3)})`); flag('hp', 'low', R.hp < 28 || R.tired > 0); text('hpText', R.tired > 0 ? '탈진' : R.sitting ? '회복 중' : '체력');
      style('dashFill', 'transform', `scaleX(${(1 - R.dashCd / TUNE.dash.cooldown).toFixed(2)})`);
      text('tvNum', D.rating.toFixed(1)); text('monText', D.see.text); flag('mon', 'good', D.see.both); flag('mon', 'bad', !D.see.any);
    },
    /** 화면 밖에 있는 주인공들을 가리키는 화살표 */
    arrow(show, x, y, w, h, name) {
      flag('arrow', 'on', show);
      if (!show) return;
      const l = Math.hypot(x, y) || 1, k = Math.min((w / 2 - 74) / Math.max(1e-3, Math.abs(x / l)), (h / 2 - 96) / Math.max(1e-3, Math.abs(y / l)));
      $('arrow').style.transform = `translate(${w / 2 + (x / l) * k}px, ${h / 2 + (y / l) * k}px) translate(-50%, -50%)`;
      $('arrowTip').style.transform = `rotate(${Math.atan2(y, x)}rad)`; text('arrowText', name);
    },
    mark(show, x, y, label) { flag('mark', 'on', show); if (show) { $('mark').style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`; text('mark', label); } },
    /** 뷰파인더 안의 피사체 표시. at은 화면 위 자리(-1~1), tall은 촬영 영역의 높이(px) */
    target(id, o, on, at, tall) {
      const vis = on && !at.behind && Math.abs(o.sx) < 1.05 && Math.abs(o.sy) < 1.05;
      flag(id, 'on', vis); if (!vis) return;
      const s = Math.max(34, o.size * tall * 1.25);
      const e = $(id); e.style.transform = `translate(${(innerWidth / 2) * (1 + at.x)}px, ${(innerHeight / 2) * (1 - at.y)}px) translate(-50%, -50%)`; e.style.width = s * 0.8 + 'px'; e.style.height = s + 'px'; flag(id, 'ok', o.ok);
    },
    clock(sec) { const f = Math.floor((sec % 1) * 24), p = (n) => String(n).padStart(2, '0'); text('tc', `${p(Math.floor(sec / 60))}:${p(Math.floor(sec) % 60)}:${p(f)}`); text('tc2', `${p(Math.floor(sec / 60))}:${p(Math.floor(sec) % 60)}:${p(f)}`); },
    reset() { sayKey = tipKey = ' '; stampT = -9999; last.delete('cutId'); for (const id of ['talk', 'tip', 'cut', 'arrow', 'mark']) flag(id, 'on', false); $('stamp').classList.remove('hit'); },
  };
  return api;
})();
