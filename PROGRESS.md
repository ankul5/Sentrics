# SENTRICS — Progress Tracker

> One place to see **what's done** and **what's next**. Update it at the end of every work session.
> Full spec: `docs/Sentrics_PRD_and_Implementation_Plan.pdf` (v1.2)

---

## Project snapshot
| Area | Final decision |
|---|---|
| Device | Seeed XIAO ESP32S3 (**plain, NOT the Sense**) + INMP441 mic + MPU6050 + DS18B20 + SOS/Cancel buttons + buzzer + 500 mAh LiPo |
| Link | Bluetooth Low Energy (not Wi-Fi): no hotspot needed, SOS works offline |
| App | Android only, React Native + **Expo SDK 58 (expo 58.0.7)**. Expo Go for UI; EAS-built APK for SMS / BLE / calls / voice |
| Backend | Supabase (auth, profile, contacts, `claim_device`, rides, alerts, live location) |
| AI | "Sentrics": "Hey Sentrics" (helmet mic) or Cancel double-press → "call Ankul", share location, navigation, Q&A |
| Core feature | SOS → automatic SMS with location from the rider's own SIM → auto-call first contact |
| Design | Graphite + **hi-vis volt `#D4F53C`** (amber = warnings, red = SOS/crash only), **Mona Sans + Hubot Sans**, helmet app icon |

## Plan of attack
- **Day 1 (28 Dec 2026):** app and its functions without hardware (a simulated helmet stands in). ✅ Done
- **Day 2 (29 Dec 2026):** buy parts, build hardware + firmware, connect it to the app.

---

## ⏸ Resume here (saved 29 Dec 2026, evening)
All app code is written and passes its checks on the PC. **Nothing since the first APK has run on the phone.**
1. `cd D:\Helmet\app` → `npm run build:apk` (first build that contains the SMS / call / notification code)
2. Plug in the phone (Samsung M36, USB debugging on) and tell Claude **"build done"**: it installs the APK with adb and reads the crash log if needed
3. Test in order: app opens → Allow all → "Helmet connected, SOS ready" (simulator) → **Helmet SOS in 10 seconds** with the phone locked → ride notification and End ride. SOS sends real texts and a real call: use a friend's number and warn them
4. Then: hardware (below), directions and voice with the phone locked

Logic tests and a Kotlin compile check are in `D:\sentrics-tools` (not part of the app); backup from before the cleanup is there too.

## ▶ Do next — Day 2 (29 Dec): hardware
Everything is written; tomorrow is wiring, flashing and testing. **Follow [`firmware/WIRING.md`](firmware/WIRING.md) step by step** (diagram: `firmware/docs/wiring.png`).
1. Buy the parts (shopping list below).
2. Flash the bare board: `cd D:\Helmet\firmware` → `.\flash.ps1` → type `info`.
3. Wire one part at a time and run its test: buttons → buzzer → MPU6050 → DS18B20 → mic → battery.
4. Supabase SQL Editor → run **`supabase/migrations/002_helmet_pairing.sql`** (once).
5. App → ☰ → Helmet → Real helmet → ID **`SX-0001`**, code **`8EDF7U3X`** → Link. Helmet SOS → SMS.
6. Mount in the helmet, type `cal` with the helmet upright.

App changes for pairing are JS only: the development build picks them up from `npx expo start`. A preview APK needs a new `npm run build:apk`.

### Things only you can do
- [ ] Android phone with APK install allowed + a **second phone/number** to receive test SMS
- [ ] (Later) Claude API key for the `sentrics-ai` Edge Function

---

## ✅ Done

### 24 Dec 2026
- [x] Project defined: device, app, Sentrics AI
- [x] Researched automatic SMS on Android: **feasible** (SmsManager + SEND_SMS; works in an APK, not in Expo Go)
- [x] PRD + implementation plan PDF v1.0

### 28 Dec 2026 — decisions
- [x] Stack: **React Native + Expo**; Expo Go can't auto-SMS, use BLE or call directly, so native parts go in an APK
- [x] Reviewed AgriSense (`C:\dev\AgriSense`): reuse auth, `claim_device`, Supabase setup; Sentrics uses BLE instead of Wi-Fi
- [x] Board: **XIAO ESP32S3 (plain, ≈ ₹749) + INMP441** (compared C3, C6, S3 Sense, SuperMini, S3-Zero, dual-USB DevKit, nRF52840 Sense)
- [x] Battery: 3.7 V LiPo 500 mAh (503035) with protection board; XIAO charges it over USB-C
- [x] PRD PDF **v1.2** (React Native, board, pin map, power, Expo Go vs APK)
- [x] Expo account (`ankul05`) and Supabase project ready (keys in `app/.env` and `eas.json`)

