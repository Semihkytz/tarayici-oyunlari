# Ortak oyun şablonu

Her yeni tarayıcı oyununda tekrar kullanılan parçalar burada.

| Dosya | Ne işe yarar |
|---|---|
| `sdk.js` | CrazyGames SDK v3 sarmalayıcısı. Reklamları (midgame, rewarded), kaydı (Data Module) ve sitenin ses kapatma düğmesini yönetir. SDK yoksa her çağrı sessizce hiçbir şey yapmaz. |
| `build_single.py` | `python _ortak/build_single.py <OyunKlasoru>` komutuyla CSS ve JS'yi `index.html` içine gömer. Çıktı `<OyunKlasoru>_upload/index.html` olur; CrazyGames zip kabul etmediği için yüklenecek dosya budur. |

## Yeni oyunda yapılacaklar
1. `sdk.js` dosyasını `<Oyun>/js/` içine kopyala.
2. `index.html` içinde CrazyGames SDK'sı (`https://sdk.crazygames.com/crazygames-sdk-v3.js`) ve yerel betikler olsun.
3. Kaydı `localStorage` ve `Ads.dataSet` ile birlikte yaz. Açılışta `Ads.init().then(...)` içinde `Ads.dataGet` ile oku.
4. Sesi `Ads.onPlatformMute` ile bağla.
5. Varsayılan dil İngilizce olsun. `?lang=tr` / `?lang=en` ile zorlanabilsin.
6. Dikey ve yatay ekranı, dokunmatik girişi test et.
7. Kapak görselleri: 1920x1080, 800x1200, 800x800. Sol üst köşe "New" etiketi için boş kalsın.
8. Videolar: 15-20 sn, sessiz, 1920x1080 ve 1080x1620, kapak karesiyle başlar.

## Gönderim kontrol listesi (CrazyGames)
- Chrome masaüstünde 20 sn içinde açılıyor, konsolda hata yok.
- Mobilde çalışıyor.
- İlk dakikada ne yapılacağı belli.
- Senden başka biri oyunu baştan sona oynadı. Bu kutuyu oyunun sahibi işaretler.
- Kod, görsel ve sesler bize ait. Gerçek marka ya da logo yok.
