# Drift Park: Yükleme Rehberi

HTML5 tarayıcı oyunu. Harici dosya yok: grafikler, sesler ve müzik kodla üretiliyor. CrazyGames SDK v3 bağlı.

## Yüklenecek dosyalar
- Oyun: `../DriftPark_upload/index.html` (CSS ve JS gömülü). Kod değişince yeniden üret: `python _ortak/build_single.py DriftPark`
- Kapaklar: `covers/cover-landscape-1920x1080.png`, `cover-portrait-800x1200.png`, `cover-square-800x800.png`
- Videolar: `video/gameplay-landscape-1920x1080.mp4`, `video/gameplay-portrait-1080x1620.mp4` (19.9 sn, sessiz)

## Form bilgileri
- Ad: Drift Park
- Tür: Driving (etiketler: car, parking, drift, driving, casual, top-down)
- Yön: hem yatay hem dikey; mobil uyumlu
- Kontroller: dokunmatik / fare = tek parmakla joystick (gitmek istediğin yöne sürükle; geri çekince fren, sonra geri vites; sert dönüşte otomatik drift). Klavye: ok tuşları / WASD = sür, Boşluk = el freni, R = yeniden başla, P / Esc = duraklat
- Diller: İngilizce, Türkçe (tarayıcı diline göre)

## Mağaza metni
**Kısa (EN):** Drift through tight parking lots and slide into the perfect spot! One-finger driving with 6 cars and 6 maps.

**Açıklama (EN):**
Drift Park is a top-down driving and parking game. Race through parking lots, slalom courses and twisting mazes, drift around the corners to score points, grab every coin and park inside the glowing spot without scratching your car.

Drive with one finger: drag towards where you want to go and the car follows. Pull back to brake and reverse, swipe hard at speed to pull a drift. Every bump and knocked cone costs you a star, so speed and precision both count.

Features:
- 60 levels across 6 maps: City Lot, Beach, Desert, Snow Peak (slippery!), Harbor and Night City, plus endless mode
- 6 cars to buy with coins, from the little Compact to the Supercar, each with its own speed, grip and drift
- Drift points, coin trails and 3-star ratings
- Parking lots, parallel parking, cone slaloms and mazes
- Works on desktop and mobile

**Nasıl oynanır (EN):** Touch and drag to steer the car towards your finger. Pull back to brake or reverse. On a keyboard use the arrow keys or WASD and Space for the handbrake. Stop fully inside the glowing parking spot to finish the level. Avoid hitting walls, cars and cones to earn 3 stars.

## Oyunda bağlı SDK çağrıları
- `gameplayStart` / `gameplayStop`: oynanış, duraklatma, menüler ve reklamlarda
- `midgame`: 4. bölümden itibaren her 3 bölümde bir, "Sonraki"ye basınca
- `rewarded`: Basic Launch'ta kapalı (`Ads.rewardedEnabled = false`, `js/sdk.js`), düğmeler gizli. Full Launch onayı gelince `true` yapılırsa açılır: kazanılan altını ikiye katla, garajda +150 ücretsiz altın, araba hurdaya dönünce bölümü atla
- `happytime`: 3 yıldız ya da yeni araba alınca
- Data Module: kayıt (`driftpark_save_v1`), sitenin ses düğmesi: `muteAudio`
