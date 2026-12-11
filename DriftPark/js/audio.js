// Procedural sound (WebAudio), no audio files: engine and tyre loops, one-shot effects and a music loop.
(function () {
  'use strict';
  const Sfx = {
    ac: null, master: null, noise: null, muted: false, adMuted: false, platMuted: false,
    eng: null, skid: null,
    init() {
      if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ac = this.ac = new AC();
      this.master = ac.createGain(); this.master.connect(ac.destination); this._applyVol();
      const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      this._loops();
    },
    _loops() {
      const ac = this.ac;
      // engine: two detuned saws through a lowpass, pitch follows speed
      const g = ac.createGain(); g.gain.value = 0;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; lp.Q.value = 3;
      const o1 = ac.createOscillator(), o2 = ac.createOscillator();
      o1.type = 'sawtooth'; o2.type = 'square'; o1.frequency.value = 50; o2.frequency.value = 25;
      const g2 = ac.createGain(); g2.gain.value = 0.5;
      o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(this.master);
      o1.start(); o2.start();
      this.eng = { g, lp, o1, o2 };
      // tyre screech: band-passed noise
      const sg = ac.createGain(); sg.gain.value = 0;
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 6;
      const ns = ac.createBufferSource(); ns.buffer = this.noise; ns.loop = true;
      ns.connect(bp); bp.connect(sg); sg.connect(this.master); ns.start();
      this.skid = { g: sg, bp };
    },
    // rpm 0..1, load 0..1 (throttle), on: engine running
    engine(rpm, load, on) {
      if (!this.eng) return;
      const t = this.ac.currentTime, e = this.eng;
      const f = 42 + rpm * 120;
      e.o1.frequency.setTargetAtTime(f, t, 0.05);
      e.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
      e.lp.frequency.setTargetAtTime(350 + rpm * 900 + load * 500, t, 0.08);
      e.g.gain.setTargetAtTime(on ? 0.05 + load * 0.05 + rpm * 0.03 : 0, t, 0.1);
    },
    screech(amount) {
      if (!this.skid) return;
      const t = this.ac.currentTime;
      this.skid.g.gain.setTargetAtTime(Math.min(1, amount) * 0.09, t, 0.06);
      this.skid.bp.frequency.setTargetAtTime(1200 + amount * 700, t, 0.1);
    },
    _applyVol() { if (this.master) this.master.gain.value = (this.muted || this.adMuted || this.platMuted) ? 0 : 0.8; },
    setMuted(m) { this.muted = m; this._applyVol(); },
    setAdMute(m) { this.adMuted = m; this._applyVol(); },
    setPlatformMute(m) { this.platMuted = !!m; this._applyVol(); },
    tone(freq, dur, type, vol, delay, slide) {
      if (!this.ac) return;
      const ac = this.ac, t = ac.currentTime + (delay || 0);
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol || 0.15, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
    },
    thud(freq, dur, vol, delay) {
      if (!this.ac) return;
      const ac = this.ac, t = ac.currentTime + (delay || 0);
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = this.noise; f.type = 'lowpass'; f.frequency.value = freq;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.02);
    },
    click() { this.tone(660, 0.07, 'triangle', 0.12); },
    coin(i) { const f = 880 * Math.pow(2, (Math.min(i || 0, 12) % 13) / 24); this.tone(f, 0.09, 'square', 0.05); this.tone(f * 1.5, 0.16, 'square', 0.045, 0.06); },
    crash(power) { const p = Math.min(1, power); this.thud(320 + p * 500, 0.3 + p * 0.25, 0.5 + p * 0.6); this.tone(70, 0.2, 'sine', 0.2 * p + 0.05); },
    cone() { this.tone(300, 0.08, 'triangle', 0.12, 0, 180); this.thud(1800, 0.08, 0.25); },
    bad() { this.tone(200, 0.18, 'sawtooth', 0.06, 0, 140); },
    lock() { this.tone(520, 0.08, 'sine', 0.1); this.tone(780, 0.12, 'sine', 0.1, 0.07); },
    buy() { [660, 880, 1320].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.12, i * 0.07)); },
    win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.38, 'triangle', 0.14, 0.05 + i * 0.11)); this.tone(1568, 0.5, 'sine', 0.06, 0.5); },
    fail() { [392, 330, 262].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.12, i * 0.16)); }
  };
  window.Sfx = Sfx;

  // Upbeat loop (Am - F - C - G) with a kick on every beat. Plays through Sfx.master, so mute, ads and the platform mute cover it.
  const PADS = [[-3, 0, 4], [-7, -3, 0], [0, 4, 7], [-5, -1, 2]];
  const ROOTS = [-3, -7, 0, -5];
  const LEAD = [[2, 1, 0, 1, 2, 2, 1, 0], [0, 2, 1, 2, 0, 1, 2, 1]];
  const Music = {
    on: true, gain: null, timer: null, step: 0, next: 0, key: 0,
    start() {
      const ac = Sfx.ac;
      if (!ac || this.timer) return;
      this.gain = ac.createGain(); this.gain.gain.value = this.on ? 1 : 0; this.gain.connect(Sfx.master);
      this.next = ac.currentTime + 0.2;
      this.timer = setInterval(() => this.tick(), 100);
    },
    setOn(v) { this.on = v; if (this.gain) this.gain.gain.setTargetAtTime(v ? 1 : 0, Sfx.ac.currentTime, 0.15); },
    setKey(k) { this.key = k; },
    tick() {
      const ac = Sfx.ac;
      if (!ac || ac.state !== 'running') return;
      if (this.next < ac.currentTime) this.next = ac.currentTime + 0.05;
      while (this.next < ac.currentTime + 0.35) { this.play(this.step, this.next); this.step++; this.next += 0.2; }
    },
    osc(freq, t, dur, type, vol) {
      const ac = Sfx.ac, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.gain); o.start(t); o.stop(t + dur + 0.05);
    },
    play(s, t) {
      if (!this.on) return;
      const bar = Math.floor(s / 8) % 4, e = s % 8, cyc = Math.floor(s / 32) % 2;
      const f = (semi) => 261.63 * Math.pow(2, (semi + this.key) / 12);
      const ac = Sfx.ac;
      if (e === 0) PADS[bar].forEach((n) => this.osc(f(n), t, 1.6, 'triangle', 0.012));
      // bass: driving eighths
      this.osc(f(ROOTS[bar] - 12 + (e === 7 ? 7 : 0)), t, 0.16, 'square', e % 2 ? 0.018 : 0.028);
      if (e % 2 === 0) this.osc(f(PADS[bar][LEAD[cyc][e]] + 12), t, 0.18, 'square', 0.012);
      // kick on beats, hat off-beats, snare on 2 and 4
      if (e % 2 === 0) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
        g.gain.setValueAtTime(0.11, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
        o.connect(g); g.connect(this.gain); o.start(t); o.stop(t + 0.17);
      }
      if (Sfx.noise) {
        const n = ac.createBufferSource(), hp = ac.createBiquadFilter(), g = ac.createGain();
        const snare = e === 2 || e === 6;
        n.buffer = Sfx.noise; hp.type = snare ? 'bandpass' : 'highpass'; hp.frequency.value = snare ? 1800 : 7500;
        g.gain.setValueAtTime(snare ? 0.05 : (e % 2 ? 0.014 : 0.007), t); g.gain.exponentialRampToValueAtTime(0.0001, t + (snare ? 0.12 : 0.04));
        n.connect(hp); hp.connect(g); g.connect(this.gain); n.start(t, Math.random()); n.stop(t + 0.14);
      }
    }
  };
  window.Music = Music;
})();
