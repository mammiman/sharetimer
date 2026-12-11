# Alarm Piyanosu Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Yönetici piyanoyla veya hazır örneklerden bir alarm melodisi seçer; sayaç bitince odadaki tüm izleyicilerde bu melodi çalar.

**Architecture:** Melodi, nota adı listesi olarak `state.alarm.notes` içinde tutulur ve mevcut `sync:state` yayınıyla izleyicilere gider. Nota tablosu, örnek melodiler ve doğrulama `shared/alarm.js` içinde tek yerde durur; sunucu doğrular, istemci Web Audio ile sentezler.

**Tech Stack:** Node 22+ (`node:test`), Express + Socket.IO, React 19 + Vite, Web Audio API, Capacitor (değişiklik yok).

**Spec:** `docs/superpowers/specs/2026-12-11-alarm-piano-design.md`

## Global Constraints

- Nota aralığı `C4`–`C6` (diyezler `C#4` biçiminde), en fazla 12 nota.
- Boş melodi (`[]`) = bugünkü 740 Hz bip (0,44 sn).
- Her nota ~0,3 sn, notalar arasında kısa boşluk.
- Melodi yalnızca sayaç bitişinde; "Ekran flaşı ve ses" mesajı kısa bip kalır.
- Stoat bot sesi (`server/stoat*.js`, `stoat-alert.pcm`) değişmez.
- Arayüz metinleri Türkçe; uygulamada 5. sekme **Alarm**, web panelinde **Alarm** kutusu.
- Örnek melodiler özgün, basit kalıplar: Yükselen, Alçalan, Kapı zili, Üçlü uyarı, Gong, Neşeli.

## Review Focus

- Sahte istemci `alarm:update` ile dizi olmayan, 13+ elemanlı veya bilinmeyen nota (`"H9"`, `"<script>"`) gönderir → hata döner, durum değişmez. (Task 2 testi)
- Yönetici olmayan (izleyici) soket `alarm:update` gönderir → yetki hatası. (Task 2 testi)
- Eski odalar / sunucu yeniden başlamadan önce yüklenmiş istemci: `state.alarm` yoksa istemci çökmez, bip çalar. (Task 3: `room.state.alarm?.notes ?? []`)
- Melodi çalarken sayaç sıfırlanıp yeniden biterse üst üste iki melodi tek sefer gibi tetiklenmemeli: mevcut `seen` kümesi aynı `at` için tekrarı engeller; değişmeden kalmalı. (Task 3 elle doğrulama)
- Telefonda piyano dar ekrana sığmaz → yatay kaydırma çalışmalı, sayfa yatay kaymamalı. (Task 4 elle doğrulama)

---

### Task 1: Ortak nota tablosu, örnekler ve doğrulama

**Files:**
- Create: `shared/alarm.js`
- Create: `test/alarm.test.js`
- Modify: `package.json` (script `"test": "node --test"`)

**Interfaces:**
- Produces:
  - `export const NOTES: string[]` — `C4`'ten `C6`'ya 25 nota, sırayla (`'C4','C#4','D4',…,'B5','C6'`).
  - `export const MAX_NOTES = 12`
  - `export function noteFrequency(note: string): number` — eşit tamperaman, `A4 = 440`.
  - `export function validNotes(notes: unknown): boolean`
  - `export const PRESETS: Array<{ name: string, notes: string[] }>` — 6 örnek.

- [ ] **Step 1: Write the failing test** (`test/alarm.test.js`, `node:test` + `node:assert/strict`)

```js
test('nota tablosu C4–C6, 25 nota', () => {
  assert.equal(NOTES.length, 25); assert.equal(NOTES[0], 'C4'); assert.equal(NOTES.at(-1), 'C6');
  assert.ok(NOTES.includes('C#4') && NOTES.includes('A#5'));
});
test('frekanslar', () => {
  assert.equal(noteFrequency('A4'), 440);
  assert.ok(Math.abs(noteFrequency('C4') - 261.63) < 0.01);
  assert.ok(Math.abs(noteFrequency('C6') - 1046.5) < 0.01);
});
test('validNotes', () => {
  assert.equal(validNotes([]), true);
  assert.equal(validNotes(['C5', 'E5', 'G5']), true);
  assert.equal(validNotes(Array(12).fill('C5')), true);
  assert.equal(validNotes(Array(13).fill('C5')), false);
  assert.equal(validNotes(['H9']), false);
  assert.equal(validNotes(['B3']), false);
  assert.equal(validNotes('C5'), false);
  assert.equal(validNotes([5]), false);
});
test('örnek melodiler geçerli ve adlı', () => {
  assert.deepEqual(PRESETS.map(p => p.name), ['Yükselen', 'Alçalan', 'Kapı zili', 'Üçlü uyarı', 'Gong', 'Neşeli']);
  for (const preset of PRESETS) assert.ok(preset.notes.length > 0 && validNotes(preset.notes), preset.name);
});
```

