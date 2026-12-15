/* Real offline Chrome AudioContext. The analyser precedes a silent output. */
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { homedir } = require('node:os');
const { chromium } = require(require.resolve('playwright', { paths: [
  __dirname, resolve(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
]}));

async function test() {
  const browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'chrome', headless: true });
  try {
    const page = await browser.newPage({ offline: true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', request => errors.push(request.url()));
    await page.evaluate(() => { window.SCORES = []; });
    for (const file of ['data/chaconne', 'src/structure', 'src/arrange', 'src/fingering', 'src/playback']) {
      await page.addScriptTag({ path: resolve(__dirname, '..', file + '.js') });
    }
    const info = await page.evaluate(async () => {
      const sleep = ms => new Promise(done => setTimeout(done, ms));
      function check(ok, label) { if (!ok) throw new Error(label); }
      function near(value, target, epsilon = .00001) {
        check(Math.abs(value - target) < epsilon, value + ' expected ' + target);
      }
      const arrange = s => Fingering.optimize(s, Arrangement.arrange(s, { level: 3, frets: 15, transpose: 0 }));
      const original = Structure.extract(SCORES[0]);
      const first = arrange(original);
      const frames = [];
      const p = new Playback((seconds, active) => frames.push([seconds, active]));
      p.load(original, first);
      near(p.duration, 770);
      check(!p.playing && p.position === 0, 'Initial position');
      p.setVolume(0);
      await p.play();
      p.pause();
      const ctx = p._audio;
      const meter = ctx.createAnalyser(), muted = ctx.createGain();
      muted.gain.value = 0;
      meter.fftSize = 1024;
      p._master.disconnect();
      p._master.connect(meter).connect(muted).connect(ctx.destination);
      const samples = new Float32Array(meter.fftSize);
      function rms() {
        meter.getFloatTimeDomainData(samples);
        return Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
      }
      p.setVolume(.75);
      const fired = [];
      const proto = AudioBufferSourceNode.prototype;
      const start = proto.start, stop = proto.stop;
      // Observe the real audio nodes without replacing the Web Audio renderer.
      proto.start = function (when, offset) {
        fired.push({ node: this, when, offset, hz: this.playbackRate.value / (this.loopEnd - this.loopStart) });
        return start.apply(this, arguments);
      };
      proto.stop = function (when) {
        const hit = fired.find(x => x.node === this);
        if (hit && when !== undefined) hit.end = when;
        return stop.apply(this, arguments);
      };
      p.seek(0);
      await p.play();
      const chord = first.notes.filter(n => n.tick === 0);
      check(chord.length > 1 && fired.length >= chord.length, 'Chord voices');
      for (let i = 0; i < chord.length; i++) {
        near(fired[i].when, fired[0].when);
        near(fired[i].end - fired[i].when, original.clock.seconds(chord[i].duration));
        near(fired[i].hz, 440 * 2 ** ((chord[i].pitch - 69) / 12), .002);
      }
      await sleep(160);
      const opening = rms();
      check(opening > .001, 'No output from actual audio graph');
      check(frames.some(([t, running]) => running && t > 0), 'Missing frame for playhead highlighting');
      p.pause();
      const paused = p.position;
      await sleep(120);
      near(p.position, paused);
      near(rms(), 0);
      check(!p.playing && frames.at(-1)[1] === false, 'Pause');
      p.seek(.72);
      fired.length = 0;
      await p.play();
      check(fired[0].offset > .6, 'Held note retriggered instead of resuming');
      await sleep(110);
      const held = rms();
      check(held > .0001, 'Missing held note');
      const beforeSpeed = p.position;
      p.setSpeed(2);
      near(p.position, beforeSpeed, .025);
      const scoreAt = p.position, audioAt = ctx.currentTime;
      await sleep(155);
      near(p.position - scoreAt, 2 * (ctx.currentTime - audioAt - .025), .035);
      fired.length = 0;
      p.seek(1.25);
      const next = fired.find(x => x.offset === 0);
      check(next, 'Upcoming note missing after seek');
      near(next.when - fired[0].when, .125);
      near(next.end - next.when, .25);
      const second = Structure.extract({ ppq: 480, tempos: [[0,120],[480,60]],
        notes: [[0,960,69,0,96]], bars: [0,960] });
      const short = arrange(second);
      p.load(second, short);
      near(p.duration, 1.5);
      await sleep(250);
      near(rms(), 0);
      check(!p.playing && !p.position && !p._voices.size, 'Track switch must cancel scheduled notes');
      p.setSpeed(.5);
      p.seek(1.1);
      await p.play();
      await sleep(130);
      const sustained = rms();
      check(sustained > .0001, 'Long note cut after sample end');
      p.setVolume(0);
      await sleep(120);
      near(rms(), 0);
      p.seek(1.45);
      await sleep(250);
      check(!p.playing && !frames.at(-1)[1], 'End did not pause');
      near(p.position, p.duration);
      await p.play();
      check(p.playing && p.position < .1, 'Replay must start at zero');
      p.pause();
      const pending = p.play();
      p.load(original, first);
      await pending;
      check(!p.playing && !p.position && !p._voices.size, 'Stale asynchronous play request');
      await ctx.close();
      return { chordSize: chord.length, frames: frames.length, opening, held, sustained };
    });
    assert.deepEqual(errors, []);
    console.log('PASS offline audio, pitches, timing, seek, speed, sustain, mute, switch, replay', info);
  } finally {
    await browser.close();
  }
}
test().catch(err => { console.error(err); process.exitCode = 1; });
