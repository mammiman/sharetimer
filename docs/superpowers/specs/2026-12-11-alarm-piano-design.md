# Alarm piyanosu — kısa tasarım

## Amaç
Yönetici, sayaç bitince odadaki herkesin duyacağı alarm sesini ekrandaki bir piyanoyla kendisi belirler. Ayar odaya özeldir ve tüm izleyicilerde aynı çalar.

## Hedefler / hedef dışı
- Hedef: piyanoyla en fazla 12 notalık melodi oluşturmak, hazır örnek melodilerden seçmek, dinlemek, kaydetmek.
- Hedef: melodi sayaç sıfıra ulaştığında tüm izleyicilerde çalar.
- Hedef dışı: ritim veya nota süresi kaydı, ses dosyası yükleme, kişisel (cihaza özel) alarm.
- Dokunulmaz: Stoat bot sesi (`stoat-alert.pcm`); "Ekran flaşı ve ses" mesajları kısa bip olarak kalır.

## Yaklaşımlar
1. **Seçilen — nota listesi oda durumunda.** Melodi `["C5","E5","G5"]` gibi bir liste olarak `state.alarm` alanında tutulur, her izleyici Web Audio ile kendisi sentezler. Küçük veri, dosya yok, bugünkü bip ile aynı yöntem.
2. Elendi — ses kaydı yükleme: depolama, boyut ve denetim yükü getirir; piyano fikrine katkısı yok.
3. Elendi — yalnızca hazır sesler: kullanıcının kendi melodisini yapma isteğini karşılamaz (hazır melodiler 1. yaklaşımın içinde örnek olarak var).

## Tasarım
- **Veri:** `state.alarm = { notes: string[] }`, varsayılan `[]` (boş = bugünkü 740 Hz bip). Nota adları `C4`–`C6` aralığında, diyezler `C#4` biçiminde. En fazla 12 nota.
- **Sunucu:** yeni `alarm:update` komutu `{notes}` alır; dizi, uzunluk ve nota adlarını doğrular. Nota listesi `shared/` içinde tek yerde tanımlanır, istemci ve sunucu aynı listeyi kullanır.
- **Çalma:** her nota ~0,3 sn, aralarında kısa boşluk; üçgen/sinüs tonu, yumuşak sönümlü. Sayaç bitiş sinyalinde melodi, mesaj flaşında kısa bip.
- **Piyano:** 2 oktav + üst Do (C4–C6), beyaz ve siyah tuşlar, telefonda yatay kaydırılır. Tuşa basınca nota yöneticinin cihazında duyulur ve taslak melodiye eklenir.
- **Kontroller:** Dinle, Geri al, Temizle, Kaydet. Taslak kaydedilene kadar izleyicilere gitmez.
- **Örnek melodiler** (özgün, basit kalıplar): Yükselen, Alçalan, Kapı zili, Üçlü uyarı, Gong, Neşeli. Seçilince taslağa yüklenir.
- **Yer:** uygulamada beşinci sekme **Alarm**; web kontrol panelinde ayrı **Alarm** kutusu.
- README'deki WebSocket tablosuna `alarm:update` eklenir.

## Oluşturucuya kalanlar
Tuş boyutları, ton rengi (dalga tipi), örnek melodilerin tam notaları, düğme düzeni.
