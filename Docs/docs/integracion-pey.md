# Integración Pey

Docs oficiales: https://docs.pey.mx/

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
