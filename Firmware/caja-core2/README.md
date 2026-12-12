# Caja Pasele — firmware para M5Stack Core2

La Core2 abre la tapa con un servo cuando Pasele confirma un pago. La decisión es siempre de Pasele: la caja solo obedece una apertura entregada tras una consulta firmada.

## Cómo funciona

1. **Aviso por AWS IoT (MQTT sobre TLS):** Pasele publica en `pasele/devices/<deviceId>/nudge`. El mensaje no abre nada; solo hace que la caja consulte ya.
2. **Consulta firmada por HTTPS:** `POST /api/devices/<deviceId>/unlock` con firma Standard Webhooks ([contrato](../../Docs/docs/iot-caja.md)). Si hay una apertura pagada, Pasele la entrega una sola vez y la caja abre.
3. **Red de seguridad:** si MQTT se cae, consulta cada 3 s; con MQTT conectado, cada 30 s.

Garantías de la caja: valida los certificados de AWS y de Pasele (nunca `setInsecure`), el servo solo va a dos posiciones (abierta 12°, cerrada 35°), de grado en grado (35 ms por grado) para no jalar picos de corriente y sin salir de ese rango; la apertura por pago queda abierta hasta un toque al botón central y el servo se suelta al terminar de cerrar.

```mermaid
sequenceDiagram
  participant P as Pasele Web
  participant I as AWS IoT
  participant C as Caja (Core2)
  P->>I: aviso (nudge)
  I->>C: MQTT
  C->>P: consulta firmada
  P-->>C: apertura (una sola vez)
  C->>C: mueve el servo a 12°
```

El aviso solo despierta a la caja; la orden de abrir llega únicamente en la respuesta a su consulta firmada.

## Cableado

| Servo | Core2 |
| --- | --- |
| Señal (naranja/amarillo) | GPIO 33 (Port A, cable amarillo) |
| Tierra (marrón/negro) | GND de la Core2 **y** de la fuente |
| Positivo (rojo) | 5 V de una fuente aparte, no de la Core2 |

## Configurar

1. Copia `include/secrets.h.example` como `include/secrets.h` (ya está en `.gitignore`).
2. Llena las redes Wi-Fi de 2.4 GHz, `PASELE_BASE_URL`, `DEVICE_SECRET`, el endpoint de AWS IoT y el certificado y la llave del dispositivo.
3. La carpeta `certs/` guarda el certificado y la llave que dio AWS. También está en `.gitignore`.

## Compilar y grabar

`pio` no está en el PATH de esta máquina:

```powershell
$pio = "$env:USERPROFILE\.platformio\penv\Scripts\pio.exe"
& $pio run -d Firmware/caja-core2
& $pio run -d Firmware/caja-core2 -e m5stack-core2 -t upload --upload-port COM12   # por USB
& $pio run -d Firmware/caja-core2 -e ota -t upload                                 # por Wi-Fi (OTA)
```

### Actualizar por Wi-Fi (OTA)

Con la caja armada no hace falta abrirla: basta con que la PC y la caja estén en la misma red.

- La caja escucha en el puerto 3232 con el nombre `caja-pasele.local`. Si ese nombre no resuelve, usa la IP
  que aparece en la pantalla de detalles: `-e ota -t upload --upload-port 192.168.x.x`.
- Pide la contraseña `OTA_PASSWORD` de `include/secrets.h` (fuera de git, mínimo 16 caracteres). Sin ella la OTA
  queda apagada. `scripts/ota_auth.py` la lee de ahí y quita `--debug` de espota, que la imprimiría.
- Para cambiar la contraseña, la caja todavía tiene la anterior: pon la nueva en `secrets.h` y sube una vez con
  la anterior en `PASELE_OTA_AUTH`.
- Durante la actualización la pantalla muestra el avance, la red deja de consultar y el servo no se mueve. Al
  terminar se reinicia sola y lleva el servo a cerrada. Si la transferencia falla, sigue el firmware anterior.
- La primera vez hay que grabar por USB un firmware que ya traiga la OTA (desde la versión 0.2.0).
- Hay dos espacios de programa de 6.25 MB (`default_16MB.csv`); el firmware ocupa la mitad de uno.

## Probar el aviso desde AWS

```powershell
aws iot-data publish --profile bounties --region us-east-1 `
  --endpoint-url https://<endpoint-de-aws-iot> `
  --topic pasele/devices/dev_caja_01/nudge `
  --cli-binary-format raw-in-base64-out --payload '{"nudge":true}'
```

La caja consulta a Pasele al instante, pero **solo abre si hay un pago real pendiente**.

## Límites conocidos

