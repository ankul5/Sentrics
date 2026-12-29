# Sentrics helmet — wiring and bring-up guide

Wire **one part at a time** and run its test before moving on. If a test fails, the problem is in the last thing you wired.

![Wiring diagram](docs/wiring.png)

---

## 0. Before you start

**Parts**
- Seeed XIAO ESP32S3 (plain) + antenna (clip it on: Bluetooth range is poor without it)
- MPU6050 module (GY-521) · DS18B20 · INMP441 module
- 2 × 12 mm tactile buttons (red = SOS, black = Cancel)
- Active buzzer 3–5 V · NPN transistor (S8050 or PN2222A) · 1 kΩ resistor
- 4.7 kΩ resistor (DS18B20) · 2 × 100 kΩ resistors (battery sense)
- 3.7 V LiPo 500 mAh **with protection board** · slide switch
- Breadboard, jumper wires, USB-C **data** cable (some cables only charge)

**Tools:** soldering iron (battery pads and switch only), multimeter if you have one.

**On the PC:** Arduino IDE 2 with the ESP32 board package 3.3.7. The libraries are already in `firmware/libraries`. Copy `Sentrics_Helmet/secrets.example.h` to `secrets.h` and set your helmet ID and an 8-character pairing code.

> ⚠️ **LiPo safety:** never let the red and black battery wires touch. Check polarity before soldering. Don't leave a charging LiPo unattended.

---

## 1. Pin map

Hold the XIAO with the **USB-C at the top and the chips facing you**. Left column top→bottom: D0–D6. Right column top→bottom: 5V, GND, 3V3, D10, D9, D8, D7.

| XIAO pin | GPIO | Connects to | Notes |
|---|---|---|---|
| **3V3** | — | 3V3 rail (breadboard **+**) | Powers every module |
| **GND** | — | GND rail (breadboard **−**) | Shared by everything |
| 5V | — | **nothing** | Only live on USB; dead on battery |
| D0 | GPIO1 | Middle of the 2 × 100 kΩ divider | Battery voltage |
| D1 | GPIO2 | SOS button → GND | Red button |
| D2 | GPIO3 | Cancel button → GND | Black button |
| D3 | GPIO4 | 1 kΩ → NPN base | Buzzer switch |
| D4 | GPIO5 | MPU6050 **SDA** | I²C data |
| D5 | GPIO6 | MPU6050 **SCL** | I²C clock |
| D6 | GPIO43 | DS18B20 **DQ** + 4.7 kΩ to 3V3 | Temperature |
| D7 | GPIO44 | MPU6050 INT | Optional, leave empty for now |
| D8 | GPIO7 | INMP441 **SCK** | Mic clock |
| D9 | GPIO8 | INMP441 **WS** | Mic word select |
| D10 | GPIO9 | INMP441 **SD** | Mic data |
| BAT+ / BAT− | — | LiPo (via switch) | Pads on the **back** of the board |

---

## 2. Flash the firmware (board alone, nothing wired)

1. Clip the antenna on. Plug the XIAO into the PC with a data cable.
2. Open **PowerShell** and run:
   ```powershell
   cd firmware
   .\flash.ps1
   ```
   It compiles, finds the board, uploads, and opens the Serial Monitor.
   - If PowerShell blocks the script: `powershell -ExecutionPolicy Bypass -File .\flash.ps1`
   - If the board isn't found or the upload fails: **hold BOOT, tap RESET, release BOOT**, run it again. After the upload, tap RESET once.
3. In the monitor, type `info` and press Enter. You should see:
   ```
   Device ID     : SX-0001
   Pairing code  : (the code in your secrets.h)
   MPU6050       : NOT FOUND   ← normal, not wired yet
   DS18B20       : NOT FOUND   ← normal
   ```
4. The orange LED on the board blinks once every 2 s = waiting for a phone. ✅

> Prefer Arduino IDE? Open `Sentrics_Helmet/Sentrics_Helmet.ino`, board **XIAO_ESP32S3**, *USB CDC On Boot: Enabled*. But first go to **File → Preferences → Sketchbook location** and set it to this `firmware` folder, so the IDE uses the pinned libraries. Keep the path free of non-English characters, which the ESP32 compiler on Windows can't read. The script does this for you.

Unplug USB before wiring each step. Plug it back in, then type the test command.

---

## 3. Power rails

- XIAO **3V3** → breadboard **+** rail (red wire)
- XIAO **GND** → breadboard **−** rail (black wire)

Every "→ 3V3" and "→ GND" below means these rails.

---

## 4. Buttons

Tactile buttons have 4 legs in two connected pairs. **Use two diagonally opposite legs** and it always works.

| Button | One leg | Diagonal leg |
|---|---|---|
| SOS (red) | D1 | GND |
| Cancel (black) | D2 | GND |

