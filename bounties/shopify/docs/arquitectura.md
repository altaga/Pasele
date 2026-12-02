# Arquitectura — Bounty Shopify

## Objetivo

Cobrar con CoDi (API Pey) desde una superficie Shopify y, al confirmar el pago, emitir un **token de casillero / fulfillment**. El entregable es independiente del MVP Next.js y del bounty WordPress (§15).

## Vista general

```mermaid
flowchart LR
  UI["Shopify App<br/>Express :3457"] -->|BFF /api/*| GW["API Gateway<br/>o gateway local"]
  GW --> LC["create_charge"]
  GW --> LS["get_status"]
  GW --> LU["unlock"]
  GW --> LW["webhook_pey"]
  LC --> Pey["API Pey /codi/qr"]
  Pey -->|codi.qr.payment_received| LW
  LC --> DDB[(DynamoDB Charges)]
  LS --> DDB
  LU --> DDB
  LW --> DDB
  LW --> IDEM[(ProcessedWebhooks)]
```

## Componentes

| Pieza | Rol |
| --- | --- |
| `infra/` | CDK Python: HTTP API (con throttling), 4 Lambdas, 4 tablas DynamoDB, Secrets Manager, IAM |
| `lambdas/*` | Handlers Python 3.12 (copia local de `ddb`/`pey`/`response`/`auth`/`config`/`validation` por asset) |
| `shopify-app/` | UI + BFF Express (no expone secretos Pey al browser) |
| `local/` (repo) | DynamoDB Local + mismo código Lambda vía FastAPI |

## Modelo de datos

**Tabla `pasele-shopify-Charges`** (PK `chargeId`, PITR, `RETAIN`)

| Campo | Uso |
| --- | --- |
| `tenantId` | Propietario del cobro (aislamiento BOLA) |
| `amount` | MXN (Decimal) |
| `numRef` | Referencia 6 dígitos · GSI |
| `peyQrId` | Id QR Pey · GSI |
| `status` | `pending` → `paid` → `unlocked` |
| `qrString` | Payload CoDi devuelto por Pey |
| `unlockToken` | Token de casillero |
| `transactionId` | Idempotencia de pago |

**Tabla `pasele-shopify-ProcessedWebhooks`** (PK `transactionId`, TTL 7d)

Evita procesar dos veces el mismo pago Pey.

**Tabla `pasele-shopify-ApiKeys`** (PK `keyHash`, PITR, `RETAIN`)

Guarda únicamente el hash SHA-256 de cada llave `pshp_live_…` junto con `tenantId`, `label` y `revoked`.

**Tabla `pasele-shopify-Idempotency`** (PK `idempotencyKey`, PITR, `RETAIN`)

Clave `tenantId#<Idempotency-Key|order:orderId>` con transición atómica `creating` → `created`. Si un reintento coincide en monto responde `200` + `Idempotent-Replayed: true`; si el monto difiere responde `409 Conflict`; si Pey falla el claim se libera.

## Contratos HTTP

| Método | Ruta | Notas |
| --- | --- | --- |
| `POST` | `/charges` | Body: `amount` (MXN), `orderId`, `shop`, `concept` |
| `GET` | `/charges/{chargeId}` | Polling UI |
| `POST` | `/charges/{chargeId}/unlock` | Requiere `paid` |
| `POST` | `/webhooks/pey` | Firma Standard Webhooks si hay secreto |

## Seguridad

- Llave de Pey: AWS Secrets Manager (`PEY_SECRET_ID`), cargada por el comercio. El stack no contiene valores. En desarrollo local se usa `PEY_API_KEY` del entorno (credencial real, nunca simulada).
- `whsec_` del webhook: Secrets Manager (`PEY_WEBHOOK_SECRET_ID`). Cache de 300 s por proceso.
- Autenticación del comercio: llave `pshp_live_<43>` emitida con `ops/keys.py`. Solo se guarda el SHA-256 en `pasele-shopify-ApiKeys` (PK `keyHash`, campo `revoked`, `tenantId`). Sin llave válida → `401` (`WWW-Authenticate: Bearer`); llave revocada → `401`.
- Idempotencia de cobros (estándar Shopify Payments): tabla `pasele-shopify-Idempotency` (PK `tenantId#clave`, sin expiración, PITR). Acepta cabecera `Idempotency-Key` o usa `order:<orderId>`. Reintento con mismo monto → `200` (`Idempotent-Replayed: true`); mismo key con otro monto → `409 Conflict`. Si Pey falla, el claim temporal se libera.
- Autorización por objeto (BOLA): cada cobro guarda `tenantId`. Otro comercio recibe `404`, idéntico a "no existe". `get_status` no devuelve el token de desbloqueo; solo `unlock` lo entrega, y solo tras `paid`.
- BFF Express (`shopify-app/server.js`): CSP estricta sin `unsafe-inline`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, defensa CSRF (`Sec-Fetch-Site` + `Content-Type: application/json`), rate limiting en mutaciones (`429` + `Retry-After`), validación anti-SSRF de `API_BASE_URL` (bloquea `169.254.0.0/16` y redes privadas en producción), y fail-closed `503` si falta `PASELE_API_KEY`.
- Cumplimiento Shopify 2026: `POST /webhooks/shopify/compliance` verifica `X-Shopify-Hmac-Sha256` sobre cuerpo crudo con `timingSafeEqual` (`customers/data_request`, `customers/redact`, `shop/redact`; fail-closed `503` si falta `SHOPIFY_API_SECRET`). Devuelve `200` sin lógica de borrado porque esta app no almacena PII de compradores (solo `chargeId`, monto, referencia CoDi y `orderId`); si en el futuro se almacenara PII, habrá que añadir borrado/exportación real. `lib/shopify-auth.js` incluye verificador JWT HS256 de Session Tokens (bloquea `alg: none`, valida `aud`/`exp`/`dest`/`iss`).
- Webhook de Pey: firma Standard Webhooks siempre. Sin `whsec_` responde `503`; firma inválida `401`.
- No hay modo simulado: un cobro solo pasa a `paid` con el webhook firmado.
- CORS: retirado. La API no tiene `Access-Control-Allow-Origin`; el único cliente es el BFF servidor a servidor.
- Alcance respecto a Shopify Payments: este módulo se entrega como **BFF independiente con llave de comercio (`pshp_`)**, sin flujo de instalación OAuth. La extensión nativa de Shopify Payments (`payments.offsite.render`, Payments Apps GraphQL API `paymentSessionResolve`/`Reject` y mTLS con CA de Shopify) **no está implementada** y requiere aprobación oficial de Shopify Payments Partner. `shopify.app.toml` es una plantilla (sin `client_id`, pendiente de validar con Shopify CLI).

## Separación de IP

Prefijos `pasele-shopify-*`. Cero imports hacia `bounties/wordpress` o al app Next.js.
