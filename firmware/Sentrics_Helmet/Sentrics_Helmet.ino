// =============================================================================
//  SENTRICS HELMET FIRMWARE  v1.0.2
//  Seeed Studio XIAO ESP32S3 (plain) · MPU6050 · DS18B20 · INMP441
//  2 buttons (SOS, Cancel) · active buzzer · 3.7 V LiPo
//
//  What it does
//    • Talks to the Sentrics app over Bluetooth LE, only after the app proves
//      it knows this helmet's pairing code (see link.h).
//    • SOS button (hold 1.5 s)      → app starts the SOS countdown.
//    • Cancel (press)               → stops an alarm / countdown.
//    • Cancel (double-press)        → app opens Sentrics and listens.
//    • Both buttons (hold 3 s)      → beeps the battery level (1–4 beeps).
//    • Hard impact or upside down   → tells the app, which checks GPS speed
//                                     and runs the 15 s crash alarm.
//    • No phone linked?             → the helmet sounds its own alarm and
//                                     tells the phone as soon as it reconnects.
//    • 5×/s sends battery, temperature, tilt and peak g to the app.
//
//  Board settings (Arduino IDE → Tools)
//    Board: "XIAO_ESP32S3" · USB CDC On Boot: Enabled · everything else default
//  Libraries: NimBLE-Arduino (2.x), OneWire, DallasTemperature
//
//  Open the Serial Monitor at 115200 and type "help" for the test menu.
// =============================================================================
#include <driver/rtc_io.h>
#include <esp_sleep.h>
#include "buttons.h"
#include "buzzer.h"
#include "config.h"
#include "link.h"
#include "mic.h"
#include "sensors.h"

String deviceId, pairingSecret;
bool listening = false;
uint32_t lastTelemetry = 0;
uint32_t lastLowBatteryBeep = 0;
uint32_t lastAwake = 0;  // last time something kept us awake

// Live test streams started from the Serial Monitor.
enum TestStream : uint8_t { NONE, IMU, TEMP, BAT, MIC };
TestStream stream = NONE;
uint32_t streamUntil = 0, streamNext = 0;

// -----------------------------------------------------------------------------
// Events from the helmet
// -----------------------------------------------------------------------------
void logEvent(const char* ev) { Serial.printf("[event] %s%s\n", ev, Link::linked() ? "" : "  (no phone linked: saved)"); }

void onSosStart() { Buzzer::beep(1, 30, 0); }  // tiny click: "I felt your press"

void onSos() {
  logEvent("SOS");
  Link::sendEvent("SOS");
  if (Link::linked()) {
    Buzzer::beep(2, 120, 100);        // sent: the phone takes over
  } else {
    Buzzer::alarm(LOCAL_ALARM_MS);    // no phone: be loud so people nearby notice
  }
}

void onCancel() {
  Serial.println("[event] CANCEL");
  Buzzer::stop();
  Link::clearSaved();  // rider is OK: don't replay the alarm later
  Link::sendOnce("CANCEL");
}

void onAssistant() {
  Serial.println("[event] AI (double-press)");
  if (Link::linked()) {
    Link::sendOnce("AI");
    Buzzer::beep(1, 60, 0);
  } else {
    Buzzer::beep(1, 400, 0);  // one long beep: no phone to talk to
  }
}

void onBoth() {
  int p = Battery::percent();
  int n = p > 75 ? 4 : p > 50 ? 3 : p > 25 ? 2 : 1;
  Serial.printf("[event] battery check: %d%% → %d beeps\n", p, n);
  Buzzer::stop();
  Buzzer::beep(n, 180, 220);
}

void onImpact(float g) {
  char ev[24];
  snprintf(ev, sizeof ev, "IMPACT:%.1f", g);
  logEvent(ev);
  Link::sendEvent(ev);
  if (!Link::linked() && g >= IMPACT_HARD_G) Buzzer::alarm(LOCAL_ALARM_MS);
}

void onFlip() {
  logEvent("FLIP");
  Link::sendEvent("FLIP");
  if (!Link::linked()) Buzzer::alarm(LOCAL_ALARM_MS);
}

// -----------------------------------------------------------------------------
// Commands from the phone
// -----------------------------------------------------------------------------
void handleCommand(const String& c) {
  Serial.printf("[phone] %s\n", c.c_str());
  if (c == "ALARM:1") {
    Buzzer::alarm(60000);  // the app stops it; capped in case the phone goes away
  } else if (c == "ALARM:0") {
    Buzzer::stop();
  } else if (c.startsWith("BEEP:")) {
    Buzzer::beep((uint8_t)constrain(c.substring(5).toInt(), 1, 9));
  } else if (c == "LISTEN:1") {
    listening = true;
  } else if (c == "LISTEN:0") {
    listening = false;
  }
}

