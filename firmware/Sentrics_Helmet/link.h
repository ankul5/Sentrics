// Bluetooth link to the rider's phone, with owner-only access.
//
// Handshake (must match app/device/types.ts):
//   1. Phone connects and reads INFO  → "id=SX-0001,fw=1.0.0,n=<16 hex nonce>"
//      (a fresh random nonce for every connection)
//   2. Phone writes COMMAND "AUTH:<proof>"
//      proof = first 8 bytes, as 16 lowercase hex chars, of
//              HMAC-SHA256(key = pairing code, msg = "SENTRICS-AUTH:<id>:<nonce>")
//   3. Helmet notifies EVENT "AUTH:OK" and starts streaming,
//      or "AUTH:FAIL" and hangs up. No proof within 15 s → hang up.
// Until step 3 succeeds the helmet sends nothing and ignores every command.
#pragma once
#include <Arduino.h>

namespace Link {
void begin(const String& deviceId, const String& secret);
void update();                       // call every loop
bool linked();                       // a phone has proved the pairing code
bool connected();                    // any phone connected (proved or not)
void sendEvent(const char* ev);      // SOS or crash: sent again if the phone may have missed it
void sendOnce(const char* ev);       // only matters right now: dropped if no phone is linked
void clearSaved();                   // rider pressed Cancel: forget saved events
void sendTelemetry(const char* csv);
bool popCommand(String& out);        // next command from the linked phone
void stop();                         // stop advertising before deep sleep
String nonceForDebug();
}  // namespace Link

namespace Identity {
void load(String& id, String& secret);    // NVS override, else config.h
bool save(const String& id, const String& secret);
void reset();                             // back to config.h values
}  // namespace Identity
