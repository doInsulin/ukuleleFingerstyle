// Rebuild the offline copy of Mutopia-2019/05/30-1426 with Node.js.
// The same MIDI reader runs in the app. Pickup length comes from the source score.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
globalThis.MIDIFile = require('../../vendor/midi-file.js');
require('../../src/import.js');

const root = resolve(__dirname, '../..');
const source = 'sources/chaconne/bwv-1004_5';
function readSource(ext, hash) {
  const bytes = readFileSync(resolve(root, source + ext));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), hash);
  return bytes;
}
const midi = readSource('.mid', 'f4946c53a3658f6c436bb84976740deef6b60833db45d5e16a2608a77f1e7b70');
const ly = readSource('.ly', 'c553876e6a194d575c8d1c2b045dc12b0e1a3b111a70bfa5a7d3f03cf11d941d').toString('utf8');
const { ppq, meters, tempos, keys, notes, warnings } = ScoreImport.parseMidi(midi);
assert.deepEqual(warnings, []);

// The MIDI time signature alone cannot identify the two-beat opening.
const pickup = 4 * ppq / Number(ly.match(/\\partial\s+(\d+)/)[1]);
const endTick = Math.max(...notes.map(([t, d]) => t + d));
const bars = [0];
assert.deepEqual(meters, [[0, 3, 4]]);
assert.deepEqual(tempos, [[0, 60]]);
for (let tick = pickup; tick <= endTick; tick += 3 * ppq) bars.push(tick);
assert.equal(bars.at(-1), endTick);
assert.equal(bars.length - 1, 257);
assert.deepEqual(keys, [[0, 'Dm'], [bars[132], 'D'], [bars[208], 'Dm']]);
assert.equal(notes.length, 3085);
assert.deepEqual(notes.slice(0, 4).map(n => n.slice(0, 3)), [
  [0, 576, 69], [0, 768, 65], [0, 768, 62], [576, 192, 69]
]);
assert.deepEqual(notes.at(-1).slice(0, 3), [bars[256], 3 * ppq, 62]);
assert.equal(notes.filter(n => n[1] === ppq / 6).length, 123);
const attacks = new Set(notes.map(n => n[0]));
bars.slice(0, -1).forEach((tick, i) => assert(attacks.has(tick), 'Missing attack at measure ' + (i + 1)));

const score = {
  id: 'chaconne', title: '恰空', composer: '巴赫', opus: 'BWV 1004',
  range: '全曲 · 第 1–257 小节',
  source: 'Mutopia #1426 · BWV 1004 Chaconne · 制谱 © 2019 Hajo Dezelski',
  url: 'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1426',
  license: 'CC BY-SA 3.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  credit: '依据 Mutopia 小提琴 MIDI 改编为尤克里里谱，改编谱沿用 CC BY-SA 3.0。',
  file: source + '.mid', notationFile: source + '.ly',
  ppq, bpm: tempos[0][1], meter: meters[0].slice(1), meters, tempos, keys, bars, notes
};
mkdirSync(resolve(root, 'data'), { recursive: true });
writeFileSync(resolve(root, 'data/chaconne.js'), 'window.SCORES.push(' + JSON.stringify(score) + ');\n');
console.log({ notes: notes.length, measures: bars.length - 1, ppq, pickup, endTick, meters, tempos, keys });