- [ ] **Step 2: Run** `npm test` → FAIL (modül yok).
- [ ] **Step 3: Implement `shared/alarm.js`.** Örnek notalar: Yükselen `C5 E5 G5 C6`; Alçalan `C6 G5 E5 C5`; Kapı zili `E5 C5 E5 C5`; Üçlü uyarı `A5 A5 A5`; Gong `C4 G4 C5`; Neşeli `C5 D5 E5 G5 E5 G5 C6`.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: add shared alarm note table and presets`

### Task 2: Sunucuda `alarm` durumu ve `alarm:update` komutu

**Files:**
- Modify: `server/index.js` (`createRoom` içindeki `state`'e `alarm: { notes: [] }`; `signal()` ve `message:send`; `commands` içine `alarm:update`. Test, sunucuyu `PORT=3917` ile ayrı süreçte başlatır; sunucu kodunda test için değişiklik gerekmez.)
- Create: `test/server-alarm.test.js`
- Modify: `README.md` (WebSocket tablosuna `alarm:update` | `{notes}` satırı)

**Interfaces:**
- Consumes: `validNotes`, `MAX_NOTES` (Task 1).
- Produces: `state.alarm: { notes: string[] }` her `sync:state` ve `room:join` yanıtında; olay `alarm:update` `{notes}` → `{ok:true}` veya `{error:'Geçersiz alarm melodisi.'}`. `state.signal` artık `{ id, at, kind }`: `kind` sayaç bitişinde (`finish`, `timer:adjust` ile sıfır) `'end'`, flaşlı mesajda `'cue'`. `signal(state, at, kind = 'end')` imzası; `message:send` `signal(state, now + 250, 'cue')` çağırır.

- [ ] **Step 1: Write the failing test.** Test, `child_process.spawn('node', ['server/index.js'], { env: { ...process.env, PORT: '3917' } })` ile sunucuyu başlatır, stdout'ta `ShareTimer hazır.` bekler, `fetch('http://127.0.0.1:3917/api/rooms', {method:'POST', headers:{'Content-Type':'application/json'}, body:'{}'})` ile oda açar, `socket.io-client` ile bağlanır ve `emitWithAck` kullanır. Sonda süreci öldürür.

```js
test('yeni oda boş alarmla başlar', async () => { /* join → */ assert.deepEqual(state.alarm, { notes: [] }); });
test('yönetici melodiyi kaydeder ve yayın gelir', async () => {
  const ack = await controller.emitWithAck('alarm:update', { notes: ['C5', 'E5', 'G5'] });
  assert.deepEqual(ack, { ok: true });
  assert.deepEqual((await nextState(viewer)).alarm.notes, ['C5', 'E5', 'G5']);
});
test('geçersiz melodi reddedilir', async () => {
  for (const notes of [Array(13).fill('C5'), ['H9'], '<script>', null])
    assert.equal((await controller.emitWithAck('alarm:update', { notes })).error, 'Geçersiz alarm melodisi.');
});
test('sinyal türü: flaşlı mesaj cue, sıfıra ayarlama end', async () => {
  await controller.emitWithAck('message:send', { text: 'x', large: false, flash: true });
  assert.equal((await nextState(viewer)).signal.kind, 'cue');
  await controller.emitWithAck('timer:configure', { mode: 'down', duration: 30_000 });
  await controller.emitWithAck('timer:adjust', { delta: -60_000 });
  assert.equal((await nextState(viewer)).signal.kind, 'end');
});
test('izleyici değiştiremez', async () => {
  assert.equal((await viewer.emitWithAck('alarm:update', { notes: [] })).error, 'Bu işlem için yönetici yetkisi gerekli.');
});
```

- [ ] **Step 2: Run** `npm test` → yeni testler FAIL.
- [ ] **Step 3: Implement.** `alarm:update` geçersizse `Error('Geçersiz alarm melodisi.')` atar, aksi halde `state.alarm = { notes: [...data.notes] }`. `signal`'e `kind` ekle (Interfaces). README satırını ekle.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: store shared alarm melody per room`

### Task 3: İzleyicide melodiyi çalma

**Files:**
- Create: `src/alarmSound.js`
- Modify: `src/main.jsx` (`ClockDisplay` içindeki ton kodu, ~satır 255–265)

