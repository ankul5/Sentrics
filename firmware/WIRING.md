# Sentrics helmet: wiring guide

Go slowly and do the steps in order. Each step ends with a test. **If a test fails, stop and fix it before the next step.** The problem is almost always the last thing you connected.

| Stage | What you do |
|---|---|
| [1](#1-get-ready) | Get ready |
| [2](#2-flash-the-board) | Put the firmware on the XIAO |
| [3](#3-solder-the-pins) | Solder pins onto the XIAO and MPU6050 |
| [4](#4-test-on-the-breadboard) | Test every part on the breadboard |
| [5](#5-build-the-perfboard) | Build the perfboard |
| [6](#6-add-the-battery) | Add the battery and switch |
| [7](#7-link-the-helmet-to-the-app) | Link the helmet to the app |
| [8](#8-full-test) | Full test |
| [9](#9-send-the-sizes-for-the-box) | Measure it for the 3D-printed box |

---

## 1. Get ready

### Parts

| Part | Quantity |
|---|---|
| Seeed XIAO ESP32S3 (plain) and its antenna | 1 |
| MPU6050 module (GY-521): the crash sensor | 1 |
| 12 mm push buttons: SOS and Cancel | 2 |
| Active buzzer, 3–5 V | 1 |
| NPN transistor, S8050 or PN2222A | 1 |
| Resistor 1 kΩ (brown, black, red) | 1 |
| Resistor 100 kΩ (brown, black, yellow) | 2 |
| Slide switch, 3 pins | 1 |
| 3.7 V LiPo battery with a protection board | 1 |
| Breadboard and jumper wires | 1 set |
| Perfboard, at least 22 × 16 holes (a 5 × 7 cm board fits) | 1 |
| Thin covered wire | about 1 m |

The colours are for resistors with 4 bands. If yours have 5, check them with the multimeter.

**Tools:** soldering iron, solder, multimeter, wire cutter, tape, USB-C **data** cable.

**Not used now:** the DS18B20 temperature sensor and the INMP441 microphone. See [Parts to add later](#parts-to-add-later).

### Five rules

1. **Unplug USB before you touch any wire.**
2. **The battery comes last.** Do everything else on USB power.
3. **Never let the battery's red and black wires touch.** Cover bare ends with tape.
4. **Never use the 5V pin.** Everything here runs from **3V3**.
5. **Clip the antenna on** before you test Bluetooth. Push it straight down until it clicks.

### Names you will see

- **GND** is minus. Every part connects to it.
- **3V3** is plus (3.3 volts). It powers the MPU6050 and the buzzer.
- **D0 to D10** are the XIAO's signal pins.

---

## 2. Flash the board

Only the XIAO and the USB cable. Nothing else connected.

1. Once only: copy `Sentrics_Helmet/secrets.example.h` to `secrets.h`, and set the helmet ID and an 8-character pairing code. Skip this if `secrets.h` already exists.
2. Plug the XIAO into the PC.
3. In PowerShell:
   ```powershell
   cd D:\Helmet\firmware
   powershell -ExecutionPolicy Bypass -File .\flash.ps1
   ```
4. When the monitor opens, type `info` and press Enter.

**You should see:**
```
Firmware      : 1.0.3
MPU6050       : NOT FOUND     ← normal, not wired yet
DS18B20       : not fitted    ← normal, switched off
```
The orange light blinks once every 2 seconds. It is waiting for a phone.

**Board not found?** Hold **BOOT**, tap **RESET**, release **BOOT**, and run the command again. After the upload, tap RESET once.

> `info` also shows your pairing code. Hide that line before you share a screenshot.

---

## 3. Solder the pins

The XIAO and the MPU6050 come with loose pins. They must be soldered before they work in a breadboard.

**3.1 Battery wires first.** The battery pads are on the **back** of the XIAO, and you can't reach them later.
1. Find **BAT+** and **BAT−** on the back. BAT− is the pad closer to the USB port. Check the marks on your board too.
2. Solder a **red** wire to BAT+ and a **black** wire to BAT−, each about 6 cm long.
3. Put tape on each free end, separately. Leave them alone until stage 6.

**3.2 XIAO pins.**
1. Push the two 7-pin strips into the breadboard with the **long side down**.
2. Put the XIAO on top with its **chip side up**.
3. Solder all 14 pins. Touch each for 2–3 seconds only.

**3.3 MPU6050 pins.** Do the same with its 8-pin strip, **chip side up**.

**3.4 Check.** Look closely. Two neighbouring pins must not be joined by solder.

**Test:** plug in USB and type `info`. It should look the same as before.

---

## 4. Test on the breadboard

![Wiring diagram](docs/wiring.png)

### XIAO pins

Hold the XIAO with **USB at the top and the chip side facing you**.

| Left side, top to bottom | Right side, top to bottom |
|---|---|
| **D0** battery level | 5V: leave empty |
| **D1** SOS button | **GND** |
| **D2** Cancel button | **3V3** |
| **D3** buzzer | D10: empty |
| **D4** MPU6050 SDA | D9: empty |
| **D5** MPU6050 SCL | D8: empty |
| D6: empty | D7: empty |

### 4.1 Power lines

1. Unplug USB.
2. Put the XIAO across the middle gap of the breadboard.
3. **3V3** → the red (+) line of the breadboard.
4. **GND** → the blue or black (−) line of the breadboard.

Below, "**+ line**" and "**− line**" mean these two.

**Test:** plug in USB. The orange light still blinks. If anything gets hot, unplug at once.

### 4.2 SOS button

Each button has 4 legs. **Always use two legs in opposite corners.**

| From | To |
|---|---|
| SOS button, one leg | **D1** |
| SOS button, opposite corner | − line |

**Test:** type `test buttons`, then hold SOS for 1.5 seconds. You should see `[event] SOS`.

### 4.3 Cancel button

| From | To |
|---|---|
| Cancel button, one leg | **D2** |
| Cancel button, opposite corner | − line |

**Test:** type `test buttons`, then:
- press Cancel once → `[event] CANCEL`
- press it twice quickly → `[event] AI`

### 4.4 Buzzer

The XIAO is too weak to drive the buzzer, so the transistor switches it.

Hold the transistor with its **flat side facing you and its legs down**. The legs are **E, B, C** from left to right.

| From | To |
|---|---|
| **D3** | 1 kΩ resistor, one end |
| 1 kΩ resistor, other end | transistor **B** (middle leg) |
| transistor **E** | − line |
| transistor **C** | buzzer **−** |
| buzzer **+** | + line |

**Test:** type `test buzzer`. You should hear 3 beeps, then a 2-second alarm.

### 4.5 MPU6050 crash sensor

| MPU6050 | To |
|---|---|
| **VCC** | + line |
| **GND** | − line |
| **SCL** | **D5** |
| **SDA** | **D4** |
| **AD0** | − line |
| XDA, XCL, INT | nothing |

**Test:**
1. Press RESET on the XIAO. You should hear **2 short beeps**. One long beep means the crash sensor wasn't found.
2. Type `info` → `MPU6050 : OK`.
3. Type `test imu`:
   - lying still: `g` is about **1.00**
   - shake it hard: `g` goes above **4**, and you see `[event] IMPACT`
   - turn it upside down for 2 seconds: you see `[event] FLIP`

**All tests passed?** Take a photo of the breadboard, then start the perfboard.

---

## 5. Build the perfboard

This plan puts every part on one small board. The holes are named like a chessboard: **letters A–P go down, numbers 1–22 go across**. "D12" on this plan means **row D, hole 12**. XIAO pins are always called "pin D1", "pin D2" and so on here.

### 5.1 Mark the board

1. Hold the board with its long side across and the **parts side up**.
2. With a marker, write **A to P** down the left edge and **1 to 22** along the top edge.
3. Mark the corner hole **A1** on both sides of the board.
4. If the board is bigger, start at the top edge, because the USB port must reach past it. Cut off the rest at the end.

### 5.2 Place the parts

![Where the parts go](docs/perfboard-top.png)

Push the parts in, but **don't solder yet**.

| Part | Holes |
|---|---|
| **XIAO**, USB pointing up over the edge | left pins **A14 to G14**, right pins **A20 to G20** |
| **MPU6050**, chip side up | **O14** (VCC) to **O21** (INT) |
| **Cancel** button | **B2, B7, D2, D7** |
| **SOS** button | **J2, J7, L2, L7** |
| **Buzzer** | **−** in **J11**, **+** in **M11** |
| **100 kΩ** resistor | **A8** and **A12** |
| **100 kΩ** resistor | **B8** and **B12** |
| **1 kΩ** resistor | **D8** and **D12** |
| **Transistor**, flat side facing the USB edge | **C** in **F8**, **B** in **F9**, **E** in **F10** |

Check:
- The buttons only fit one way round. If the legs don't reach, turn the button by a quarter turn.
- Buzzer **+** is the longer leg, or the side marked +.
- If your buzzer's legs are closer together, put the + leg in the hole that fits, and end wire 10 there instead of M11.
- **Take a photo now** and compare it with the picture.

### 5.3 Solder the parts

1. Solder one leg of each part and check that it sits flat. Then solder the other legs.
2. Solder every pin of the XIAO and the MPU6050.
3. Cut the long legs of the resistors, transistor and buzzer.
4. Put a small drop of hot glue or epoxy under the free edge of the MPU6050, the side with the two big holes. **It must not move at all**, because a loose sensor gives false crash alerts.

### 5.4 Solder the wires

Turn the board over **like a page in a book, left to right**. Row A stays at the top, but the **numbers now run backwards**: hole 1 is on the right.

![Wires on the underside](docs/perfboard-bottom.png)

Use **covered** wire. Strip only 2–3 mm at each end. Tick each wire when it's done.

**GND (black)**

| Done | Wire | From | To |
|---|---|---|---|
| ☐ | 1 | B20 (XIAO GND) | O20 (MPU6050 AD0) |
| ☐ | 2 | O20 | O15 (MPU6050 GND) |
| ☐ | 3 | O15 | L2 (SOS) |
| ☐ | 4 | L2 | D2 (Cancel) |
| ☐ | 5 | D2 | B8 (100 kΩ) |
| ☐ | 6 | B8 | F10 (transistor E) |
| ☐ | 7 | F10 | H9 (battery −) |
| ☐ | 8 | H9 | H8 (battery −) |

**3V3 (red)**

| Done | Wire | From | To |
|---|---|---|---|
| ☐ | 9 | C20 (XIAO 3V3) | O14 (MPU6050 VCC) |
| ☐ | 10 | O14 | M11 (buzzer +) |

**Stop and check.** Set the multimeter to beep mode (continuity). USB is unplugged.
- B20 to H8: **beeps**
- C20 to M11: **beeps**
- B20 to C20: **must not keep beeping.** If it does, 3V3 and GND are joined. Find it before you go on.

**Signals**

| Done | Wire | From | To |
|---|---|---|---|
| ☐ | 11 | B14 (pin D1) | J7 (SOS) |
| ☐ | 12 | C14 (pin D2) | B7 (Cancel) |
| ☐ | 13 | D14 (pin D3) | D12 (1 kΩ) |
| ☐ | 14 | D8 (1 kΩ) | F9 (transistor B) |
| ☐ | 15 | F8 (transistor C) | J11 (buzzer −) |
| ☐ | 16 | E14 (pin D4) | O17 (MPU6050 SDA) |
| ☐ | 17 | F14 (pin D5) | O16 (MPU6050 SCL) |

**Battery level**

| Done | Wire | From | To |
|---|---|---|---|
| ☐ | 18 | A14 (pin D0) | A12 (100 kΩ) |
| ☐ | 19 | A12 | B12 (other 100 kΩ) |
| ☐ | 20 | A8 (100 kΩ) | H11 (battery +) |
| ☐ | 21 | H11 | H12 (battery +) |

### 5.5 Test on USB, without the battery

1. Check again that B20 and C20 don't beep together.
2. Plug in USB. If anything gets hot or smells, unplug at once.
3. Repeat the breadboard tests:

| Type | You should get |
|---|---|
| `info` | `MPU6050 : OK` |
| `test buttons` | SOS, CANCEL and AI, each from the right button |
| `test buzzer` | 3 beeps, then the alarm |
| `test imu` | about 1.00 lying still |

---

## 6. Add the battery

> ⚠️ A LiPo battery can burn if its wires touch, or if it is pierced or connected the wrong way round. Work slowly, on a table that can't burn.

**USB stays unplugged for steps 6.1 to 6.4.**

### 6.1 Check the battery

Set the multimeter to DC volts. Red probe on the red wire, black probe on the black wire.
- **About 3.0 to 4.2 V, without a minus sign:** good.
- **A minus sign:** the wire colours are swapped. Trust the meter, not the colours.

### 6.2 Connect the XIAO's battery wires

| From | To |
|---|---|
| Red wire from the XIAO's **BAT+** pad | **H12** |
| Black wire from the XIAO's **BAT−** pad | **H8** |

### 6.3 Connect the switch

The switch has 3 pins. Use the **middle** one and **one outer** one. Leave the third empty.

| From | To |
|---|---|
| Switch, **outer** pin | **H11**, with a wire about 8 cm long |
| Switch, **middle** pin | battery **red**, in the next step |

### 6.4 Connect the battery

1. Beep test: **H11 to H9 must not keep beeping.**
2. Slide the switch to **OFF**. With the multimeter on beep, the middle and the used outer pin don't beep when it's off.
3. Battery plug: use a matching socket if you have one. If you cut the plug off, **cut one wire at a time** and tape the first end before you cut the second.
4. Battery **black** → **H9**.
5. Battery **red** → switch **middle** pin.
6. Cover every bare joint with heat shrink or tape.

**Keep the battery away from the underside of the board.** The sharp solder points can pierce it. Put a hard plastic sheet between them.

### 6.5 Test

1. Switch **ON**, USB unplugged. You should hear 2 short beeps, and the orange light blinks.
2. Hold both buttons for 3 seconds. You get 1 to 4 beeps for the battery level.
3. Plug in USB and type `test bat` → about **3.3 to 4.2 V**.

### 6.6 Charging

The XIAO has its own charger. **No charging module is needed, and you must not add one.**

- Plug in USB-C with the switch **ON**. With the switch OFF, the battery doesn't charge.
- It's slow: about 6 to 12 hours from empty.
- Don't leave it charging alone. If the battery swells or gets hot, unplug it and stop using it.

---

## 7. Link the helmet to the app

1. **Supabase, once only.** The helmet must be registered with the same ID and code as your `secrets.h`. In the SQL Editor, use `supabase/seeds/helmets.example.sql`. The migrations must already be applied (see `supabase/README.md`).
2. In the app: ☰ → **Helmet** → **Real helmet**.
3. Type the helmet ID (`SX-0001`) and your pairing code → **Link helmet**. The first time needs internet.

**You should see** in the monitor:
```
[link] phone connected, waiting for pairing proof
[link] pairing code OK, phone linked
```
The orange light now gives a short blink every 5 seconds.

**One helmet, one owner:** only one account can own a helmet, and only with the right code. To give it to someone else, tap **Forget this helmet** in the app first. Write the ID and code on a sticker inside the helmet.

---

## 8. Full test

**Tell your emergency contacts first**, because some of these send real messages.

| Do this | You should get |
|---|---|
| Hold SOS for 1.5 s | 2 beeps, the helmet alarm, and the red SOS countdown in the app |
| Press Cancel during the countdown | The alarm stops and the app shows "Cancelled" |
| Let the countdown finish | Your contacts get an SMS with your location |
| Double-press Cancel | Sentrics starts listening |
| Lock the phone, then double-press Cancel and say "what's my speed" | It answers in your earbuds |
| Turn the phone's Bluetooth **off**, hold SOS | The helmet sounds its own 15-second alarm |
| Turn Bluetooth on within 2 minutes and link | The saved SOS starts in the app |
| Turn Bluetooth off, hold SOS, press **Cancel**, then link again | Nothing starts, because you cancelled it |
| Shake the helmet hard while you're not riding | The monitor shows IMPACT, and the app ignores it |
| Leave it alone for 10 minutes with no phone, on battery | It sleeps. Either button wakes it |

Test the crash alert with the simulator in the app. **Never stage a real crash.**

---

## 9. Send the sizes for the box

Take these after everything works:

1. Photos of the board from the top, the bottom and all four sides, with an ATM card flat beside it
2. Board length and width
3. Height from the lowest solder point to the tallest part
4. Height from the board to the top of a button
5. The narrow side of the switch's metal plate
6. A side photo of the helmet, showing where the box will go

An ATM card is 0.76 mm thick, so a stack of cards can measure small heights.

**When you mount it:**
- The MPU6050 must be fixed firmly to the box, and the box to the helmet.
- Don't drill the helmet. That weakens it.
- Keep the antenna away from the battery.
- Put the helmet on, or hold it upright and still, and type `cal`. This saves "upright".

---

## Cheat sheet

| Buttons | Result |
|---|---|
| Hold SOS 1.5 s | SOS |
| Press Cancel | Stops the alarm or countdown |
| Double-press Cancel | Talk to Sentrics |
| Hold both 3 s | Battery: 4 beeps = over 75 %, 3 = over 50 %, 2 = over 25 %, 1 = low |

| Sound | Meaning |
|---|---|
| 2 short beeps at start | Crash sensor found |
| **1 long beep at start** | **Crash sensor missing. Don't ride with it** |
| Tiny click when you press SOS | Felt it, keep holding |
| Fast beeping | Alarm. Cancel stops it |
| 2 short beeps every 5 minutes | Battery below 15 % |

| Orange light | Meaning |
|---|---|
| Blinks every 2 s | Waiting for your phone |
| Short blink every 5 s | Linked |
| Stays on | Your phone is listening to you |
| Flashes fast | Alarm |

---

## If something is wrong

| Problem | Fix |
|---|---|
| Board not found | Use a data cable. Hold BOOT, tap RESET, release BOOT, try again |
| Nothing in the monitor | Press RESET, then type `info` |
| `MPU6050 : NOT FOUND` | SDA goes to D4 and SCL to D5. Check VCC, GND and the soldered pins |
| A button does nothing | Use two legs in opposite corners |
| SOS happens without pressing | The two legs you used are joined inside. Use opposite corners |
| Buzzer silent | Check E, B, C, then the buzzer's + and − |
| Buzzer never stops | C and E are swapped, or the 1 kΩ resistor is in the wrong place |
| `test bat` shows about 0 V | Switch is OFF, or check wires 18 to 21 |
| Works on USB, not on battery | Switch is OFF, battery is empty, or check H8, H9, H11, H12 |
| App can't find the helmet | Antenna clipped on, Bluetooth on, press a button to wake it, stay close |
| App: "rejected the pairing code" | The code in the app and on the board differ. Type `info` |
| App: "doesn't match" | The ID and code in Supabase must match `secrets.h` |
| App: "belongs to another account" | The owner must tap **Forget this helmet** |

---

## Parts to add later

### DS18B20 temperature sensor

Flat side facing you, legs down: **GND, DQ, VDD**.

| DS18B20 | To |
|---|---|
| GND | GND |
| VDD | 3V3 |
| DQ | pin **D6** |
| 4.7 kΩ resistor | between DQ and 3V3 |

Then set `ENABLE_TEMP 1` in `Sentrics_Helmet/config.h` and flash again. **Test:** `test temp`. If the sensor gets hot, VDD and GND are swapped: unplug at once.

### INMP441 microphone

Only for a future "Hey Sentrics" wake word. Your earbuds are the microphone now.

| INMP441 | To |
|---|---|
| VDD | 3V3 |
| GND and L/R | GND |
| SCK | pin **D8** |
| WS | pin **D9** |
| SD | pin **D10** |

**Test:** `test mic`. The bar grows when you talk.

### A second helmet

1. Make up a new 8-character code from letters and digits, without O, 0, I or 1.
2. In the Supabase SQL Editor:
   ```sql
   insert into device_registry (device_id, pairing_secret, note)
   values ('SX-0002', 'NEWCODE8', 'Helmet #2');
   ```
3. Flash the same firmware and type `setid SX-0002 NEWCODE8`.
