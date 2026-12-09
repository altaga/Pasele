// Caja Pasele — M5Stack Core2.
//
// Núcleo 1 (este archivo): servo, pantalla y táctil, siempre fluidos.
// Núcleo 0 (net.cpp): Wi-Fi, hora, AWS IoT y consultas a Pasele; puede bloquearse sin afectar al servo.
#include <M5Unified.h>
#include <time.h>

#include "config.h"
#include "lock.h"
#include "net.h"
#include "ui.h"

namespace {
uint32_t vibrationOff = 0;
uint32_t openCount = 0;
time_t lastOpenAt = 0;
}  // namespace

void setup() {
  auto cfg = M5.config();
  M5.begin(cfg);
  Serial.begin(115200);
  Serial.printf("\nCaja Pasele v%s\n", FW_VERSION);
  M5.Speaker.setVolume(90);

  uiBegin();
  lockBegin();
  netBegin();
}

void loop() {
  M5.update();

  if (netTakeOpening()) {
    lockOpen(OPEN_HOLD_MS);
    M5.Speaker.tone(2200, 120);
    M5.Power.setVibration(120);
    vibrationOff = millis() + 250;
    openCount++;
    lastOpenAt = time(nullptr);
    uiWake();
    Serial.println("[caja] abriendo");
  }

  lockTick();
  if (vibrationOff && (int32_t)(millis() - vibrationOff) >= 0) {
    M5.Power.setVibration(0);
    vibrationOff = 0;
  }

  UiInput in;
  in.net = netStatus();
  in.openRemainingMs = lockRemainingMs();
  in.openHoldMs = OPEN_HOLD_MS;
  in.openCount = openCount;
  in.lastOpenAt = lastOpenAt;
  uiFrame(in);
  delay(5);
}
