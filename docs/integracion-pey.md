# Integración Pey

Docs oficiales: https://docs.pey.mx/

## Crear QR

`POST https://api.pey.mx/codi/qr`  
Header: `Authorization: Bearer <PEY_API_KEY>`

Body típico: `amount`, `concept`, `expiration`, `numRef`, `metadata`.

## Webhook

- Tipo: `codi.qr.payment_received`
- Endpoint app: `POST /api/webhooks/pey`
- Firma: Standard Webhooks (`PEY_WEBHOOK_SECRET`)
- Idempotencia: tabla `ProcessedWebhook` por `transactionId`

## Mock local

Con `MOCK_PAYMENTS=true` (default) o sin `PEY_API_KEY`:

1. Se genera un `qrString` local
2. El botón **Simular pago** marca el cobro como pagado
3. El flujo de unlock/cara es idéntico al real

Para apagar mock:

```
MOCK_PAYMENTS=false
PEY_API_KEY=...
PEY_WEBHOOK_SECRET=...
```

Y expón el webhook con túnel hacia `https://<host>/api/webhooks/pey`.
