# Guía de prueba — CoDi Gateway para Shopify

No hay modo simulado. Un cobro pasa a `paid` solo cuando el webhook firmado de Pey llega al backend. Sin llave de Pey real, esta guía verifica la estructura, las validaciones y los errores explícitos; el pago QR de extremo a punta requiere tu llave.

## Opción A · Solo Docker

```bash
docker compose -f bounties/local/docker-compose.yml up --build
```

| Superficie | URL |
| --- | --- |
| UI Shopify BFF | http://127.0.0.1:3457 |
| API health | http://127.0.0.1:4101/health |

### Smoke por PowerShell

```powershell
$API = "http://127.0.0.1:4101"
Invoke-RestMethod -Uri "$API/health"

# Sin llave de comercio: 401
Invoke-WebRequest -Method POST -Uri "$API/charges" -ContentType "application/json" -Body '{"amount":1,"orderId":"5001"}' -UseBasicParsing

# Con llave de comercio (cgshp_live_…) pero sin PEY_API_KEY en local: 503 explícito
$h = @{ Authorization = "Bearer $env:MERCHANT_API_KEY" }
Invoke-WebRequest -Method POST -Uri "$API/charges" -Headers $h -ContentType "application/json" -Body '{"amount":1,"orderId":"5001","shop":"mi-tienda.myshopify.com"}' -UseBasicParsing
```

Para emitir una llave de comercio local contra DynamoDB Local:

```bash
docker run --rm --add-host=host.docker.internal:host-gateway -v "<repo>/bounties/shopify/ops:/ops" -w /ops \
  -e AWS_ENDPOINT_URL=http://host.docker.internal:8000 -e AWS_ACCESS_KEY_ID=local -e AWS_SECRET_ACCESS_KEY=local \
  -e AWS_DEFAULT_REGION=us-east-1 -e API_KEYS_TABLE=codi-shopify-ApiKeys \
  python:3.12-slim sh -c "pip install -q boto3 && python keys.py issue --label 'Prueba local'"
```

Copia la llave (`cgshp_live_…`) a `MERCHANT_API_KEY` en el entorno de `shopify-ui`. No la guardes en archivos del repo.

Validaciones que deben responder `400`:

- `amount` ≤ 0, no numérico, con más de 2 decimales o mayor a 100000 MXN.
- `orderId` con caracteres fuera de `A-Za-z0-9._-` o de más de 64 caracteres.
- `shop`, si se envía, debe ser un dominio `<tienda>.myshopify.com`.

## Pago real (requiere llave de Pey)

1. `POST /charges` → `201` con `chargeId`, `qrString`, `numRef`, `peyQrId`.
2. Escanear el QR con una app bancaria CoDi en MXN.
3. Pey envía `codi.qr.payment_received` a `POST /webhooks/pey` con firma Standard Webhooks.
4. `GET /charges/{chargeId}` → `status = paid` y `transactionId`.

## Verificación automatizada (Python + Node BFF)

```bash
# Backend Python + integración DynamoDB Local
docker run --rm --add-host=host.docker.internal:host-gateway -v "<repo>:/repo" -w /repo \
  -e AWS_ENDPOINT_URL=http://host.docker.internal:8000 -e AWS_ACCESS_KEY_ID=local -e AWS_SECRET_ACCESS_KEY=local \
  python:3.12-slim sh -c "pip install -q -r bounties/shopify/lambdas/webhook_pey/requirements.txt && python -m unittest discover -s bounties/shopify/tests -p 'test_*.py' -v"

# App BFF Node (8 pruebas)
docker run --rm -v "<repo>/bounties/shopify/shopify-app:/app" -w /app node:22-alpine \
  sh -c "npm install --no-audit --no-fund -s && npm test"
```

### Variables de entorno del BFF (`shopify-app/.env`)

- `MERCHANT_API_KEY`: llave `cgshp_live_…` (obligatoria para `/api/charges*`; sin ella responde `503`).
- `API_BASE_URL`: URL del backend (`https://` en producción; bloquea IPs privadas y `169.254.0.0/16`).
- `ALLOW_HTTP_DEV`: `true` únicamente en desarrollo local con hosts locales.
- `SHOPIFY_API_SECRET`: secreto del app para verificar `X-Shopify-Hmac-Sha256` en `POST /webhooks/shopify/compliance` (sin él responde `503`). Devuelve `200` sin lógica de borrado porque la app no guarda PII de compradores.

### Alcance de pruebas y límites

- **Pendiente de llave real de Pey:** las pruebas de QR y pago de extremo a punta contra Pey real todavía no se han ejecutado.
- **No implementado:** flujo OAuth de Shopify y extensión nativa de Shopify Payments (`payments.offsite.render` / mTLS / Payments Apps API). `shopify.app.toml` es una plantilla sin `client_id` y sin validar con Shopify CLI.

## Opción B · CDK en AWS

1. `cd infra` → venv → `pip install -r requirements.txt`
2. Vendor deps en `lambdas/create_charge`, `lambdas/webhook_pey`, `lambdas/get_status`
3. `cdk deploy` → anotar `ApiUrl` / `WebhookUrl`
4. Cargar la llave de Pey y el `whsec_` en Secrets Manager (`PeyApiKeySecretName`, `PeyWebhookSecretName`)
5. Emitir la llave de comercio: `python ops/keys.py issue --label "Tienda"` con `API_KEYS_TABLE=codi-shopify-ApiKeys`
6. `shopify-app/.env`: `API_BASE_URL=<ApiUrl>` y `MERCHANT_API_KEY=cgshp_live_…` → `npm start`

## Checklist

- [ ] Health 200
- [ ] `POST /charges` sin llave de comercio → `401`; con prefijo ajeno → `401`
- [ ] Llave revocada (`keys.py revoke`) → `401`
- [ ] Cobro de otro comercio: `GET /charges/{id}` → `404`
- [ ] Crear cobro sin llave de Pey → `503`
- [ ] Validaciones de monto, `orderId` y `shop` → `400`
- [ ] Con llave real: QR visible y payload no vacío
- [ ] Webhook con firma válida marca `paid`; firma inválida → `401`
- [ ] Segundo webhook con mismo `transactionId` → `duplicate`