- La llave del certificado y `DEVICE_SECRET` quedan en la flash sin cifrar: quien tenga la caja en la mano puede extraerlos. Para producción real habría que activar el cifrado de flash.
- No hay sensor de tapa: Pasele no sabe si la tapa llegó a abrirse.
- La OTA confía en la red local: quien esté en la misma red y tenga la contraseña puede instalar firmware. No hay
  firma del binario ni vuelta atrás automática si el firmware nuevo arranca pero falla después.
- El aviso MQTT depende de que Pasele tenga las variables `IOT_*` (ver `Docs/docs/iot-caja.md`); sin ellas la caja se entera por su consulta periódica.
- El flujo completo (pago real, aviso, servo y tiempos) aún no está probado de punta a punta.

## Pantalla

Misma identidad que la app: turquesa, logo de la caja y una sola luz amarilla. Se dibuja en un lienzo y se
muestra de una vez (sin parpadeo). Escenas: arranque (4 pasos con barra), lista, con problema (cambia de color
y dice la causa), apertura (anillo con la cuenta regresiva) y detalles (botón izquierdo o derecho; se cierra solo a los 25 s).
Ningún control de la pantalla abre la caja: abrir solo lo decide Pasele.

## Estructura

- Núcleo 1 (`main.cpp`, `buttons.cpp`, `lock.cpp`, `ota.cpp`): botones, servo, llave de mantenimiento y OTA. Da una vuelta
  cada ~5 ms y nunca espera a la pantalla ni a la red.
- Núcleo 0: la pantalla (`ui.cpp`, tarea propia) y la red (`net.cpp`: Wi-Fi, hora, AWS IoT y consultas firmadas con
  `device_api.cpp`). Pueden tardar sin afectar a los botones ni al servo.

## Botones

Los tres botones del frente son zonas táctiles. `buttons.cpp` lee el chip táctil (FT6336U, I2C 0x38) directo en
cada vuelta de `loop()` (~5 ms): cuenta desde la franja baja de la pantalla (y ≥ 200), aunque el dedo se deslice, y
sin antirrebote. M5Unified perdía toques: se saltaba lecturas según el pin de interrupción, solo contaba toques por
debajo de la pantalla y sin movimiento. Izquierdo o derecho: detalles. Central: cierra tras un pago y, con 5 toques
seguidos (cada uno a menos de 1.5 s), es la llave de mantenimiento.

Para revisar el táctil sin cable: compila con `PLATFORMIO_BUILD_FLAGS=-DPASELE_DIAG` y conéctate al puerto 2323 de
la caja; manda una línea por cada toque. Es solo para diagnóstico: la versión normal no abre ese puerto.

## Servo sin brincos

- La señal sale del LEDC del ESP32 (sin ESP32Servo). El ancho de pulso se fija y se espera a que el hardware lo
  aplique antes de conectar el pin (`ledcAttachPin` copia el ancho activo), y se conecta en la parte baja del ciclo:
  el primer pulso ya es el ángulo correcto. ESP32Servo mandaba primero 90°.
- Se mueve de grado en grado (35 ms por grado) y nunca sale del rango abierta–cerrada.
- Recuerda el último ángulo en la memoria RTC (RAM que sobrevive a los reinicios por software; no escribe en la
  flash): al reiniciar, el primer pulso es ese ángulo. Tras un apagado completo supone que quedó cerrada. Si la
  calibración cambia, regresa desde donde quedó de grado en grado.
- Al encender va siempre a 45° y se sostiene 3 s para asegurar que llegó: de grado en grado si sabe dónde quedó
  (reinicio por software), con el pulso directo en un arranque en frío. Puede jalar un pico de corriente: conviene
  la batería cargada o una fuente de 5 V aparte para el servo. Sin señal, el pin queda en bajo y trabado por hardware (`gpio_hold_en`) desde lo
  primero que corre del programa (un constructor, antes de `setup()`). Esa retención sobrevive a los reinicios por
  software (OTA, vigilante), así que ni el reinicio ni el gestor de arranque lo dejan flotar. Antes de reiniciar por
  OTA se suelta la señal y se traba el pin.
- M5Unified ya no busca pantallas ni bocinas externas en el Port A: esa búsqueda le mandaba pulsos al servo al arrancar.
- Los 5 V del Port A quedan siempre encendidos. Apagarlos entre movimientos se probó (0.2.9) y el pico al volver
  a encenderlos (elevador + servo) reiniciaba la Core2.
- Lo único que el firmware no controla es un arranque en frío (sin batería ni USB): ahí el pin flota hasta que corre
  el programa. Una resistencia de 10 kΩ entre la señal (amarillo) y tierra lo deja en bajo también en ese momento.
