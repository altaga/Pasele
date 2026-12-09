#include "lock.h"

#include <ESP32Servo.h>

#include "config.h"

namespace {
enum class State { Closed, Open, Closing, Manual };

Servo servo;
State state = State::Closed;
uint32_t until = 0;  // fin de la apertura o del cierre

void move(int degrees) {
  // Solo existen dos posiciones permitidas; cualquier otro ángulo se rechaza.
  if (degrees != SERVO_OPEN_DEG && degrees != SERVO_CLOSED_DEG) return;
  if (!servo.attached()) {
    servo.setPeriodHertz(50);
    servo.attach(SERVO_PIN, 500, 2400);
  }
  servo.write(degrees);
}
}  // namespace

void lockBegin() {
  // Al encender no se mueve el servo ni se activa su señal: se queda donde estaba.
  // Solo se mueve al abrir y al cerrar después de una apertura.
  state = State::Closed;
}

void lockOpen() {
  // Apertura por pago: queda abierta hasta que alguien pulse el botón central (lockClose).
  if (state == State::Manual || state == State::Open) return;  // ya está abierta
  move(SERVO_OPEN_DEG);
  state = State::Open;
}

void lockClose() {
  if (state != State::Open) return;
  move(SERVO_CLOSED_DEG);
  until = millis() + SERVO_SETTLE_MS;
  state = State::Closing;
}

void lockTick() {
  const uint32_t now = millis();
  if (state == State::Closing && (int32_t)(now - until) >= 0) {
    servo.detach();  // sin señal no zumba ni se calienta
    state = State::Closed;
  }
}

bool lockIsOpen() { return state != State::Closed; }

bool lockIsHeld() { return state == State::Open; }

void lockToggleManual() {
  if (state == State::Manual) {
    move(SERVO_CLOSED_DEG);
    until = millis() + SERVO_SETTLE_MS;
    state = State::Closing;
  } else {
    move(SERVO_OPEN_DEG);
    state = State::Manual;
  }
}

bool lockIsManual() { return state == State::Manual; }
