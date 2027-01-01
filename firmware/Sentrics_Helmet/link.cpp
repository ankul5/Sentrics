#include "link.h"
#include <NimBLEDevice.h>
#include <Preferences.h>
#include <esp_random.h>
#include <mbedtls/md.h>
#include "config.h"

// UUIDs — keep in sync with app/device/types.ts
#define SERVICE_UUID   "5e1a0001-7c3b-4b8e-9a2f-5e7e1a0c0de1"
#define TELEMETRY_UUID "5e1a0002-7c3b-4b8e-9a2f-5e7e1a0c0de1"
#define EVENT_UUID     "5e1a0003-7c3b-4b8e-9a2f-5e7e1a0c0de1"
#define COMMAND_UUID   "5e1a0004-7c3b-4b8e-9a2f-5e7e1a0c0de1"
#define INFO_UUID      "5e1a0005-7c3b-4b8e-9a2f-5e7e1a0c0de1"

namespace {
String devId, devSecret;
NimBLEServer* server = nullptr;
NimBLECharacteristic *chTelemetry, *chEvent, *chCommand, *chInfo;

// Shared with the NimBLE task: written there, read in loop().
volatile bool connectedFlag = false;
volatile uint16_t connHandle = BLE_HS_CONN_HANDLE_NONE;
volatile bool justConnected = false;
volatile bool justDisconnected = false;

bool authed = false;
uint32_t connectedAt = 0;
char nonce[17] = {0};

// Commands arrive on the NimBLE task; hand them to loop() through a queue.
struct Cmd { char text[64]; };
QueueHandle_t cmdQueue;

// Recent SOS and crash events. Those the phone may have missed are sent after the
// next AUTH:OK, with their age, so the phone can check its speed at that moment.
struct Saved { char ev[24]; uint32_t at; uint32_t sentAt; bool sent; };
Saved saved[8];
uint8_t savedCount = 0;

void newNonce() {
  uint32_t a = esp_random(), b = esp_random();
  snprintf(nonce, sizeof nonce, "%08lx%08lx", (unsigned long)a, (unsigned long)b);
  String info = "id=" + devId + ",fw=" FW_VERSION ",n=" + nonce;
  chInfo->setValue(info.c_str());
}

String expectedProof() {
  String msg = "SENTRICS-AUTH:" + devId + ":" + nonce;
  uint8_t mac[32];
  mbedtls_md_hmac(mbedtls_md_info_from_type(MBEDTLS_MD_SHA256), (const uint8_t*)devSecret.c_str(), devSecret.length(),
                  (const uint8_t*)msg.c_str(), msg.length(), mac);
  char hex[17];
  for (int i = 0; i < 8; i++) snprintf(hex + i * 2, 3, "%02x", mac[i]);
  return String(hex);
}

// Compare without leaking how many characters matched.
bool sameText(const String& a, const String& b) {
  if (a.length() != b.length()) return false;
  uint8_t diff = 0;
  for (size_t i = 0; i < a.length(); i++) diff |= a[i] ^ b[i];
  return diff == 0;
}

void notifyEvent(const char* ev) {
  if (connHandle == BLE_HS_CONN_HANDLE_NONE) return;
  chEvent->setValue(ev);
  chEvent->notify(connHandle);
}

void resend(Saved& s) {
  const uint32_t now = millis();
  const uint32_t ago = now - s.at;
  char msg[40];
  // "FLIP::34000" or "IMPACT:6.2:34000"
  snprintf(msg, sizeof msg, "%s%s:%lu", s.ev, strchr(s.ev, ':') ? "" : ":", (unsigned long)ago);
  notifyEvent(msg);
  s.sent = true;
  s.sentAt = now;
}

void hangUp() {
  if (server && connHandle != BLE_HS_CONN_HANDLE_NONE) server->disconnect(connHandle);
}

class ServerHooks : public NimBLEServerCallbacks {
  void onConnect(NimBLEServer* s, NimBLEConnInfo& info) override {
    // One phone at a time: a second phone is turned away.
    if (connectedFlag) {
      s->disconnect(info.getConnHandle());
      return;
    }
    connHandle = info.getConnHandle();
    connectedFlag = true;
    justConnected = true;
    // Ask for a fast, low-latency link so SOS events arrive at once.
    s->updateConnParams(info.getConnHandle(), 12, 24, 0, 400);
  }
  void onDisconnect(NimBLEServer*, NimBLEConnInfo& info, int) override {
    if (info.getConnHandle() != connHandle) return;
    connHandle = BLE_HS_CONN_HANDLE_NONE;
    connectedFlag = false;
    justDisconnected = true;
    newNonce();  // fresh, single-use challenge ready before the next phone connects
  }
};

class CommandHooks : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic* c, NimBLEConnInfo& info) override {
    if (info.getConnHandle() != connHandle) return;
    Cmd cmd{};
    std::string v = c->getValue();
    strncpy(cmd.text, v.c_str(), sizeof cmd.text - 1);
    xQueueSend(cmdQueue, &cmd, 0);
  }
};

ServerHooks serverHooks;
CommandHooks commandHooks;
}  // namespace

