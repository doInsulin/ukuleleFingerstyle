/* Run with Node, Playwright and an installed Chrome. No network or server needed. */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { homedir } = require('node:os');
const { chromium } = require(require.resolve('playwright', { paths: [
  __dirname, resolve(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
]}));
const path = file => resolve(__dirname, '..', file);

async function test() {
  const browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'chrome', headless: true });
  try {
    const page = await browser.newPage({ offline: true });
    const requests = [];
    page.on('request', request => requests.push(request.url()));
    await page.evaluate(() => { window.SCORES = []; });
    for (const file of ['vendor/midi-file.js', 'vendor/fflate.js', 'src/import.js', 'data/chaconne.js']) {
      await page.addScriptTag({ path: path(file) });
    }
    const binary = readFileSync(path('sources/chaconne/bwv-1004_5.mid'));
    const count = await page.evaluate(async data => {
      const midi = new File([new Uint8Array(data)], '恰空.mid');
      const score = await ScoreImport.read(midi);
      for (const key of ['notes', 'ppq', 'meters', 'tempos', 'keys']) {
        if (JSON.stringify(score[key]) !== JSON.stringify(SCORES[0][key])) throw Error('MIDI mismatch ' + key);
      }
      return score.notes.length;
    }, Array.from(binary));
    assert.equal(count, 3085);

    // Test bytes for two channels, a damper pedal, running status and a meter change.
    const notes = await page.evaluate(async () => {
      const track = [
        0,255,88,4,3,2,24,8,
        0,176,64,127, 0,144,60,100, 0,145,60,95,
        48,60,0, 0,144,60,0, 48,176,64,0,
        96,255,88,4,2,2,24,8, 0,144,67,87, 96,128,67,0, 0,255,47,0
      ];
      const bytes = [77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,track.length,...track];
      return ScoreImport.read(new File([Uint8Array.from(bytes)], 'test.midi'));
    });
    assert.deepEqual(notes.notes, [[0,96,60,0,100], [0,48,60,0,95], [192,96,67,0,87]]);
    assert.deepEqual(notes.bars, [0,192,288]);
    assert.deepEqual(notes.meters, [[0,3,4],[192,2,4]]);

    // In-memory XML fixture exercises a pickup, chord, voices, transposition,
    // note tie, triplets, rests, changed divisions, meter and tempo.
    const result = await page.evaluate(async () => {
      const xml = [
        '<?xml version="1.0" encoding="utf-8"?>',
        '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">',
        '<score-partwise xmlns="http://www.musicxml.org/ns/musicxml"><work><work-title>测试 &amp; A</work-title></work>',
        '<identification><creator type="composer">甲</creator></identification>',
        '<part-list><score-part id="A"><part-name>A</part-name></score-part></part-list><part id="A">',
        '<measure number="0" implicit="yes"><attributes><divisions>1</divisions>',
        '<key><fifths>2</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time>',
        '<transpose><chromatic>-2</chromatic></transpose></attributes>',
        '<direction><sound tempo="84"/></direction>',
        '<note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><tie type="start"/></note>',
        '<note><chord/><pitch><step>F</step><alter>1</alter><octave>4</octave></pitch><duration>1</duration></note>',
        '</measure><measure number="1"><attributes><divisions>3</divisions>',
        '<time><beats>2</beats><beat-type>4</beat-type></time></attributes>',
        '<direction><direction-type><metronome><beat-unit>eighth</beat-unit><beat-unit-dot/>',
        '<per-minute>96</per-minute></metronome></direction-type></direction>',
        '<note><pitch><step>D</step><octave>4</octave></pitch><duration>3</duration><tie type="stop"/></note>',
        '<note><rest/><duration>3</duration></note><backup><duration>6</duration></backup>',
        '<forward><duration>3</duration></forward>',
        ...['A','B','C'].map(s => '<note><pitch><step>' + s + '</step><octave>5</octave></pitch>'
          + '<duration>1</duration><voice>2</voice></note>'),
        '</measure></part></score-partwise>'
      ].join('');
      const plain = await ScoreImport.read(new File([xml], 'test.musicxml'));
      const zip = fflate.zipSync({
        'META-INF/container.xml': fflate.strToU8('<container><rootfiles><rootfile full-path="dir/score.xml"/></rootfiles></container>'),
        'dir/score.xml': fflate.strToU8(xml)
      });
      const compressed = await ScoreImport.read(new File([zip], 'test.mxl'));
      const timewise = '<score-timewise><measure number="1"><part id="P1">'
        + '<note><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration></note>'
        + '</part></measure></score-timewise>';
      const other = await ScoreImport.read(new File([timewise], 'test.xml'));
      const invalid = [];
      for (const [name, contents] of [
        ['bad.xml', '<score-partwise>'], ['bad.mid', 'MThd'], ['bad.mxl', 'PK...'],
        ['empty.xml', '<score-partwise/>'], ['entity.xml', '<!DOCTYPE r [<!ENTITY x "x">]><r>&x;</r>']
      ]) {
        try { await ScoreImport.read(new File([contents], name)); }
        catch (e) { invalid.push(e.message); }
      }
      return { plain, compressed, other, invalid };
    });
    const { plain, compressed, other, invalid } = result;
    assert.deepEqual(plain, { ...compressed, file: plain.file });
    assert.equal(plain.title, '测试 & A');
    assert.equal(plain.composer, '甲');
    assert.deepEqual(plain.keys, [[0,'C']]);
    assert.deepEqual(plain.meters, [[0,3,4],[480,2,4]]);
    assert.deepEqual(plain.tempos, [[0,84],[480,72]]);
    assert.deepEqual(plain.bars, [0,480,1440]);
    assert.deepEqual(plain.notes.map(n => n.slice(0,3)), [
      [0,960,60], [0,480,64], [960,160,79], [1120,160,81], [1280,160,70]
    ]);
    assert.deepEqual(other.notes, [[0,480,64,0,90]]);
    assert.equal(invalid.length, 5);
    assert(invalid.every(message => /[\u4e00-\u9fff]/.test(message)));
    assert.deepEqual(requests, []);
    console.log('PASS offline MIDI (' + count + ' source notes), MusicXML, MXL and 5 invalid inputs');
  } finally {
    await browser.close();
  }
}

test().catch(err => { console.error(err); process.exitCode = 1; });
