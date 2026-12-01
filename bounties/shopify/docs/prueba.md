# Guía de prueba — Bounty Shopify

## Opción A · Solo Docker (recomendada)

Desde la raíz del repo:

```bash
docker compose -f bounties/local/docker-compose.yml up --build
```

| Superficie | URL |
| --- | --- |
| UI Shopify | http://127.0.0.1:3457 |
| API health | http://127.0.0.1:4101/health |

### Smoke por UI

1. Abre la UI → ID de orden + monto MXN → **Generar QR CoDi**.
2. **Simular pago** → badge `paid`.
3. **Emitir token de casillero** → aparece `ulk_…`.

### Smoke por curl (PowerShell)

```powershell
$API = "http://127.0.0.1:4101"
$r = Invoke-RestMethod -Method POST -Uri "$API/charges" `
  -ContentType "application/json" `
  -Body '{"amount":1,"orderId":"5001","shop":"demo.myshopify.com"}'
$r | ConvertTo-Json
$id = $r.chargeId
Invoke-RestMethod -Method POST -Uri "$API/charges/$id/mock-pay"
Invoke-RestMethod -Uri "$API/charges/$id"
Invoke-RestMethod -Method POST -Uri "$API/charges/$id/unlock"
```

Criterio de éxito: `status` pasa `pending` → `paid` → `unlocked` y `unlockToken` no vacío.

### Webhook simulado

Tras crear el cobro, usa `peyQrId` / `numRef` del create:

```powershell
$body = @{
  type = "codi.qr.payment_received"
  transactionId = "tx_demo_001"
  codiQrId = $r.peyQrId
  numRef = $r.numRef
  amount = 1
} | ConvertTo-Json
Invoke-RestMethod -Method POST -Uri "$API/webhooks/pey" `
  -ContentType "application/json" -Body $body
```

## Opción B · CDK en AWS

1. `cd bounties/shopify/infra` → venv → `pip install -r requirements.txt`
2. Vendor deps en cada carpeta de lambda (`pip install -r requirements.txt -t .`)
3. `cdk deploy` → anotar `ApiUrl` / `WebhookUrl`
4. Configurar `PEY_*` y `MOCK_PAYMENTS` en Lambdas
5. `shopify-app`: `API_BASE_URL=<ApiUrl>` → `npm start`

## Checklist demo jueces

- [ ] Health 200
- [ ] Create charge ≤ 2 s en mock
- [ ] QR visible / payload no vacío
- [ ] Mock-pay o webhook marca `paid`
- [ ] Unlock emite token
- [ ] Segundo webhook con mismo `transactionId` → `duplicate`

## Fallos frecuentes

| Síntoma | Causa probable |
| --- | --- |
| 502 desde UI | API caído o `API_BASE_URL` apunta al host incorrecto en Docker |
| mock-pay 403 | `MOCK_PAYMENTS=false` |
| unlock 409 | Cobro aún `pending` |
| tablas vacías | `dynamodb-init` no terminó |
