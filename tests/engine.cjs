// node tests/engine.cjs — 仅依赖 Node.js，直接加载浏览器使用的引擎和曲库。
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
global.window = global;
window.SCORES = [];
for (const file of ['ballad','structure', 'arrange', 'fingering']) require('../src/' + file + '.js');
const dir = path.resolve(__dirname, '../data');
for (const file of fs.readdirSync(dir).sort()) if (file.endsWith('.js')) require(path.join(dir, file));

const tuning = [69, 64, 60, 67];
const capacities = [1, 2, 3, 4], spans = [0, 2, 3, 4];
assert.deepEqual(Arrangement.tuning, tuning);
assert.deepEqual(Arrangement.levels.map(l => l.name), ['单音', '简易', '标准', '进阶']);
assert.equal(SCORES.length,68);
assert.equal(new Set(SCORES.map(p=>p.id)).size,68);
assert.deepEqual(CATALOG.slice(0,10).map(p => p.id).sort(),
  ['caprice', 'cello', 'chaconne', 'cross', 'czardas', 'elise', 'moonlight', 'scale', 'spring', 'wtc']);
const totals = { runs: 0, mapped: 0, kept: 0, held: 0 };

function structureFor(piece) {
  const s = Structure.extract(piece);
  assert.equal(s.notes.length, piece.notes.length);
  for (const [i, n] of s.notes.entries()) {
    const [t, d, p, track = 0, velocity = 88] = piece.notes[i];
    assert.deepEqual([n.id, n.tick, n.duration, n.end, n.pitch, n.track, n.velocity],
      [i, t, d, t + d, p, track, velocity]);
  }
  assert.equal(s.bars[0].start, 0);
  assert.equal(s.bars.at(-1).end, s.end);
  for (const [i, b] of s.bars.entries()) {
    assert.ok(b.end > b.start && (!i || s.bars[i - 1].end === b.start));
    if (piece.bars?.[i] !== undefined) assert.equal(b.start, piece.bars[i]);
  }
  let grouped = 0;
  for (const [i, g] of s.groups.entries()) {
    const b = s.bars[g.bar];
    assert.ok(g.tick >= b.start && g.tick < b.end && (!i || s.groups[i - 1].tick < g.tick));
    assert.ok(g.notes.includes(g.lead) && g.notes.every(n => n.tick === g.tick));
    assert.ok(Math.abs(s.clock.tick(s.clock.seconds(g.tick)) - g.tick) < 1e-6);
    grouped += g.notes.length;
  }
  assert.equal(grouped, s.notes.length);
  return s;
}

function verify(piece, s, level, frets, transpose) {
  let tick, id;
  try {
    const plan = Arrangement.arrange(s, { level, frets, transpose });
    const { notes, mapping } = Fingering.optimize(s, plan);
    assert.ok(notes.length > 0);
    assert.equal(mapping.length, piece.notes.length);
    let active = [], kept = 0;
    for (const [sourceId, link] of mapping.entries()) {
      id = sourceId;
      assert.equal(link.sourceId, sourceId);
      if (link.targetId === null) {
        assert.ok(typeof link.reason === 'string' && link.reason.trim());
      } else {
        assert.ok(Number.isInteger(link.targetId));
        assert.equal(notes[link.targetId].sourceId, sourceId);
        kept++;
      }
    }
    assert.equal(kept, notes.length);
    for (const [i, n] of notes.entries()) {
      tick = n.tick;
      id = n.sourceId;
      const [t, d, pitch, , velocity = 88] = piece.notes[id];
      assert.equal(n.id, i);
      assert.equal(mapping[id].targetId, i);
      assert.equal(mapping[id].semitones, n.pitch - pitch);
      assert.equal(n.tick, t);
      assert.equal(n.duration, d);
      assert.equal(n.velocity, velocity);
      assert.ok(n.duration > 0 && t + d <= s.end && (!i || notes[i - 1].tick <= t));
      assert.ok((n.pitch - pitch - transpose) % 12 === 0);
      assert.ok(Number.isInteger(n.string) && n.string >= 1 && n.string <= 4);
      assert.ok(Number.isInteger(n.fret) && n.fret >= 0 && n.fret <= frets);
      assert.equal(n.pitch, tuning[n.string - 1] + n.fret);
      assert.ok(Number.isInteger(n.finger) && (n.fret ? n.finger >= 1 && n.finger <= 4 : n.finger === 0));

      // 先释放恰好在此结束的音，再检验所有仍响的音，包括跨小节延音。
      active = active.filter(a => a.tick + a.duration > tick);
      if (active.some(a => a.tick < tick)) totals.held++;
      active.push(n);
      assert.ok(active.length <= capacities[level], '复音数超限');
      assert.equal(new Set(active.map(a => a.string)).size, active.length, '同弦重叠');
      if (notes[i + 1]?.tick === tick) continue;
      const pressed = active.filter(a => a.fret).sort((a, b) => a.finger - b.finger);
      for (let j = 1; j < pressed.length; j++) {
        const prev = pressed[j - 1], next = pressed[j];
        assert.ok(next.finger > prev.finger, '同一手指被重复分配');
        assert.ok(next.fret >= prev.fret, '手指交叉');
        for (let k = 0; k < j; k++) {
          const other = pressed[k];
          assert.ok(next.fret - other.fret <= next.finger - other.finger + 1, '指间跨度过大');
        }
        assert.ok(next.fret - pressed[0].fret <= spans[level], '把位跨度超限');
      }
    }
    totals.runs++;
    totals.kept += kept;
    totals.mapped += mapping.length;
    return notes;
  } catch (e) {
    console.error({ piece: piece.id, level, frets, transpose, tick, sourceId: id });
    throw e;
  }
}

