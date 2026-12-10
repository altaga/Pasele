#pragma once
#include <Arduino.h>

// Servo (chapa). Puerto B de la Core2: señal en GPIO 26.
// Aliméntalo con una fuente de 5 V aparte y une su tierra con la de la Core2.
constexpr int SERVO_PIN = 33;  // Port A (Grove), cable amarillo
constexpr int SERVO_CLOSED_DEG = 45;  // calibrado: cerrada
constexpr int SERVO_OPEN_DEG = 10;    // calibrado: abierta. Cualquier otro ángulo está prohibido
constexpr uint32_t SERVO_SETTLE_MS = 700;    // lo que tarda en llegar a la posición

// Cada cuánto consulta a Pasele (la consulta firmada es la que consume la apertura).
// Con MQTT conectado basta una red de seguridad lenta: el aviso de AWS la adelanta.
constexpr uint32_t POLL_MQTT_UP_MS = 30000;
constexpr uint32_t POLL_MQTT_DOWN_MS = 3000;

constexpr uint32_t MQTT_RETRY_MS = 5000;
constexpr uint32_t HTTP_TIMEOUT_MS = 8000;

constexpr const char* FW_VERSION = "0.2.3";
