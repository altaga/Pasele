// Calibrador de servo para la caja Pasele (M5Stack Core2).
//
// Muestra el ángulo en pantalla. Botón derecho (C): +1°. Botón izquierdo (A): -1°.
// Manteniendo pulsado repite. El servo va en el Port A, cable amarillo = GPIO 33.
#include <ESP32Servo.h>
#include <M5Unified.h>

constexpr int SERVO_PIN = 33;
constexpr int MIN_DEG = 0, MAX_DEG = 180;
constexpr uint32_t REPEAT_AFTER_MS = 450, REPEAT_EVERY_MS = 70;

Servo servo;
int angle = 45;
bool dirty = true;
uint32_t nextRepeat = 0;

void draw() {
  auto& d = M5.Display;
  d.startWrite();
  d.fillScreen(TFT_BLACK);
  d.setTextDatum(textdatum_t::middle_center);
  d.setTextColor(0x14C2C3u);  // turquesa Pasele
  d.setFont(&fonts::efontJA_16_b);
  d.drawString("Calibrar servo", 160, 22);

  char buf[8];
  snprintf(buf, sizeof buf, "%d", angle);
  d.setTextColor(TFT_WHITE);
  d.setFont(&fonts::FreeSansBold24pt7b);
  d.setTextSize(2);
  d.drawString(buf, 160, 98);
  d.setTextSize(1);
  d.setFont(&fonts::efontJA_16);
  d.drawString("grados", 160, 150);

  // Barra de 0 a 180.
  d.drawRoundRect(20, 176, 280, 10, 5, 0x6B6Du);
  d.fillRoundRect(20, 176, 10 + (angle * 270) / MAX_DEG, 10, 5, 0x14C2C3u);

  d.setFont(&fonts::efontJA_14);
  d.setTextColor(0xAD55u);
  d.drawString("-1", 55, 224);
  d.drawString("+1", 265, 224);
  d.endWrite();
}

void step(int delta) {
  const int next = constrain(angle + delta, MIN_DEG, MAX_DEG);
  if (next == angle) return;
  angle = next;
  servo.write(angle);
  Serial.printf("angulo=%d\n", angle);
  dirty = true;
}

void setup() {
  auto cfg = M5.config();
  M5.begin(cfg);
  M5.Display.setBrightness(150);
  Serial.begin(115200);
  servo.setPeriodHertz(50);
  servo.attach(SERVO_PIN, 500, 2400);
  servo.write(angle);
}

void loop() {
  M5.update();
  const uint32_t now = millis();

  if (M5.BtnC.wasPressed()) {
    step(+1);
    nextRepeat = now + REPEAT_AFTER_MS;
  } else if (M5.BtnA.wasPressed()) {
    step(-1);
    nextRepeat = now + REPEAT_AFTER_MS;
  } else if ((M5.BtnC.isPressed() || M5.BtnA.isPressed()) && (int32_t)(now - nextRepeat) >= 0) {
    step(M5.BtnC.isPressed() ? +1 : -1);
    nextRepeat = now + REPEAT_EVERY_MS;
  }

  if (dirty) {
    dirty = false;
    draw();
  }
  delay(5);
}
