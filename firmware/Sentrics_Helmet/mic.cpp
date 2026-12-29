#include "mic.h"
#include "config.h"

#if ENABLE_MIC
#include <ESP_I2S.h>
#include <math.h>

namespace {
I2SClass i2s;
bool on = false;
}  // namespace

namespace Mic {

bool begin() {
  if (on) return true;
  // INMP441: L/R pin to GND = left slot. It sends 24-bit audio in 32-bit slots.
  i2s.setPins(PIN_MIC_SCK, PIN_MIC_WS, -1, PIN_MIC_SD);
  on = i2s.begin(I2S_MODE_STD, 16000, I2S_DATA_BIT_WIDTH_32BIT, I2S_SLOT_MODE_MONO, I2S_STD_SLOT_LEFT);
  return on;
}

void end() {
  if (!on) return;
  i2s.end();
  on = false;
}

bool active() { return on; }

size_t read(int16_t* out, size_t n) {
  if (!on) return 0;
  int32_t buf[128];
  size_t done = 0;
  while (done < n) {
    size_t want = min(n - done, (size_t)128);
    size_t got = i2s.readBytes((char*)buf, want * sizeof(int32_t)) / sizeof(int32_t);
    if (got == 0) break;
    for (size_t i = 0; i < got; i++) out[done + i] = (int16_t)(buf[i] >> 14);  // 24-bit → 16-bit with a little gain
    done += got;
  }
  return done;
}

float levelDb() {
  int16_t s[256];
  size_t n = read(s, 256);
  if (n == 0) return -120;
  double sum = 0, mean = 0;
  for (size_t i = 0; i < n; i++) mean += s[i];
  mean /= n;  // remove the DC offset INMP441 boards often have
  for (size_t i = 0; i < n; i++) {
    double v = s[i] - mean;
    sum += v * v;
  }
  double rms = sqrt(sum / n);
  if (rms < 1) return -120;
  return 20.0f * log10f((float)(rms / 32768.0));
}

}  // namespace Mic

#else
namespace Mic {
bool begin() { return false; }
void end() {}
bool active() { return false; }
size_t read(int16_t*, size_t) { return 0; }
float levelDb() { return -120; }
}  // namespace Mic
#endif
