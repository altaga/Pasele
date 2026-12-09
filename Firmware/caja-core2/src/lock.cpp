#include "lock.h"

#include <ESP32Servo.h>

#include "config.h"

namespace {
enum class State { Closed, Open, Closing };

Servo servo;
State state = State::Closed;
uint32_t until = 0;  // fin de la apertura o del cierre

void move(int degrees) {
  if (!servo.attached()) {
    servo.setPeriodHertz(50);
    servo.attach(SERVO_PIN, 500, 2400);
  }
  servo.write(degrees);
}
}  // namespace

void lockBegin() {
  move(SERVO_CLOSED_DEG);
  delay(SERVO_SETTLE_MS);
  servo.detach();
  state = State::Closed;
}

void lockOpen(uint32_t holdMs) {
  // Tope duro: pase lo que pase, la apertura nunca dura más que OPEN_HOLD_MS.
  if (holdMs > OPEN_HOLD_MS) holdMs = OPEN_HOLD_MS;
  move(SERVO_OPEN_DEG);
  until = millis() + holdMs;
  state = State::Open;
}

void lockTick() {
  const uint32_t now = millis();
  if (state == State::Open && (int32_t)(now - until) >= 0) {
    move(SERVO_CLOSED_DEG);
    until = now + SERVO_SETTLE_MS;
    state = State::Closing;
  } else if (state == State::Closing && (int32_t)(now - until) >= 0) {
    servo.detach();  // sin señal no zumba ni se calienta
    state = State::Closed;
  }
}

bool lockIsOpen() { return state != State::Closed; }

uint32_t lockRemainingMs() {
  if (state != State::Open) return 0;
  const int32_t left = (int32_t)(until - millis());
  return left > 0 ? (uint32_t)left : 0;
}