### 28 Dec 2026 — app built (`D:\Helmet\app`, expo 58.0.7, RN 0.88, expo-router 58)
- [x] **Screens**: sign-in (email + password), **Ride**, **Contacts** (max 5, pick from phone), **Sentrics** (voice + text), **Profile and bike**, **Helmet**, **Safety settings**, full-screen **alert** (countdown ring → delivery list → calling)
- [x] **Safety engine** (`safety/SafetyProvider.tsx`): SOS 5 s; crash fusion (impact/flip + was >15 km/h + now <5 km/h, parked drops ignored) 15 s; overspeed warn after 5 s → SMS after 30 s or 3 warnings (max 1 per 10 min); overheat ≥ 60 °C
- [x] **Helmet layer**: `device/types.ts` (GATT UUIDs + CSV protocol), `device/ble.ts` (ble-plx, auto-reconnect, MTU 185), simulator, `claim_device` check
- [x] **Native module** `modules/sentrics-native` (Kotlin): `sendSms` (multipart, sent receipts, 30 s timeout, dual-SIM ready) + `call`
- [x] **Supabase migration** `supabase/migrations/001_init.sql` (tables, `claim_device`, `release_device`, `get_live_location`, RLS)
- [x] **Offline first**: profile and contacts are cached on the phone, so SOS works with no internet
- [x] **Sentrics AI (local)**: speech-to-text, voice replies, contact search, "call / share location with / navigate to / what's my speed / helmet battery / SOS / cancel"

### 29 Dec 2026 — renamed to **Sentrics**
- [x] Name changed everywhere: app, Android package `com.sentrics.app`, Bluetooth name `Sentrics SX-0001`, firmware folder `firmware/Sentrics_Helmet`, docs, PDF, images. Helmet ID `SX-0001` and pairing code unchanged
- [ ] Build and install the new APK (it installs as a new app: uninstall the old one, sign in again, grant permissions)
- [ ] Flash the helmet with the renamed firmware (old firmware and new app will not connect to each other)

### 29 Dec 2026 — Google Maps, fixes (typecheck, bundle and logic tests pass; **not yet checked in a new APK**)
- [x] EAS project linked, Android keystore created, Google Maps key added to `app/.env` and `eas.json`
- [ ] Google Cloud: restrict the key to Android app `com.sentrics.app` + the EAS keystore SHA-1; set a budget alert
- [x] **Map**: button for a half-screen map (speed on the map, End ride + SOS under it) and a recentre button
- [x] **Profile**: name no longer disappears after Save
- [x] **Offline saving**: profile, settings and contacts edited offline stay on the phone and upload by themselves later; accounts on one phone no longer mix
- [x] **Sentrics chat**: mic no longer sticks on "Listening"; phone mic button always shown (uses the keyboard mic when the build has no voice module); mute button for spoken replies
- [x] **Saved trips** (☰ → Saved trips): saved on End ride, works offline, delete, distance / time / average / top speed / max lean (GPS estimate) / helmet tilt (IMU)
- [x] `003_ride_lean.sql` is in the live database (checked: `rides` has the lean and tilt columns)
- [x] Supabase: `003_ride_lean.sql` and `004_table_access.sql` are run
- [x] **First APK crashed on opening** (`WorkDatabase`): code shrinking removed a startup class. Shrinking is off in `app.config.ts`. Confirm with the next APK
- [x] Test builds compile only `arm64-v8a` (`eas.json`), so they finish sooner
- [x] **Background ride** written, Kotlin and TypeScript compile: `RideService.kt` keeps GPS, helmet buttons, crash detection and the SOS countdown running with the phone locked; ride notification with time, speed, distance and End ride; SOS / crash notification with Cancel; calls go through the phone system. Swiping the app away ends the ride, saves the trip and shows a warning
- [x] Delete / remove pop-ups use the app's own colours (`components/Confirm.tsx`)
- [x] **Permissions screen** on first start, in the app's colours (also in Safety settings)
- [x] **Full review before the build** (31 safety tests on a simulated phone and helmet, plus helmet linking, login, trips, profile, mic, lean; all pass)
  - The first APK had **no SMS / call / notification code**: `.gitignore` skipped `modules/sentrics-native/android`. Fixed, and checked in the upload with `eas build:inspect`
  - Opening the app offline with an old login no longer shows the sign-in screen
  - SOS pressed in the app survives the screen locking, also with no ride running; a speeding text can't block it; it sends a fresh position
  - Crash: works after a steady speed, a long slide, or when GPS dies in the crash
  - Texts go to everyone at once and retry up to 3 times; the call waits at most 8 s for them; two SIMs set to "ask every time" no longer stop texts or calls
  - Helmet keeps being searched for after it drops out; alerts are now recorded in Supabase
  - Removed: unused exports, background-location permission (not needed), old `edgeToEdgeEnabled` setting
