(function () {
  'use strict';
  const pref = ((navigator.languages && navigator.languages[0]) || navigator.language || 'en').toLowerCase();
  const forced = new URLSearchParams(location.search).get('lang');
  const lang = forced === 'tr' || forced === 'en' ? forced : (pref.startsWith('tr') ? 'tr' : 'en');
  const S = {
    en: {
      title: 'Mud Buster<span>Car Wash</span>', play: 'PLAY', shop: 'UPGRADES', upgrades: 'Upgrades',
      garage: 'GARAGE', garageT: 'Garage', garageSub: 'Unlock new cars. Better cars pay more!',
      washes: 'Washed', pay: 'Pay', buy: 'BUY', isNew: 'NEW!',
      soundOn: 'SOUND: ON', soundOff: 'SOUND: OFF', back: 'BACK', level: 'Level',
      st_wash: 'Pressure Wash!', st_scrub: 'Scrub the Stains!', st_foam: 'Foam It!', st_rinse: 'Rinse!', st_polish: 'Polish!',
      s_wash: 'Wash', s_scrub: 'Stains', s_foam: 'Foam', s_rinse: 'Rinse', s_polish: 'Polish',
      h_wash: 'Hold & drag to blast the mud', h_scrub: 'Rub back and forth over the stains',
      h_foam: 'Cover the whole car in foam', h_rinse: 'Rinse all the foam off', h_polish: 'Polish away the water spots',
      wants: 'Order', vip: 'VIP', tipHint: '★★★ = big tip!',
      done: 'Squeaky Clean!', next: 'NEXT CUSTOMER',
      r_base: 'Payment', r_tip: 'Tip', r_combo: 'Combo bonus',
      double: '▶ WATCH AD: 2x COINS', doubled: 'COINS DOUBLED!', time: 'Time',
      paused: 'Paused', resume: 'RESUME', restart: 'RESTART', menu: 'MENU',
      up_width: 'Wide Nozzle', up_width_d: 'Bigger cleaning area',
      up_power: 'High Pressure', up_power_d: 'Blast mud away faster',
      up_foam: 'Pro Foam & Sponge', up_foam_d: 'Foam, scrub and polish faster', max: 'MAX',
      praise: ['Great!', 'Awesome!', 'Nice!', 'Sparkling!'], perfect: 'Perfect!', combo: 'Combo',
      m_mini: 'City Car', m_hatch: 'Hatchback', m_sedan: 'Sedan', m_suv: 'SUV', m_wagon: 'Station Wagon',
      m_pickup: 'Pickup', m_van: 'Van', m_sport: 'Sports Car',
      names: ['Alex', 'Sam', 'Mia', 'Leo', 'Emma', 'Noah', 'Zoe', 'Max', 'Lily', 'Jack', 'Ava', 'Ben']
    },
    tr: {
      title: 'Çamur Avcısı<span>Oto Yıkama</span>', play: 'OYNA', shop: 'GELİŞTİRMELER', upgrades: 'Geliştirmeler',
      garage: 'GARAJ', garageT: 'Garaj', garageSub: 'Yeni arabaların kilidini aç. İyi arabalar daha çok öder!',
      washes: 'Yıkama', pay: 'Ücret', buy: 'AL', isNew: 'YENİ!',
      soundOn: 'SES: AÇIK', soundOff: 'SES: KAPALI', back: 'GERİ', level: 'Seviye',
      st_wash: 'Basınçlı Yıka!', st_scrub: 'Lekeleri Ov!', st_foam: 'Köpükle!', st_rinse: 'Durula!', st_polish: 'Parlat!',
      s_wash: 'Yıkama', s_scrub: 'Leke', s_foam: 'Köpük', s_rinse: 'Durulama', s_polish: 'Cila',
      h_wash: 'Basılı tut ve çamuru sök', h_scrub: 'Lekelerin üstünde ileri geri ov',
      h_foam: 'Arabanın her yerini köpükle', h_rinse: 'Köpüğün hepsini durula', h_polish: 'Su lekelerini bezle parlat',
      wants: 'Sipariş', vip: 'VIP', tipHint: '★★★ = büyük bahşiş!',
      done: 'Pırıl Pırıl!', next: 'SONRAKİ MÜŞTERİ',
      r_base: 'Ücret', r_tip: 'Bahşiş', r_combo: 'Kombo bonusu',
      double: '▶ REKLAM İZLE: 2x PARA', doubled: 'PARA 2 KATI!', time: 'Süre',
      paused: 'Durduruldu', resume: 'DEVAM', restart: 'YENİDEN BAŞLA', menu: 'MENÜ',
      up_width: 'Geniş Uç', up_width_d: 'Daha büyük temizlik alanı',
      up_power: 'Yüksek Basınç', up_power_d: 'Çamuru daha hızlı sök',
      up_foam: 'Pro Köpük & Sünger', up_foam_d: 'Daha hızlı köpükle, ov ve parlat', max: 'MAKS',
      praise: ['Harika!', 'Süper!', 'Çok iyi!', 'Pırıl pırıl!'], perfect: 'Mükemmel!', combo: 'Kombo',
      m_mini: 'Şehir Arabası', m_hatch: 'Hatchback', m_sedan: 'Sedan', m_suv: 'SUV', m_wagon: 'Station Wagon',
      m_pickup: 'Pikap', m_van: 'Minibüs', m_sport: 'Spor Araba',
      names: ['Ayşe', 'Mehmet', 'Zeynep', 'Can', 'Elif', 'Burak', 'Deniz', 'Selin', 'Emre', 'Ece', 'Kaan', 'Merve']
    }
  };
  document.documentElement.lang = lang;
  window.LANG = lang;
  window.T = (k) => (S[lang][k] !== undefined ? S[lang][k] : (S.en[k] !== undefined ? S.en[k] : k));
})();
