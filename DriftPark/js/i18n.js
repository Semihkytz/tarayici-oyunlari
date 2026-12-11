(function () {
  'use strict';
  const pref = ((navigator.languages && navigator.languages[0]) || navigator.language || 'en').toLowerCase();
  const forced = new URLSearchParams(location.search).get('lang');
  const lang = forced === 'tr' || forced === 'en' ? forced : (pref.startsWith('tr') ? 'tr' : 'en');
  const S = {
    en: {
      title: 'Drift<span>Park</span>', play: 'PLAY', level: 'Level',
      soundOn: 'SOUND: ON', soundOff: 'SOUND: OFF', musicOn: 'MUSIC: ON', musicOff: 'MUSIC: OFF',
      maps: 'MAPS', garage: 'GARAGE', mapsTitle: 'Maps', garageTitle: 'Garage',
      t_touch: 'Drag anywhere to drive', t_keys: 'Arrows / WASD to drive, SPACE to drift',
      t_park: 'Stop inside the glowing spot!', t_drift: 'Turn hard at speed to DRIFT',
      t_reverse: 'Pull back to reverse',
      parked: 'Parked!', next: 'NEXT LEVEL', replay: 'REPLAY', time: 'Time', hits: 'Hits',
      paused: 'Paused', resume: 'RESUME', restart: 'RESTART', menu: 'MENU',
      help: 'Drag to steer and drive. Pull back to reverse. Release to brake.',
      helpKeys: 'Arrows / WASD: drive · SPACE: handbrake drift · R: restart',
      wrecked: 'Wrecked!', wreckedText: 'Too many crashes. Drive gently near walls and cars!',
      retry: 'TRY AGAIN', skip: '▶ SKIP LEVEL', noAd: 'No ad available right now',
      double: '▶ DOUBLE COINS', doubled: 'Coins doubled!', free: '▶ +{n} FREE COINS',
      coinsEarned: '+{n}', driftBonus: 'Drift bonus', perfect: 'PERFECT!',
      select: 'SELECT', selected: 'SELECTED', buy: 'BUY {n}', notEnough: 'Not enough coins',
      speed: 'Speed', grip: 'Grip', drift: 'Drift', newCar: 'New car: {v}!',
      lockedMap: 'Finish {m} to unlock', endless: 'ENDLESS: LEVEL {n}', newMap: 'New map unlocked: {m}!',
      crash: 'Crash!', cone: 'Cone!', driftTxt: 'DRIFT', allCoins: 'All coins!'
    },
    tr: {
      title: 'Drift<span>Park</span>', play: 'OYNA', level: 'Seviye',
      soundOn: 'SES: AÇIK', soundOff: 'SES: KAPALI', musicOn: 'MÜZİK: AÇIK', musicOff: 'MÜZİK: KAPALI',
      maps: 'HARİTALAR', garage: 'GARAJ', mapsTitle: 'Haritalar', garageTitle: 'Garaj',
      t_touch: 'Sürmek için ekranı sürükle', t_keys: 'Oklar / WASD ile sür, BOŞLUK ile drift',
      t_park: 'Parlayan alanın içinde dur!', t_drift: 'Hızlıyken sert dön: DRIFT',
      t_reverse: 'Geri gitmek için geriye çek',
      parked: 'Park Edildi!', next: 'SONRAKİ SEVİYE', replay: 'TEKRAR', time: 'Süre', hits: 'Çarpma',
      paused: 'Durduruldu', resume: 'DEVAM', restart: 'YENİDEN BAŞLA', menu: 'MENÜ',
      help: 'Sürmek için sürükle. Geri gitmek için geriye çek. Bırakınca fren yapar.',
      helpKeys: 'Oklar / WASD: sür · BOŞLUK: el freni drift · R: yeniden başla',
      wrecked: 'Hurda Oldu!', wreckedText: 'Çok fazla çarptın. Duvar ve arabaların yanında yavaş git!',
      retry: 'TEKRAR DENE', skip: '▶ SEVİYEYİ GEÇ', noAd: 'Şu an reklam yok',
      double: '▶ ALTINLARI İKİYE KATLA', doubled: 'Altınlar ikiye katlandı!', free: '▶ +{n} BEDAVA ALTIN',
      coinsEarned: '+{n}', driftBonus: 'Drift bonusu', perfect: 'MÜKEMMEL!',
      select: 'SEÇ', selected: 'SEÇİLDİ', buy: 'SATIN AL {n}', notEnough: 'Yeterli altın yok',
      speed: 'Hız', grip: 'Tutuş', drift: 'Drift', newCar: 'Yeni araba: {v}!',
      lockedMap: '{m} bitince açılır', endless: 'SONSUZ: SEVİYE {n}', newMap: 'Yeni harita açıldı: {m}!',
      crash: 'Çarptın!', cone: 'Koni!', driftTxt: 'DRIFT', allCoins: 'Tüm altınlar!'
    }
  };
  document.documentElement.lang = lang;
  window.LANG = lang;
  window.T = (k) => (S[lang][k] !== undefined ? S[lang][k] : (S.en[k] !== undefined ? S.en[k] : k));
  window.Tf = (k, vars) => String(window.T(k)).replace(/\{(\w+)\}/g, (m, n) => (vars[n] !== undefined ? vars[n] : m));
})();
