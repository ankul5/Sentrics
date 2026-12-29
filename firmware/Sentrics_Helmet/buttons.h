// SOS and Cancel buttons (to GND, internal pull-ups).
//   SOS held 1.5 s          → onSos
//   Cancel pressed          → onCancel   (immediately: stops alarms fast)
//   Cancel pressed twice    → onAssistant ("talk to Sentrics")
//   Both held 3 s           → onBoth     (beeps the battery level)
#pragma once
#include <Arduino.h>

namespace Buttons {
struct Handlers {
  void (*onSosStart)();   // finger went down on SOS (for a feedback click)
  void (*onSos)();
  void (*onCancel)();
  void (*onAssistant)();
  void (*onBoth)();
};
void begin(const Handlers& h);
void update();
bool sosDown();
bool cancelDown();
uint32_t lastActivity();  // millis() of the last press
}  // namespace Buttons
