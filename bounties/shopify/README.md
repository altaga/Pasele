# Pasele × Shopify — Cobro CoDi / casillero

> **Hackatón México 2026 · Bounty Shopify ($60,000 MXN + kit MAX)**  
> Merchant Shopify cobra con CoDi (API Pey). Al confirmarse el pago se emite un token de casillero / fulfillment.

Humans: este README. Agentes: [`docs/arquitectura.md`](./docs/arquitectura.md) + [`docs/prueba.md`](./docs/prueba.md).

## Clasificación oficial Shopify (2026)

En Shopify existen **5 targets oficiales de `payments_extension`**: `payments.offsite.render` (el que correspondería a un CoDi QR dentro del checkout nativo), `payments.credit-card.render`, `payments.custom-credit-card.render`, `payments.custom-onsite.render` y `payments.redeemable.render`.

- **Ruta entregada para el hackatón (operativa hoy):** app BFF independiente (`shopify-app/server.js`) con llave de comercio propia (`pshp_live_…`) + backend serverless AWS (`infra/` + `lambdas/`). Incluye verificación real de webhooks de cumplimiento (`/webhooks/shopify/compliance`, HMAC-SHA256) y verificador de Session Tokens JWT HS256 (`lib/shopify-auth.js`). No incluye flujo de instalación OAuth: el comercio pega su llave `pshp_` en `.env`.
- **Ruta Payments Partner (NO implementada):** integrar `payments.offsite.render` y la Payments Apps GraphQL API (`paymentSessionResolve` / `paymentSessionReject`) en el checkout nativo de Shopify requiere aprobación oficial de Shopify Payments Partner + **mTLS** con la CA de Shopify. Ese flujo no está construido en este entregable.

## Qué entrega

| Pieza | Descripción |
| --- | --- |
| Backend | CDK + Lambda Python 3.12 + HTTP API (con throttling) + DynamoDB (`Charges`, `ProcessedWebhooks`, `ApiKeys`, `Idempotency`) + Secrets Manager |
| App BFF | Express endurecido (CSP estricta sin inline, CSRF `Sec-Fetch-Site`, rate limit, anti-SSRF, HMAC webhooks cumplimiento Shopify, Session Token JWT HS256) + UI es-MX accesible (OKLCH, WCAG 2.2 AA) |
| Plantilla de manifiesto | `shopify-app/shopify.app.toml` (plantilla sin `client_id`, pendiente de validar con Shopify CLI cuando el comercio la registre en Partner Dashboard) |
| Pey | Crear QR CoDi (idempotente por `Idempotency-Key` / `orderId`) + webhook `codi.qr.payment_received` (Standard Webhooks, idempotente) |

> **Alcance y estado de verificación:** la prueba de extremo a punta contra Pey real (generación de QR y confirmación por webhook real) queda pendiente hasta cargar una API key real de Pey. El webhook `/webhooks/shopify/compliance` devuelve `200` tras verificar el HMAC sin lógica de borrado porque esta app no almacena PII de compradores.

IP (§15): solo el subtree `bounties/shopify/`. Independiente del MVP Next.js y de WordPress.

## Arranque rápido (Docker, sin installs globales)

```bash
docker compose -f bounties/local/docker-compose.yml up --build
```

- UI: http://127.0.0.1:3457  
- API: http://127.0.0.1:4101/health  

Detalle: [`../local/README.md`](../local/README.md) · [`docs/prueba.md`](./docs/prueba.md)

## Deploy AWS (CDK)

```bash
cd bounties/shopify/infra
python -m venv .venv
# Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Vendor deps por lambda (PowerShell)
cd ../lambdas
foreach ($d in "create_charge","webhook_pey","get_status","unlock") {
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
2. **Llave del comercio Shopify** (`pshp_live_…`), emitida con el CLI y guardada solo como hash SHA-256:
   ```bash
   set API_KEYS_TABLE=pasele-shopify-ApiKeys   # PowerShell: $env:API_KEYS_TABLE=...
   python bounties/shopify/ops/keys.py issue --label "Tienda principal"
   ```
   La llave en claro se muestra una sola vez. Para revocarla: `python bounties/shopify/ops/keys.py revoke --key pshp_live_...`.
3. **Shopify app (BFF)**: en `shopify-app/.env` define `API_BASE_URL=<ApiUrl>` y `PASELE_API_KEY=pshp_live_...`.

Sin llave de Pey, los cobros responden `503`; sin `whsec_`, el webhook responde `503`. Sin `PASELE_API_KEY` válida, el BFF responde `503`. No hay modo simulado.

La API no tiene CORS: el único cliente es el BFF del comercio (servidor a servidor), así que el navegador no llama a la API directamente.

### App local apuntando a AWS

```bash
cd bounties/shopify/shopify-app
cp .env.example .env   # API_BASE_URL = ApiUrl
npm install
npm start              # :3457
```

## API

| Método | Ruta | Descripción |
| --- | --- | --- |
| `POST` | `/charges` | Crea cobro + QR (`amount` en MXN) |
| `GET` | `/charges/{chargeId}` | Estado |
| `POST` | `/charges/{chargeId}/unlock` | Token casillero |
| `POST` | `/webhooks/pey` | Callback Pey (firma Standard Webhooks, sin llave de comercio) |

Las rutas de `/charges` exigen `Authorization: Bearer pshp_live_…`. Un cobro solo es visible para el comercio que lo creó; otro comercio recibe `404`, igual que si no existiera.

## Documentación

| Doc | Contenido |
| --- | --- |
| [`docs/RETO.md`](./docs/RETO.md) | Contexto del bounty y criterios |
| [`docs/arquitectura.md`](./docs/arquitectura.md) | Diseño, datos, seguridad |
| [`docs/prueba.md`](./docs/prueba.md) | Smoke UI / curl / checklist |

## Estructura

```
bounties/shopify/
├── README.md
├── docs/
├── infra/                 # CDK
├── lambdas/               # Handlers Python
└── shopify-app/           # Express + public/index.html
```

## Decisiones

- DynamoDB on-demand + GSI por `peyQrId` / `numRef`
- Tabla de webhooks con TTL (idempotencia)
- Sin modo simulado: el pedido pasa a `paid` solo con el webhook firmado de Pey.
- Autenticación por llave de comercio propia de Shopify (`pshp_`), independiente de la de WordPress (`psl_`). Solo se guarda el SHA-256.
- Prefijos `pasele-shopify-*` (cero overlap con WP)