- [x] **SOS ready by itself**: when the helmet links, its SOS button works with the phone locked, with no ride started. Notification: "Helmet connected, SOS ready". Start ride is only for speed, distance, saved trips and crash detection
  - One place decides what runs (`lib/background.ts` + `SafetyProvider.tsx`): ride, alert, or ready. GPS is off while only waiting for the helmet, to save battery
  - A paired helmet links by itself when the app opens
  - Helmet drops out: the notification says so and the app keeps looking; after 10 minutes it stops and shows "Helmet SOS is off"
  - Ride → test tools → **Helmet SOS in 10 seconds**: tests the locked phone without the real helmet
- [ ] Known limits: the app must be opened once after a phone restart or after swiping it away; crash detection still needs Start ride
- [ ] Test on the Samsung M36: "SOS ready" notification, locked phone SOS (10-second test), notification buttons, app swiped away, call from the lock screen
- [ ] Next: directions and "Hey Sentrics" voice with the phone locked (the background service must then also claim the microphone type)
- [ ] Build the new APK and test on the phone: saved trips, map, mic, mute, offline contact, real SOS SMS

### 29 Dec 2026 — PPT (DIPEX "Technical Design" slide)
- [x] `ppt/` has 3 images (3840 × 2160): methodology (process + block diagram + flowchart), engineering design (aspects, hardware, software), simulation + CAD (circuit, crash simulation, pod drawing, helmet mounting). Redraw: `ppt/source/make-ppt-images.js`

### 28 Dec 2026 — tested
- [x] SQL `001_init.sql` run, app tested in Expo Go and as the installed build: **everything works** (user confirmed)

### 28 Dec 2026 — helmet firmware + pairing (written before the hardware arrives)
- [x] **Firmware** `firmware/Sentrics_Helmet` (Arduino, ESP32 core 3.3.7, NimBLE 2.6.1): **compiles for XIAO_ESP32S3** (20 % flash)
  - BLE service matching the app; telemetry 5 Hz; events SOS / CANCEL / AI / IMPACT:g / FLIP; commands ALARM / BEEP / LISTEN
  - Buttons: SOS hold 1.5 s · Cancel press · double-press = Sentrics · both 3 s = battery beeps
  - MPU6050 ±16 g @ 100 Hz: impact ≥ 4 g reported (app acts ≥ 5 g), upside-down > 120° for 2 s; `cal` saves "upright"
  - DS18B20 non-blocking · battery % from a 2 × 100 kΩ divider · INMP441 level meter (wake word later)
  - **No phone linked:** helmet sounds its own alarm on SOS / hard impact / flip and **replays the event** when the phone reconnects (< 2 min; Cancel clears it)
  - Deep sleep after 10 min unused; either button wakes it · Serial test menu (`help`) · `setid` for helmet #2 without editing code
- [x] **One helmet, one owner** (AgriSense-style ID + pairing code): `002_helmet_pairing.sql` (`claim_device(id, code)`, same error for unknown ID or wrong code) **plus** an HMAC challenge over Bluetooth, so the helmet refuses phones that don't know the code (the code never goes over the air)
- [x] App: Helmet screen "Link your helmet" form (ID + code), scan connects only to `Sentrics <your ID>`, handshake in `device/ble.ts`, HMAC in `lib/hmac.ts` (checked against Node crypto)
- [x] `firmware/WIRING.md` (step-by-step with a test after each part, pinouts, cheat sheet, troubleshooting) + `docs/wiring.png` + `flash.ps1` (compile / upload / monitor in one command)
- [x] Arduino libraries copied to `firmware/libraries`: your Arduino folder path has Chinese characters (`OneDrive\Pictures\文件\Arduino`), which the ESP32 compiler can't read

