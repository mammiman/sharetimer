# Başlangıç Işıkları → Yeşil → Sayaç — Tasarım Notu

## Amaç

Geri sayım sıfırdan başlatıldığında önce 5 kırmızı ışık tek tek yanar, sonra kırmızılar söner, yeşil yanar ve sayaç **ancak o anda** saymaya başlar. Bugün ışıklar süs; sayaç "Başlat" anında başlıyor.

## Kurallar

- **Sıfırdan başlatma** = geri sayım, durmuş ve `value === duration` (ya da süre dolmuş, `value` 0 → `duration`'a dönüyor). Bu durumda sunucu `startedAt = now + START_LEAD_MS` (1200 ms) koyar.
- **Devam ettirme** (duraklatılmış, kısmen akmış sayaç), ileri sayım, saat modu: bekleme yok, ışık yok; bugünkü gibi hemen başlar.
- Bot (`!timer start`) aynı sunucu komutunu kullandığı için aynı kurala uyar. Rundown'ın kendiliğinden bir sonraki öğeye geçmesi değişmez (ışık yok).
- Bekleme sırasında süre her ekranda dolu görünür (`timerValue` geleceğe ait `startedAt` için zaten tam değeri verir); bitiş zamanlaması `startedAt + value` olduğundan doğru kalır.
- Bekleme sırasında **Duraklat**: sayaç hiç başlamamış gibi durur (süre dolu), ışıklar hemen kaybolur.
- Bekleme sırasında **±süre / süre parçası düzenleme**: bekleyen başlangıç korunur (`startedAt` ileri bir andaysa geri çekilmez).
- **Işık zamanlaması** sunucunun `startedAt`'ına bağlıdır, böylece tüm ekranlarda aynı anda yanar: kırmızılar `startedAt − 1200`, `−1000`, `−800`, `−600`, `−400` ms'de tek tek yanar; `startedAt` anında hepsi söner, yeşil yanar; yeşil ~500 ms kalır, sonra şerit kaybolur.
- Işıklar yalnızca izleyicinin gördüğü `startedAt` gelecekteyken (bekleme penceresindeyken) devreye girer; bu yüzden devam ettirmede ışık çıkmaz. Bekleme sırasında odaya giren izleyici sekansın kalanını görür.
- `prefers-reduced-motion`: ışık şeridi gösterilmez, sayaç yine yeşil anını bekler.

## Yaklaşımlar

1. **Sunucu başlangıcı ileri alır (seçilen):** tek doğru kaynak sunucu; tüm izleyiciler, bot ve bitiş alarmı aynı zamanı paylaşır.
2. **Yönetici istemcisi 1,2 sn bekleyip sonra `timer:start` gönderir:** bot beklemez, izleyiciler ışıkları senkron göremez, sekme kapanırsa sayaç hiç başlamaz. Elendi.
3. **Yalnız görsel (izleyici süreyi 1,2 sn geç gösterir):** sunucu ile ekranlar ayrışır, alarm erken çalar. Elendi.

## Kapsam dışı

Görsel dil, aşama renkleri, damalı bayrak, alarm sesi değişmez.
