// Procedural sound effects (WebAudio), no audio files.
(function () {
  'use strict';
  const Sfx = {
    ac: null, master: null, noise: null, muted: false, adMuted: false, platMuted: false,
    init() {
      if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ac = this.ac = new AC();
      this.master = ac.createGain(); this.master.connect(ac.destination); this._applyVol();
      const len = ac.sampleRate, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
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
      s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.02);
    },
    click() { this.tone(660, 0.07, 'triangle', 0.12); },
    pick() { this.tone(420, 0.09, 'sine', 0.14, 0, 640); },
    rotate() { this.tone(900, 0.05, 'square', 0.04); this.tone(1200, 0.05, 'square', 0.03, 0.04); },
    drop(combo) { this.thud(500, 0.16, 0.5); this.tone(260 + (combo || 0) * 40, 0.12, 'sine', 0.12); },
    bad() { this.tone(200, 0.18, 'sawtooth', 0.06, 0, 140); },
    slam() { this.thud(260, 0.35, 0.9); this.tone(90, 0.25, 'sine', 0.25); },
    win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.38, 'triangle', 0.14, 0.35 + i * 0.11)); }
  };
  window.Sfx = Sfx;

  // Soft looping background tune (C - Am - F - G), scheduled ahead with a small look-ahead timer.
  // It plays through Sfx.master, so the sound toggle, ads and the platform mute silence it too.
  const PADS = [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]];
  const ROOTS = [0, -3, -7, -5];
  const ARP = [[0, 1, 2, 1, 2, 1, 0, 1], [2, 1, 0, 1, 2, 0, 1, 2]];
  const Music = {
    on: true, gain: null, timer: null, step: 0, next: 0, key: 0,
    start() {
      const ac = Sfx.ac;
      if (!ac || this.timer) return;
      this.gain = ac.createGain(); this.gain.gain.value = this.on ? 1 : 0; this.gain.connect(Sfx.master);
      this.next = ac.currentTime + 0.2;
      this.timer = setInterval(() => this.tick(), 120);
    },
    setOn(v) { this.on = v; if (this.gain) this.gain.gain.setTargetAtTime(v ? 1 : 0, Sfx.ac.currentTime, 0.15); },
    setKey(k) { this.key = k; },
    tick() {
      const ac = Sfx.ac;
      if (!ac || ac.state !== 'running') return;
      if (this.next < ac.currentTime) this.next = ac.currentTime + 0.05;
      while (this.next < ac.currentTime + 0.4) { this.play(this.step, this.next); this.step++; this.next += 0.3; }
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
      if (e === 0) PADS[bar].forEach((n) => this.osc(f(n), t, 2.3, 'sine', 0.016));
      if (e === 0 || e === 4 || (cyc && e === 6)) this.osc(f(ROOTS[bar] - 12), t, 0.45, 'triangle', 0.06);
      this.osc(f(PADS[bar][ARP[cyc][e]] + 12), t, 0.25, 'sine', e % 2 ? 0.018 : 0.028);
      if (e % 2 === 1 && Sfx.noise) {
        const ac = Sfx.ac, n = ac.createBufferSource(), hp = ac.createBiquadFilter(), g = ac.createGain();
        n.buffer = Sfx.noise; hp.type = 'highpass'; hp.frequency.value = 7000;
        g.gain.setValueAtTime(0.012, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        n.connect(hp); hp.connect(g); g.connect(this.gain); n.start(t); n.stop(t + 0.06);
      }
    }
  };
  window.Music = Music;
})();
