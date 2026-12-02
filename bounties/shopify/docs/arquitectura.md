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

- Secretos solo en env de Lambda / SSM (nunca en el plugin o el HTML).
- El browser habla con Express; Express llama al API.
- Webhook: firma Standard Webhooks siempre. Sin `PEY_WEBHOOK_SECRET` responde `503`; firma inválida `401`.
- No hay modo simulado: un cobro solo pasa a `paid` con el webhook firmado.
- **Pendiente:** API Gateway tiene CORS con `allow_origins=["*"]` (`infra/stacks/shopify_stack.py`). El navegador no lo necesita porque el BFF es el único cliente; debe retirarse o restringirse antes de producción.

## Separación de IP

Prefijos `pasele-shopify-*`. Cero imports hacia `bounties/wordpress` o al app Next.js.