const table = [];
for (const piece of SCORES) {
  assert.ok(piece.license && piece.source && fs.existsSync(path.resolve(__dirname, '..', piece.file)),
    '缺少来源、许可或本地原谱 ' + piece.id);
  const original = JSON.stringify(piece);
  const s = structureFor(piece);
  const row = { piece: piece.id, source: piece.notes.length };
  // 15 品按默认原调，其余品位覆盖正负移调、两个八度边界和半音。
  const shifts = [-12, -5, -1, 0, 1, 4, 7, 12];
  for (let level = 0; level < 4; level++) {
    for (let frets = 12; frets <= 19; frets++) {
      const notes = verify(piece, s, level, frets, shifts[frets - 12]);
      if (frets === 15) row[Arrangement.levels[level].name] = notes.length;
    }
  }
  assert.ok(JSON.stringify(piece) === original, '曲库原谱被修改');
  table.push(row);
}
console.table(table);
console.log('曲库统计（音符数按各次编曲累计）', { ...totals });
assert.ok(table.length > 0);

// 以下仅用于测试，绝不写入曲库。四根空弦同时发声可直接验证四档复音上限。
const chord = { id: 'open', ppq: 480, notes: tuning.map(p => [0, 480, p]) };
const chords = structureFor(chord);
for (let level = 0; level < 4; level++) {
  const notes = verify(chord, chords, level, 15, 0);
  assert.equal(notes.length, capacities[level]);
  assert.ok(notes.every(n => n.fret === 0));
}

// 乱序、多声部、指定旋律、弱起、跨小节延音、换拍、变速、极端音域和密集和弦。
const fixture = {
  id: 'mixed', ppq: 480, bpm: 120, meter: [4, 4], meters: [[1200, 3, 8]],
  tempos: [[480, 60], [1200, 90]], melodyTrack: 2, bars: [0, 240],
  notes: [[240, 120, 69, 2], [0, 1200, 65, 2], [240, 120, 79, 1],
    [360, 120, 72, 2], [480, 480, 70], [480, 120, 61], [480, 720, 62],
    [480, 1440, 64], [480, 120, 67], [480, 240, 73], [480, 120, 64],
    [1200, 160, 0], [1360, 160, 127], [1520, 160, 60], [1680, 240, 60]]
};
const mixed = structureFor(fixture);
assert.deepEqual(mixed.bars.map(b => b.end), [240, 1200, 1920]);
assert.deepEqual(mixed.bars.at(-1).meter, [3, 8]);
assert.equal(mixed.groups[1].lead.track, 2);
assert.equal(mixed.clock.seconds(480), .5);
assert.equal(mixed.clock.seconds(1200), 2);
assert.equal(mixed.clock.seconds(1920), 3);
const before = totals.held;
for (let level = 0; level < 4; level++) {
  for (let shift = -12; shift <= 12; shift++) verify(fixture, mixed, level, 12, shift);
}
assert.ok(totals.held > before, '未触发持续音与新音重叠');
for (const bad of [{ notes: [] }, { notes: [[0, 0, 60]] }, { notes: [[0, 120, 128]] },
  { bars: [0, 240, 240] }, { tempos: [[0, -10]] }]) {
  assert.throws(() => Structure.extract({ ...fixture, ...bad }));
}
for (const bad of [{ frets: 11 }, { frets: 20 }, { frets: 12.5 }, { level: 4 }, { transpose: 13 }]) {
  assert.throws(() => Arrangement.arrange(mixed, { level: 2, frets: 15, transpose: 0, ...bad }));
}
console.log('通过，含合成用例', totals);
