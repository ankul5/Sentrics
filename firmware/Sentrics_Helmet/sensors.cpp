#include "sensors.h"
#include <DallasTemperature.h>
#include <OneWire.h>
#include <Preferences.h>
#include <Wire.h>
#include <math.h>
#include "config.h"

// =============================================================================
// MPU6050 — read straight from its registers (no extra library needed).
// Range ±16 g so real crashes don't clip; 100 Hz with a 44 Hz low-pass filter.
// =============================================================================
namespace {
constexpr uint8_t MPU = 0x68;  // AD0 to GND (or left open on most modules)
constexpr float LSB_PER_G = 2048.0f;

bool imuOk = false;
uint32_t nextSample = 0;
float ax = 0, ay = 0, az = 1;        // latest sample in g
float gx = 0, gy = 0, gz = 1;        // low-passed gravity direction
float upx = 0, upy = 0, upz = 1;     // what "upright" looks like for this helmet
float g = 1, peak = 1, tilt = 0;
uint32_t lastMotion = 0;

// Impact: once |a| crosses the threshold, keep the highest value for 60 ms.
bool capturing = false;
float capturePeak = 0;
uint32_t captureEnds = 0, cooldownUntil = 0;

// Flip: upside down for FLIP_HOLD_MS.
uint32_t flipSince = 0;
bool flipSent = false;

void (*impactHandler)(float) = nullptr;
void (*flipHandler)() = nullptr;

bool writeReg(uint8_t reg, uint8_t val) {
  Wire.beginTransmission(MPU);
  Wire.write(reg);
  Wire.write(val);
  return Wire.endTransmission() == 0;
}

bool readAccel() {
  Wire.beginTransmission(MPU);
  Wire.write(0x3B);  // ACCEL_XOUT_H
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom(MPU, (uint8_t)6) != 6) return false;
  int16_t x = (Wire.read() << 8) | Wire.read();
  int16_t y = (Wire.read() << 8) | Wire.read();
  int16_t z = (Wire.read() << 8) | Wire.read();
  ax = x / LSB_PER_G;
  ay = y / LSB_PER_G;
  az = z / LSB_PER_G;
  return true;
}

float angleBetween(float x1, float y1, float z1, float x2, float y2, float z2) {
  float d = x1 * x2 + y1 * y2 + z1 * z2;
  float m = sqrtf(x1 * x1 + y1 * y1 + z1 * z1) * sqrtf(x2 * x2 + y2 * y2 + z2 * z2);
  if (m < 1e-6f) return 0;
  float c = constrain(d / m, -1.0f, 1.0f);
  return acosf(c) * 180.0f / PI;
}
}  // namespace

namespace Imu {

bool begin() {
  Wire.begin(PIN_SDA, PIN_SCL, 400000);
  Wire.beginTransmission(MPU);
  if (Wire.endTransmission() != 0) {
    imuOk = false;
    return false;
  }
  writeReg(0x6B, 0x01);  // PWR_MGMT_1: wake up, clock from gyro PLL
  delay(10);
  writeReg(0x19, 9);     // SMPLRT_DIV: 1 kHz / (1 + 9) = 100 Hz
  writeReg(0x1A, 0x03);  // CONFIG: DLPF 44 Hz
  writeReg(0x1C, 0x18);  // ACCEL_CONFIG: ±16 g
  writeReg(0x1B, 0x00);  // GYRO_CONFIG: ±250 °/s (unused for now)

  Preferences p;
  p.begin("sentrics", true);
  upx = p.getFloat("upx", 0);
  upy = p.getFloat("upy", 0);
  upz = p.getFloat("upz", 1);
  p.end();

  if (readAccel()) {
    gx = ax; gy = ay; gz = az;
  }
  imuOk = true;
  lastMotion = millis();
  return true;
}

bool ok() { return imuOk; }

void setHandlers(void (*onImpact)(float), void (*onFlip)()) {
  impactHandler = onImpact;
  flipHandler = onFlip;
}

void update() {
  if (!imuOk) return;
  const uint32_t now = millis();
  if ((int32_t)(now - nextSample) < 0) return;
  nextSample = now + 10;
  if (!readAccel()) return;

  g = sqrtf(ax * ax + ay * ay + az * az);
  if (g > peak) peak = g;
  if (fabsf(g - 1.0f) > 0.25f) lastMotion = now;

  // Gravity estimate: a slow low-pass ignores bumps and vibration.
  const float a = 0.08f;
  gx += a * (ax - gx);
  gy += a * (ay - gy);
  gz += a * (az - gz);
  tilt = angleBetween(gx, gy, gz, upx, upy, upz);

  // --- Impact ---------------------------------------------------------------
  if (capturing) {
    if (g > capturePeak) capturePeak = g;
    if ((int32_t)(now - captureEnds) >= 0) {
      capturing = false;
      cooldownUntil = now + IMPACT_COOLDOWN_MS;
      if (impactHandler) impactHandler(capturePeak);
    }
  } else if (g >= IMPACT_REPORT_G && ((int32_t)(now - cooldownUntil) >= 0 || g > capturePeak + IMPACT_HARDER_G)) {
    // A clearly harder hit always counts: a pothole must not hide the crash right after it.
    capturing = true;
    capturePeak = g;
    captureEnds = now + 60;
  }

  // --- Upside down ----------------------------------------------------------
  if (tilt >= FLIP_DEG) {
    if (!flipSince) flipSince = now;
    if (!flipSent && now - flipSince >= FLIP_HOLD_MS) {
      flipSent = true;
      if (flipHandler) flipHandler();
    }
  } else {
    flipSince = 0;  // the hold must be unbroken
    if (tilt < 60.0f) flipSent = false;  // upright again: a later flip counts as new
  }
}

float takePeakG() {
  float p = peak;
  peak = g;
  return p;
}

float tiltDeg() { return tilt; }
float nowG() { return g; }
bool moving() { return millis() - lastMotion < 5000; }

void calibrateUpright() {
  float m = sqrtf(gx * gx + gy * gy + gz * gz);
  if (m < 0.5f) return;
  upx = gx / m;
  upy = gy / m;
  upz = gz / m;
  Preferences p;
  p.begin("sentrics", false);
  p.putFloat("upx", upx);
  p.putFloat("upy", upy);
  p.putFloat("upz", upz);
  p.end();
}

void sleep() {
  if (imuOk) writeReg(0x6B, 0x40);  // PWR_MGMT_1: SLEEP bit
}

}  // namespace Imu

