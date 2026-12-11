// Thin wrapper over the CrazyGames SDK v3. Every call is a safe no-op when the SDK is missing,
// so the same build also runs locally, on itch.io, or on another portal.
(function () {
  'use strict';
  const Ads = {
    sdk: null, ok: false,
    // Basic Launch on CrazyGames has ads switched off, and a rewarded button that does nothing gets a game
    // rejected. Keep this false until the game is in Full Launch; games must then hide every rewarded
    // offer unless canReward() is true.
    rewardedEnabled: false,
    canReward() { return this.ok && this.rewardedEnabled; },
    async init() {
      try {
        const cg = window.CrazyGames && window.CrazyGames.SDK;
        if (!cg) return;
        await cg.init();
        this.sdk = cg;
        this.ok = cg.environment !== 'disabled';
      } catch (e) { console.warn('[Ads] SDK init failed', e); }
    },
    _call(fn) { if (!this.ok) return; try { fn(this.sdk); } catch (e) { console.warn('[Ads]', e); } },
    gameplayStart() { this._call(s => s.game.gameplayStart()); },
    gameplayStop() { this._call(s => s.game.gameplayStop()); },
    happytime() { this._call(s => s.game.happytime()); },
    _ad(type) {
      return new Promise((resolve) => {
        if (!this.ok) { resolve(null); return; }
        let done = false;
        const fin = (v) => { if (done) return; done = true; Sfx.setAdMute(false); resolve(v); };
        try {
          this.sdk.ad.requestAd(type, {
            adStarted: () => Sfx.setAdMute(true),
            adFinished: () => fin(true),
            adError: () => fin(false)
          });
        } catch (e) { fin(false); }
      });
    },
    // Data Module: same API as localStorage, synced to the CrazyGames account.
    dataGet(k) { try { return this.ok && this.sdk.data ? this.sdk.data.getItem(k) : null; } catch (e) { return null; } },
    dataSet(k, v) { this._call(s => { if (s.data) s.data.setItem(k, v); }); },
    // Platform-level mute (CrazyGames site sound toggle).
    onPlatformMute(cb) {
      this._call(s => {
        const g = s.game;
        if (!g || !g.settings) return;
        cb(!!g.settings.muteAudio);
        if (g.addSettingsChangeListener) g.addSettingsChangeListener((st) => cb(!!st.muteAudio));
      });
    },
    midgame() { return this._ad('midgame'); },
    async rewarded() { if (!this.canReward()) return false; return !!(await this._ad('rewarded')); }
  };
  window.Ads = Ads;
})();
