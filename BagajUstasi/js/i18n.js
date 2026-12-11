(function () {
  'use strict';
  const pref = ((navigator.languages && navigator.languages[0]) || navigator.language || 'en').toLowerCase();
  const forced = new URLSearchParams(location.search).get('lang');
  const lang = forced === 'tr' || forced === 'en' ? forced : (pref.startsWith('tr') ? 'tr' : 'en');
  const S = {
    en: {
      title: 'Trunk Pack<span>Master</span>', play: 'PLAY', level: 'Level',
      soundOn: 'SOUND: ON', soundOff: 'SOUND: OFF', musicOn: 'MUSIC: ON', musicOff: 'MUSIC: OFF',
      t_drag: 'Drag the bags into the trunk', t_rotate: 'Tap a bag to rotate it',
      t_fill: 'Fill every gap in the trunk!',
      done: 'All Packed!', next: 'NEXT LEVEL', time: 'Time',
      paused: 'Paused', resume: 'RESUME', restart: 'RESTART', menu: 'MENU',
      noAd: 'No ad available right now', hintUsed: 'Hint used',
      noHints: 'No hints left: earn one with every new 3-star level', hintEarned: '+1 hint',
      praise: ['Perfect fit!', 'Nice packing!', 'Tidy trunk!', 'Great!'],
      chapters: 'GARAGE', garage: 'Garage', replay: 'REPLAY', ok: 'GOT IT',
      need: '★ {n} needed', finishPrev: 'Finish the previous vehicle', newCar: 'New vehicle unlocked: {v}!',
      needMore: 'Collect {n} more ★ to unlock the next vehicle. Replay levels for more stars!',
      lockedCar: 'Locked: collect {n} more ★', continueEndless: 'CONTINUE: LEVEL {n}',
      daily: 'DAILY PUZZLE', dailyDone: 'Daily puzzle solved!', dailyToday: 'Solved today ✓', streak: '🔥 Streak: {n} days',
      rush: 'TIME RUSH', best: 'Best', trunks: 'Trunks', timeUp: "Time's Up!", revive: '▶ +15 SEC', again: 'PLAY AGAIN',
      score: '{n} trunks packed', plusTime: '+{n}s',
      r_fragile: 'Fragile goes on top: nothing above it!', r_heavy: 'Heavy cases must sit on the floor!', r_upright: 'This side up: it can\'t be rotated!',
      i_fragile_t: 'Fragile!', i_fragile: 'Glass breaks under weight. Fragile bags must go at the very top, with nothing above them.',
      i_heavy_t: 'Heavy!', i_heavy: 'Heavy cases must rest on the trunk floor.',
      i_upright_t: 'This Side Up!', i_upright: 'Crates with arrows can\'t be rotated. Find the spot that fits them as they are.'
    },
    tr: {
      title: 'Bagaj<span>Ustası</span>', play: 'OYNA', level: 'Seviye',
      soundOn: 'SES: AÇIK', soundOff: 'SES: KAPALI', musicOn: 'MÜZİK: AÇIK', musicOff: 'MÜZİK: KAPALI',
      t_drag: 'Çantaları bagaja sürükle', t_rotate: 'Döndürmek için çantaya dokun',
      t_fill: 'Bagajda boşluk kalmasın!',
      done: 'Hepsi Sığdı!', next: 'SONRAKİ SEVİYE', time: 'Süre',
      paused: 'Durduruldu', resume: 'DEVAM', restart: 'YENİDEN BAŞLA', menu: 'MENÜ',
      noAd: 'Şu an reklam yok', hintUsed: 'İpucu kullanıldı',
      noHints: 'İpucu kalmadı: her yeni 3 yıldızlı seviye 1 ipucu kazandırır', hintEarned: '+1 ipucu',
      praise: ['Tam oturdu!', 'Süper yerleştirme!', 'Derli toplu!', 'Harika!'],
      chapters: 'GARAJ', garage: 'Garaj', replay: 'TEKRAR', ok: 'ANLADIM',
      need: '★ {n} gerekli', finishPrev: 'Önceki aracı bitir', newCar: 'Yeni araç açıldı: {v}!',
      needMore: 'Sonraki araç için {n} ★ daha topla. Bölümleri tekrar oynayıp yıldız kazan!',
      lockedCar: 'Kilitli: {n} ★ daha topla', continueEndless: 'DEVAM: SEVİYE {n}',
      daily: 'GÜNLÜK BULMACA', dailyDone: 'Günlük bulmaca çözüldü!', dailyToday: 'Bugün çözüldü ✓', streak: '🔥 Seri: {n} gün',
      rush: 'ZAMANA KARŞI', best: 'En iyi', trunks: 'Bagaj', timeUp: 'Süre Doldu!', revive: '▶ +15 SN', again: 'TEKRAR OYNA',
      score: '{n} bagaj dolduruldu', plusTime: '+{n} sn',
      r_fragile: 'Kırılacak eşya en üstte olmalı!', r_heavy: 'Ağır valiz tabana konmalı!', r_upright: 'Bu taraf yukarı: döndürülemez!',
      i_fragile_t: 'Kırılacak!', i_fragile: 'Cam ağırlık altında kırılır. Kırılacak çantalar en üste gelmeli, üstlerinde hiçbir şey olmamalı.',
      i_heavy_t: 'Ağır!', i_heavy: 'Ağır valizler bagajın tabanına oturmalı.',
      i_upright_t: 'Bu Taraf Yukarı!', i_upright: 'Oklu kasalar döndürülemez. Onlara olduğu gibi uyan yeri bul.'
    }
  };
  document.documentElement.lang = lang;
  window.LANG = lang;
  window.T = (k) => (S[lang][k] !== undefined ? S[lang][k] : (S.en[k] !== undefined ? S.en[k] : k));
  window.Tf = (k, vars) => String(window.T(k)).replace(/\{(\w+)\}/g, (m, n) => (vars[n] !== undefined ? vars[n] : m));
})();
