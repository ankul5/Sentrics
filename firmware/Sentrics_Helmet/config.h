// =============================================================================
//  SENTRICS HELMET — settings
//  Board: Seeed Studio XIAO ESP32S3 (plain, NOT the Sense)
//  Everything you might change lives in this one file.
// =============================================================================
#pragma once

// -----------------------------------------------------------------------------
// 1. IDENTITY  (device ID + pairing code, kept in secrets.h)
//
//  Copy secrets.example.h to secrets.h and set DEVICE_ID and PAIRING_SECRET.
//  The same pair must exist in the Supabase table device_registry
//  (see supabase/seeds/helmets.example.sql) and on the helmet's sticker.
//
//  The app proves it knows the code over Bluetooth before the helmet sends
//  anything, and Supabase allows only ONE account to own each DEVICE_ID.
//
//  A second helmet can be set up from the Serial Monitor instead:
//      setid SX-0002 ABCD2345
//  It is saved on the board and survives reflashing.
// -----------------------------------------------------------------------------
#if __has_include("secrets.h")
#include "secrets.h"
#else
#error "secrets.h is missing: copy secrets.example.h to secrets.h and set your helmet's ID and pairing code"
#endif
#define FW_VERSION       "1.0.3"

// -----------------------------------------------------------------------------
// 2. PINS  (XIAO ESP32S3 labels → GPIO).  Matches WIRING.md and the PRD §9.3
// -----------------------------------------------------------------------------
#define PIN_BATTERY      D0   // GPIO1  — battery voltage divider (2 × 100 kΩ)
#define PIN_BTN_SOS      D1   // GPIO2  — red SOS button to GND (wakes from sleep)
#define PIN_BTN_CANCEL   D2   // GPIO3  — black Cancel button to GND (wakes from sleep)
#define PIN_BUZZER       D3   // GPIO4  — NPN transistor base via 1 kΩ
#define PIN_SDA          D4   // GPIO5  — MPU6050 SDA
#define PIN_SCL          D5   // GPIO6  — MPU6050 SCL
#define PIN_TEMP         D6   // GPIO43 — DS18B20 data (+ 4.7 kΩ to 3V3)
#define PIN_IMU_INT      D7   // GPIO44 — MPU6050 INT (optional, not required)
#define PIN_MIC_SCK      D8   // GPIO7  — INMP441 SCK
#define PIN_MIC_WS       D9   // GPIO8  — INMP441 WS
#define PIN_MIC_SD       D10  // GPIO9  — INMP441 SD
#define PIN_LED          LED_BUILTIN  // GPIO21 — on-board orange LED (LOW = on)

// -----------------------------------------------------------------------------
// 3. CRASH DETECTION  (the phone makes the final call using GPS speed)
// -----------------------------------------------------------------------------
#define IMPACT_REPORT_G     4.0f   // send IMPACT:x to the phone above this (app acts at ≥ 5 g)
#define IMPACT_HARD_G       8.0f   // with NO phone linked, sound the alarm on its own above this
#define FLIP_DEG            120.0f // tilt from upright that counts as upside down
#define FLIP_HOLD_MS        2000   // ...for this long
#define IMPACT_COOLDOWN_MS  3000   // ignore further impacts for this long after one...
#define IMPACT_HARDER_G     1.0f   // ...unless they are this much harder

// -----------------------------------------------------------------------------
// 4. BUTTONS
// -----------------------------------------------------------------------------
#define SOS_HOLD_MS          1500  // hold SOS this long to send (stops accidental bumps)
#define DOUBLE_PRESS_MS      450   // two Cancel presses within this = "talk to Sentrics"
#define BOTH_HOLD_MS         3000  // hold both buttons = beep out the battery level
#define DEBOUNCE_MS          30

// -----------------------------------------------------------------------------
// 5. ALARM, POWER, TIMING
// -----------------------------------------------------------------------------
#define LOCAL_ALARM_MS        15000UL   // alarm length when the helmet raises it itself
#define TELEMETRY_PERIOD_MS   200       // 5 Hz to the phone
#define TEMP_PERIOD_MS        2000
#define BATTERY_PERIOD_MS     10000
#define AUTH_TIMEOUT_MS       15000     // drop a phone that doesn't prove the pairing code
#define EVENT_REPLAY_MAX_MS   120000UL  // events made while unlinked are sent on reconnect if newer than this
#define EVENT_UNSURE_MS       10000UL   // events sent this shortly before the link broke may be lost: send again
#define SLEEP_AFTER_MS        (10UL * 60UL * 1000UL) // deep sleep after 10 min unlinked and still
#define BATTERY_DIVIDER       2.0f      // 2 × 100 kΩ halves the battery voltage

// -----------------------------------------------------------------------------
// 6. FEATURES
// -----------------------------------------------------------------------------
#define ENABLE_MIC     1   // INMP441 (used by "test mic" now, wake word later)
#define ENABLE_TEMP    0   // DS18B20: 0 = not fitted. Set 1 after wiring it, or the start-up beep can't report it missing
#define ENABLE_SLEEP   1   // deep sleep when unused; set 0 while testing on the desk