namespace Link {

void begin(const String& deviceId, const String& secret) {
  devId = deviceId;
  devSecret = secret;
  cmdQueue = xQueueCreate(8, sizeof(Cmd));

  String name = "Sentrics " + devId;
  NimBLEDevice::init(name.c_str());
  NimBLEDevice::setMTU(185);

  server = NimBLEDevice::createServer();
  server->setCallbacks(&serverHooks);
  server->advertiseOnDisconnect(true);

  NimBLEService* svc = server->createService(SERVICE_UUID);
  chTelemetry = svc->createCharacteristic(TELEMETRY_UUID, NIMBLE_PROPERTY::READ | NIMBLE_PROPERTY::NOTIFY);
  chEvent = svc->createCharacteristic(EVENT_UUID, NIMBLE_PROPERTY::READ | NIMBLE_PROPERTY::NOTIFY);
  chCommand = svc->createCharacteristic(COMMAND_UUID, NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_NR);
  chInfo = svc->createCharacteristic(INFO_UUID, NIMBLE_PROPERTY::READ);
  chCommand->setCallbacks(&commandHooks);
  newNonce();

  // The service UUID goes in the advert (the app scans for it);
  // the name "Sentrics SX-0001" goes in the scan response (adverts are tiny).
  NimBLEAdvertising* adv = NimBLEDevice::getAdvertising();
  NimBLEAdvertisementData advData, scanData;
  advData.setFlags(BLE_HS_ADV_F_DISC_GEN | BLE_HS_ADV_F_BREDR_UNSUP);
  advData.addServiceUUID(NimBLEUUID(SERVICE_UUID));
  scanData.setName(name.c_str());
  adv->setAdvertisementData(advData);
  adv->setScanResponseData(scanData);
  adv->start();
}

void update() {
  const uint32_t now = millis();

  if (justConnected) {
    justConnected = false;
    authed = false;
    connectedAt = now;
    // The nonce was already made at the last disconnect (or at boot), before this
    // phone could read INFO. Making a new one here could race the phone's read.
    Serial.printf("[link] phone connected, waiting for pairing proof (nonce %s)\n", nonce);
  }
  if (justDisconnected) {
    justDisconnected = false;
    authed = false;
    // The link was dead for some seconds before we noticed. Send those events again.
    for (uint8_t i = 0; i < savedCount; i++) {
      if (now - saved[i].sentAt <= EVENT_UNSURE_MS) saved[i].sent = false;
    }
    Serial.println("[link] phone disconnected, advertising again");
  }

  // A phone that never proves the code is dropped.
  if (connectedFlag && !authed && now - connectedAt > AUTH_TIMEOUT_MS) {
    Serial.println("[link] no pairing proof in time, hanging up");
    hangUp();
    connectedAt = now;  // don't spam disconnects
  }

  // Handle AUTH here; other commands wait for popCommand().
  if (connectedFlag && !authed) {
    Cmd cmd;
    while (xQueueReceive(cmdQueue, &cmd, 0) == pdTRUE) {
      String t(cmd.text);
      if (!t.startsWith("AUTH:")) continue;  // ignore everything before the proof
      if (sameText(t.substring(5), expectedProof())) {
        authed = true;
        notifyEvent("AUTH:OK");
        Serial.println("[link] pairing code OK, phone linked");
        // Replay recent events that happened while nobody was linked.
        for (uint8_t i = 0; i < savedCount; i++) {
          if (!saved[i].sent && now - saved[i].at <= EVENT_REPLAY_MAX_MS) {
            delay(30);
            resend(saved[i]);
            Serial.printf("[link] replayed %s from %lu s ago\n", saved[i].ev, (unsigned long)((now - saved[i].at) / 1000));
          }
        }
      } else {
        notifyEvent("AUTH:FAIL");
        Serial.println("[link] WRONG pairing proof, hanging up");
        delay(100);
        hangUp();
      }
      break;
    }
  }
}

bool linked() { return connectedFlag && authed; }
bool connected() { return connectedFlag; }

void sendEvent(const char* ev) {
  if (savedCount == 8) {  // drop the oldest bump, and an SOS only if there is nothing else
    uint8_t drop = 0;
    while (drop < 7 && !strcmp(saved[drop].ev, "SOS")) drop++;
    if (!strcmp(saved[drop].ev, "SOS")) drop = 0;
    memmove(saved + drop, saved + drop + 1, sizeof(Saved) * (7 - drop));
    savedCount = 7;
  }
  Saved& s = saved[savedCount++];
  snprintf(s.ev, sizeof s.ev, "%s", ev);
  s.at = millis();
  s.sentAt = s.at;
  s.sent = linked();
  if (s.sent) notifyEvent(s.ev);
}

void sendOnce(const char* ev) {
  if (linked()) notifyEvent(ev);
}

void clearSaved() { savedCount = 0; }

void sendTelemetry(const char* csv) {
  if (!linked()) return;
  chTelemetry->setValue(csv);
  chTelemetry->notify(connHandle);
}

bool popCommand(String& out) {
  if (!linked()) return false;
  Cmd cmd;
  while (xQueueReceive(cmdQueue, &cmd, 0) == pdTRUE) {
    out = String(cmd.text);
    out.trim();
    if (out.startsWith("AUTH:")) continue;  // already linked
    return true;
  }
  return false;
}

void stop() {
  NimBLEDevice::getAdvertising()->stop();
  hangUp();
}

String nonceForDebug() { return String(nonce); }

}  // namespace Link

// =============================================================================
// Identity: config.h values, unless "setid" saved others on this board.
// =============================================================================
namespace Identity {

void load(String& id, String& secret) {
  Preferences p;
  p.begin("sentrics", true);
  id = p.getString("id", DEVICE_ID);
  secret = p.getString("secret", PAIRING_SECRET);
  p.end();
}

bool save(const String& id, const String& secret) {
  if (id.length() < 3 || id.length() > 16 || secret.length() < 6 || secret.length() > 32) return false;
  Preferences p;
  p.begin("sentrics", false);
  p.putString("id", id);
  p.putString("secret", secret);
  p.end();
  return true;
}

void reset() {
  Preferences p;
  p.begin("sentrics", false);
  p.remove("id");
  p.remove("secret");
  p.end();
}

}  // namespace Identity
