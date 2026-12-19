(() => {
  'use strict';

  // Plucked string with damped partials. A single period has an integer number
  // of samples. Web Audio then corrects its exact pitch independently of tempo.
  function pluck(context, pitch, string) {
    const hz = 440 * 2 ** ((pitch - 69) / 12);
    const rate = 24000;
    const period = Math.round(rate / hz);
    const cycles = Math.ceil(1.8 * hz);
    const buffer = context.createBuffer(1, period * cycles, rate);
    const samples = buffer.getChannelData(0);
    const pick = [.19, .21, .235, .255][string - 1] || .2;
    const tau = 2 * Math.PI;
    const wave = new Float32Array(period);
    // The pluck point shapes the overtones. Higher modes damp more rapidly.
    for (let h = 1; h <= 14 && hz * h < rate * .46; h++) {
      const level = Math.sin(Math.PI * h * pick) / h ** 1.45;
      const decay = Math.exp(-(1.14 + .24 * (h - 1) ** 1.45 + hz / 1550) / hz);
      for (let i = 0; i < period; i++) wave[i] = Math.sin(tau * h * i / period);
      for (let start = 0, a = level; start < samples.length && Math.abs(a) > .00001; start += period, a *= decay) {
        for (let i = 0; i < period; i++) samples[start + i] += a * wave[i];
      }
    }
    // Short soundboard resonances and the fingertip's contact noise.
    let seed = pitch * 197 + string;
    for (let i = 0; i < period * hz * .12; i++) {
      const t = i / (period * hz);
      seed = Math.imul(seed, 1664525) + 1013904223 | 0;
      samples[i] += Math.exp(-55 * t) * (.13 * Math.sin(tau * 315 * t) + .09 * Math.sin(tau * 517 * t))
        + Math.exp(-360 * t) * .1 * seed / 2147483648;
    }
    let peak = 0;
    for (const value of samples) peak = Math.max(peak, Math.abs(value));
    return { buffer, rate: hz * period / rate, period: period / rate, peak };
  }

  class Playback {
    constructor(onFrame) {
      this._frame = onFrame;
      this._position = 0;
      this._duration = 0;
      this._playing = false;
      this._speed = 1;
      this._volume = .75;
      this._events = [];
      this._voices = new Set();
      this._sounds = new Map();
      this._generation = 0;
    }

    get playing() { return this._playing; }
    get duration() { return this._duration; }
    get position() {
      if (!this._playing) return this._position;
      const elapsed = Math.max(0, this._audio.currentTime - this._anchor);
      return Math.min(this.duration, this._position + elapsed * this._speed);
    }

    load(structure, result) {
      this._stop();
      const { seconds } = structure.clock;
      this._duration = seconds(structure.end);
      this._position = 0;
      let lead;
      this._events = result.notes.map(n => {
        const note=n.technique==='S'&&lead?{...n,slideFrom:lead.pitch}:n;
        if(n.role==='melody') lead=n;
        return {start:seconds(n.tick),end:seconds(n.tick+n.duration),note};
      }).sort((a, b) => a.start - b.start);
      this._frame(0, false);
    }

    async play() {
      if (this._playing || !this._duration) return;
      const id = ++this._generation;
      if (!this._audio) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) throw new Error('浏览器不支持 Web Audio，请使用新版 Chrome 或 Edge。');
        this._audio = new Audio({ latencyHint: 'interactive' });
        this._master = this._audio.createGain();
        this._master.gain.value = this._volume;
        this._master.connect(this._audio.destination);
      }
      await this._audio.resume();
      // A song switch, pause or another play request may occur while resuming.
      if (id !== this._generation) return;
      if (this._position >= this.duration) this._position = 0;
      this._begin();
    }

    pause() {
      this._position = this.position;
      this._stop();
      this._frame(this._position, false);
    }

    seek(seconds) {
      if (!Number.isFinite(seconds)) return;
      const resume = this.playing;
      this._stop();
      this._position = Math.max(0, Math.min(this.duration, seconds));
      if (resume && this._position < this.duration) this._begin();
      else this._frame(this._position, false);
    }

    setSpeed(multiplier) {
      if (!(Number.isFinite(multiplier) && multiplier > 0) || multiplier === this._speed) return;
      const position = this.position;
      this._speed = multiplier;
      if (this._playing) this.seek(position);
    }

    setVolume(value) {
      if (!Number.isFinite(value)) return;
      this._volume = Math.min(1, Math.max(0, value));
      if (this._master) this._master.gain.setTargetAtTime(this._volume, this._audio.currentTime, .006);
    }

    _begin() {
      this._playing = true;
      this._anchor = this._audio.currentTime + .025;
      // Search by end, not by onset, to restore strings held across a seek.
      this._next = this._events.findIndex(e => e.end > this._position);
      if (this._next < 0) this._next = this._events.length;
      this._schedule();
      this._timer = setInterval(() => this._schedule(), 45);
      const update = () => {
        if (!this.playing) return;
        this._raf = requestAnimationFrame(update);
        this._frame(this.position, true);
      };
      update();
    }

    _stop() {
      this._playing = false;
      this._generation++;
      clearInterval(this._timer);
      cancelAnimationFrame(this._raf);
      for (const source of this._voices) {
        source.stop();
        source.disconnect();
      }
      this._voices.clear();
    }

    _schedule() {
      if (this.position >= this.duration) {
        this._position = this.duration;
        this._stop();
        this._frame(this.duration, false);
        return;
      }
      const until = this._audio.currentTime + (document.hidden ? 1.4 : .4);
      while (this._next < this._events.length) {
        const event = this._events[this._next];
        const onset = this._anchor + (event.start - this._position) / this._speed;
        if (onset > until) break;
        this._next++;
        const end = this._anchor + (event.end - this._position) / this._speed;
        if (end > Math.max(this._audio.currentTime, this._anchor)) this._sound(event.note, onset, end);
      }
    }

    _sound(note, onset, end) {
      const ctx = this._audio;
      const key = note.pitch * 10 + note.string;
      if (!this._sounds.has(key)) this._sounds.set(key, pluck(ctx, note.pitch, note.string));
      const sound = this._sounds.get(key);
      const when = Math.max(onset, this._anchor, ctx.currentTime);
      const length = end - when;
      if (length <= 0) return;
      const source = ctx.createBufferSource();
      source.buffer = sound.buffer;
      source.playbackRate.value = sound.rate;
      if(note.slideFrom!=null && when-onset<.01){
        source.playbackRate.setValueAtTime(sound.rate*2**((note.slideFrom-note.pitch)/12),when);
        source.playbackRate.exponentialRampToValueAtTime(sound.rate,when+Math.min(.075,length*.35));
      }
      // A quiet final cycle continues until the notated release, even at
      // practice speeds. Resume within the waveform without a fresh attack.
      source.loop = true;
      source.loopStart = sound.buffer.duration - sound.period;
      source.loopEnd = sound.buffer.duration;
      let offset = (when - onset) * sound.rate;
      if (offset >= source.loopStart) offset = source.loopStart + ((offset - source.loopStart) % sound.period);
      const envelope = ctx.createGain();
      const level = .248 * ((note.velocity ?? 90) / 127) ** .78 * (note.technique ? .76 : note.role === 'harmony' ? .82 : 1) / sound.peak;
      envelope.gain.setValueAtTime(0, when);
      envelope.gain.linearRampToValueAtTime(level, when + Math.min(.002, length * .15));
      envelope.gain.setValueAtTime(level, end - Math.min(.023, length * .32));
      envelope.gain.linearRampToValueAtTime(0, end);
      source.connect(envelope).connect(this._master);
      source.onended = () => {
        this._voices.delete(source);
        source.disconnect();
        envelope.disconnect();
      };
      this._voices.add(source);
      source.start(when, offset);
      source.stop(end);
    }
  }

  window.Playback = Playback;
})();