No resistors needed: the firmware turns on the internal pull-ups.

**Test:** type `test buttons`, then:
- hold red 1.5 s → `[event] SOS  (no phone linked: saved)`
- press black → `[event] CANCEL`
- press black twice quickly → `[event] AI (double-press)`
- hold both 3 s → `[event] battery check: …`

---

## 5. Buzzer (with NPN transistor)

The ESP32 pin can't power a buzzer directly, so a transistor switches it.

**Transistor pins:** for S8050 and PN2222A, hold the **flat face toward you, legs down: E · B · C** (left to right). A metal-can 2N2222 is different: check its datasheet.

| From | To |
|---|---|
| D3 | 1 kΩ resistor → **B** (base) |
| **E** (emitter) | GND |
| **C** (collector) | Buzzer **−** |
| Buzzer **+** (longer leg / "+" on the sticker) | 3V3 |

Optional: a 1N4148 diode across the buzzer (stripe toward +) protects the transistor.

**Test:** `test buzzer` → 3 beeps, then a 2-second alarm.
Also: unplug and replug USB → **2 short beeps** = all parts found, **1 long beep** = something is missing (normal until steps 6 and 7 are done).

---

## 6. MPU6050 (GY-521) — crash and upside-down detection

| MPU6050 pin | To |
|---|---|
| VCC | 3V3 |
| GND | GND |
| SCL | D5 |
| SDA | D4 |
| AD0 | GND (or leave empty) |
| INT | leave empty (optional D7) |
| XDA, XCL | leave empty |

**Test:** press RESET, type `info` → `MPU6050 : OK`. Then `test imu`:
- lying still → `g ≈ 1.00`
- shake hard → g jumps above 4 and you get `[event] IMPACT:…`
- turn it upside down for 2 s → tilt goes above 120 and you get `[event] FLIP`

---

## 7. DS18B20 — unit temperature

**Bare TO-92 sensor:** flat face toward you, legs down: **GND · DQ · VDD**.
**Waterproof probe:** red = VDD, black = GND, yellow/white = DQ.

| DS18B20 | To |
|---|---|
| GND | GND |
| VDD | 3V3 |
| DQ | D6 |
| **4.7 kΩ** | between **DQ** and **3V3** (skip it if your sensor is on a small board that already has one) |

> ⚠️ If the sensor gets hot to the touch, VDD and GND are swapped. Unplug at once.

**Test:** RESET → `info` → `DS18B20 : OK`. `test temp` → room temperature; hold it in your fingers and watch it rise.

---

## 8. INMP441 microphone

| INMP441 | To |
|---|---|
| VDD | 3V3 (**not** 5V) |
| GND | GND |
| L/R | GND (selects the left channel) |
| SCK | D8 |
| WS | D9 |
| SD | D10 |

**Test:** `test mic` → a bar meter. Silence ≈ −70 to −60 dB; talking or clapping near it should push the bars much longer. If it stays at −120, recheck SCK/WS/SD and L/R → GND.

The "Hey Sentrics" wake word comes later (Edge Impulse). For now the mic is only tested.

---

## 9. Battery, switch and battery sense (solder these)

1. Solder a red wire to the **BAT+** pad and a black wire to the **BAT−** pad on the back of the XIAO.
2. Battery **red** → slide switch (middle pin) → switch outer pin → **BAT+** wire.
3. Battery **black** → **BAT−** wire.
4. Battery sense divider: from **BAT+** (the switched side) → **100 kΩ** → a middle point → **100 kΩ** → GND. Connect the **middle point → D0**.

With the switch ON and USB plugged in, the XIAO charges the battery (its red charge LED lights while charging). With the switch OFF, the battery is disconnected (no charging, no drain).

**Test:** switch ON, `test bat` → about 3.7–4.2 V. Unplug USB: the helmet keeps running on battery (LED still blinks). Hold both buttons 3 s → 1–4 beeps = battery level.

---

## 10. Link the helmet to the app (owner only)

1. **Supabase → SQL Editor:** register the helmet with `supabase/seeds/helmets.example.sql`, using the ID and code from your `secrets.h`. The migrations must already be applied (see `supabase/README.md`).
2. In the **installed** Sentrics app: menu ☰ → **Helmet** → **Real helmet**.
3. Type **Helmet ID `SX-0001`** and your **pairing code** → **Link helmet**. The first link needs internet.
4. In the Serial Monitor you'll see:
   ```
   [link] phone connected, waiting for pairing proof
   [link] pairing code OK, phone linked
   ```
   The LED changes to a short blip every 5 s, and the app shows battery and temperature.

**How "one helmet, one owner" works**
- Supabase lets only **one account** claim `SX-0001`, and only with the right code (`claim_device`).
- The helmet itself refuses any phone that can't prove the code (an HMAC handshake: the code is never sent over the air). A stranger's phone that finds the helmet gets disconnected after 15 s.
- To move the helmet to another account, the owner taps **Helmet → Forget this helmet** first.

