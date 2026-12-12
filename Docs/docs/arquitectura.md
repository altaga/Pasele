# Arquitectura Pasele Web

## Capas

- **UI (Next.js App Router):** `/` (cajas), `/kiosko` (PWA del celular junto a la caja), `/entregas` y `/entregas/[id]` (cobro contra entrega, solo operador), `/ops` (operador)
- **API:** cobros Pey, webhook, verificación y registro facial, entregas, sesión de operador, controlador de chapa, eventos
- **Persistencia:** PostgreSQL + Prisma (Docker en local; una base gestionada en Vercel)
- **Rostros:** Amazon Rekognition desde el servidor ([rekognition.md](./rekognition.md))

## Los tres demos

| Demo | Qué hace | Dónde |
| --- | --- | --- |
| 1. Caja | El celular muestra el QR de $0.01; al pagar, la caja se abre | `/kiosko/asset_caja` |
| 2. Caja valiosa | Primero confirma la cara de la persona autorizada; solo si coincide aparece el QR y, al pagar, abre | `/kiosko/asset_caja_valiosa` |
| 3. Contra entrega | El repartidor cobra con CoDi; desde cierto monto primero se confirma la cara de quien recibe y luego aparece el QR | `/entregas` |

<table>
  <tr>
    <td><img src="../img/kiosko-lista.png" alt="Lista de cajas en el celular" width="220"></td>
    <td><img src="../img/kiosko-caja-pago.png" alt="Caja de solo pago" width="220"></td>
    <td><img src="../img/kiosko-caja-valiosa.png" alt="Caja valiosa con rostro" width="220"></td>
  </tr>
</table>

Así se ven en el celular: la lista de cajas, la caja de solo pago y la caja valiosa, que empieza por el rostro.

Una entrega es un casillero lógico de tipo `delivery`: no tiene chapa, no vence después del pago y termina en `delivered` cuando el repartidor la confirma.

## Estados de un casillero

`locked` → (`awaiting_face`) → `awaiting_payment` → `unlocked` → `locked`. Con verificación, el rostro se valida primero y el QR de Pey solo se genera si coincide; sin ella, el casillero pasa directo a `awaiting_payment`. En una caja, cada estado distinto de `locked` tiene fecha límite.
En una entrega, tras el pago no hay fecha límite y el estado final es `delivered`.

```mermaid
stateDiagram-v2
  [*] --> locked
  locked --> awaiting_face: casillero con verificación
  locked --> awaiting_payment: sin verificación
  awaiting_face --> awaiting_payment: rostro coincide
  awaiting_payment --> unlocked: pago confirmado
  unlocked --> locked: cierre o vencimiento
  unlocked --> delivered: entrega confirmada
```

Las flechas que salen de `unlocked` dependen del tipo: una caja vuelve a `locked` y una entrega termina en `delivered`.

## Quién puede hacer qué

| Actor | Identificación | Puede |
| --- | --- | --- |
| Titular | Cookie `__Host-` creada al generar el cobro | Ver su QR, verificar su rostro, cerrar su casillero |
| Operador | Contraseña → cookie `__Host-` | Registrar y borrar rostros, cerrar casilleros, ver eventos |
| Chapa | Firma Standard Webhooks con `DEVICE_SECRET` | Recoger aperturas pendientes ([iot-caja.md](./iot-caja.md)) |
| Repartidor | Es operador y el mismo teléfono que generó el cobro | Cobrar una entrega y confirmarla |
| Pey | Firma Standard Webhooks | Confirmar pagos |

## Límites conocidos

- **Sin prueba de vida:** Rekognition compara rostros pero no distingue una cara real de una foto de esa cara. El siguiente paso es Rekognition Face Liveness.
- En contra entrega, la cara se compara con la foto que se tomó al crear el pedido; no se valida ninguna credencial oficial.
- El límite de peticiones vive en memoria de cada instancia: en Vercel hay varias, así que es una barrera parcial. La seguridad no depende de él (el cobro y la apertura están protegidos en la base de datos).
