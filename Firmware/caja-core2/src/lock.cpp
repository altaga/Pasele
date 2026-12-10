#include "lock.h"

#include <M5Unified.h>
#include <esp_attr.h>
#include <esp_system.h>
#include <driver/gpio.h>
#include <soc/ledc_struct.h>

#include "config.h"

// El servo va de una posición a otra de grado en grado (SERVO_STEP_MS por grado) para no jalar un pico de
// corriente al arrancar. Los destinos solo pueden ser abierta o cerrada, y el recorrido nunca sale de ese rango.
// El último ángulo enviado se guarda en la memoria RTC (RAM que sobrevive a los reinicios por software y no se
// desgasta; no se escribe nada en la flash). Al reiniciar, el primer pulso es ese ángulo. Tras un apagado completo
// no hay registro y se supone cerrada. Si el ángulo quedó fuera del rango (por ejemplo, al cambiar la calibración),
// el rango se amplía solo para regresar de grado en grado hasta abierta o cerrada; nunca para ir hacia afuera.
//
// Sin brincos: la señal se genera con el LEDC del ESP32 y el ancho de pulso se fija ANTES de conectar el pin, así
// el primer pulso ya es el ángulo correcto. (ESP32Servo, al reconectar, mandaba primero 1500 µs = 90°.)
// Sin señal, el pin queda en bajo y trabado por hardware (gpio_hold_en): la retención sobrevive a los reinicios
// por software (OTA, vigilante, esp_restart), así que ni el reinicio ni el gestor de arranque lo dejan flotar.
// Solo un arranque en frío (sin batería ni USB) parte con el pin flotando: eso lo resuelve una resistencia de 10 kΩ
// a tierra en la señal.
//
// Corriente solo al usarlo: los 5 V del Port A se apagan desde el arranque y se encienden solo para mover el servo o
// mantener la caja abierta. Primero se conecta la señal en el ángulo donde quedó y después llega la corriente: al
// encender, el servo ya tiene la orden de quedarse donde está. Sin corriente, el ruido del cable no lo mueve.
// Con el USB conectado, la Core2 v1.1 sigue pasando sus 5 V al Port A aunque la salida esté apagada.
namespace {
enum class State { Closed, Open, Closing, Manual };

constexpr int LOW_DEG = SERVO_OPEN_DEG < SERVO_CLOSED_DEG ? SERVO_OPEN_DEG : SERVO_CLOSED_DEG;
constexpr int HIGH_DEG = SERVO_OPEN_DEG < SERVO_CLOSED_DEG ? SERVO_CLOSED_DEG : SERVO_OPEN_DEG;

constexpr uint8_t CHANNEL = 14;     // LEDC de baja velocidad, temporizador 3: no lo usa nada más
constexpr uint8_t BITS = 16;
constexpr uint32_t PERIOD_US = 20000;  // 50 Hz
constexpr int MIN_US = 500, MAX_US = 2400;  // mismo mapeo que antes: 0° = 500 µs, 180° = 2400 µs

bool attached = false;
void servoPower(bool on);
State state = State::Closed;
int lowLimit = LOW_DEG, highLimit = HIGH_DEG;  // rango permitido ahora mismo (ver arriba)
int pos = SERVO_CLOSED_DEG;     // último ángulo enviado (al encender: el de la memoria RTC)

// Memoria RTC: no se borra en un reinicio por software. La marca distingue un registro válido de basura.
constexpr uint32_t RTC_MARK = 0x5E5A0C1A;
RTC_NOINIT_ATTR uint32_t rtcMark;
RTC_NOINIT_ATTR int32_t rtcPos;
int target = SERVO_CLOSED_DEG;  // a dónde va
uint32_t lastStep = 0;
uint32_t arrivedAt = 0;         // millis() al llegar; 0 = en camino

void savePos() {
  rtcPos = pos;
  rtcMark = RTC_MARK ^ (uint32_t)pos;
}

// Pin en bajo y trabado. Con la retención puesta, cambiar la configuración del pin no tiene efecto.
void holdLow() {
  gpio_hold_dis((gpio_num_t)SERVO_PIN);
  gpio_set_level((gpio_num_t)SERVO_PIN, 0);
  gpio_set_direction((gpio_num_t)SERVO_PIN, GPIO_MODE_OUTPUT);
  gpio_set_level((gpio_num_t)SERVO_PIN, 0);
  gpio_hold_en((gpio_num_t)SERVO_PIN);
}

// Lo primero que corre del programa, antes de setup() y de cualquier librería.
__attribute__((constructor(101))) void servoPinLowAtBoot() {
  holdLow();
}

uint32_t dutyFor(int degrees) {
  const uint32_t us = MIN_US + (uint32_t)(MAX_US - MIN_US) * degrees / 180;
  return us * ((1u << BITS) - 1) / PERIOD_US;
}

// Espera (máx. un periodo, 20 ms) a que el contador del PWM esté lejos del pulso alto.
void waitLowPhase(uint32_t duty) {
  constexpr uint8_t GROUP = CHANNEL / 8, TIMER = (CHANNEL / 2) % 4;
  const uint32_t top = 1u << BITS;
  const uint32_t from = duty + top / 20, to = top - top / 20;  // 1 ms de margen a cada lado
  const uint32_t start = micros();
  while (micros() - start < PERIOD_US) {
    const uint32_t cnt = LEDC.timer_group[GROUP].timer[TIMER].value.timer_cnt;
    if (cnt > from && cnt < to) return;
  }
}

void write(int degrees) {
  if (degrees < lowLimit || degrees > highLimit) return;  // fuera del rango permitido: nunca
  const uint32_t duty = dutyFor(degrees);
  ledcWrite(CHANNEL, duty);
  pos = degrees;
  savePos();
  if (!attached) {
    gpio_hold_dis((gpio_num_t)SERVO_PIN);
    // El ancho ya está puesto. Además se conecta solo en la parte baja del ciclo: si se conectara a mitad de un
    // pulso, el servo vería un pulso recortado (otro ángulo) por un instante.
    waitLowPhase(duty);
    ledcAttachPin(SERVO_PIN, CHANNEL);
    attached = true;
    servoPower(true);  // después de la señal: al recibir corriente ya sabe dónde quedarse
  }
}

bool powered = false;

void servoPower(bool on) {
  if (on == powered) return;
  const bool ok = M5.Power.setExtOutput(on);
  powered = on;
  if (!ok) Serial.printf("[servo] la PMIC no aceptó %s los 5 V del Port A\n", on ? "encender" : "apagar");
  if (on) delay(20);  // que suba el voltaje antes del primer paso
}

void release() {
  if (!attached) return;
  ledcDetachPin(SERVO_PIN);
  attached = false;
  servoPower(false);  // primero sin corriente, después sin señal
  holdLow();  // sin pulsos y sin flotar: el servo se queda quieto
  savePos();
}

// Empieza a moverse hacia abierta o cerrada; cualquier otro destino se rechaza.
void goTo(int degrees) {
  if (degrees != SERVO_OPEN_DEG && degrees != SERVO_CLOSED_DEG) return;
  // Si la señal estaba suelta, el servo sigue donde quedó: el primer pulso repite esa posición, sin brinco.
  if (!attached) write(pos);
  target = degrees;
  lastStep = millis();
  arrivedAt = 0;
}
}  // namespace