// -----------------------------------------------------------------------------
// Deep sleep: after 10 min with no phone, no presses and no movement.
// Either button wakes the helmet (it then boots fresh).
// -----------------------------------------------------------------------------
void goToSleep() {
  Serial.println("[power] going to deep sleep. Press SOS or Cancel to wake.");
  Serial.flush();
  Link::stop();
  Mic::end();
  Imu::sleep();
  Buzzer::stop();
  Led::set(Led::OFF);
  Led::update();
  const uint64_t mask = (1ULL << PIN_BTN_SOS) | (1ULL << PIN_BTN_CANCEL);
  rtc_gpio_pullup_en((gpio_num_t)PIN_BTN_SOS);
  rtc_gpio_pulldown_dis((gpio_num_t)PIN_BTN_SOS);
  rtc_gpio_pullup_en((gpio_num_t)PIN_BTN_CANCEL);
  rtc_gpio_pulldown_dis((gpio_num_t)PIN_BTN_CANCEL);
  esp_sleep_enable_ext1_wakeup_io(mask, ESP_EXT1_WAKEUP_ANY_LOW);
  delay(50);
  esp_deep_sleep_start();
}

// -----------------------------------------------------------------------------
// Serial Monitor test menu
// -----------------------------------------------------------------------------
void printHelp() {
  Serial.println(F(
      "\nCommands (type and press Enter):\n"
      "  info              ID, pairing code, firmware, which parts were found\n"
      "  status            one line of live readings\n"
      "  test buzzer       3 beeps, then a 2 s alarm\n"
      "  test buttons      press them: each press prints an [event] line\n"
      "  test imu          10 s of g-force and tilt (shake it, turn it over)\n"
      "  test temp         10 s of temperature (hold the sensor to warm it)\n"
      "  test bat          10 s of battery voltage\n"
      "  test mic          10 s level meter (talk / clap near the mic)\n"
      "  cal               hold the helmet upright and still, then type this\n"
      "  setid ID CODE     give this board a new ID and pairing code (saved)\n"
      "  resetid           go back to the ID and code in config.h\n"
      "  sleep             deep sleep now (press a button to wake)\n"
      "  reboot            restart the board\n"));
}

void printInfo() {
  Serial.println(F("\n================= SENTRICS HELMET ================="));
  Serial.printf("  Device ID     : %s\n", deviceId.c_str());
  Serial.printf("  Pairing code  : %s\n", pairingSecret.c_str());
  Serial.printf("  Bluetooth name: Sentrics %s\n", deviceId.c_str());
  Serial.printf("  Firmware      : %s\n", FW_VERSION);
  Serial.printf("  MPU6050       : %s\n", Imu::ok() ? "OK" : "NOT FOUND  ← check SDA=D4, SCL=D5, VCC=3V3, GND");
  Serial.printf("  DS18B20       : %s\n", !ENABLE_TEMP ? "not fitted (ENABLE_TEMP 0)" : Temp::ok() ? "OK" : "NOT FOUND  ← check data=D6 and the 4.7k to 3V3");
  Serial.printf("  Battery       : %.2f V (%d%%)%s\n", Battery::volts(), Battery::percent(),
                Battery::volts() < 2.5f ? "  ← no battery or divider on D0 (fine on USB)" : "");
  Serial.printf("  Phone         : %s\n", Link::linked() ? "linked" : Link::connected() ? "connected, not proven" : "none");
  Serial.println(F("  Type \"help\" for tests."));
  Serial.println(F("==================================================\n"));
}

void printStatus() {
  Serial.printf("bat %.2f V %d%% | temp %.1f C | tilt %.0f deg | g %.2f | phone %s | sos %d cancel %d\n", Battery::volts(),
                Battery::percent(), Temp::celsius(), Imu::tiltDeg(), Imu::nowG(),
                Link::linked() ? "linked" : "none", Buttons::sosDown(), Buttons::cancelDown());
}

void startStream(TestStream s) {
  stream = s;
  streamUntil = millis() + 10000;
  if (s == MIC && !Mic::begin()) {
    Serial.println("Mic did not start ← check SCK=D8, WS=D9, SD=D10, L/R to GND, VDD=3V3");
    stream = NONE;
  }
}

void runStream() {
  if (stream == NONE) return;
  const uint32_t now = millis();
  if ((int32_t)(now - streamUntil) >= 0) {
    if (stream == MIC) Mic::end();
    stream = NONE;
    Serial.println("-- test finished --");
    return;
  }
  if ((int32_t)(now - streamNext) < 0) return;
  switch (stream) {
    case IMU:
      streamNext = now + 100;
      Serial.printf("g %5.2f   peak %5.2f   tilt %5.1f deg\n", Imu::nowG(), Imu::takePeakG(), Imu::tiltDeg());
      break;
    case TEMP:
      streamNext = now + 1000;
      Serial.printf("temp %.2f C\n", Temp::celsius());
      break;
    case BAT:
      streamNext = now + 1000;
      Serial.printf("battery %.3f V  %d%%\n", Battery::volts(), Battery::percent());
      break;
    case MIC: {
      streamNext = now + 50;
      float db = Mic::levelDb();
      int bars = constrain((int)((db + 90) / 2), 0, 45);  // -90 dBFS … 0
      char line[48];
      memset(line, '#', bars);
      line[bars] = 0;
      Serial.printf("%6.1f dB |%s\n", db, line);
      break;
    }
    default:
      break;
  }
}

