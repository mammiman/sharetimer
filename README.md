# ShareTimer

Kayıt gerektirmeyen senkronize zamanlayıcı. React/Vite ön yüzü ve Express/Socket.IO sunucusu içerir.

## Klasörler

- `src/` ana sayfa, yönetici ve izleyici arayüzleri.
- `server/` HTTP uçları, oda belleği, yetkilendirme ve olay işleyicileri.
- `shared/` ortak sayaç hesaplamaları ve tema paletleri.

## WebSocket sözleşmesi

| Olay | Veri ve davranış |
| --- | --- |
| `room:join` | `{roomId, controllerToken?}` → ilk durum ve yetki |
| `sync:ping` | Onay işlevine sunucunun epoch milisaniyesini döndürür |
| `sync:state` | Sunucudan odaya tam durum, `revision` ve `serverTime` |
| `timer:start`, `timer:pause`, `timer:reset` | Boş nesne |
| `timer:set-part` | `{part, value}`, saat, dakika veya saniye parçasını günceller. |
| `timer:adjust` | `{delta}` milisaniye |
| `timer:configure` | `{mode, duration}` |
| `message:send` | `{text, large, flash}`, boş metin mevcut mesajı temizler |
| `alarm:update` | `{notes}`, en fazla 12 nota (C4–C6). Boş liste varsayılan bip demektir. Sayaç bitince izleyicilerde çalar. |
| `appearance:update` | `{theme, bg, fg, progress, output}` |
| `rundown:start` | Boş nesne. İlk öğeyi başlatır. |
| `rundown:add`, `rundown:remove`, `rundown:move`, `rundown:select` | Sırasıyla `{name,duration}`, `{id}`, `{id,direction}`, `{id,start?}` |

Değişiklikler için sunucu onayı `{ok:true}` veya `{error}` döner. `POST /api/rooms` odayı oluşturur. `GET /api/rooms/code/:code` izleyici kimliğini bulur. Yönetici anahtarı oluşturulduğu tarayıcıda saklanır.

İstemci gidiş-dönüş örneklerinden sunucu saatini tahmin eder ve monoton saat üzerinden sayacı hesaplar. Gerçek doğruluk bağlantı gecikmesine ve asimetrisine bağlıdır. Güncel saat modu izleyicinin yerel saat dilimini kullanır.

## Çalıştırma

1. Node.js 22+ ile `npm install`.
2. `npm run dev` ve tarayıcıda `http://localhost:5173`.
3. Üretimde `npm run build` ve `npm start`. Varsayılan port 3001, `PORT` ile değişir.

Diğer cihazlar için erişilebilir bir sunucu adresi kullan. OBS'de izleyici bağlantısını Browser Source olarak ekle. Zoom, Meet ve YouTube Live için izleyici ekranını paylaş veya OBS sahnesine al.

Odalar tek sunucu işleminde bellekte tutulur. Sunucu yeniden başlatıldığında veya oda 24 saat kullanılmadığında oda durumu silinir. Yönetici Sırayı başlat düğmesiyle zamanlayıcıları otomatik olarak art arda çalıştırabilir. Son öğe bittiğinde sıra durur. Pro hızlı geçişi etkinleştirmek için sunucuda `PRO_ACCESS_TOKEN` tanımla ve oda oluştururken aynı anahtarı gir.

## Stoat botu

1. Stoat istemcisinde hesap ayarlarından bir bot oluştur. Botu hedef sunucuya ekle ve kanalı görmesine ve mesaj göndermesine izin ver.
2. ShareTimer'ı HTTPS ve WebSocket destekli bir adreste çalıştır. Yerelde `.env.example` dosyasını `.env` olarak kopyala ve sunucuyu `node --env-file=.env server/index.js` ile başlat. Barındırma ortamında `STOAT_BOT_TOKEN` ve `PUBLIC_BASE_URL` değişkenlerini panelden tanımlayıp normal üretim komutunu kullan.
3. Kanala `!timer 15m` yaz. Bot izleyici bağlantısını ve oda kodunu gönderir. Süre son eki `s`, `m` veya `h` olabilir.
4. Herkes `!timer link` yazabilir. Odayı oluşturan kullanıcı `!timer start`, `!timer pause`, `!timer reset` ve `!timer close` komutlarını kullanabilir.