void lockQuietPin() {
  if (!attached) holdLow();
}

void lockFreeze() {
  // Antes de un reinicio (OTA): suelta la señal donde esté y traba el pin en bajo. El servo se queda en su lugar.
  release();
}

void lockBegin() {
  // Al encender no se mueve el servo ni se activa su señal: se queda donde estaba.
  lockQuietPin();
  ledcSetup(CHANNEL, 1000000 / PERIOD_US, BITS);
  state = State::Closed;
  const bool known = rtcMark == (RTC_MARK ^ (uint32_t)rtcPos) && rtcPos >= 0 && rtcPos <= 180;
  const esp_reset_reason_t why = esp_reset_reason();
  int start;
  if (known) start = rtcPos;
  else if (why == ESP_RST_POWERON || why == ESP_RST_BROWNOUT) start = SERVO_CLOSED_DEG;  // apagado completo
  else start = SERVO_LEGACY_CLOSED_DEG;  // reinicio por software sin registro: viene de una versión anterior
  pos = target = start;
  lowLimit = start < LOW_DEG ? start : LOW_DEG;
  highLimit = start > HIGH_DEG ? start : HIGH_DEG;
  savePos();
  Serial.printf("[servo] parte de %d grados%s (abierta %d, cerrada %d)\n", start, known ? "" : " (supuesto)",
                SERVO_OPEN_DEG, SERVO_CLOSED_DEG);
}

void lockOpen() {
  // Apertura por pago: queda abierta hasta que alguien pulse el botón central (lockClose).
  if (state == State::Manual || state == State::Open) return;  // ya está abierta
  goTo(SERVO_OPEN_DEG);
  state = State::Open;
}

void lockClose() {
  if (state != State::Open) return;
  goTo(SERVO_CLOSED_DEG);
  state = State::Closing;
}

void lockTick() {
  const uint32_t now = millis();
  if (pos != target && now - lastStep >= SERVO_STEP_MS) {
    lastStep = now;
    write(pos + (target > pos ? 1 : -1));
    if (pos == target) {
      arrivedAt = now ? now : 1;
      lowLimit = LOW_DEG;  // ya está en abierta o cerrada: el rango vuelve a ser solo ese
      highLimit = HIGH_DEG;
      savePos();
    }
  }
  if (state == State::Closing && pos == target && arrivedAt && now - arrivedAt >= SERVO_SETTLE_MS) {
    release();  // sin señal no zumba ni se calienta
    state = State::Closed;
  }
}

bool lockIsOpen() { return state != State::Closed; }

bool lockIsHeld() { return state == State::Open; }

void lockToggleManual() {
  if (state == State::Manual) {
    goTo(SERVO_CLOSED_DEG);
    state = State::Closing;
  } else {
    goTo(SERVO_OPEN_DEG);
    state = State::Manual;
  }
}

bool lockIsManual() { return state == State::Manual; }
