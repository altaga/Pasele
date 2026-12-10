// Botones del frente leídos directo del táctil.
//
// M5Unified convierte en botón solo un toque por debajo de la pantalla (y >= 240) y que no se mueva: si el dedo
// se desliza un poco, lo toma como arrastre y el botón no cuenta. Aquí la zona empieza en la franja baja de la
// pantalla (y >= 200, donde la pantalla no tiene nada que tocar) y basta con que el dedo llegue a la zona.
// No hay antirrebote: cada vez que una zona pasa de libre a tocada es un toque.
#include "buttons.h"

#include <M5Unified.h>

namespace {
constexpr int ZONE_TOP = 200;  // y desde donde cuenta como botón
uint8_t held = 0;              // zonas tocadas en la vuelta anterior (bit 0 izq., 1 centro, 2 der.)
uint8_t tapped = 0;            // zonas que empezaron a tocarse en esta vuelta
}  // namespace

void buttonsUpdate() {
  // M5.BtnA/B/C no se usan en ningún lado: una sola fuente para cada toque.
  uint8_t now = 0;
  const int count = M5.Touch.getCount();
  for (int i = 0; i < count; i++) {
    const auto& d = M5.Touch.getDetail(i);
    if (!d.isPressed()) continue;  // el dedo ya se levantó: no es un toque vivo
    const auto& p = M5.Touch.getTouchPointRaw(i);
    if (p.y < ZONE_TOP) continue;
    const int zone = p.x < 107 ? 0 : p.x < 214 ? 1 : 2;
    now |= 1 << zone;
  }
  tapped = now & ~held;
  held = now;
}

bool buttonTapped(Front b) {
  return tapped & (1 << (uint8_t)b);
}
