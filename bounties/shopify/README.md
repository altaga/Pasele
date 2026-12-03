# CoDi Gateway para Shopify

> **Hackatón México 2026 · Bounty Shopify ($60,000 MXN + kit MAX)**  
> Pasarela serverless de cobros **CoDi (API Pey)** para tiendas Shopify. Proyecto 100% independiente.

Cada comercio despliega el backend en **su propia cuenta AWS** y usa **su propia llave de Pey** en AWS Secrets Manager.

Humans: este README. Agentes: [`docs/arquitectura.md`](./docs/arquitectura.md) + [`docs/prueba.md`](./docs/prueba.md).

## Clasificación oficial Shopify (2026)

En Shopify existen **5 targets oficiales de `payments_extension`**: `payments.offsite.render` (el que correspondería a un CoDi QR dentro del checkout nativo), `payments.credit-card.render`, `payments.custom-credit-card.render`, `payments.custom-onsite.render` y `payments.redeemable.render`.

- **Ruta entregada para el hackatón (operativa hoy):** app BFF independiente (`shopify-app/server.js`) con llave de comercio propia (`cgshp_live_…`) + backend serverless AWS (`infra/` + `lambdas/`). Incluye verificación real de webhooks de cumplimiento (`/webhooks/shopify/compliance`, HMAC-SHA256) y verificador de Session Tokens JWT HS256 (`lib/shopify-auth.js`). No incluye flujo de instalación OAuth: el comercio configura su llave `cgshp_` en `.env`.
- **Ruta Payments Partner (NO implementada):** integrar `payments.offsite.render` y la Payments Apps GraphQL API (`paymentSessionResolve` / `paymentSessionReject`) en el checkout nativo de Shopify requiere aprobación oficial de Shopify Payments Partner + **mTLS** con la CA de Shopify. Ese flujo no está construido en este entregable.

## Qué entrega

| Pieza | Descripción |
| --- | --- |
| Backend | AWS CDK (`CodiShopifyStack`) + Lambda Python 3.12 + HTTP API (con throttling) + DynamoDB (`codi-shopify-Charges`, `ProcessedWebhooks`, `ApiKeys`, `Idempotency`) + Secrets Manager |
| App BFF | Express endurecido (CSP estricta sin inline, CSRF `Sec-Fetch-Site`, rate limit, anti-SSRF, HMAC webhooks cumplimiento Shopify, Session Token JWT HS256) + UI es-MX accesible (OKLCH, WCAG 2.2 AA) |
| Plantilla de manifiesto | `shopify-app/shopify.app.toml` (plantilla sin `client_id`, pendiente de validar con Shopify CLI) |
| Pey | Crear QR CoDi (idempotente por `Idempotency-Key` / `orderId`) + webhook `codi.qr.payment_received` (Standard Webhooks, idempotente) |

> **Alcance y estado de verificación:** la prueba de extremo a punta contra Pey real (generación de QR y confirmación por webhook real) queda pendiente hasta cargar una API key real de Pey. El webhook `/webhooks/shopify/compliance` devuelve `200` tras verificar el HMAC sin lógica de borrado porque esta app no almacena PII de compradores.

## Deploy AWS (CDK)

```bash
cd infra
python -m venv .venv
# Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Vendor deps por lambda (PowerShell)
cd ../lambdas
foreach ($d in "create_charge","webhook_pey","get_status") {
  pip install -r "$d/requirements.txt" -t $d
}
cd ../infra
cdk synth
cdk deploy
```

Salidas: `ApiUrl`, `WebhookUrl`, `PeyApiKeySecretName`, `PeyWebhookSecretName`.

### Configurar el comercio (en su propia cuenta AWS)

1. **Llave de Pey** (en Secrets Manager, nunca en el template ni en el repo):
   ```bash
   aws secretsmanager put-secret-value --secret-id <PeyApiKeySecretName> --secret-string "<llave de Pey>"
   aws secretsmanager put-secret-value --secret-id <PeyWebhookSecretName> --secret-string "whsec_..."
   ```
2. **Llave del comercio Shopify** (`cgshp_live_…`), emitida con el CLI y guardada solo como hash SHA-256:
   ```bash
   set API_KEYS_TABLE=codi-shopify-ApiKeys   # PowerShell: $env:API_KEYS_TABLE="codi-shopify-ApiKeys"
   python ops/keys.py issue --label "Tienda principal"
   ```
   La llave en claro se muestra una sola vez. Para revocarla: `python ops/keys.py revoke --key cgshp_live_...`.
3. **App BFF**: en `shopify-app/.env` define `API_BASE_URL=<ApiUrl>` y `MERCHANT_API_KEY=cgshp_live_...`.

Sin llave de Pey, los cobros responden `503`; sin `whsec_`, el webhook responde `503`. Sin `MERCHANT_API_KEY` válida, el BFF responde `503`. No hay modo simulado.

La API no tiene CORS: el único cliente es el BFF del comercio (servidor a servidor), así que el navegador no llama a la API directamente.

## API

| Método | Ruta | Descripción |
| --- | --- | --- |
| `POST` | `/charges` | Crea cobro + QR (`amount` en MXN, idempotente) |
| `GET` | `/charges/{chargeId}` | Consulta estado del cobro (`pending` → `paid`) |
| `POST` | `/webhooks/pey` | Callback Pey (firma Standard Webhooks, sin llave de comercio) |

Las rutas de `/charges` exigen `Authorization: Bearer cgshp_live_…`. Un cobro solo es visible para el comercio que lo creó; otro comercio recibe `404`.

## Documentación

| Doc | Contenido |
| --- | --- |
| [`docs/RETO.md`](./docs/RETO.md) | Alcance y estado del entregable |
| [`docs/arquitectura.md`](./docs/arquitectura.md) | Diseño, datos y seguridad |
| [`docs/prueba.md`](./docs/prueba.md) | Pruebas automatizadas y smoke |
| [`shopify-app/README.md`](./shopify-app/README.md) | Variables y rutas del BFF |

## Estructura

```
├── README.md
├── docs/
├── infra/                 # CDK (CodiShopifyStack)
├── lambdas/               # create_charge, get_status, webhook_pey, shared
├── ops/keys.py            # emisión/revocación de llaves cgshp_
├── shopify-app/           # Express BFF + UI es-MX
└── tests/                 # suite Python aislada
```
