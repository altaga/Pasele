# Caja Pasele — firmware para M5Stack Core2

La Core2 abre la tapa con un servo cuando Pasele confirma un pago. La decisión es siempre de Pasele: la caja solo obedece una apertura entregada tras una consulta firmada.

## Cómo funciona

1. **Aviso por AWS IoT (MQTT sobre TLS):** Pasele publica en `pasele/devices/<deviceId>/nudge`. El mensaje no abre nada; solo hace que la caja consulte ya.
2. **Consulta firmada por HTTPS:** `POST /api/devices/<deviceId>/unlock` con firma Standard Webhooks ([contrato](../../Docs/docs/iot-caja.md)). Si hay una apertura pagada, Pasele la entrega una sola vez y la caja abre.
3. **Red de seguridad:** si MQTT se cae, consulta cada 3 s; con MQTT conectado, cada 30 s.

Garantías de la caja: valida los certificados de AWS y de Pasele (nunca `setInsecure`), solo existen dos ángulos de servo (abierta 15°, cerrada 45°); la apertura por pago queda abierta hasta un toque al botón central y el servo se suelta al terminar de cerrar.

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
& $pio run -d Firmware/caja-core2 -t upload --upload-port COM12
```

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
- El aviso MQTT depende de que Pasele tenga las variables `IOT_*` (ver `Docs/docs/iot-caja.md`); sin ellas la caja se entera por su consulta periódica.
- El flujo completo (pago real, aviso, servo y tiempos) aún no está probado de punta a punta.

## Pantalla

Misma identidad que la app: turquesa, logo de la caja y una sola luz amarilla. Se dibuja en un lienzo y se
muestra de una vez (sin parpadeo). Escenas: arranque (4 pasos con barra), lista, con problema (cambia de color
y dice la causa), apertura (anillo con la cuenta regresiva) y detalles (botón izquierdo o derecho; se cierra solo a los 25 s).
Ningún control de la pantalla abre la caja: abrir solo lo decide Pasele.

## Estructura

- Núcleo 1 (`main.cpp`, `ui.cpp`, `lock.cpp`): servo, pantalla y táctil, siempre fluidos.
- Núcleo 0 (`net.cpp`): Wi-Fi, hora, AWS IoT y consultas firmadas (`device_api.cpp`); puede bloquearse sin afectar al servo.

Grabar desde PowerShell, no desde Git Bash (ahí se cuelga), a 115200 y con `board_upload.flash_size = 16MB`.
