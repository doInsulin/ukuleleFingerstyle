// 从项目内的三个 Mutopia MIDI 重建曲库。运行 node tools/bachbeethoven/build.cjs
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { parseMidi } = require('../../vendor/midi-file.js');
const root = path.resolve(__dirname, '../..');

const pieces = [
  {
    id: 'cello', title: '无伴奏大提琴组曲第一号·前奏曲', composer: '巴赫', opus: 'BWV 1007',
    range: '全曲 · 第 1–42 小节', source: 'Mutopia 517 · Andreas Scherer（Schirmer，1916）',
    url: 'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=517',
    file: 'sources/cello/bwv1007.mid', expectedBars: 42, expectedNotes: 656
  },
  {
    id: 'wtc', title: 'C大调前奏曲', composer: '巴赫', opus: 'BWV 846',
    range: '全曲 · 第 1–35 小节', source: 'Mutopia 5 · Shay Rojansky 录入，Tobias Erbsland 等修订',
    url: 'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=5',
    file: 'sources/wtc/wtk1-prelude1.mid', expectedBars: 35, expectedNotes: 549
  },
  {
    id: 'elise', title: '致爱丽丝', composer: '贝多芬', opus: 'WoO 59',
    range: '全曲 · 弱起及 125 小节（反复展开）', source: 'Mutopia 931 · Stelios Samelis（Breitkopf & Härtel，1888）',
    url: 'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=931',
    file: 'sources/elise/fur_Elise_WoO59.mid', expectedBars: 125, expectedNotes: 905
  }
];

function parseSource(file) {
  const bytes = fs.readFileSync(path.join(root, file));
  const { header, tracks } = parseMidi(bytes);
  const notes = [], tempos = [], meters = [];
  let end = 0;
  tracks.forEach((events, track) => {
    let tick = 0;
    const active = new Map();
    for (const e of events) {
      tick += e.deltaTime;
      const key = e.channel * 128 + e.noteNumber;
      if (e.type === 'setTempo') tempos.push([tick, Math.round(60000000 / e.microsecondsPerBeat)]);
      if (e.type === 'timeSignature') meters.push([tick, e.numerator, e.denominator]);
      if (e.type === 'noteOn') {
        assert.ok(!active.has(key), 'Unexpected duplicate note-on');
        active.set(key, [tick, e.velocity]);
      }
      if (e.type === 'noteOff') {
        const [on, velocity] = active.get(key);
        assert.ok(tick > on);
        notes.push([on, tick - on, e.noteNumber, track, velocity]);
        active.delete(key);
      }
    }
    assert.equal(active.size, 0);
    end = Math.max(end, tick);
  });
  // 三个文件都只有一个速度及拍号，无需对反复部分另行展开控制事件。
  assert.equal(tempos.length, 1);
  assert.equal(meters.length, 1);
  assert.equal(tempos[0][0], 0);
  assert.equal(meters[0][0], 0);
  notes.sort((a, b) => a[0] - b[0] || a[3] - b[3] || a[2] - b[2]);
  return {
    ppq: header.ticksPerBeat, bpm: tempos[0][1], meter: meters[0].slice(1), notes, end,
    sha256: createHash('sha256').update(bytes).digest('hex')
  };
}

function unfoldElise(notes, end) {
  // 原 .ly 的两组 volta 有不同结尾。下载的 MIDI 将一房和二房顺次写出。
  // 第一个共同段含弱起和 7 小节，一房两拍（八分为一拍），二房三拍。
  // 第二个共同段为 13 小节，两个结尾各一整小节。
  assert.equal(end, 60096);
  const spans = [[0, 4608], [0, 4224], [4608, 13248], [5184, 12672], [13248, end]];
  const performed = [], sourceSegments = [];
  let start = 0;
  for (const [sourceStart, sourceEnd] of spans) {
    const length = sourceEnd - sourceStart;
    sourceSegments.push({ start, end: start + length, sourceStart });
    for (const [tick, duration, ...data] of notes) {
      if (tick < sourceStart || tick >= sourceEnd) continue;
      assert.ok(tick + duration <= sourceEnd, 'Unexpected tie across a repeat boundary');
      performed.push([start + tick - sourceStart, duration, ...data]);
    }
    start += length;
  }
  // MIDI 在最后一个 note-off 处停止，原 .ly 的末尾有八分休止符。
  return { notes: performed, sourceSegments, end: start + 192 };
}

function build({ expectedBars, expectedNotes, ...piece }) {
  let { notes, end, ...metadata } = parseSource(piece.file);
  assert.equal(notes.length, expectedNotes);
  const [num, den] = metadata.meter;
  const length = metadata.ppq * 4 * num / den;
  const bars = [0];
  if (piece.id === 'elise') {
    assert.equal(length, 576);
    const unfolded = unfoldElise(notes, end);
    metadata.sourceSegments = unfolded.sourceSegments;
    notes = unfolded.notes;
    end = unfolded.end;
    bars.push(192);
    assert.equal(end, 72000);
  }
  while (bars.at(-1) < end) bars.push(Math.min(end, bars.at(-1) + length));
  assert.equal(bars.length - 1, expectedBars + (piece.id === 'elise' ? 1 : 0));
  assert.ok(notes.every(([t, d]) => t >= 0 && t + d <= end));
  console.log(piece.id, notes.length, 'notes,', end, 'ticks');
  return {
    ...piece, license: 'Public Domain', licenseUrl: 'https://www.mutopiaproject.org/legal.html#publicdomain',
    ...metadata, bars, notes
  };
}

const js = pieces.map(build).map(s => 'window.SCORES.push(' + JSON.stringify(s) + ');').join('\n');
fs.writeFileSync(path.join(root, 'data/bachbeethoven.js'), js + '\n');
