# Caja con chapa: contrato con el firmware

Este documento deja definido cómo se conectará la caja. El firmware todavía no está hecho; la parte de Pasele ya está lista y se prueba sin hardware.

## Piezas

| Pieza | Función |
| --- | --- |
| Celular con la PWA `/kiosko/<caja>` | Pegado a la caja. Muestra el QR de $0.01 y la pantalla de «Caja abierta» |
| Microcontrolador con WiFi (por ejemplo, ESP32) | Pregunta a Pasele si debe abrir y activa la chapa |
| Chapa: relé más solenoide o servo | Abre la tapa durante un par de segundos |

El celular y el microcontrolador **no se hablan entre sí**. Los dos hablan con Pasele, por eso la caja funciona aunque se cambie el celular.

## Protocolo

Cada ~2 segundos el microcontrolador hace:

```
POST https://<tu-pasele>/api/devices/<deviceId>/unlock
webhook-id:        msg_<uuid nuevo>
webhook-timestamp: <segundos Unix>
webhook-signature: v1,<HMAC-SHA256 en base64>
Content-Type: application/json

{"deviceId":"<deviceId>"}
```

La firma es [Standard Webhooks](https://www.standardwebhooks.com/): HMAC-SHA256 con `DEVICE_SECRET` (`whsec_<base64>`) sobre `"<webhook-id>.<webhook-timestamp>.<cuerpo>"`.

| Respuesta | Qué hacer |
| --- | --- |
| `200 {"open": []}` | Nada |
| `200 {"open": ["asset_caja"]}` | Activar el relé 2 s. Esa apertura **ya se consumió**: no vuelve a llegar |
| `401` firma inválida · `409` petición repetida | Revisar `DEVICE_SECRET` y el reloj del dispositivo (máximo 5 minutos de desfase) |
| Sin respuesta | Reintentar; el pago no se pierde, la apertura espera hasta 5 minutos |

Garantías del lado de Pasele: **un pago = una apertura**, cada `webhook-id` se acepta una sola vez y una apertura vencida no se entrega.

## Lo que ya se puede probar sin hardware

`App/scripts/device-poll.mjs` hace exactamente lo mismo que hará el firmware:

```powershell
$env:DEVICE_SECRET = "<el de App/.env>"
node App/scripts/device-poll.mjs dev_caja_01 http://127.0.0.1:3456
```

Imprime `ABRIR asset_caja` cuando alguien paga. Ahí el firmware activaría el relé.

## Pendiente para el firmware

- Cliente HTTPS con validación del certificado (sin `setInsecure`).
- Firma HMAC-SHA256 y reloj sincronizado por NTP.
- Pulso al relé con un tiempo máximo, para no dejar la chapa energizada.
- Sensor de tapa cerrada (opcional): hoy Pasele no sabe si la tapa llegó a abrirse.
- `DEVICE_SECRET` fuera del código, en la memoria protegida del microcontrolador.

## Aviso inmediato por AWS IoT

Cuando un pago deja el casillero abierto (o el rostro coincide), Pasele publica `{"nudge":true}` en
`pasele/devices/<id>/nudge`. La caja, suscrita por MQTT, hace su consulta firmada de inmediato en lugar de
esperar su turno. El mensaje no abre nada: la apertura sigue entregándose una sola vez en la consulta firmada.
Se activa con `IOT_ENDPOINT`, `IOT_REGION`, `IOT_PUBLISH_ACCESS_KEY_ID` e `IOT_PUBLISH_SECRET_ACCESS_KEY`
(usuario de IAM con solo `iot:Publish` sobre `pasele/devices/*`). Sin ellas, o si AWS falla, la caja
consulta sola cada 30 s (MQTT arriba) o 3 s (MQTT caído).

La ruta `unlock` lee primero y escribe poco: "visto por última vez" se guarda como máximo una vez por minuto,
los nonces vencidos se limpian de vez en cuando y, si no hay aperturas pendientes, no se toca nada más.