// =============================================================================
// DS18B20 — non-blocking: ask for a reading, collect it 200 ms later.
// 10-bit resolution (0.25 °C) is plenty for overheating and converts fast.
// =============================================================================
namespace {
OneWire oneWire(PIN_TEMP);
DallasTemperature dallas(&oneWire);
bool tempOk = false;
bool waiting = false;
float tempC = 0;
uint32_t nextTemp = 0, readyAt = 0;
}  // namespace

namespace Temp {

bool begin() {
  if (!ENABLE_TEMP) return false;
  dallas.begin();
  tempOk = dallas.getDeviceCount() > 0;
  if (!tempOk) return false;
  dallas.setResolution(10);
  dallas.setWaitForConversion(false);
  return true;
}

bool ok() { return tempOk; }

void update() {
  if (!tempOk) return;
  const uint32_t now = millis();
  if (!waiting && (int32_t)(now - nextTemp) >= 0) {
    dallas.requestTemperatures();
    waiting = true;
    readyAt = now + 200;
  } else if (waiting && (int32_t)(now - readyAt) >= 0) {
    float c = dallas.getTempCByIndex(0);
    if (c > -50 && c < 125) tempC = c;  // DEVICE_DISCONNECTED_C is -127
    waiting = false;
    nextTemp = now + TEMP_PERIOD_MS;
  }
}

float celsius() { return tempC; }

}  // namespace Temp

// =============================================================================
// Battery — LiPo voltage through a 2 × 100 kΩ divider into A0.
// =============================================================================
namespace {
float vbat = 0;
uint32_t nextBat = 0;

// Resting LiPo voltage → charge, interpolated between these points.
const float CURVE_V[] = {3.30f, 3.50f, 3.60f, 3.70f, 3.80f, 3.90f, 4.00f, 4.10f, 4.20f};
const int CURVE_P[] = {0, 4, 12, 28, 45, 62, 78, 90, 100};

float measure() {
  uint32_t sum = 0;
  for (int i = 0; i < 16; i++) sum += analogReadMilliVolts(PIN_BATTERY);
  return (sum / 16.0f) / 1000.0f * BATTERY_DIVIDER;
}
}  // namespace

namespace Battery {

void begin() {
  analogSetPinAttenuation(PIN_BATTERY, ADC_11db);
  vbat = measure();
}

void update() {
  const uint32_t now = millis();
  if ((int32_t)(now - nextBat) < 0) return;
  nextBat = now + BATTERY_PERIOD_MS;
  vbat = 0.7f * vbat + 0.3f * measure();  // smooth out load spikes
}

float volts() { return vbat; }

int percent() {
  if (vbat <= CURVE_V[0]) return 0;
  for (int i = 1; i < 9; i++) {
    if (vbat <= CURVE_V[i]) {
      float f = (vbat - CURVE_V[i - 1]) / (CURVE_V[i] - CURVE_V[i - 1]);
      return (int)roundf(CURVE_P[i - 1] + f * (CURVE_P[i] - CURVE_P[i - 1]));
    }
  }
  return 100;
}

}  // namespace Battery
