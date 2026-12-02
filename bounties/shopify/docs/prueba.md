# Guía de prueba — Bounty Shopify

No hay modo simulado. Un cobro pasa a `paid` solo cuando el webhook firmado de Pey llega al backend. Sin llave de Pey real, esta guía verifica la estructura, las validaciones y los errores explícitos; el pago QR de extremo a extremo requiere tu llave.

## Opción A · Solo Docker

Desde la raíz del repo:

```bash
docker compose -f bounties/local/docker-compose.yml up --build
```

| Superficie | URL |
| --- | --- |
| UI Shopify | http://127.0.0.1:3457 |
| API health | http://127.0.0.1:4101/health |

### Smoke por curl (PowerShell)

```powershell
$API = "http://127.0.0.1:4101"
Invoke-RestMethod -Uri "$API/health"

# Sin PEY_API_KEY en el gateway local: 503 explícito, no un cobro falso
Invoke-RestMethod -Method POST -Uri "$API/charges" `
  -ContentType "application/json" `
  -Body '{"amount":1,"orderId":"5001","shop":"mi-tienda.myshopify.com"}'
```

Validaciones que deben responder `400`:

- `amount` ≤ 0, no numérico, con más de 2 decimales o mayor a 100000 MXN.
- `orderId` con caracteres fuera de `A-Za-z0-9._-` o de más de 64 caracteres.
- `shop`, si se envía, debe ser un dominio `<tienda>.myshopify.com`.

### Smoke por UI

1. Abre la UI → ID de orden + monto MXN → **Generar QR CoDi**.
2. Sin llave de Pey, la UI muestra el error del backend; no aparece ningún QR.
3. Con llave de Pey: el QR aparece y el estado sigue en `pending` hasta el pago real.

## Pago real (requiere llave de Pey)

1. `POST /charges` → `201` con `chargeId`, `qrString`, `numRef`, `peyQrId`.
2. Escanear el QR con una app bancaria CoDi en MXN.
3. Pey envía `codi.qr.payment_received` a `POST /webhooks/pey` con firma Standard Webhooks.
4. `GET /charges/{chargeId}` → `status = paid`.
5. `POST /charges/{chargeId}/unlock` → `unlockToken` no vacío; `status = unlocked`.
6. Un segundo `unlock` devuelve el mismo token.

## Verificación automatizada de firma e idempotencia

Los tests cubren la firma Standard Webhooks, el rechazo de firmas inválidas, la deduplicación por `transactionId` y la transición condicionada, sin enviar eventos falsos a un sistema en ejecución:

```bash
docker run --rm --add-host=host.docker.internal:host-gateway -v "<repo>:/repo" -w /repo python:3.12-slim \
  sh -c "pip install -q -r bounties/wordpress/lambdas/requirements.txt && python -m unittest discover -s bounties/tests -p 'test_*.py'"
```

## Opción B · CDK en AWS

1. `cd bounties/shopify/infra` → venv → `pip install -r requirements.txt`
2. Vendor deps en cada carpeta de lambda (`pip install -r requirements.txt -t .`)
3. `cdk deploy` → anotar `ApiUrl` / `WebhookUrl`
4. Configurar `PEY_API_KEY` y `PEY_WEBHOOK_SECRET` en las Lambdas
5. `shopify-app`: `API_BASE_URL=<ApiUrl>` → `npm start`

## Checklist

- [ ] Health 200
- [ ] Crear cobro sin llave de Pey → `503` (no un cobro falso)
- [ ] Validaciones de monto, `orderId` y `shop` → `400`
- [ ] Con llave real: QR visible y payload no vacío
- [ ] Webhook con firma válida marca `paid`; firma inválida → `401`
- [ ] Segundo webhook con mismo `transactionId` → `duplicate`
- [ ] Unlock emite token solo tras `paid`

## Fallos frecuentes

| Síntoma | Causa probable |
| --- | --- |
| 502 desde UI | API caído o `API_BASE_URL` apunta al host incorrecto en Docker |
| 503 al crear cobro | Falta `PEY_API_KEY` (o `PEY_SECRET_ID` en AWS) |
| 503 en webhook | Falta `PEY_WEBHOOK_SECRET` |
| 401 en webhook | Firma inválida o reloj desfasado |
| unlock 409 | Cobro aún `pending` |
| tablas vacías | `dynamodb-init` no terminó |
