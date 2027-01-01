// MPU6050 (impact + upside-down), DS18B20 (unit temperature), battery voltage.
#pragma once
#include <Arduino.h>

namespace Imu {
bool begin();                 // false if the MPU6050 doesn't answer on I2C
bool ok();
void update();                // call as often as possible; samples at 100 Hz
float takePeakG();            // highest |a| since the last call (for telemetry)
float tiltDeg();              // 0 = upright, 180 = upside down
float nowG();                 // latest |a| in g
bool moving();                // true if the helmet moved in the last few seconds
void calibrateUpright();      // store the current position as "upright"
void sleep();                 // low-power before deep sleep
void setHandlers(void (*onImpact)(float g), void (*onFlip)());
}  // namespace Imu

namespace Temp {
bool begin();                 // false if no DS18B20 found, or ENABLE_TEMP is 0
bool ok();
void update();
float celsius();              // last good reading (0 if never read)
}  // namespace Temp

namespace Battery {
void begin();
void update();
float volts();
int percent();
}  // namespace Battery
