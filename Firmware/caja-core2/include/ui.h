#pragma once
#include <Arduino.h>
#include <time.h>

#include "net.h"

struct UiInput {
  NetStatus net;
  uint32_t openRemainingMs = 0;  // > 0 mientras la tapa está abierta
  uint32_t openHoldMs = 1;       // duración total de la apertura (para el anillo)
  uint32_t openCount = 0;        // aperturas desde que se encendió
  time_t lastOpenAt = 0;         // 0: aún ninguna
};

void uiBegin();
void uiWake();                // enciende la pantalla (por ejemplo, al abrir)
void uiFrame(const UiInput&);  // llamar en cada vuelta de loop(); marca su propio ritmo
