#include "buzzer.h"
#include "config.h"

// ---------------------------------------------------------------------------
// Buzzer: an ACTIVE buzzer switched by an NPN transistor, so HIGH = sound.
// ---------------------------------------------------------------------------
namespace {
uint8_t pulsesLeft = 0;
uint16_t pulseOn = 0, pulseOff = 0;
bool sounding = false;
uint32_t nextFlip = 0;

bool alarmOn = false;
uint32_t alarmEnds = 0;

void out(bool on) {
  sounding = on;
  digitalWrite(PIN_BUZZER, on ? HIGH : LOW);
}
}  // namespace

namespace Buzzer {

void begin() {
  pinMode(PIN_BUZZER, OUTPUT);
  out(false);
}

void beep(uint8_t count, uint16_t onMs, uint16_t offMs) {
  if (alarmOn || count == 0) return;  // an alarm always wins
  pulsesLeft = count;
  pulseOn = onMs;
  pulseOff = offMs;
  out(true);
  nextFlip = millis() + onMs;
}

void alarm(uint32_t ms) {
  alarmOn = true;
  alarmEnds = millis() + ms;
  pulsesLeft = 0;
  out(true);
  nextFlip = millis() + 250;
}

void stop() {
  alarmOn = false;
  pulsesLeft = 0;
  out(false);
}

bool alarming() { return alarmOn; }
bool busy() { return alarmOn || pulsesLeft > 0; }

void update() {
  const uint32_t now = millis();
  if (alarmOn) {
    if ((int32_t)(now - alarmEnds) >= 0) {
      stop();
      return;
    }
    // 250 ms on / 150 ms off: loud and urgent but recognisable.
    if ((int32_t)(now - nextFlip) >= 0) {
      out(!sounding);
      nextFlip = now + (sounding ? 250 : 150);
    }
    return;
  }
  if (pulsesLeft == 0) return;
  if ((int32_t)(now - nextFlip) < 0) return;
  if (sounding) {
    out(false);
    pulsesLeft--;
    nextFlip = now + pulseOff;
  } else {
    out(true);
    nextFlip = now + pulseOn;
  }
}

}  // namespace Buzzer

// ---------------------------------------------------------------------------
// LED: the XIAO's orange user LED, wired active-LOW.
//   WAITING   one blink every 2 s   (no phone linked yet)
//   LINKED    short blip every 5 s  (all good, saves battery)
//   LISTENING on                    (phone is listening to you)
//   ALARM     fast flashing
// ---------------------------------------------------------------------------
namespace {
Led::Mode mode = Led::WAITING;
void led(bool on) { digitalWrite(PIN_LED, on ? LOW : HIGH); }
}  // namespace

namespace Led {

void begin() {
  pinMode(PIN_LED, OUTPUT);
  led(false);
}

void set(Mode m) { mode = m; }

void update() {
  const uint32_t t = millis();
  switch (mode) {
    case WAITING:   led(t % 2000 < 80); break;
    case LINKED:    led(t % 5000 < 40); break;
    case LISTENING: led(true); break;
    case ALARM:     led(t % 200 < 100); break;
    case OFF:       led(false); break;
  }
}

}  // namespace Led