### 28 Dec 2026 — redesign v2 (v1 looked "too AI")
- [x] New look: graphite surfaces, hi-vis volt brand colour, Mona Sans + Hubot Sans (Barlow removed)
- [x] **Hamburger menu** on every screen + 3 bottom tabs (Ride, Contacts, Sentrics)
- [x] Bottom bar now sits **above Android's back / home / recents buttons**
- [x] Arc **speed gauge** with limit notch, ride stats strip, collapsible test tools
- [x] **Skeleton loaders**, **empty states** with drawings, **page transitions** (slide / shift / fade-up, drawer with scrim), reduce-motion respected
- [x] **Responsive**: gutters by width, content capped at 640, two columns on tablets / landscape
- [x] **App icon**: full-face helmet with volt visor (normal, adaptive, Android 13 themed, splash)
- [x] **Cleanup**: removed unused packages (`expo-linear-gradient`, `expo-audio`, `expo-notifications`, `react-dom`, `react-native-web`), dead code, and the web/marketing skills; only `ui-ux-pro-max` kept in `.claude/skills`
- [x] Typecheck (no unused code) + Android bundle pass

---

## 🔜 Still to build (app)
- [ ] EAS development build → install → **send a real automatic SMS** (Phase 0 test)
- [ ] Supabase Edge Function `sentrics-ai` (Claude Haiku + tools); the app already calls it and falls back to local commands
- [ ] Live-tracking web page for contacts (GSAP)

## 🛒 Shopping list (Day 2)
- [ ] Seeed XIAO ESP32S3 (plain), with its antenna
- [ ] INMP441 I2S microphone module
- [ ] MPU6050 IMU module
- [ ] DS18B20 temperature sensor (+ 4.7 kΩ resistor)
- [ ] 2 × 12 mm tactile buttons (red + black)
- [ ] Active buzzer 3–5 V + NPN transistor (2N2222 / S8050) + 1 kΩ resistor
- [ ] 3.7 V LiPo 500 mAh (503035) **with protection board**
- [ ] Slide switch, 2 × 100 kΩ resistors, jumper wires, breadboard, perfboard, headers
- [ ] Soldering iron + solder (for the battery pads)

## 🔜 Hardware checklist (Day 2) — details in `firmware/WIRING.md`
- [ ] Flash bare board, `info` shows SX-0001
- [ ] Buttons · buzzer · MPU6050 · DS18B20 · INMP441 · battery + switch + divider (test after each)
- [ ] Run `002_helmet_pairing.sql`, link in the app with SX-0001 / 8EDF7U3X
- [ ] Helmet SOS → automatic SMS; Cancel; offline SOS replay
- [ ] Mount, `cal`, sticker with ID + code inside the helmet
- [ ] Later: "Hey Sentrics" wake word (Edge Impulse) on the INMP441

---

## 🗺 Where things are (app)
| What | File |
|---|---|
| Colours, fonts, spacing, motion | `app/theme/tokens.ts` |
| Screens | `app/app/(tabs)/index.tsx` (Ride), `contacts.tsx`, `sentrics.tsx`; `app/app/profile.tsx`, `helmet.tsx`, `settings.tsx`, `alert.tsx`, `sign-in.tsx` |
| Menu, header, tab bar | `components/Menu.tsx`, `components/Screen.tsx`, `components/TabBar.tsx` |
| Loaders / empty states | `components/Skeleton.tsx`, `components/EmptyState.tsx` |
| Safety logic | `safety/SafetyProvider.tsx` |
| Running with the phone locked, notifications | `lib/background.ts`, `modules/sentrics-native/.../RideService.kt` |
| Helmet pairing (app) | `device/DeviceProvider.tsx` (`pair`), `device/ble.ts` (handshake), `lib/hmac.ts` |
| Firmware | `firmware/Sentrics_Helmet/` (settings in `config.h`), guide `firmware/WIRING.md` |
| Helmet (BLE + simulator) | `device/` |
| SMS / call text | `lib/alerts.ts`, `modules/sentrics-native` |
| App icon source | `app/assets/source/render-icon.js` (re-render with `@resvg/resvg-js`) |

## ❓ Notes
- Supabase free projects pause after 7 days without activity — open the dashboard before demos.
- Side-loaded APK: App info → three-dot menu → **Allow restricted settings** before granting SMS.
- Calls need Bluetooth earphones or a helmet headset for audio.
- Expo Go: SOS opens Messages pre-filled (you tap send); voice input and the real helmet need the installed app.
- Without a Google Maps key, the installed app shows coordinates instead of the map.
- The new icon and splash only show in a new EAS build, not in Expo Go.
- Check on the phone that the keyboard doesn't cover the Sentrics text box (edge-to-edge mode).
