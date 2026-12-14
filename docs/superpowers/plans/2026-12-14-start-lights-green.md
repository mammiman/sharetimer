# Başlangıç Işıkları → Yeşil Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sıfırdan başlatılan geri sayım, 5 kırmızı ışık ve ardından yeşil ışık yandıktan sonra (1200 ms) saymaya başlasın; devam ettirmede ışık ve bekleme olmasın.

**Architecture:** Sunucu `timer:start`'ta sıfırdan başlatmada `startedAt`'ı `START_LEAD_MS` kadar ileri koyar; istemci ışıkları bu `startedAt`'a göre zamanlar (sunucu saatiyle senkron `now` üzerinden) ve yalnız `startedAt` gelecekteyken gösterir.

**Tech Stack:** Node 22 (`node:test`), Express + Socket.IO, React 19 + Vite, CSS animasyonları.

**Spec:** `docs/superpowers/specs/2026-12-14-start-lights-green-design.md`

## Global Constraints

- `START_LEAD_MS = 1200`, `shared/timer.js` içinden dışa aktarılır; sunucu ve istemci aynı sabiti kullanır.
- Kırmızılar `startedAt − 1200/−1000/−800/−600/−400` ms'de yanar; `startedAt`'ta kırmızılar söner, yeşil yanar; yeşil 500 ms kalır.
- Yeşil renk `--green` (`#22d36b`); kırmızı mevcut ışık rengi.
- Sıfırdan başlatma = `mode === 'down'` ve (sonra) `value === duration`. Devam, `up`, `clock`: bekleme yok.
- Bekleme sırasında `timer:adjust` / `timer:set-part` bekleyen başlangıcı korur (`startedAt = Math.max(now, startedAt)`).
- `shared/timer.js` tema adları ve diğer dışa aktarımlar değişmez; rundown otomatik geçiş, alarm, Stoat davranışı değişmez.
- Tarayıcı kontrolleri **Google Chrome'da** (Claude in Chrome araçları, `mcp__claude-in-chrome__*`), uygulama içi tarayıcıda değil.

## Review Focus

- Bekleme sırasında duraklat → süre dolu, ışıklar kaybolur; sonra Başlat → yine sıfırdan başlatma sayılır (value === duration) ve ışıklar tekrar oynar. (Task 1 testi + Task 2 elle)
- Duraklatılmış, kısmen akmış sayaç → Başlat: `startedAt ≈ now`, ışık yok. (Task 1 testi + Task 2 testi)
- Süre dolmuş (`value === 0`) sayaç → Başlat: `value` `duration`'a döner ve sıfırdan başlatma sayılır. (Task 1 testi)
- Bekleme sırasında +10 sn: `startedAt` ileri anda kalır. (Task 1 testi)
- Bekleme sırasında odaya giren izleyici kalan sekansı görür; yeşilden sonra giren hiç görmez. (Task 2 testi)

---

### Task 1: Sunucuda sıfırdan başlatmayı 1200 ms ileri al

**Files:**
- Modify: `shared/timer.js` (`export const START_LEAD_MS = 1200`)
- Modify: `server/index.js` (`commands['timer:start']`, `commands['timer:adjust']`, `commands['timer:set-part']`)
- Create: `test/server-start.test.js` (sunucu başlatma düzeni `test/server-alarm.test.js` ile aynı; farklı port, ör. `3918`)

**Interfaces:**
- Produces: `START_LEAD_MS` (`shared/timer.js`); `sync:state` içindeki `timer.startedAt` sıfırdan başlatmada gelecekte bir an.

- [ ] **Step 1: Write the failing tests** (`emitWithAck` ile, `Date.now()` ölçerek; tolerans ±150 ms)

```js
test('sıfırdan başlatma 1200 ms ileri', async () => {
  // configure down 30_000 → start
  const before = Date.now();
  const s = await stateWhere(viewer, st => st.timer.startedAt !== null);
  assert.ok(Math.abs(s.timer.startedAt - (before + START_LEAD_MS)) < 150);
});
test('devam ettirme hemen başlar', async () => {
  // start, 1500 ms bekle, pause, start
  // assert: startedAt - Date.now() < 150 (ileri değil)
});
test('bekleme sırasında duraklat, sonra başlat yine ileri', async () => {
  // start, hemen pause → value === duration; start → startedAt ≈ now + 1200
});
test('süre dolmuş sayaç sıfırdan başlar', async () => {
  // configure down 30_000; adjust -60_000 (value 0); start → value === duration, startedAt ≈ now + 1200
});
test('bekleme sırasında +10 sn başlangıcı korur', async () => {
  // start; hemen adjust +10_000 → startedAt hâlâ ≈ ilk startedAt (gelecekte), value === 40_000
});
test('ileri sayımda bekleme yok', async () => {
  // configure up → start → startedAt - Date.now() < 150
});
```

- [ ] **Step 2: Run** `npm test` → yeni testler FAIL.
- [ ] **Step 3: Implement.** `timer:start`: mevcut `!timer.value → duration` satırından sonra, `mode === 'down' && value === duration` ise `startedAt = now + START_LEAD_MS`, değilse `now`. `timer:adjust` ve `timer:set-part`'taki `startedAt = now` → `Math.max(now, startedAt)`.
- [ ] **Step 4: Run** `npm test` → tümü PASS.
- [ ] **Step 5: Commit** `feat: delay fresh countdown start for start lights`

