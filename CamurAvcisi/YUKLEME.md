# Çamur Avcısı / Mud Buster Car Wash: Yükleme Rehberi

HTML5 tarayıcı oyunu. Harici dosya yok: grafikler ve sesler kodla üretiliyor. CrazyGames SDK v3 bağlı.

## Yerel test
```powershell
python -m http.server 8123 --directory WebOyunlar/CamurAvcisi
```
Sonra tarayıcıda `http://localhost:8123` adresini aç. Yerelde SDK "local" modda çalışır ve örnek reklam gösterir.

## CrazyGames'e yükleme
1. https://developer.crazygames.com adresinden geliştirici hesabı aç.
2. "Submit game" bölümünden HTML5 oyunu seç ve `CamurAvcisi.zip` dosyasını yükle. Zip'in kökünde `index.html` olmalı.
3. Kapak görselleri `covers/` klasöründe hazır: 1920x1080, 800x1200 ve 800x800 PNG. Oynanış videoları `video/` klasöründe hazır: `gameplay-landscape-1920x1080.mp4` ve `gameplay-portrait-1080x1620.mp4`. İkisi de 19.9 sn, sessiz, H.264 ve kapak karesiyle açılıyor. Yeniden üretmek için `tools/save_server.py` çalışırken `http://localhost:8124/?lang=en` sayfasında `window.__vidMode='land'` (ya da `'port'`) ayarla ve `tools/video.js` dosyasını yükle. Kareler `tools/frames/` klasörüne düşer, ardından ffmpeg ile birleştirilir: `ffmpeg -framerate 30 -i tools/frames/land-%04d.jpg -c:v libx264 -crf 20 -pix_fmt yuv420p -an video/gameplay-landscape-1920x1080.mp4`.
4. Ödeme ve vergi bilgilerini geliştirici panelinden sen gir.
5. Oyun önce "Basic Launch" testine girer. Oyuncu verisi iyiyse "Full Launch"a geçer.

## Kapakları yeniden üretme
Kapaklar oyunun kendi çizim koduyla üretilir (`tools/cover.js`). Proje kökünden şu komutu çalıştır:
```powershell
python WebOyunlar/CamurAvcisi/tools/save_server.py
```
Sonra `http://localhost:8124` adresini aç ve tarayıcı konsolunda şunu çalıştır:
`const s=document.createElement('script'); s.src='tools/cover.js?'+Date.now(); document.body.appendChild(s);`
PNG'ler `covers/` klasörüne yazılır. `tools/` ve `covers/` klasörleri zip'e girmez.

## Oyunda bağlı SDK çağrıları
- `gameplayStart` / `gameplayStop`: oynanış başlayınca ve durunca
- `midgame` reklam: 2. seviyeden sonra her "Sonraki Araba" düğmesinde (sıklığı CrazyGames sınırlar)
- `rewarded` reklam: bitiş ekranındaki "2x para" düğmesi
- `happytime`: 3 yıldızla bitirince

## Mağaza metni (taslak)
**EN:** Blast away the mud, cover the car in colorful foam, rinse it off and polish it to a shine!
Clean cars from hatchbacks to vans, beat the 3-star time and upgrade your nozzle, pressure and foam gear.

**TR:** Çamuru basınçlı suyla sök, arabayı renkli köpüğe boğ, durula ve pırıl pırıl parlat!
Hatchback'ten minibüse her arabayı temizle, 3 yıldız süresini geç, ekipmanını geliştir.

## Yükleme dosyası
CrazyGames zip kabul etmiyor. Yüklenecek dosya `../CamurAvcisi_upload/index.html`: CSS ve JS bunun içine gömülü. Kod değişince bu dosyayı yeniden üret.
