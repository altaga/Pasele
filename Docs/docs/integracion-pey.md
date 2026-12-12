# Integración Pey

Docs oficiales: https://docs.pey.mx/

El cobro sigue siempre el mismo camino: Pasele crea el QR, la persona paga desde su banco y Pey avisa con un webhook firmado. Solo entonces Pasele autoriza la apertura.

```mermaid
sequenceDiagram
  participant C as Celular
  participant P as Pasele Web
  participant Y as Pey
  participant B as Banco de la persona
  C->>P: pedir cobro
  P->>Y: POST /codi/qr
  Y-->>P: QR CoDi
  P-->>C: QR
  C->>B: paga con CoDi
  B->>Y: pago
  Y->>P: webhook codi.qr.payment_received (firmado)
  P->>P: valida firma y monto
```

El diagrama termina en la validación: la firma del webhook y que el monto pagado sea igual al cobrado son lo que permite una apertura.

## Crear QR

`POST https://api.pey.mx/codi/qr` con `Authorization: Bearer <PEY_API_KEY>`.
Cuerpo: `amount`, `concept`, `expiration`, `numRef`, `metadata`.

## Webhook

- Tipo: `codi.qr.payment_received`
- Endpoint: `POST /api/webhooks/pey`
- Firma: Standard Webhooks (`PEY_WEBHOOK_SECRET`)
- Idempotencia: `ProcessedWebhook` por `transactionId`, en la misma transacción que aplica el pago
- El monto debe coincidir con el del cobro vigente

No hay modo simulado: sin `PEY_API_KEY` y `PEY_WEBHOOK_SECRET` no se generan cobros.
