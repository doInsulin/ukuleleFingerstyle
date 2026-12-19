/* Offline score readers. Times are absolute ticks, durations are measured in ticks.
   Each note is [onset, duration, sounding MIDI pitch, track or part index, velocity]. */
(function (root) {
  'use strict';

  const MAX_BYTES = 16 * 1024 * 1024;
  const MAX_BARS = 10000;
  const MAX_NOTES = 120000;
  function check(ok, message) {
    if (!ok) throw new Error(message);
  }

  function base(name, format) {
    return {
      id: 'import', file: name, title: name.replace(/\.[^.]+$/, '') || '未命名乐谱',
      composer: '未知作者', opus: '', source: '本地导入 · ' + format, license: '依原文件授权',
      url: '', licenseUrl: '', format, warnings: [], bars: [0], notes: [],
      meters: [], tempos: [], keys: []
    };
  }

  // A conductor track and instrument tracks often repeat the same metadata.
  function normalize(events, defaults) {
    const unique = new Map(events.map(event => [event[0], event]));
    if (defaults && !unique.has(0)) unique.set(0, [0, ...defaults]);
    return [...unique.values()].sort((a, b) => a[0] - b[0]);
  }

  function meterLength(ppq, n, d) {
    check(Number.isInteger(n) && n > 0 && Number.isInteger(d) && d > 0, '拍号不正确。');
    const length = ppq * n * 4 / d;
    check(Number.isFinite(length) && length >= 1, '拍号超出文件的时间精度。');
    return length;
  }

  function finish(score, endTick = 0) {
    const { notes, ppq, bars } = score;
    check(notes.length, '未找到有音高的音符，请检查乐谱或音轨。');
    notes.sort((a, b) => a[0] - b[0]);
    for (const [tick, duration, pitch] of notes) {
      check(Number.isSafeInteger(tick) && tick >= 0 && Number.isSafeInteger(duration) && duration > 0,
        '音符起点或时值不正确。');
      check(Number.isInteger(pitch) && pitch >= 0 && pitch <= 127, '音符超出 MIDI 音域。');
      endTick = Math.max(endTick, tick + duration);
    }
    check(Number.isSafeInteger(endTick), '乐谱长度不正确。');
    score.meters = normalize(score.meters, [4, 4]);
    score.meter = score.meters[0].slice(1);
    score.tempos = normalize(score.tempos, [120]);
    score.bpm = score.tempos[0][1];
    score.keys = normalize(score.keys);
    if (bars.length === 1) {
      // MIDI has no measure markers. Split the grid at meter changes.
      for (let i = 0; i < score.meters.length; i++) {
        const [start, n, d] = score.meters[i];
        const step = meterLength(ppq, n, d);
        const limit = Math.min(score.meters[i + 1]?.[0] ?? endTick, endTick);
        for (let bar = 1; bars.at(-1) < limit; bar++) {
          check(bars.length <= MAX_BARS, '小节过多，请先导出较短的片段。');
          bars.push(Math.min(limit, Math.round(start + step * bar)));
        }
      }
    }
    score.range = '导入 · 共 ' + (bars.length - 1) + ' 小节';
    score.warnings = [...new Set(score.warnings)];
    return score;
  }

  const keyNames = [
    'Cb Gb Db Ab Eb Bb F C G D A E B F# C#'.split(' '),
    'Abm Ebm Bbm Fm Cm Gm Dm Am Em Bm F#m C#m G#m D#m A#m'.split(' ')
  ];
  function addKey(score, tick, fifths, minor, transpose = 0) {
    let index = fifths + 7;
    if (transpose % 12) index = ((index - 2 + transpose * 7) % 12 + 12) % 12 + 2;
    const key = keyNames[+minor]?.[index];
    if (key) score.keys.push([tick, key]);
  }

  // Fail on malformed chunk lengths before the library can seek backwards or
  // silently truncate variable-length events in a damaged input file.
  class MidiBytes extends Uint8Array {
    slice(start, end) {
      check(Number.isInteger(end) && end >= start && end <= this.length, 'MIDI 数据块长度不正确。');
      return super.slice(start, end);
    }
  }

  // Keep original event indices in the file. Only the opt-in vocal reader
  // splits shared MIDI tracks or MusicXML parts into selectable lanes.
  function lanes(score,split){
    const ids=new Map();
    return (track,voice)=>{
      if(!split)return track;
      const key=track+'/'+voice;
      if(!ids.has(key)){
        const id=ids.size;
        ids.set(key,id);
        (score.lanes??=[]).push({track,voice,name:score.trackNames?.[track]||''});
      }
      return ids.get(key);
    };
  }
  function parseMidi(bytes, name = '乐谱.mid',split=false) {
    let midi;
    try {
      midi = root.MIDIFile.parseMidi(new MidiBytes(bytes));
    } catch {
      throw new Error('MIDI 文件结构不完整，请从制谱软件重新导出。');
    }
    const { header, tracks } = midi;
    check(header.format === 0 || header.format === 1, '请导出为 MIDI 0 或 1 型。');
    check(header.ticksPerBeat, '请使用按拍计时的 MIDI，暂不支持 SMPTE 时间码。');
    check(tracks.length === header.numTracks, 'MIDI 音轨不完整。');
    const score = base(name, 'MIDI');
    const lane=lanes(score,split);
    score.ppq = header.ticksPerBeat;
    let endTick = 0;
    tracks.forEach((events, track) => {
      const label=events.find(e=>e.type==='trackName')?.text;
      if(label)(score.trackNames??={})[track]=label;
      let tick = 0;
      const active = new Map(), pedal = new Set(), ringing = new Map();
      function release(channel) {
        for (const note of ringing.get(channel) || []) note[1] = tick - note[0];
        ringing.delete(channel);
      }
      for (const e of events) {
        check(Number.isSafeInteger(e.deltaTime) && e.deltaTime >= 0, 'MIDI 事件时间不正确。');
        tick += e.deltaTime;
        const channel = e.channel;
        if (e.type === 'timeSignature') score.meters.push([tick, e.numerator, e.denominator]);
        if (e.type === 'keySignature') addKey(score, tick, e.key, e.scale);
        if (e.type === 'setTempo' && e.microsecondsPerBeat > 0) {
          score.tempos.push([tick, 60000000 / e.microsecondsPerBeat]);
        }
        if (e.type === 'copyrightNotice' && e.text) score.license = e.text;
        if (e.type === 'controller' && e.controllerType === 64) {
          if (e.value >= 64) pedal.add(channel);
          else { pedal.delete(channel); release(channel); }
        }
        if (e.type !== 'noteOn' && e.type !== 'noteOff') continue;
        if (channel === 9) { score.warnings.push('已略过 MIDI 第 10 通道的打击乐。'); continue; }
        check(e.noteNumber <= 127 && e.velocity <= 127, 'MIDI 音符事件损坏。');
        const key = channel * 128 + e.noteNumber;
        if (e.type === 'noteOn') {
          const note = [tick, 0, e.noteNumber, lane(track,channel+1), e.velocity];
          check(score.notes.length < MAX_NOTES, '音符过多，请分段导入。');
          score.notes.push(note);
          if (!active.has(key)) active.set(key, []);
          active.get(key).push(note);
        } else {
          const note = active.get(key)?.shift();
          if (!note) continue;
          note[1] = tick - note[0];
          if (pedal.has(channel)) {
            if (!ringing.has(channel)) ringing.set(channel, []);
            ringing.get(channel).push(note);
          }
        }
      }
      for (const channel of ringing.keys()) release(channel);
      for (const queue of active.values()) {
        if (queue.length) score.warnings.push('缺少结束事件的音符已按音轨末尾截断。');
        for (const note of queue) note[1] = tick - note[0];
      }
      endTick = Math.max(endTick, tick);
    });
    if (score.notes.some(n => n[1] <= 0)) {
      score.notes = score.notes.filter(n => n[1] > 0);
      score.warnings.push('已略过时值为零的音符。');
    }
    return finish(score, endTick);
  }

  // Work with localName so both namespaced and plain MusicXML work.
  const child = (parent, name) => parent && Array.from(parent.children).find(e => e.localName === name);
  const text = (parent, name) => child(parent, name)?.textContent.trim() || '';
  const all = (parent, name) => Array.from(parent.getElementsByTagNameNS('*', name));
  const number = (parent, name) => Number(text(parent, name));
  const steps = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const beats = { whole: 4, half: 2, quarter: 1, eighth: .5, '16th': .25, '32nd': .125, '64th': .0625 };

  function decodeXML(bytes) {
    let source;
    try {
      const header = new TextDecoder().decode(bytes.subarray(0, 180));
      const encoding = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le'
        : bytes[0] === 254 && bytes[1] === 255 ? 'utf-16be'
        : header.match(/<\?xml[^>]*encoding\s*=\s*["']([^"']+)/i)?.[1] || 'utf-8';
      source = new TextDecoder(encoding, { fatal: true }).decode(bytes);
    } catch {
      throw new Error('无法识别字符编码，请用 UTF-8 重新导出 MusicXML。');
    }
    check(!/<!ENTITY\b/i.test(source), '不能导入包含实体声明的 XML。');
    const doc = new DOMParser().parseFromString(source, 'application/xml');
    check(!all(doc, 'parsererror').length, 'MusicXML 格式错误，无法读取。');
    return doc.documentElement;
  }

  function unpack(bytes) {
    try {
      function extract(path) {
        let found = false;
        const files = root.fflate.unzipSync(bytes, { filter(file) {
          if (file.name !== path) return false;
          check(!found && file.originalSize <= MAX_BYTES, '压缩包目录异常。');
          found = true;
          return true;
        }});
        check(found && files[path] instanceof Uint8Array, '未找到主乐谱。');
        return files[path];
      }
      const container = decodeXML(extract('META-INF/container.xml'));
      const path = all(container, 'rootfile')[0]?.getAttribute('full-path');
      check(path && /^(?!\/)(?!.*(?:^|\/)\.\.\/).+\.(?:musicxml|xml)$/i.test(path), '乐谱路径无效。');
      return extract(path);
    } catch {
      throw new Error('无法读取 MXL 压缩谱，请检查文件大小及主乐谱路径，或改用未压缩的 MusicXML。');
    }
  }

  function readTempo(element, tick, score) {
    const sound = element.localName === 'sound' ? element : child(element, 'sound');
    let tempo = Number(sound?.getAttribute('tempo'));
    if (!tempo && element.localName === 'direction') {
      const mark = child(child(element, 'direction-type'), 'metronome');
      if (mark) {
        const dots = all(mark, 'beat-unit-dot').length;
        tempo = number(mark, 'per-minute') * beats[text(mark, 'beat-unit')] * (2 - 2 ** -dots);
      }
    }
    if (Number.isFinite(tempo) && tempo > 0) score.tempos.push([Math.max(0, tick), tempo]);
  }

  // Convert divisions to a common, exact tick grid, including changes between
  // measures. Round only for pathological least common multiples.
  function resolution(xml, score) {
    function gcd(a, b) { return b ? gcd(b, a % b) : a; }
    let ppq = 480;
    for (const node of all(xml, 'divisions')) {
      const value = Number(node.textContent);
      check(value > 0 && Number.isFinite(value), 'MusicXML 的 divisions 值不正确。');
      ppq *= value / gcd(ppq, value);
      if (!Number.isSafeInteger(ppq) || ppq > 1000000) {
        score.warnings.push('原谱时间精度较高，已按每拍 10080 tick 取整。');
        return 10080;
      }
    }
    return ppq;
  }

  function parseMusicXML(bytes, name,split=false) {
    const xml = decodeXML(bytes);
    check(['score-partwise', 'score-timewise'].includes(xml.localName), '请选择 MusicXML 分谱或总谱文件。');
    const score = base(name, 'MusicXML');
    const lane=lanes(score,split);
    score.title = text(child(xml, 'work'), 'work-title') || text(xml, 'movement-title') || score.title;
    score.opus = text(child(xml, 'work'), 'work-number');
    score.composer = all(xml, 'creator').find(el => el.getAttribute('type') === 'composer')?.textContent.trim() || score.composer;
    score.license = all(xml, 'rights').map(el => el.textContent.trim()).join(' / ') || score.license;
    const ppq = score.ppq = resolution(xml, score);
    const rows = [];
    if (xml.localName === 'score-partwise') {
      all(xml, 'part').forEach((part, index) => {
        const def=all(xml,'score-part').find(p=>p.getAttribute('id')===part.getAttribute('id'));
        if(def)(score.trackNames??={})[index]=text(def,'part-name');
        all(part, 'measure').forEach((measure, i) => {
          (rows[i] ||= []).push({ index, measure, part: measure });
        });
      });
    } else {
      const ids = new Map();
      for (const measure of all(xml, 'measure')) {
        rows.push(all(measure, 'part').map(part => {
          const id = part.getAttribute('id');
          if (!ids.has(id)) ids.set(id, ids.size);
          return { index: ids.get(id), measure, part };
        }));
      }
    }
    check(rows.length <= MAX_BARS, '小节过多，请先导出较短的片段。');
    const states = [], ties = new Map();
    let barLength = 4 * ppq;
    for (const [i, row] of rows.entries()) {
      const start = score.bars.at(-1);
      let late = start;
      let readMeter = false, readKey = false;
      for (const { index, part } of row) {
        const state = states[index] ||= { divisions: 1, transpose: 0 };
        const ticks = value => ppq * value / state.divisions;
        let cursor = start, lastOn = start;
        for (const el of part.children) {
          const kind = el.localName;
          if (kind === 'attributes') {
            if (child(el, 'divisions')) state.divisions = number(el, 'divisions');
            const trans = child(el, 'transpose');
            if (trans) state.transpose = number(trans, 'chromatic') + 12 * number(trans, 'octave-change');
            const time = child(el, 'time');
            if (time && !readMeter && text(time, 'beats')) {
              const n = text(time, 'beats').split('+').reduce((a, value) => a + Number(value), 0);
              const d = number(time, 'beat-type');
              barLength = meterLength(ppq, n, d);
              score.meters.push([Math.round(cursor), n, d]);
              readMeter = true;
            }
            const key = child(el, 'key');
            if (key && !readKey && text(key, 'fifths')) {
              addKey(score, Math.round(cursor), number(key, 'fifths'), text(key, 'mode') === 'minor', state.transpose);
              readKey = true;
            }
          } else if (kind === 'direction' || kind === 'sound') {
            readTempo(el, Math.round(cursor + ticks(number(el, 'offset'))), score);
          } else if (kind === 'backup' || kind === 'forward') {
            cursor += ticks(number(el, 'duration')) * (kind === 'backup' ? -1 : 1);
            check(cursor >= start - .001 && Number.isFinite(cursor), 'MusicXML 声部时间位置不正确。');
            late = Math.max(late, cursor);
          } else if (kind === 'note') {
            if (child(el, 'grace')) {
              score.warnings.push('无独立时值的倚音已略过。');
              continue;
            }
            const duration = ticks(number(el, 'duration'));
            check(Number.isFinite(duration) && duration > 0, '第 ' + (i + 1) + ' 小节存在无效时值。');
            const chord = child(el, 'chord');
            const on = chord ? lastOn : cursor;
            const off = on + duration;
            if (!chord) { lastOn = cursor; cursor = off; }
            late = Math.max(late, off);
            const pitch = child(el, 'pitch');
            if (!pitch) continue; // rests and unpitched percussion take time
            const midi = steps[text(pitch, 'step')] + (number(pitch, 'octave') + 1) * 12
              + number(pitch, 'alter') + state.transpose;
            check(Number.isInteger(midi), '音高格式有误，或包含品格无法表达的微分音。');
            const links = [...all(el, 'tie'), ...all(el, 'tied')].map(t => t.getAttribute('type'));
            const key = [index, text(el, 'voice') || '1', midi].join('/');
            const previous = ties.get(key);
            const tick = Math.round(on);
            let note;
            if (links.some(t => t === 'stop' || t === 'continue') && previous && previous[0] + previous[1] === tick) {
              note = previous;
              note[1] = Math.round(off) - note[0];
              ties.delete(key);
            } else {
              const dynamic = Number(el.getAttribute('dynamics'));
              const velocity = dynamic > 0 ? Math.min(127, Math.max(1, Math.round(dynamic * .9))) : 90;
              note = [tick, Math.round(off) - tick, midi, lane(index,text(el,'voice')||'1'), velocity];
              check(score.notes.length < MAX_NOTES, '音符过多，请分段导入。');
              score.notes.push(note);
            }
            if (links.some(t => t === 'start' || t === 'continue')) ties.set(key, note);
          }
        }
      }
      const partial = i === 0 || i === rows.length - 1 || row.some(x => x.measure.getAttribute('implicit') === 'yes');
      const end = partial && late > start ? late : Math.max(late, start + barLength);
      check(Number.isSafeInteger(Math.round(end)) && Math.round(end) > start, 'MusicXML 小节长度不正确。');
      score.bars.push(Math.round(end));
    }
    if (all(xml, 'repeat').length) score.warnings.push('按谱面顺序导入，未展开反复记号。');
    return finish(score);
  }

  async function read(file,split=false) {
    check(file && file.size, '请选择非空的 MIDI 或 MusicXML 文件。');
    check(file.size <= MAX_BYTES, '文件过大，请将乐谱分段后再导入（上限 16 MB）。');
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (String.fromCharCode(...bytes.subarray(0, 4)) === 'MThd') return parseMidi(bytes, file.name,split);
    if (bytes[0] === 80 && bytes[1] === 75) return parseMusicXML(unpack(bytes), file.name,split);
    if (/\.midi?$/i.test(file.name)) throw new Error('无效的 MIDI 文件头。');
    return parseMusicXML(bytes, file.name,split);
  }

  root.ScoreImport = { read, parseMidi, parseMusicXML };
})(typeof window === 'undefined' ? globalThis : window);