void handleSerial() {
  static String line;
  while (Serial.available()) {
    char ch = (char)Serial.read();
    if (ch == '\r') continue;
    if (ch != '\n') {
      if (line.length() < 80) line += ch;
      continue;
    }
    line.trim();
    String cmd = line;
    line = "";
    if (cmd.isEmpty()) continue;

    if (cmd == "help") printHelp();
    else if (cmd == "info") printInfo();
    else if (cmd == "status") printStatus();
    else if (cmd == "test buzzer") {
      Buzzer::beep(3);
      delay(900);
      Buzzer::alarm(2000);
    } else if (cmd == "test buttons") Serial.println("Press SOS (hold 1.5 s), Cancel, double Cancel, or both for 3 s.");
    else if (cmd == "test imu") startStream(IMU);
    else if (cmd == "test temp") startStream(TEMP);
    else if (cmd == "test bat") startStream(BAT);
    else if (cmd == "test mic") startStream(MIC);
    else if (cmd == "cal") {
      Imu::calibrateUpright();
      Serial.println("Saved: this position is now 'upright' (tilt 0).");
      Buzzer::beep(1);
    } else if (cmd.startsWith("setid ")) {
      String rest = cmd.substring(6);
      rest.trim();
      int sp = rest.indexOf(' ');
      String id = sp > 0 ? rest.substring(0, sp) : "";
      String code = sp > 0 ? rest.substring(sp + 1) : "";
      id.toUpperCase();
      code.trim();
      code.toUpperCase();  // the app always sends capitals
      if (Identity::save(id, code)) {
        Serial.printf("Saved ID %s with code %s. Rebooting…\n", id.c_str(), code.c_str());
        Serial.println("Remember to add the same pair to Supabase device_registry.");
        delay(500);
        ESP.restart();
      } else {
        Serial.println("Usage: setid SX-0002 ABCD2345   (ID 3–16 chars, code 6–32 chars)");
      }
    } else if (cmd == "resetid") {
      Identity::reset();
      Serial.println("Back to config.h ID and code. Rebooting…");
      delay(500);
      ESP.restart();
    } else if (cmd == "sleep") goToSleep();
    else if (cmd == "reboot") ESP.restart();
    else Serial.printf("Unknown command \"%s\". Type help.\n", cmd.c_str());
  }
}

// -----------------------------------------------------------------------------
void setup() {
  Serial.begin(115200);
  const uint32_t t0 = millis();
  while (!Serial && millis() - t0 < 1500) delay(10);  // wait briefly for the Serial Monitor

  Buzzer::begin();
  Led::begin();
  Buttons::begin({onSosStart, onSos, onCancel, onAssistant, onBoth});
  Battery::begin();
  bool imuOk = Imu::begin();
  bool tempOk = Temp::begin();
  Imu::setHandlers(onImpact, onFlip);

  Identity::load(deviceId, pairingSecret);
  Link::begin(deviceId, pairingSecret);

  if (esp_sleep_get_wakeup_cause() == ESP_SLEEP_WAKEUP_EXT1) Serial.println("[power] woke up from a button press");
  printInfo();

  // Start-up sound: 2 short = all parts found, 1 long = something is missing.
  if (imuOk && (tempOk || !ENABLE_TEMP)) Buzzer::beep(2, 60, 80);
  else Buzzer::beep(1, 600, 0);

  lastAwake = millis();
}

void loop() {
  const uint32_t now = millis();

  Buttons::update();
  Imu::update();
  Temp::update();
  Battery::update();
  Link::update();
  Buzzer::update();

  String cmd;
  while (Link::popCommand(cmd)) handleCommand(cmd);
  if (!Link::connected()) listening = false;

  // Telemetry to the phone: "battery%,tempC,tiltDeg,peakG". tempC is 0.0 without a sensor.
  if (Link::linked() && now - lastTelemetry >= TELEMETRY_PERIOD_MS) {
    lastTelemetry = now;
    char csv[40];
    snprintf(csv, sizeof csv, "%d,%.1f,%.0f,%.2f", Battery::percent(), Temp::celsius(), Imu::tiltDeg(), Imu::takePeakG());
    Link::sendTelemetry(csv);
  }

  // Low battery: two short beeps every 5 minutes under 15 %.
  if (Battery::volts() > 2.5f && Battery::percent() < 15 && now - lastLowBatteryBeep > 300000UL) {
    lastLowBatteryBeep = now;
    Buzzer::beep(2, 60, 120);
  }

  Led::set(Buzzer::alarming() ? Led::ALARM
           : listening        ? Led::LISTENING
           : Link::linked()   ? Led::LINKED
                              : Led::WAITING);
  Led::update();

  handleSerial();
  runStream();

#if ENABLE_SLEEP
  if (Link::connected() || Buzzer::busy() || Imu::moving() || stream != NONE) lastAwake = now;
  if (Buttons::lastActivity() > lastAwake) lastAwake = Buttons::lastActivity();
  if (now - lastAwake > SLEEP_AFTER_MS) goToSleep();
#endif

  delay(1);  // let the idle task and Bluetooth breathe
}