### Task 2: Işıkları başlangıç anına bağla, yeşil ışığı ekle

**Files:**
- Modify: `src/f1.js` (`shouldStartLights` kalkar; yerine `startLightsOffset`)
- Modify: `test/f1.test.js`
- Modify: `src/StartLights.jsx`, `src/main.jsx` (`ClockDisplay`), `src/style.css`

**Interfaces:**
- Consumes: `START_LEAD_MS` (Task 1); `useClock(room.clock, …)` ile sunucuya senkron `now`.
- Produces:
  - `export const GREEN_MS = 500` (`src/f1.js`)
  - `export function startLightsOffset(timer, now): number | null` — `mode === 'down'`, `startedAt !== null` ve `startedAt − START_LEAD_MS <= now < startedAt + GREEN_MS` ise sekansın başından geçen ms (`now − (startedAt − START_LEAD_MS)`), aksi halde `null`.
  - `StartLights({ startedAt, offset })` — `offset` sekans başından geçen ms; CSS animasyonlarına negatif `animation-delay` ile uygulanır, böylece geç açılan ekran doğru noktadan devam eder. `startedAt` `key` olarak kullanılır.

- [ ] **Step 1: Write the failing test** (`test/f1.test.js`; `shouldStartLights` testleri silinir)

```js
const run = (startedAt, mode = 'down') => ({ mode, duration: 30_000, value: 30_000, startedAt });
test('startLightsOffset penceresi', () => {
  assert.equal(startLightsOffset(run(10_000), 10_000 - START_LEAD_MS - 1), null);
  assert.equal(startLightsOffset(run(10_000), 10_000 - START_LEAD_MS), 0);
  assert.equal(startLightsOffset(run(10_000), 10_000), START_LEAD_MS);
  assert.equal(startLightsOffset(run(10_000), 10_000 + GREEN_MS - 1), START_LEAD_MS + GREEN_MS - 1);
  assert.equal(startLightsOffset(run(10_000), 10_000 + GREEN_MS), null);
  assert.equal(startLightsOffset(run(null), 0), null);
  assert.equal(startLightsOffset(run(10_000, 'up'), 9_500), null);
});
```

- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement `startLightsOffset` ve `GREEN_MS`.**
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: `ClockDisplay` ve `StartLights`.** Işıkları yalnız **silahlanmış** `startedAt` için göster: `ClockDisplay`, gördüğü bir `startedAt` o anda `now`dan en az 200 ms ilerideyse (saat farkı yüzünden devam ettirmenin silahlanmasını önlemek için) onu `armedStart` ref/state'ine kaydeder; `timer.startedAt !== armedStart` olunca (duraklat, sıfırla, devam) ışıklar kalkar. Böylece devam ettirmede (startedAt ≈ now) ışık çıkmaz. Gösterim: `armedStart === timer.startedAt` ve `startLightsOffset(timer, now) !== null` iken `<StartLights startedAt offset/>`; ışıkların kaybolması için `now`'un pencere sonuna kadar güncellenmesi gerekir (gerekirse `StartLights` içinde kalan süre kadar `setTimeout` ile kendini gizlesin). `prefers-reduced-motion` → render etme. Eski `lightsRun`/`previousTimer` mantığı kalkar.
- [ ] **Step 6: Stiller.** Şeritte 5 kırmızı + 1 yeşil ışık (yeşil, kırmızıların sağında ya da kırmızıların yerine aynı daireler yeşile döner — görsel olarak "kırmızılar söndü, yeşil yandı" okunmalı). Kırmızı i, sekans başından `i*200` ms'de yanar, `START_LEAD_MS`'de söner; yeşil `START_LEAD_MS`'de yanar, `START_LEAD_MS + GREEN_MS`'de söner. Süreler `--lead` / `--green` CSS değişkenleriyle JS sabitlerinden gelir; `offset` negatif `animation-delay` olarak eklenir. Mini görünüm boyutları korunur.
- [ ] **Step 7: Verify in Chrome** (Claude in Chrome araçları; `sharetimer-server` 3001 ve `vite` 5173 zaten çalışıyor olabilir — `netstat` ile bak, çalışmıyorsa Bash ile arka planda başlat, yalnız kendi başlattığını durdur). Yönetici + izleyici sekmeleri, 15 sn geri sayım: Başlat → izleyicide kırmızılar tek tek, sonra yeşil, sayaç yeşille birlikte saymaya başlar (ilk 1,2 sn rakam 00:15'te kalır); duraklat → devam: ışık yok, hemen akar; bekleme sırasında duraklat: ışıklar kaybolur, süre dolu; bekleme sırasında izleyici sekmesini yenile → kalan sekans görünür. Konsolda hata yok.
- [ ] **Step 8: Run** `npm test` ve `npm run build` → başarılı.
- [ ] **Step 9: Commit** `feat: green light starts the countdown after start lights`
