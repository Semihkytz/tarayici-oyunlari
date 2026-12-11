# Bagaj Ustası / Trunk Pack Master: Yükleme Rehberi

HTML5 tarayıcı oyunu. Harici dosya yok: grafikler, sesler ve müzik kodla üretiliyor. CrazyGames SDK v3 bağlı.

## Yüklenecek dosyalar
- Oyun: `../BagajUstasi_upload/index.html` (CSS ve JS gömülü). Kod değişince yeniden üret: `python _ortak/build_single.py BagajUstasi`
- Kapaklar: `covers/cover-landscape-1920x1080.png`, `cover-portrait-800x1200.png`, `cover-square-800x800.png`
- Videolar: `video/gameplay-landscape-1920x1080.mp4`, `video/gameplay-portrait-1080x1620.mp4` (19.9 sn, sessiz)

## Form bilgileri
- Ad: Trunk Pack Master
- Tür: Puzzle (etiketler: puzzle, logic, cars, tetris-like, casual, brain)
- Yön: hem yatay hem dikey; mobil uyumlu
- Kontroller: fare / dokunmatik. Sürükle-bırak, dokun ya da sağ tık = döndür, sürüklerken R veya fare tekerleği = döndür, Ctrl+Z = geri al, P / Esc = duraklat
- Diller: İngilizce, Türkçe (tarayıcı diline göre)

## Mağaza metni
**Kısa (EN):** Pack every bag into the trunk, then slam it shut! A relaxing block puzzle with cars, vans and trucks.

**Açıklama (EN):**
Trunk Pack Master is a satisfying packing puzzle. Drag suitcases, backpacks, golf bags and coolers into the trunk and fill every gap. Tap a bag to rotate it, then slam the lid shut when everything fits!

Unlock 7 vehicles, from a small hatchback to a huge truck, each with its own trunk shape and scenery: city, beach, forest, desert, snowy mountains, a sunset campsite and the city at night. Later levels bring special luggage: fragile glass must stay on top, heavy cases go on the floor and "This Side Up" crates can't be rotated.

Features:
- 84 handmade-feeling levels plus endless mode
- Daily Puzzle with streaks
- Time Rush mode: pack as many trunks as you can before the clock runs out
- Undo, hints and 3-star ratings
- Works on desktop and mobile

**Nasıl oynanır (EN):** Drag the bags into the trunk. Tap (or right-click) a bag to rotate it. Fill every empty space to close the trunk. Use Undo if you make a mistake and the light bulb for a hint.

## Oyunda bağlı SDK çağrıları
- `gameplayStart` / `gameplayStop`: oynanış, duraklatma, menüler ve reklamlarda
- `midgame`: 4. bölümden sonra her 3 bölümde bir ve Zamana Karşı modunda "Tekrar Oyna"
- `rewarded`: Basic Launch'ta kapalı (`Ads.rewardedEnabled = false`, `js/sdk.js`). İpuçları oyunda kazanılıyor: başta 3, her seviyede 1 ücretsiz, her yeni 3 yıldızlı seviye ve günlük bulmaca +1. Full Launch onayı gelince `true` yapılırsa ipucu bitince reklamla ipucu ve Zamana Karşı'da +15 sn açılır.
- `happytime`: 3 yıldız ya da yeni araç açılınca
- Data Module: kayıt (`trunkpack_save_v1`), sitenin ses düğmesi: `muteAudio`
