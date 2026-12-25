'use strict';
/* 소리: 음원 파일 없이 전부 코드로 만들어 냅니다. */
const Sound = (() => {
  let ac = null, master, music, tone2, fx, noiseBuf, on = true, song = null, step = 0, next = 0, beamNode = null, when = null;   // when: 영상에 넣을 소리를 적을 때의 시각. 평소에는 비워 둔다
  const clock = () => (when === null ? ac.currentTime : when);
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  /** 소리가 지나는 길: 음악과 효과음 → 전체 음량 → 리미터 → 스피커(또는 영상 파일) */
  function wire(to) {
    ac = to;
    const limit = ac.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 6;
    const out = ac.createGain(); out.gain.value = 0.76; limit.connect(out); out.connect(ac.destination);   // 큰 폭발에서도 찢어지지 않게 여유를 둔다
    master = ac.createGain(); master.gain.value = on ? 0.8 : 0; master.connect(limit);
    tone2 = ac.createBiquadFilter(); tone2.type = 'lowpass'; tone2.frequency.value = 16000; tone2.connect(master);
    music = ac.createGain(); music.gain.value = 0.62; music.connect(tone2);
    fx = ac.createGain(); fx.gain.value = 0.75; fx.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function build() {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    wire(new A()); setInterval(pump, 45);
  }
  function wake() { try { if (!ac) build(); if (ac && ac.state === 'suspended') ac.resume().catch(() => {}); } catch (e) { ac = null; } }

  /** 음 하나: 주파수 a에서 b로 미끄러진다 */
  function tone(a, b, len, vol, o = {}) {
    if (!ac) return;
    const t = (o.at || clock()) + (o.wait || 0), s = ac.createOscillator(), g = ac.createGain();
    s.type = o.type || 'sine'; s.frequency.setValueAtTime(Math.max(20, a), t); s.frequency.exponentialRampToValueAtTime(Math.max(20, b), t + len); if (o.bend) s.detune.value = o.bend;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.attack || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    let end = g;
    if (o.cut) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.cut; g.connect(f); end = f; }
    s.connect(g); end.connect(o.to || fx); s.start(t); s.stop(t + len + 0.03);
  }
  /** 바람 소리, 파열음 */
  function hiss(a, b, len, vol, o = {}) {
    if (!ac) return;
    const t = (o.at || clock()) + (o.wait || 0), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = o.type || 'bandpass'; f.Q.value = o.q || 1; f.frequency.setValueAtTime(a, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, b), t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.attack || 0.003)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f); f.connect(g); g.connect(o.to || fx); s.start(t, Math.random() * 0.5); s.stop(t + len + 0.03);
  }

  const sfx = {
    step: (p = 1) => hiss(900, 300, 0.05, 0.1 * p, { q: 0.8 }),
    jump: () => { tone(230, 480, 0.13, 0.13, { type: 'triangle' }); hiss(700, 1800, 0.12, 0.1); },
    jump2: () => { tone(330, 720, 0.14, 0.14, { type: 'triangle' }); hiss(1200, 2800, 0.14, 0.12); },
    land: (p = 1) => { tone(130, 45, 0.14, 0.4 * p); hiss(500, 160, 0.12, 0.25 * p, { type: 'lowpass' }); },
    dash: () => { hiss(500, 5200, 0.26, 0.42, { q: 1.6 }); tone(160, 60, 0.2, 0.3); },
    slide: () => hiss(2400, 700, 0.5, 0.17, { q: 0.7 }),
    wall: () => hiss(1500, 2600, 0.16, 0.16),
    vault: () => { hiss(600, 1500, 0.12, 0.17); tone(180, 120, 0.08, 0.16, { type: 'triangle' }); },
    bounce: () => { tone(120, 620, 0.32, 0.38, { type: 'triangle' }); hiss(400, 1600, 0.2, 0.14); },
    hurt: () => { tone(300, 70, 0.24, 0.36, { type: 'square', cut: 1200 }); hiss(1800, 300, 0.2, 0.35); },
    tired: () => { for (let i = 0; i < 4; i++) hiss(700, 1300, 0.22, 0.12, { wait: i * 0.42, attack: 0.09 }); },
    spark: () => { hiss(2600, 700, 0.05, 0.11, { q: 0.8 }); tone(240, 90, 0.05, 0.1); },
    hit: () => { tone(190, 42, 0.2, 0.42); hiss(2200, 260, 0.16, 0.32); },
    big: () => { tone(120, 26, 0.9, 0.95); hiss(4200, 90, 0.9, 0.62, { type: 'lowpass' }); tone(480, 60, 0.3, 0.22, { type: 'sawtooth', cut: 1500 }); },
    whoosh: () => hiss(400, 3600, 0.4, 0.24, { q: 1.4 }),
    glass: () => { for (let i = 0; i < 12; i++) tone(1800 + Math.random() * 3600, 1400 + Math.random() * 2400, 0.16, 0.05, { type: 'triangle', wait: Math.random() * 0.5 }); },
    pop: () => { tone(900, 1900, 0.09, 0.15); hiss(3000, 6000, 0.1, 0.12); },
    next: () => tone(1250, 1250, 0.07, 0.06, { type: 'square', cut: 3000 }),
    stray: () => { for (let i = 0; i < 3; i++) tone(980, 980, 0.07, 0.1, { type: 'square', cut: 3200, wait: i * 0.12 }); },
    boom: () => { tone(150, 32, 0.45, 0.6); hiss(2600, 120, 0.42, 0.42, { type: 'lowpass' }); },
    burst: () => { tone(90, 22, 2.1, 1); hiss(6200, 60, 2.2, 0.9, { type: 'lowpass' }); tone(60, 30, 1.6, 0.5, { type: 'sawtooth', cut: 400 }); },
    stamp: () => { tone(170, 60, 0.12, 0.6); hiss(1300, 300, 0.07, 0.42); tone(1047, 1047, 0.13, 0.13, { type: 'triangle', wait: 0.1 }); tone(1568, 1568, 0.28, 0.13, { type: 'triangle', wait: 0.19 }); },
    ng: () => { tone(180, 172, 0.42, 0.26, { type: 'sawtooth', cut: 900 }); tone(127, 122, 0.42, 0.24, { type: 'sawtooth', cut: 900 }); },
    cut: () => { tone(1320, 1320, 0.06, 0.09, { type: 'triangle' }); tone(1760, 1760, 0.12, 0.09, { type: 'triangle', wait: 0.07 }); },
    radio: () => { hiss(2400, 2200, 0.09, 0.13, { q: 3 }); tone(1500, 1500, 0.03, 0.04, { type: 'square', wait: 0.09 }); },
    clap: () => { hiss(2600, 900, 0.05, 0.8, { q: 0.6 }); hiss(1500, 500, 0.12, 0.34, { wait: 0.01 }); },
    rec: () => { tone(1980, 1980, 0.05, 0.07); tone(2640, 2640, 0.06, 0.07, { wait: 0.06 }); },
    warn: () => { for (let i = 0; i < 3; i++) tone(740, 740, 0.1, 0.14, { type: 'square', cut: 2200, wait: i * 0.17 }); },
    crow: () => { for (const w of [0, 0.42]) { tone(760, 500, 0.27, 0.13, { type: 'sawtooth', cut: 1900, wait: w, attack: 0.04 }); tone(740, 470, 0.27, 0.1, { type: 'square', cut: 1600, wait: w, attack: 0.04 }); } },
    breeze: () => { for (const [wait, f, v] of [[0, 420, 0.3], [1.3, 560, 0.24], [2.7, 390, 0.3]]) hiss(f, f * 1.7, 2.4, v, { wait, q: 1.3, attack: 0.9 }); },
    over: () => tone(1000, 1000, 1.5, 0.12),
    ui: () => tone(660, 880, 0.07, 0.12, { type: 'triangle' }),
  };
  const play = (name, power) => { if (ac && on && sfx[name]) sfx[name](power); };

  function beam(active) {
    if (!ac || !!beamNode === active) return; const t = clock();
    if (!active) { const b = beamNode; beamNode = null; b.g.gain.setTargetAtTime(0.0001, t, 0.09); b.s.forEach((s) => s.stop(t + 0.6)); return; }
    const g = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1700; g.gain.value = 0.0001; g.gain.setTargetAtTime(0.32, t, 0.05); f.connect(g); g.connect(fx);
    const s = [55, 55.7, 110.4].map((h) => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = h; o.connect(f); o.start(t); return o; });
    const n = ac.createBufferSource(); n.buffer = noiseBuf; n.loop = true; n.connect(f); n.start(t); s.push(n); beamNode = { g, s };
  }

  // ── 배경음악 ────────────────────────────────────────────────
  const M = (o) => ({ ...o, to: music });
  const kick = (at, v = 0.9) => tone(150, 42, 0.17, v, M({ at }));
  const snare = (at, v = 0.42) => { hiss(1900, 900, 0.15, v, M({ at, q: 0.6 })); tone(230, 130, 0.09, v * 0.7, M({ at, type: 'triangle' })); };
  const hat = (at, v = 0.13) => hiss(8200, 7600, 0.035, v, M({ at, type: 'highpass' }));
  const LEAD = [76, 0, 0, 76, 0, 74, 0, 72, 74, 0, 0, 76, 0, 0, 69, 0, 72, 0, 0, 72, 0, 71, 0, 69, 71, 0, 0, 72, 0, 0, 65, 0, 74, 0, 0, 74, 0, 72, 0, 71, 72, 0, 0, 74, 0, 0, 79, 0, 76, 0, 0, 0, 0, 0, 79, 0, 81, 0, 79, 0, 76, 0, 74, 0];
  const ROOT = [45, 41, 43, 40], THIRD = [3, 4, 4, 3];
  function fight(n, at, hot) {
    const s = n % 16, bar = Math.floor(n / 16) % 4, r = ROOT[bar], long = Math.floor(n / 64) % 2;
    if (s % 8 === 0 || s === 6 || (hot && s % 4 === 0) || s === 11) kick(at); if (s % 8 === 4) snare(at); if (s % 2 === 0) hat(at, s % 4 ? 0.16 : 0.09); if (bar === 3 && s > 11) snare(at, 0.2 + (s - 12) * 0.07);
    if (s % 2 === 0) tone(hz(r + (s % 4 === 2 ? 12 : 0)), hz(r + (s % 4 === 2 ? 12 : 0)), 0.15, 0.5, M({ at, type: 'sawtooth', cut: 620 }));
    if (s === 0 || s === 6) for (const k of [0, THIRD[bar], 7]) tone(hz(r + 12 + k), hz(r + 12 + k), 0.3, 0.11, M({ at, type: 'sawtooth', cut: 1900, attack: 0.01 }));
    const m = LEAD[n % 64]; if (m) for (const b of [-7, 7]) tone(hz(m), hz(m), 0.24, 0.14, M({ at, type: 'sawtooth', cut: 3000, bend: b, attack: 0.008 }));
    if (hot && s % 2) tone(hz(r + 36 + [0, 7, 12, 7][(s >> 1) % 4]), hz(r + 36), 0.07, 0.06, M({ at, type: 'square', cut: 3600 }));
  }
  const BOX = [[65, 69, 72, 76, 72, 69], [67, 71, 74, 79, 74, 71], [64, 67, 71, 76, 71, 67], [69, 72, 76, 81, 76, 72]], TUNE_ = [84, 0, 0, 83, 0, 0, 79, 0, 0, 0, 76, 0, 77, 0, 0, 76, 0, 0, 72, 0, 0, 0, 0, 0];
  const songs = {
    fight: { bpm: 172, play: (n, at) => fight(n, at, false) },
    charge: { bpm: 186, play: (n, at) => { fight(n, at, true); if (n % 32 === 0) hiss(400, 5200, 2.4, 0.16, M({ at, q: 2, attack: 1.8 })); } },
    flash: { bpm: 104, play: (n, at) => { const b = BOX[Math.floor(n / 6) % 4], m = b[n % 6]; tone(hz(m), hz(m), 1.1, 0.2, M({ at, type: 'triangle' })); tone(hz(m + 12), hz(m + 12), 0.7, 0.05, M({ at })); const l = TUNE_[n % 24]; if (l) { tone(hz(l), hz(l), 1.6, 0.22, M({ at })); tone(hz(l), hz(l), 1.2, 0.07, M({ at, wait: 0.28 })); } } },
    rest: { bpm: 108, play: (n, at) => { const c = [[48, 64, 67, 71], [45, 60, 64, 67], [50, 60, 65, 69], [43, 59, 65, 67]][Math.floor(n / 16) % 4], s = n % 16; if (s === 0 || s === 10) tone(hz(c[0]), hz(c[0]), 0.4, 0.36, M({ at, type: 'triangle' })); if (s === 3 || s === 6 || s === 12) for (const m of c.slice(1)) tone(hz(m), hz(m), 0.3, 0.1, M({ at, type: 'triangle' })); if (s % 4 === 2) hat(at, 0.07); if (s % 8 === 4) hiss(1500, 1200, 0.04, 0.12, M({ at, q: 3 })); const l = [79, 0, 0, 76, 0, 0, 74, 0, 72, 0, 0, 0, 0, 0, 0, 0][s]; if (l && Math.floor(n / 16) % 2 === 0) tone(hz(l), hz(l), 0.35, 0.12, M({ at })); } },
  };
  function pump() {
    if (!ac || !song || !on || ac.state !== 'running') return;
    if (next < ac.currentTime - 0.2) next = ac.currentTime + 0.05;
    while (next < ac.currentTime + 0.17) { songs[song].play(step++, next); next += 60 / songs[song].bpm / 4; }
  }
  function tune(name) { if (song === name) return; song = name; step = 0; if (ac) next = ac.currentTime + 0.06; }
  /** 느린 화면에서는 음악을 물속처럼 먹먹하게 */
  function muffle(k) { if (ac) tone2.frequency.setTargetAtTime(k ? 520 : 16000, clock(), 0.05); }
  function mute(v) { on = !v; if (ac) master.gain.setTargetAtTime(on ? 0.8 : 0, ac.currentTime, 0.02); return !on; }

  /** 영상에 넣을 소리. write가 pen.at(초)으로 시각을 옮겨 가며 적으면 한꺼번에 계산해 준다. 지금 나고 있는 게임 소리와는 섞이지 않는다 */
  function bounce(seconds, write) {
    const off = new OfflineAudioContext(2, Math.ceil(seconds * 48000), 48000), kept = [ac, master, music, tone2, fx, noiseBuf, on, beamNode];
    try {
      on = true; beamNode = null; when = 0; wire(off);
      write({ play, beam, muffle, at(t) { when = t; },
        /** a초부터 b초까지 곡을 깐다 */
        song(name, a, b) { const gap = 60 / songs[name].bpm / 4; for (let n = 0; a + n * gap < b - 0.03; n++) { when = a + n * gap; songs[name].play(n, when); } },
        fade(a, b) { master.gain.setValueAtTime(0.8, a); master.gain.linearRampToValueAtTime(0, b); } });
    } finally { [ac, master, music, tone2, fx, noiseBuf, on, beamNode] = kept; when = null; }
    return off.startRendering();
  }

  return { wake, play, beam, tune, muffle, mute, bounce, get muted() { return !on; } };
})();
