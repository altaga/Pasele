# Arquitectura — CoDi Gateway para Shopify

## Objetivo

Permitir que una tienda Shopify cobre con **CoDi (API Pey)** usando un backend serverless desplegado en la cuenta AWS del propio comercio. El entregable es un proyecto independiente.

## Vista general

```mermaid
flowchart LR
  UI["Shopify App BFF<br/>Express :3457"] -->|BFF /api/*| GW["API Gateway HTTP API"]
  GW --> LC["create_charge"]
  GW --> LS["get_status"]
  GW --> LW["webhook_pey"]
  LC --> Pey["API Pey /codi/qr"]
  Pey -->|codi.qr.payment_received| LW
  LC --> DDB[(DynamoDB Charges)]
  LS --> DDB
  LW --> DDB
  LW --> IDEM[(ProcessedWebhooks)]
```

## Componentes

| Pieza | Rol |
| --- | --- |
| `infra/` | CDK Python (`CodiShopifyStack`): HTTP API (con throttling), 3 Lambdas, 4 tablas DynamoDB, Secrets Manager, IAM |
| `lambdas/*` | Handlers Python 3.12 (copia local de `ddb`/`pey`/`response`/`auth`/`config`/`validation` por asset) |
| `shopify-app/` | UI + BFF Express (no expone secretos al navegador) |

## Modelo de datos

**Tabla `codi-shopify-Charges`** (PK `chargeId`, PITR, `RETAIN`)

| Campo | Uso |
| --- | --- |
| `tenantId` | Propietario del cobro (aislamiento BOLA) |
| `amount` | MXN (Decimal) |
| `numRef` | Referencia 6 dígitos · GSI |
| `peyQrId` | Id QR Pey · GSI |
| `status` | `pending` → `paid` |
| `qrString` | Payload CoDi devuelto por Pey |
| `transactionId` | Idempotencia de pago |

**Tabla `codi-shopify-ProcessedWebhooks`** (PK `transactionId`, TTL 7d)

Evita procesar dos veces el mismo pago Pey.

**Tabla `codi-shopify-ApiKeys`** (PK `keyHash`, PITR, `RETAIN`)

Guarda únicamente el hash SHA-256 de cada llave `cgshp_live_…` junto con `tenantId`, `label` y `revoked`.

**Tabla `codi-shopify-Idempotency`** (PK `idempotencyKey`, PITR, `RETAIN`)

Clave `tenantId#<Idempotency-Key|order:orderId>` con transición atómica `creating` → `created`. Si un reintento coincide en monto responde `200` + `Idempotent-Replayed: true`; si el monto difiere responde `409 Conflict`; si Pey falla el claim se libera.

## Contratos HTTP

| Método | Ruta | Notas |
| --- | --- | --- |
| `POST` | `/charges` | Body: `amount` (MXN), `orderId`, `shop`, `concept` |
| `GET` | `/charges/{chargeId}` | Consulta de estado (`pending` → `paid`) |
| `POST` | `/webhooks/pey` | Firma Standard Webhooks obligatoria |

## Seguridad

- Llave de Pey: AWS Secrets Manager (`PEY_SECRET_ID`), cargada por el comercio. El stack no contiene valores. En desarrollo local se usa `PEY_API_KEY` del entorno (credencial real, nunca simulada).
- `whsec_` del webhook: Secrets Manager (`PEY_WEBHOOK_SECRET_ID`). Caché de 300 s por proceso.
- Autenticación del comercio: llave `cgshp_live_<43>` emitida con `ops/keys.py`. Solo se guarda el SHA-256 en `codi-shopify-ApiKeys`. Sin llave válida → `401` (`WWW-Authenticate: Bearer`); llave revocada → `401`.
- Idempotencia de cobros: tabla `codi-shopify-Idempotency` (PK `tenantId#clave`, sin expiración, PITR).
- Autorización por objeto (BOLA): cada cobro guarda `tenantId`. Otro comercio recibe `404`, idéntico a "no existe".
- BFF Express (`shopify-app/server.js`): CSP estricta sin `unsafe-inline`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, defensa CSRF (`Sec-Fetch-Site` + `Content-Type: application/json`), rate limiting en mutaciones (`429` + `Retry-After`), validación anti-SSRF de `API_BASE_URL` (bloquea `169.254.0.0/16` y redes privadas en producción), y fail-closed `503` si falta `MERCHANT_API_KEY`.
- Cumplimiento Shopify 2026: `POST /webhooks/shopify/compliance` verifica `X-Shopify-Hmac-Sha256` sobre cuerpo crudo con `timingSafeEqual` (`customers/data_request`, `customers/redact`, `shop/redact`; fail-closed `503` si falta `SHOPIFY_API_SECRET`). Devuelve `200` sin lógica de borrado porque esta app no almacena PII de compradores. `lib/shopify-auth.js` incluye verificador JWT HS256 de Session Tokens.
- Webhook de Pey: firma Standard Webhooks siempre. Sin `whsec_` responde `503`; firma inválida `401`.
- Sin modo simulado y sin CORS abierto en el API Gateway.
- Alcance respecto a Shopify Payments: este módulo se entrega como **BFF independiente con llave de comercio (`cgshp_`)**, sin flujo OAuth. La extensión nativa de Shopify Payments (`payments.offsite.render`, Payments Apps GraphQL API y mTLS) **no está implementada**.
