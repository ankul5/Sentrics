// INMP441 I2S microphone. For now: a level meter to prove the wiring.
// Later the "Hey Sentrics" wake-word model (Edge Impulse) reads from Mic::read().
#pragma once
#include <Arduino.h>

namespace Mic {
bool begin();                         // 16 kHz mono
void end();
bool active();
float levelDb();                      // loudness of ~16 ms of audio, dBFS (-120 silent … 0 max)
size_t read(int16_t* out, size_t n);  // 16-bit samples for a wake-word model
}  // namespace Mic