Kanal başına bir Stoat zamanlayıcısı açılır. `close` sayacı duraklatır ve kanalı yeni bir oda için boşaltır. Açık izleyici bağlantısı oda bellekte kaldığı sürece son durumu gösterir. Bot kanala yalnızca izleyici bağlantısını gönderir. Bot anahtarı sunucuda kalır.

[Stoat bot kimlik doğrulaması](https://developers.stoat.chat/developers/api/authentication.html) · [Stoat olay protokolü](https://developers.stoat.chat/developers/events/protocol/)

### Stoat sesli kanal

Önce bir sesli kanala katıl ve aynı kanalın sohbetine `!timer join` yaz. CoTimer için kanalın Bağlan (Connect) ve Mesaj Gönder izinleri açık olmalı. Botu çağıran kişi aynı sohbetten `!timer leave` ile bağlantıyı kapatabilir. CoTimer ses akışlarına abone olmaz. Sesli kanalda bağlıyken aynı kanalın sayacını yaklaşık iki saniyede bir botun Stoat görünen adına yazar. Bu ad tüm sunucularda görünür. Sayaç sıfıra ulaştığında kısa bir ton çalar. Bunun için Konuş (Speak) izni de gerekir. Botu çağıran kişi ses yolunu ve geçerli süreyi aynı kanalın sohbetinde !timer sound ile kontrol edebilir.

## Mini sayaç

Kontrol panelindeki Mini sayaç düğmesi odaya bağımsız bir pencereden bağlanır. Yönetici veya izleyici sekmesini kapatsan da mini pencere açık kaldığı sürece süreyi takip edebilirsin. Tarayıcı destekliyorsa mini pencerenin Üstte tut düğmesiyle diğer pencerelerin üstüne sabitleyebilirsin. Sabitlenmiş sayaç, kendisini açan mini pencereye bağlıdır.

## Android

`android/` klasörü Capacitor ile oluşturuldu. Uygulama, `capacitor.config.json` içindeki `server.url` adresinde yayında olan sunucuyu açar. Ön yüzde yapılan değişiklikler, Railway'e yayınlandığında uygulamaya da gelir. APK'yı yeniden derlemek gerekmez.

1. Android SDK kurulu olmalı. `ANDROID_HOME` değişkeni SDK klasörünü göstermeli.
2. `npx cap sync android` komutu yapılandırmayı Android projesine kopyalar.
3. `android` klasöründe `.\gradlew.bat assembleDebug` komutunu çalıştır. APK `android/app/build/outputs/apk/debug/app-debug.apk` konumunda oluşur.

Proje yolunda Türkçe karakter olduğu için `android/gradle.properties` dosyasında `android.overridePathCheck=true` satırı bulunur. Gradle 8.14.3, Java 24 ile çalışır.

## Alarm piyanosu

Yönetici kontrol panelinin Alarm bölümünde en fazla 12 notalık bir melodi oluşturur ya da örnek melodilerden birini seçer. Melodi sayaç bittiğinde tüm izleyicilerde çalar. İzleyicinin önce Sesi aç düğmesine basması gerekir. Notalar `public/piano/` klasöründeki gerçek piyano kayıtlarıyla çalınır. Her nota en yakın kaydın perdesi kaydırılarak üretilir. Kayıtlar yüklenemezse sentez ses kullanılır.

Piyano kayıtları [Salamander Grand Piano](https://archive.org/details/SalamanderGrandPianoV3) setinden alınmıştır (Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)). Dosyalar [Tone.js örnek kayıtlarından](https://tonejs.github.io/audio/salamander/) indirildi.
