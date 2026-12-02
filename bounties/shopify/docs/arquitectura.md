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
| `infra/` | CDK Python: HTTP API, 4 Lambdas, 2 tablas, IAM |
| `lambdas/*` | Handlers Python 3.12 (copia local de `ddb`/`pey`/`response` por asset) |
| `shopify-app/` | UI + BFF Express (no expone secretos Pey al browser) |
| `local/` (repo) | DynamoDB Local + mismo código Lambda vía FastAPI |

## Modelo de datos

**Tabla `pasele-shopify-Charges`** (PK `chargeId`)

| Campo | Uso |
| --- | --- |
| `amount` | MXN (Decimal) |
| `numRef` | Referencia 6 dígitos · GSI |
| `peyQrId` | Id QR Pey · GSI |
| `status` | `pending` → `paid` → `unlocked` |
| `qrString` | Payload CoDi devuelto por Pey |
| `unlockToken` | Token de casillero |
| `transactionId` | Idempotencia de pago |

**Tabla `pasele-shopify-ProcessedWebhooks`** (PK `transactionId`, TTL 7d)

Evita procesar dos veces el mismo pago Pey.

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
- Autenticación del comercio: llave `pshp_live_<43>` emitida con `ops/keys.py`. Solo se guarda el SHA-256 en `pasele-shopify-ApiKeys` (PK `keyHash`, campo `revoked`, `tenantId`). Sin llave válida → `401`; llave revocada → `401`.
- Autorización por objeto (BOLA): cada cobro guarda `tenantId`. Otro comercio recibe `404`, idéntico a "no existe". `get_status` no devuelve el token de desbloqueo; solo `unlock` lo entrega, y solo tras `paid`.
- El browser habla con Express; Express llama al API con `Authorization: Bearer` desde `PASELE_API_KEY` (solo en servidor). Sin `PASELE_API_KEY` válida responde `503`.
- Webhook: firma Standard Webhooks siempre. Sin `whsec_` responde `503`; firma inválida `401`.
- No hay modo simulado: un cobro solo pasa a `paid` con el webhook firmado.
- CORS: retirado. La API no tiene `Access-Control-Allow-Origin`; el único cliente es el BFF servidor a servidor.
- Pendiente antes de producción: idempotencia por pedido en `create_charge` (WordPress ya la tiene con `ORDER#`); hoy un reintento del mismo `orderId` crea un QR nuevo.

## Separación de IP

Prefijos `pasele-shopify-*`. Cero imports hacia `bounties/wordpress` o al app Next.js.
