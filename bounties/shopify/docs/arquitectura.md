# Arquitectura — Bounty Shopify

## Objetivo

Cobrar con CoDi (API Pey) desde una superficie Shopify y, al confirmar el pago, emitir un **token de casillero / fulfillment**. El entregable es independiente del MVP Next.js y del bounty WordPress (§15).

## Vista general

```mermaid
flowchart LR
  UI["Shopify App<br/>Express :3457"] -->|BFF /api/*| GW["API Gateway<br/>o gateway local"]
  GW --> LC["create_charge"]
  GW --> LS["get_status"]
  GW --> LM["mock_pay"]
  GW --> LU["unlock"]
  GW --> LW["webhook_pey"]
  LC --> Pey["API Pey /codi/qr"]
  Pey -->|codi.qr.payment_received| LW
  LC --> DDB[(DynamoDB Charges)]
  LS --> DDB
  LM --> DDB
  LU --> DDB
  LW --> DDB
  LW --> IDEM[(ProcessedWebhooks)]
```

## Componentes

| Pieza | Rol |
| --- | --- |
| `infra/` | CDK Python: HTTP API, 5 Lambdas, 2 tablas, IAM |
| `lambdas/*` | Handlers Python 3.12 (copia local de `ddb`/`pey`/`response` por asset) |
| `shopify-app/` | UI demo + BFF Express (no expone secretos Pey al browser) |
| `local/` (repo) | DynamoDB Local + mismo código Lambda vía FastAPI |

## Modelo de datos

**Tabla `pasele-shopify-Charges`** (PK `chargeId`)

| Campo | Uso |
| --- | --- |
| `amount` | MXN (Decimal) |
| `numRef` | Referencia 6 dígitos · GSI |
| `peyQrId` | Id QR Pey · GSI |
| `status` | `pending` → `paid` → `unlocked` |
| `qrString` | Payload Banxico / mock |
| `unlockToken` | Token de casillero |
| `transactionId` | Idempotencia de pago |

**Tabla `pasele-shopify-ProcessedWebhooks`** (PK `transactionId`, TTL 7d)

Evita procesar dos veces el mismo pago Pey.

## Contratos HTTP

| Método | Ruta | Notas |
| --- | --- | --- |
| `POST` | `/charges` | Body: `amount` (MXN), `orderId`, `shop`, `concept` |
| `GET` | `/charges/{chargeId}` | Polling UI |
| `POST` | `/charges/{chargeId}/mock-pay` | Solo si `MOCK_PAYMENTS=true` |
| `POST` | `/charges/{chargeId}/unlock` | Requiere `paid` |
| `POST` | `/webhooks/pey` | Firma Standard Webhooks si hay secreto |

## Seguridad

- Secretos solo en env de Lambda / SSM (nunca en el plugin o el HTML).
- El browser habla con Express; Express llama al API.
- Webhook: verificación HMAC salvo modo mock.
- CORS abierto en demo; en producción restringir orígenes Shopify.

## Separación de IP

Prefijos `pasele-shopify-*`. Cero imports hacia `bounties/wordpress` o al app Next.js.
