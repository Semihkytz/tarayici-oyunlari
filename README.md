# 🎮 Tarayıcı Oyunları (HTML5)

Saf HTML/CSS/JavaScript ile yazılmış, **hiç harici dosya kullanmayan** (grafikler, sesler ve müzik tamamen kodla üretilen) mobil uyumlu tarayıcı oyunları. CrazyGames platformu için hazırlandı.

### 🎮 [Tarayıcıda hemen oyna →](https://semihkytz.github.io/tarayici-oyunlari/)

| Çamur Avcısı | Bagaj Ustası | Drift Park |
|---|---|---|
| ![Çamur Avcısı](CamurAvcisi/covers/cover-square-800x800.png) | ![Bagaj Ustası](BagajUstasi/covers/cover-square-800x800.png) | ![Drift Park](DriftPark/covers/cover-square-800x800.png) |
| Araç yıkama / temizleme oyunu | Tetris benzeri bagaj yerleştirme bulmacası | Yukarıdan bakışlı drift ve park etme |

## Teknik özellikler
- **Sıfır bağımlılık:** framework yok; Canvas 2D çizim, Web Audio API ile prosedürel ses ve müzik.
- **Mobil uyum:** dikey/yatay ekran, dokunmatik joystick, sürükle-bırak.
- **Çok dilli:** İngilizce / Türkçe (`i18n.js`, tarayıcı diline göre ya da `?lang=tr`).
- **Platform entegrasyonu:** CrazyGames SDK v3 sarmalayıcısı (`_ortak/sdk.js`) — reklamlar, bulut kayıt, platform ses kontrolü. SDK yoksa sessizce devre dışı kalır.
- **Derleme aracı:** `_ortak/build_single.py` CSS ve JS'yi tek bir `index.html` içine gömer (`*_upload/`).
- **Pazarlama materyali otomasyonu:** kapak görselleri ve oynanış videoları oyunun kendisinden betikle (`tools/cover.js`, `tools/video.js` + ffmpeg) üretilir.

## Yerelde çalıştırma
```bash
python -m http.server 8123 --directory CamurAvcisi
```
Ardından `http://localhost:8123` adresini aç.

Tek dosyalık sürümler doğrudan açılabilir: `CamurAvcisi_upload/index.html`, `BagajUstasi_upload/index.html`, `DriftPark_upload/index.html`.