**Write the ID and code on a sticker inside the helmet.**

---

## 11. Full test

| Do this | Expect |
|---|---|
| Hold SOS 1.5 s | 2 beeps; app opens the red SOS countdown; helmet alarm sounds |
| Press Cancel during the countdown | Alarm stops; app shows "Cancelled" |
| Let the countdown finish | Your contacts get the SMS with your location |
| Double-press Cancel | App opens Sentrics and listens |
| Turn the **phone's Bluetooth off**, hold SOS | Helmet sounds its own 15 s alarm (no phone to tell) |
| Within 2 min, turn Bluetooth on and tap **Link helmet** | The saved SOS reaches the app and its countdown starts |
| Same again, but press Cancel before reconnecting | Nothing is replayed (you said you're OK) |
| Shake the helmet hard while **not** riding | Serial shows IMPACT; the app correctly ignores it (you're not moving) |

A real crash alarm needs GPS speed above 15 km/h first. Test the crash flow with the app's simulator; don't stage a crash on a moving bike.

---

## 12. Mounting in the helmet

- **MPU6050:** glue or screw it down firmly. A loose sensor rattles and reads false impacts.
- After mounting, put the helmet on (or hold it upright and still) and type **`cal`**. That position becomes "upright" (tilt 0) and is saved on the board.
- **DS18B20:** next to the battery and board, where heat builds up.
- **Mic:** behind a small hole near your mouth, not blocked by foam.
- **Buttons:** where a gloved hand can find them without looking: red at the front, black behind it.
- **LED:** a light pipe or small hole so you can see it.

---

## Cheat sheet

**Buttons**
| Action | Result |
|---|---|
| Hold SOS 1.5 s | SOS (phone takes over; no phone = helmet alarm) |
| Press Cancel | Stop alarm / cancel countdown |
| Double-press Cancel | Talk to Sentrics |
| Hold both 3 s | Battery level: 4 beeps > 75 %, 3 > 50 %, 2 > 25 %, 1 low |

**Sounds**
| Sound | Meaning |
|---|---|
| 2 short at power-on | All parts found |
| 1 long at power-on | A part is missing: run `info` |
| Click when you press SOS | Press felt, keep holding |
| 2 beeps after SOS | Sent to the phone |
| Fast continuous beeping | Alarm (crash/SOS); Cancel stops it |
| 2 short every 5 min | Battery below 15 % |

**LED**
| LED | Meaning |
|---|---|
| Blink every 2 s | Waiting for your phone |
| Short blip every 5 s | Linked |
| Solid | Phone is listening to you |
| Fast flashing | Alarm |

**Power:** with no phone, no presses and no movement for 10 min, the helmet deep-sleeps. Press either button to wake it. (Set `ENABLE_SLEEP 0` in `config.h` while testing on the desk if it gets in the way.)

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Board not found / upload fails | Data cable, not charge-only. Hold BOOT, tap RESET, release BOOT, retry. |
| Nothing in the Serial Monitor | Press RESET after the monitor opens. Type `info`. |
| `MPU6050 : NOT FOUND` | SDA = D4, SCL = D5 (not swapped), VCC to 3V3, GND shared. |
| `DS18B20 : NOT FOUND` | DQ to D6, 4.7 kΩ from DQ to 3V3, pin order (flat face: GND, DQ, VDD). |
| Temperature stuck at 0 | Same as above. |
| Mic level stuck at −120 dB | SCK/WS/SD on D8/D9/D10, L/R to GND, VDD on 3V3. |
| Buzzer silent | Transistor E/B/C order, buzzer polarity, 1 kΩ on the base. |
| Buzzer always on | Transistor C and E swapped, or base wired straight to 3V3. |
| Battery reads ~0 V on USB | Normal without a battery or with the switch OFF. |
| App: "rejected the pairing code" | Code in the app ≠ code on the board. Run `info` to see the board's code. |
| App: "doesn't match" when linking | Run `002_helmet_pairing.sql`; the ID and code must match the `device_registry` row. |
| App: "belongs to another account" | Its owner must tap **Forget this helmet** first. |
| App can't find the helmet | Bluetooth on, antenna clipped on, helmet awake (press a button), within a few metres. |

---

## Building helmet #2

1. Supabase SQL Editor:
   ```sql
   insert into device_registry (device_id, pairing_secret, note)
   values ('SX-0002', 'NEWCODE8', 'Helmet #2');
   ```
   (Make up a fresh 8-character code: letters and digits, no O/0/I/1.)
2. Flash the same firmware, then in the Serial Monitor: `setid SX-0002 NEWCODE8`. It's saved on the board, no code change needed.
3. Stick the new ID and code inside that helmet.
