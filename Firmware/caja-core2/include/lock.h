#pragma once
#include <Arduino.h>

// Chapa con servo. Sin bloqueos: la tapa se cierra sola, nunca queda energizada.
void lockBegin();                // deja la tapa cerrada y suelta el servo
void lockOpen(uint32_t holdMs);  // abre; si ya estaba abierta, reinicia el tiempo
void lockTick();                 // llamar en cada vuelta de loop()
bool lockIsOpen();
uint32_t lockRemainingMs();