**Interfaces:**
- Consumes: `noteFrequency` (Task 1), `state.alarm` (Task 2).
- Produces:
  - `export function playBeep(context: AudioContext): void` — bugünkü 740 Hz, 0,15 kazanç, 0,42 sn sönüm.
  - `export function playMelody(context: AudioContext, notes: string[]): void` — boşsa `playBeep`; değilse her nota `0.3` sn, nota başlangıçları `0.34` sn arayla, `triangle` dalga, 0,18 kazançtan üstel sönüm. Yöneticinin piyanosu (Task 4) da tek nota için bunu kullanır.

- [ ] **Step 1: Implement `src/alarmSound.js`.**
- [ ] **Step 2: `ClockDisplay`'de** `schedule(at, kind)`: yerel `schedule(endAt, 'end')`; sunucu sinyali `schedule(signal?.at, signal?.kind ?? 'end')`. Çalarken `'end'` → `playMelody(context, room.state.alarm?.notes ?? [])`, `'cue'` → `playBeep(context)`. `seen` kümesi (aynı `at` bir kez) olduğu gibi kalır.
- [ ] **Step 3: Verify in browser.** `sharetimer-server` + `sharetimer-web`; yönetici ve izleyici (`Sesi aç`) sekmeleri. 5 sn'lik sayaç bitince izleyicide bip (boş melodi), flaşlı mesajda bip; konsolda hata yok.
- [ ] **Step 4: Run** `npm run build` → başarılı.
- [ ] **Step 5: Commit** `feat: play room alarm melody when timer ends`

### Task 4: Piyano arayüzü (web paneli + uygulama sekmesi)

**Files:**
- Create: `src/AlarmPiano.jsx`
- Modify: `src/main.jsx` (`Controller` sağ sütununa `<AlarmPiano room={room}/>`; `appTabs`'a `['alarm', Music, 'Alarm']` ve `panels.alarm`)
- Modify: `src/style.css`

**Interfaces:**
- Consumes: `NOTES`, `MAX_NOTES`, `PRESETS` (Task 1); `playMelody` (Task 3); `room.send('alarm:update', {notes})`; mevcut `Panel` bileşeni (`main.jsx` içinden dışa aktarılmadığı için `AlarmPiano` kendi `<section className="panel">` + `h2` yapısını aynı sınıflarla kurar).
- Produces: `export function AlarmPiano({ room }): JSX.Element`.

- [ ] **Step 1: Implement `AlarmPiano`.** Yerel `draft` durumu `room.state.alarm?.notes ?? []` ile başlar; kayıtlı melodi değişince ve taslak kaydedilmişle aynıyken güncellenir. Kendi `AudioContext`'i ilk tuş dokunuşunda oluşturulur. Bölümler, sırayla: başlık "Alarm"; taslak notaları çip olarak (`Do5` değil `C5` göster) ve `n/12` sayacı, boşsa "Varsayılan bip"; örnek melodi düğmeleri (`PRESETS`, tıklayınca taslağa yükle ve çal); piyano (beyaz tuşlar `NOTES` içinden `#` içermeyenler, siyah tuşlar mutlak konumlu üstte; her tuş `aria-label` = nota adı; basınca `playMelody(ctx,[note])` ve 12'den azsa taslağa ekle); düğmeler **Dinle**, **Geri al**, **Temizle**, **Kaydet** (Kaydet yalnızca taslak kayıtlıdan farklıyken etkin). Kaydet `room.send('alarm:update', { notes: draft })`.
- [ ] **Step 2: Styles.** `.piano` yatay kaydırılır (`overflow-x:auto`), beyaz tuş ~40px × 150px, siyah tuş ~26px × 95px; sayfa yatay kaymaz. `.app` içinde diğer paneller gibi kart görünümü.
- [ ] **Step 3: Verify in browser (web, masaüstü genişliği).** Yönetici panelinde Alarm kutusu görünür; "Neşeli" seçilir → 7 çip; Kaydet → izleyici sekmesinde 5 sn'lik sayaç bitince melodi çalar (izleyicide Sesi aç). Konsolda hata yok.
- [ ] **Step 4: Verify in browser (`?app`, mobil 375×812).** Alt çubukta 5 sekme sığar; Alarm sekmesinde piyano yatay kayar, sayfa kaymaz; 13. tuş taslağa eklenmez; Geri al / Temizle çalışır.
- [ ] **Step 5: Run** `npm test` ve `npm run build` → ikisi de başarılı.
- [ ] **Step 6: Commit** `feat: add alarm piano with preset melodies`
