'use strict';
/* MP4 묶기: 압축해 둔 그림(H.264)과 소리(AAC나 Opus)를 파일 하나로 만듭니다. 앞에 목차를 두어 다 받기 전에도 재생됩니다. */
const Mp4 = (() => {
  const n16 = (v) => [(v >>> 8) & 255, v & 255], n32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
  const str = (s) => [...s].map((c) => c.charCodeAt(0)), zero = (n) => new Array(n).fill(0), fixed = (v) => n32(Math.round(v * 65536));
  /** 상자 하나: 크기, 이름, 내용 */
  function box(name, ...parts) { const body = [].concat(...parts.map((p) => (typeof p === 'number' ? [p] : Array.from(p)))); return [...n32(body.length + 8), ...str(name), ...body]; }
  const full = (name, version, flags, ...parts) => box(name, [version, ...n32(flags).slice(1)], ...parts);
  const MATRIX = [65536, 0, 0, 0, 65536, 0, 0, 0, 0x40000000].flatMap(n32);

  /** 같은 값이 이어지면 [개수, 값]으로 줄인다 */
  const runs = (list) => { const out = []; for (const v of list) { const last = out[out.length - 1]; if (last && last[1] === v) last[0]++; else out.push([1, v]); } return out; };
  const table = (name, rows) => full(name, 0, 0, n32(rows.length), rows.flatMap((r) => r.flatMap(n32)));

  const COLOR = { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13, rgb: 0 };
  function picture(v) {
    const c = v.color || {}, look = [c.primaries, c.transfer, c.matrix].map((k) => COLOR[k] ?? 1);
    return box('avc1', zero(6), n16(1), zero(16), n16(v.width), n16(v.height), n32(0x480000), n32(0x480000), n32(0), n16(1), zero(32), n16(24), n16(0xffff),
      box('avcC', v.setup), box('colr', str('nclx'), look.flatMap(n16), c.fullRange ? 128 : 0), box('pasp', n32(1), n32(1)));
  }
  function voice(a) {
    const head = [zero(6), n16(1), zero(8), n16(2), n16(16), n32(0), n32(a.rate * 65536)];
    if (a.kind === 'opus') { const d = a.setup, le = (i, n) => { let v = 0; while (n--) v = v * 256 + d[i + n]; return v; }; return box('Opus', ...head, box('dOps', 0, d[9], n16(le(10, 2)), n32(le(12, 4)), n16(le(16, 2)), 0)); }
    const tag = (id, ...parts) => { const body = parts.flat(); return [id, 0x80, 0x80, 0x80, body.length, ...body]; }, setup = a.setup ? [...a.setup] : [0x11, 0x90];
    return box('mp4a', ...head, full('esds', 0, 0, tag(3, n16(0), 0, tag(4, 0x40, 0x15, zero(3), n32(a.bitrate), n32(a.bitrate), tag(5, setup)), tag(6, 2))));
  }

  /**
   * video: { chunks: [{ data, at, key }], rate(1초를 몇 칸으로 나눌지), step(한 장이 몇 칸인지), width, height, setup, color }
   * audio: { chunks: [{ data, at }], rate, step, kind, setup, bitrate } 또는 null. at은 칸 단위 시각
   */
  function pack(video, audio) {
    const tracks = [video, audio].filter(Boolean).map((t, i) => {
      const n = t.chunks.length, last = t.chunks[n - 1].at + t.step, spans = t.chunks.map((c, k) => (k + 1 < n ? t.chunks[k + 1].at : last) - c.at), groups = [];
      for (const c of t.chunks) { const g = Math.floor(c.at / t.rate / 0.5); (groups[g] = groups[g] || []).push(c); }      // 그림과 소리를 0.5초씩 번갈아 담는다
      return { t, id: i + 1, last, spans, groups: groups.map((g) => g || []), video: t === video, spots: [] };
    });
    const longest = Math.max(...tracks.map((k) => k.last / k.t.rate)), data = [], count = Math.max(...tracks.map((k) => k.groups.length)); let size = 0;
    for (let g = 0; g < count; g++) for (const k of tracks) { const list = k.groups[g]; if (!list || !list.length) continue; k.spots.push([size, list.length]); for (const c of list) { data.push(c.data); size += c.data.byteLength; } }
    const trak = (k, base) => {
      const { t } = k, ms = Math.round((k.last / t.rate) * 1000), per = runs(k.spots.map((s) => s[1])); let first = 1;
      return box('trak',
        full('tkhd', 0, 3, n32(0), n32(0), n32(k.id), n32(0), n32(ms), zero(8), n16(0), n16(k.video ? 0 : 1), n16(k.video ? 0 : 256), n16(0), MATRIX, fixed(k.video ? t.width : 0), fixed(k.video ? t.height : 0)),
        box('mdia', full('mdhd', 0, 0, n32(0), n32(0), n32(t.rate), n32(k.last), n16(0x2df2), n16(0)), full('hdlr', 0, 0, n32(0), str(k.video ? 'vide' : 'soun'), zero(12), str(k.video ? 'Video' : 'Sound'), 0),      // 0x2df2: 한국어
          box('minf', k.video ? full('vmhd', 0, 1, zero(8)) : full('smhd', 0, 0, zero(4)), box('dinf', full('dref', 0, 0, n32(1), full('url ', 0, 1))),
            box('stbl', full('stsd', 0, 0, n32(1), k.video ? picture(t) : voice(t)), table('stts', runs(k.spans)),
              k.video ? table('stss', t.chunks.flatMap((c, i) => (c.key ? [[i + 1]] : []))) : [],
              table('stsc', per.map(([n, each]) => { const row = [first, each, 1]; first += n; return row; })),
              full('stsz', 0, 0, n32(0), n32(t.chunks.length), t.chunks.flatMap((c) => n32(c.data.byteLength))),
              table('stco', k.spots.map((s) => [base + s[0]]))))));
    };
    const top = box('ftyp', str('isom'), n32(512), str('isomiso2avc1mp41'));
    const index = (base) => box('moov', full('mvhd', 0, 0, n32(0), n32(0), n32(1000), n32(Math.round(longest * 1000)), n32(65536), n16(256), zero(10), MATRIX, zero(24), n32(tracks.length + 1)), ...tracks.map((k) => trak(k, base)));
    const base = top.length + index(0).length + 8;               // 목차의 크기는 자리 값이 바뀌어도 그대로다
    return new Blob([new Uint8Array([...top, ...index(base), ...n32(size + 8), ...str('mdat')]), ...data], { type: 'video/mp4' });
  }
  return { pack };
})();
