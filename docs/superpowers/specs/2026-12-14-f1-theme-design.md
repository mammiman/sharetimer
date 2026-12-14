# F1 Teması — Tasarım Notu

## Amaç ve neden

ShareTimer'ın görünümü bugün hazır şablon izlenimi veriyor: koyu mor zemin, lavanta vurgu, DM Sans + Space Grotesk, her yerde yuvarlak kartlar, mor parıltılı kahraman alanı, hap etiketler. Hedef, uygulamanın kendi karakteri olan, Formula 1 pit duvarı / zamanlama ekranı dilinde bir ürün gibi görünmesi.

## Hedefler

- Tüm yüzeyler aynı dili konuşur: açılış sayfası, yönetici paneli, izleyici ekranı, mini/üstte tut görünümü, Android uygulaması (`?app`), alarm piyanosu.
- Görünüm + F1 anları (kullanıcının seçtiği yaklaşım):
  - **Başlangıç ışıkları:** geri sayım başladığında izleyici ekranında 5 kırmızı ışık sırayla yanar, sonra hepsi söner.
  - **Aşama renkleri:** kalan süre azaldıkça yeşil → sarı → kırmızı.
  - **Damalı bayrak:** sayaç bitince izleyici ekranında damalı bayrak görünür.

## Hedef dışı

- Sayaç mantığı, sunucu, senkron, alarm sesi ve Stoat botu değişmez.
- `cotimer-afis.png`, `cotimer-avatar.png` ve Android ikon/splash görselleri bu işin kapsamında değil.
- Yeni ayar ekranı yok.

## Anti-hedefler (çalışsa bile başarısızlık sayılır)

- Resmî F1 logosu, F1 yazı tipi, F1'in birebir kırmızısı (`#e10600`) veya takım renkleri/livery'leri kullanmak.
- (Güncelleme: ışık gecikmesi için bkz. start-lights-green-design.md.) F1 anlarının sayacın kendisini geciktirmesi ya da süreyi gizlemesi: ışıklar ve bayrak süs katmanıdır, rakamlar hep okunur.
- OBS şeffaf / yeşil perde çıkışını bozmak.
- Hareketi azalt tercihine (`prefers-reduced-motion`) uymamak.

## Görsel dil

- **Zemin:** karbon siyahı (`#0b0b0d` civarı), paneller biraz açık grafit; ince 1px çizgiler.
- **Köşeler:** keskin (0–4px). Hap ve büyük yuvarlak köşeler kalkar.
- **Vurgu:** yarış kırmızısı (F1'in birebir tonu değil, ör. `#ff1e2d`). Başlıkların solunda kesik açılı (`clip-path`) kırmızı şerit.
- **Sektör renkleri** durum ve aşama için: yeşil `#22d36b`, sarı `#ffd400`, mor `#a347ff` (F1'de "en hızlı" rengi — eski mor kimliğe küçük bir selam; bağlantı durumu, seçili öğe vb.).
- **Yazı:** Barlow Condensed (başlıklar, büyük harf, sıkışık; sayılar eğik/italik, `tabular-nums`) + Barlow (gövde). Google Fonts üzerinden, bugünkü gibi.
- **Paneller:** pit duvarı monitörü gibi — düz koyu yüzey, ince çerçeve, üstte küçük büyük harfli etiket.
- **Açılış sayfası:** mor radyal parıltı yerine düz karbon zemin + ince damalı/pist çizgisi detay; hap etiket yerine kesik açılı etiket.
- **Android:** üst çubuk, alt sekmeler ve kartlar aynı dilde; seçili sekme kırmızı alt çizgi ile.
- **Piyano:** tuşlar keskin köşeli, basılan tuş kırmızı.

## F1 anlarının kuralları

> Not: Başlangıç ışıkları kuralı (ışıkların sayacı geciktirmemesi, devamda da oynaması) `docs/superpowers/specs/2026-12-14-start-lights-green-design.md` ile değiştirildi.

- **Başlangıç ışıkları:** yalnız geri sayım modunda, `startedAt` boştan dolu hale geçtiğinde (başlat / devam), izleyici ekranında rakamların üstünde ~1,5 sn'lik bir şerit: 5 ışık ~0,2 sn arayla yanar, kısa bekleme, hepsi söner. Sayaç bu sırada normal işler. Sayfa açıldığında zaten çalışan bir sayaç için oynamaz.
- **Aşama renkleri:** ilerleme çubuğunun rengi kalan oranına göre: > %50 yeşil, %50–%20 sarı, < %20 kırmızı. Son 10 saniyede rakamlar da kırmızıya döner (kullanıcının seçtiği yazı rengi diğer zamanlarda geçerli kalır). Saat ve ileri sayım modunda aşama yok.
- **Damalı bayrak:** geri sayım sıfıra ulaştığında rakamların arkasında/altında damalı bayrak deseni görünür, rakamlar sıfırda okunur kalır; sayaç sıfırlanana ya da yeniden kurulana kadar durur. Mevcut ekran flaşı ve alarm sesi aynen çalışır.
- OBS şeffaf çıkışta ışıklar ve bayrak yine görünür (yayında da etkili olsun); tam ekran arka plan dolgusu yapılmaz.
- `prefers-reduced-motion`: ışıklar animasyonsuz tek kare gösterilir veya atlanır, bayrak sabit durur.

## Yaklaşımlar

1. **Sadece görünüm (reskin):** renk, yazı, köşe. Hızlı, risksiz; ama F1 hissi yalnız renkten gelir.
2. **Görünüm + F1 anları (seçilen):** reskin'e ek olarak ışıklar, aşama renkleri, damalı bayrak. İzleyici ekranına küçük bileşen eklemesi gerekir, sayaç mantığı değişmez.
3. **Ayrı "F1 teması" seçeneği:** eski görünüm de kalır, kullanıcı seçer. İki stil bakımı demek ve "yapay zekâ görünümünden çıkma" amacına ters; elendi.

Kullanıcı 2'yi seçti.

## Builder'a kalanlar

- Kesin renk tonları, boşluklar, animasyon süreleri (yukarıdaki değerler yön gösterir).
- İzleyici temalarının (`shared/timer.js` `themes`, `Gece` vb.) varsayılan renklerini F1 diline yaklaştırıp yaklaştırmamak — isimleri ve sunucu doğrulaması değişmeden kalmalı.
- Işıkların ve bayrağın bileşen olarak `main.jsx` içinde mi ayrı dosyada mı duracağı.
