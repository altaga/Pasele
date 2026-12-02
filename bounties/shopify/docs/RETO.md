# Reto Shopify — Pasele CoDi / casillero

## Qué es este entregable

Entregable de **Pasele** para el **bounty Shopify** de Hackatón México 2026 ($60,000 MXN + kit MAX).

Permite a un merchant aceptar **CoDi** con el API de Pey. Cuando el cliente paga, el cargo pasa a `paid` y se puede emitir un **token de desbloqueo** para casillero o fulfillment.

## Arquitectura (resumen)

```
Shopify App (Express)  →  API Gateway + Lambda  →  Pey /codi/qr
                              ↕ DynamoDB
                         ← webhook codi.qr.payment_received
```

Detalle: [`arquitectura.md`](./arquitectura.md).

### Componentes

| Componente | Tecnología | Rol |
| --- | --- | --- |
| `infra/` | AWS CDK (Python) | HTTP API, Lambdas, DynamoDB |
| `lambdas/create_charge` | Python 3.12 | QR CoDi + persistencia |
| `lambdas/webhook_pey` | Python 3.12 | Firma + idempotencia + `paid` |
| `lambdas/get_status` | Python 3.12 | Polling |
| `lambdas/unlock` | Python 3.12 | Token casillero |
| `shopify-app/` | Node / Express | UI es-MX + BFF |

## Integración Pey

- Crear QR: `POST …/codi/qr` (monto en **MXN**)
- Webhook: `codi.qr.payment_received` → `/webhooks/pey`
- Verificación: Standard Webhooks siempre; sin `whsec_` el webhook responde `503` (fail-closed)
- Llave de Pey y `whsec_` en AWS Secrets Manager, cargados por el comercio; nunca en el repo
- Idempotencia: tabla `ProcessedWebhooks` + TTL 7 días
- Sin modo simulado: sin llave de Pey, los cobros responden `503`.

## Flujo de demo

1. Merchant abre la app → orden + monto → QR
2. Cliente paga con su app bancaria CoDi
3. Webhook firmado de Pey → `paid`
4. **Emitir token** → casillero / fulfillment

## Diferencia vs WordPress

| | Shopify | WordPress |
| --- | --- | --- |
| Frontend | Express + HTML | Plugin WooCommerce PHP |
| Prefijo | `pasele-shopify-*` | `pasele-wp-*` |
| Código compartido | Ninguno | Ninguno |

## Criterios del hackatón cubiertos

| Criterio | Cómo |
| --- | --- |
| CoDi + Pey (~30%) | QR → pago → webhook → reacción |
| Impacto (~25%) | Pickup / casillero en México sin fricción de tarjeta |
| Ejecución (~15%) | CDK, Lambda, DynamoDB, idempotencia |
| UX (~15%) | UI es-MX, estados claros, errores explícitos |
| Originalidad (~15%) | Token de casillero post-pago |

## Estado

- [x] CDK + 4 Lambdas + 4 tablas DynamoDB (`Charges`, `ProcessedWebhooks`, `ApiKeys`, `Idempotency`) + GSIs + throttling + PITR
- [x] Idempotencia atómica de cobros (`Idempotency-Key` / `orderId`) y deduplicación de webhooks (`ProcessedWebhooks`)
- [x] UI + BFF endurecido (CSP estricta sin inline, CSRF `Sec-Fetch-Site`, rate limit, anti-SSRF, sin modo simulado)
- [x] Autenticación por llave de comercio (`pshp_`, hash SHA-256, revocable) y aislamiento por comercio
- [x] Sin CORS abierto (la API solo la llama el BFF)
- [x] Webhook de cumplimiento Shopify (`/webhooks/shopify/compliance` con HMAC-SHA256; sin borrado porque no guarda PII) + verificador JWT HS256 de Session Tokens
- [x] Docs ES (README, RETO, arquitectura, prueba)
- [ ] Prueba de pago QR de extremo a punta con Pey real (pendiente de API key real de Pey)
- [ ] Flujo de instalación OAuth Shopify (el comercio configura su llave `pshp_` en el BFF)
- [ ] Extensión nativa Shopify Payments (`payments.offsite.render`, Payments Apps GraphQL API y mTLS — requiere aprobación de Shopify Payments Partner; no implementada)
- [ ] Hardware real de casillero
