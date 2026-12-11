// Procedural sound: no audio files needed.
(function () {
  'use strict';
  const SPRAY = { washer: [3200, 0.7, 0.20], water: [1700, 0.6, 0.17], foam: [850, 1.3, 0.20], cloth: [450, 2.2, 0.10], sponge: [650, 1.6, 0.13] };
  const Sfx = {
    ac: null, master: null, filter: null, sprayGain: null, cur: null, muted: false, adMuted: false, platMuted: false,
    init() {
      if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ac = this.ac = new AC();
      this.master = ac.createGain();
      this.master.connect(ac.destination);
      this._applyVol();
      const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
      this.filter = ac.createBiquadFilter(); this.filter.type = 'bandpass';
      this.filter.frequency.value = 2000; this.filter.Q.value = 0.7;
      this.sprayGain = ac.createGain(); this.sprayGain.gain.value = 0;
      src.connect(this.filter); this.filter.connect(this.sprayGain); this.sprayGain.connect(this.master);
      src.start();
    },
    _applyVol() { if (this.master) this.master.gain.value = (this.muted || this.adMuted || this.platMuted) ? 0 : 0.8; },
    setMuted(m) { this.muted = m; this._applyVol(); },
    setAdMute(m) { this.adMuted = m; this._applyVol(); },
    setPlatformMute(m) { this.platMuted = !!m; this._applyVol(); },
    setSpray(kind) {
      if (!this.ac || kind === this.cur) return;
      this.cur = kind;
      const t = this.ac.currentTime, c = SPRAY[kind];
      if (!c) { this.sprayGain.gain.setTargetAtTime(0, t, 0.05); return; }
      this.filter.frequency.setTargetAtTime(c[0], t, 0.05);
      this.filter.Q.setTargetAtTime(c[1], t, 0.05);
      this.sprayGain.gain.setTargetAtTime(c[2], t, 0.04);
    },
    tone(freq, dur, type, vol, delay) {
      if (!this.ac) return;
      const ac = this.ac, t = ac.currentTime + (delay || 0);
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol || 0.15, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + dur + 0.02);
    },
    click() { this.tone(660, 0.07, 'triangle', 0.12); },
    chime() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.14, i * 0.09)); },
    win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.15, i * 0.12)); },
    coin() { this.tone(988, 0.08, 'square', 0.05); this.tone(1319, 0.2, 'square', 0.05, 0.07); }
  };
  window.Sfx = Sfx;
})();
