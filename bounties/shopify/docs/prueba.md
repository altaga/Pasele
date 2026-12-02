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

# Sin llave de comercio: 401
Invoke-WebRequest -Method POST -Uri "$API/charges" -ContentType "application/json" -Body '{"amount":1,"orderId":"5001"}' -UseBasicParsing

# Con llave de comercio (pshp_live_…) pero sin PEY_API_KEY en el gateway local: 503 explícito
$h = @{ Authorization = "Bearer $env:PASELE_API_KEY" }
Invoke-WebRequest -Method POST -Uri "$API/charges" -Headers $h -ContentType "application/json" -Body '{"amount":1,"orderId":"5001","shop":"mi-tienda.myshopify.com"}' -UseBasicParsing
```

Para emitir una llave de comercio local contra DynamoDB Local (la tabla `pasele-shopify-ApiKeys` la crea `dynamodb-init`):

```bash
docker run --rm --add-host=host.docker.internal:host-gateway -v "<repo>/bounties/shopify/ops:/ops" -w /ops \
  -e AWS_ENDPOINT_URL=http://host.docker.internal:8000 -e AWS_ACCESS_KEY_ID=local -e AWS_SECRET_ACCESS_KEY=local \
  -e AWS_DEFAULT_REGION=us-east-1 -e API_KEYS_TABLE=pasele-shopify-ApiKeys \
  python:3.12-slim sh -c "pip install -q boto3 && python keys.py issue --label 'Prueba local'"
```

Copia la llave que muestra (`pshp_live_…`) a `PASELE_API_KEY` en el entorno de `shopify-ui` antes de `docker compose up`. No la guardes en archivos del repo.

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

## Verificación automatizada (Python + Node BFF)

Los tests cubren la firma Standard Webhooks, el rechazo de firmas inválidas, la idempotencia atómica de cobros (`Idempotency-Key` / `orderId`: `200` + `Idempotent-Replayed: true`, `409` si cambia el monto, liberación del claim si Pey falla), la deduplicación por `transactionId` y los controles del BFF (HMAC de cumplimiento, Session Token JWT HS256, anti-SSRF, CSP, CSRF `Sec-Fetch-Site`, rate limit `429` y fail-closed `503`):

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

- `PASELE_API_KEY`: llave `pshp_live_…` (obligatoria para `/api/charges*`; sin ella responde `503`).
- `API_BASE_URL`: URL del backend (`https://` en producción; bloquea IPs privadas y `169.254.0.0/16`).
- `ALLOW_HTTP_DEV`: `true` únicamente en desarrollo local con hosts locales (`127.0.0.1`, `localhost`, `shopify-api`, `host.docker.internal`).
- `SHOPIFY_API_SECRET`: secreto del app para verificar `X-Shopify-Hmac-Sha256` en `POST /webhooks/shopify/compliance` (sin él responde `503`). El endpoint devuelve `200` sin lógica de borrado porque la app no guarda PII de compradores.

### Alcance de pruebas y límites

- **Pendiente de llave real de Pey:** las pruebas de QR y pago de extremo a punta contra Pey real todavía no se han ejecutado.
- **No implementado:** flujo de instalación OAuth de Shopify y extensión nativa de Shopify Payments (`payments.offsite.render` / mTLS / Payments Apps API). `shopify.app.toml` es una plantilla sin `client_id` y sin validar con Shopify CLI.

## Opción B · CDK en AWS

1. `cd bounties/shopify/infra` → venv → `pip install -r requirements.txt`
2. Vendor deps en cada carpeta de lambda (`pip install -r requirements.txt -t .`)
3. `cdk deploy` → anotar `ApiUrl` / `WebhookUrl`
4. Cargar la llave de Pey y el `whsec_` en Secrets Manager (`PeyApiKeySecretName`, `PeyWebhookSecretName` del output): `aws secretsmanager put-secret-value --secret-id <nombre> --secret-string "<valor>"`
5. Emitir la llave de comercio: `python bounties/shopify/ops/keys.py issue --label "Tienda"` con `API_KEYS_TABLE=pasele-shopify-ApiKeys`
6. `shopify-app/.env`: `API_BASE_URL=<ApiUrl>` y `PASELE_API_KEY=pshp_live_…` → `npm start`

## Checklist

- [ ] Health 200
- [ ] `POST /charges` sin llave de comercio → `401`; con llave de WordPress (`psl_`) → `401`
- [ ] Llave revocada (`keys.py revoke`) → `401`
- [ ] Cobro de otro comercio: `GET /charges/{id}` → `404`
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
| 401 desde UI | `PASELE_API_KEY` ausente, revocada o de otro producto (`psl_`) |
| 503 desde UI | `PASELE_API_KEY` no configurada en el BFF |
| 503 al crear cobro | Falta la llave de Pey (secreto `PEY_SECRET_ID` en AWS, o `PEY_API_KEY` en local) |
| 503 en webhook | Falta el `whsec_` (secreto `PEY_WEBHOOK_SECRET_ID` en AWS, o `PEY_WEBHOOK_SECRET` en local) |
| 401 en webhook | Firma inválida o reloj desfasado |
| unlock 409 | Cobro aún `pending` |
| tablas vacías | `dynamodb-init` no terminó |
