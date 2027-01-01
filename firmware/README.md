# Sentrics helmet firmware

Seeed XIAO ESP32S3 (plain) · MPU6050 · 2 buttons · active buzzer · LiPo. Supported but not fitted yet: DS18B20, INMP441.

- **Wiring + bring-up guide (start here):** [WIRING.md](WIRING.md)
- **Flash:** `.\flash.ps1` (compiles, uploads, opens the Serial Monitor)
- **Identity:** copy `Sentrics_Helmet/secrets.example.h` to `secrets.h` and set the helmet ID and pairing code (not committed)
- **Settings:** `Sentrics_Helmet/config.h` (pins, crash thresholds, timing)
- **Serial Monitor menu:** type `help` at 115200 baud

| File | What it does |
|---|---|
| `Sentrics_Helmet.ino` | Glue: events, phone commands, deep sleep, test menu |
| `link.cpp` | Bluetooth LE + owner-only HMAC handshake + replay of events made offline |
| `sensors.cpp` | MPU6050 impact/flip, DS18B20 temperature, battery voltage |
| `buttons.cpp` | SOS hold, Cancel press/double-press, both-buttons battery check |
| `buzzer.cpp` | Beep/alarm patterns and the status LED |
| `mic.cpp` | INMP441 over I2S (level meter now, wake word later) |
| `libraries/` | NimBLE-Arduino 2.6.1, OneWire 2.3.8, DallasTemperature 4.1.0 (local copies) |
| `docs/wiring.png` | Wiring diagram (redraw with `docs/wiring-diagram.js`) |
| `docs/perfboard-*.png` | Perfboard plan (redraw and recheck with `docs/perfboard.js`) |

Bluetooth protocol: see the top of `link.h` and `app/device/types.ts` (they must match).
