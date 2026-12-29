// Buzzer patterns and the on-board status LED. Nothing here blocks.
#pragma once
#include <Arduino.h>

namespace Buzzer {
void begin();
void update();                                          // call every loop
void beep(uint8_t count, uint16_t onMs = 90, uint16_t offMs = 120);
void alarm(uint32_t ms);                                // pulsing alarm; stops by itself after ms
void stop();
bool alarming();
bool busy();
}  // namespace Buzzer

namespace Led {
enum Mode : uint8_t { WAITING, LINKED, LISTENING, ALARM, OFF };
void begin();
void set(Mode m);
void update();
}  // namespace Led
