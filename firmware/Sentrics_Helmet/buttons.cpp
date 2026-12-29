#include "buttons.h"
#include "config.h"

namespace {
struct Debounced {
  uint8_t pin;
  bool down = false;       // stable state
  bool raw = false;
  uint32_t changedAt = 0;  // when raw last changed
  uint32_t downSince = 0;  // when the stable state became "down"

  // Returns +1 on press, -1 on release, 0 otherwise.
  int update(uint32_t now) {
    bool r = digitalRead(pin) == LOW;
    if (r != raw) {
      raw = r;
      changedAt = now;
    }
    if (raw != down && now - changedAt >= DEBOUNCE_MS) {
      down = raw;
      if (down) downSince = now;
      return down ? 1 : -1;
    }
    return 0;
  }
};

Debounced sos{PIN_BTN_SOS};
Debounced cancel{PIN_BTN_CANCEL};
Buttons::Handlers h{};

bool sosFired = false;    // SOS already sent for this hold
bool bothFired = false;   // battery level already beeped for this hold
bool bothSeen = false;    // both were down together during this hold
uint32_t lastCancel = 0;  // last single Cancel press (for double-press)
uint32_t activity = 0;
}  // namespace

namespace Buttons {

void begin(const Handlers& handlers) {
  h = handlers;
  pinMode(PIN_BTN_SOS, INPUT_PULLUP);
  pinMode(PIN_BTN_CANCEL, INPUT_PULLUP);
}

void update() {
  const uint32_t now = millis();
  int s = sos.update(now);
  int c = cancel.update(now);
  if (s || c) activity = now;

  // --- Both buttons ---------------------------------------------------------
  if (sos.down && cancel.down) {
    bothSeen = true;
    uint32_t since = max(sos.downSince, cancel.downSince);
    if (!bothFired && now - since >= BOTH_HOLD_MS) {
      bothFired = true;
      if (h.onBoth) h.onBoth();
    }
  }
  if (!sos.down && !cancel.down) {
    bothFired = false;
    bothSeen = false;
  }

  // --- SOS: hold, and only while Cancel is not also held ---------------------
  if (s == 1) {
    sosFired = false;
    if (h.onSosStart && !cancel.down) h.onSosStart();
  }
  if (sos.down && !cancel.down && !bothSeen && !sosFired && now - sos.downSince >= SOS_HOLD_MS) {
    sosFired = true;
    if (h.onSos) h.onSos();
  }

  // --- Cancel: act on press; a second press soon after = assistant ----------
  if (c == 1 && !sos.down) {
    if (lastCancel && now - lastCancel <= DOUBLE_PRESS_MS) {
      lastCancel = 0;
      if (h.onAssistant) h.onAssistant();
    } else {
      lastCancel = now;
      if (h.onCancel) h.onCancel();
    }
  }
}

bool sosDown() { return sos.down; }
bool cancelDown() { return cancel.down; }
uint32_t lastActivity() { return activity; }

}  // namespace Buttons
