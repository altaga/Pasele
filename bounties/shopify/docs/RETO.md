# Reto Shopify — CoDi Gateway para Shopify

## Qué es este entregable

Entregable independiente para el **bounty Shopify** de Hackatón México 2026 ($60,000 MXN + kit MAX).

Permite a un comercio Shopify aceptar **CoDi (QR)** con el API de Pey desplegando el backend en su propia cuenta AWS. Cuando el cliente paga, el webhook firmado de Pey marca el cobro como `paid` y la interfaz muestra el comprobante con `transactionId`.

## Arquitectura (resumen)

```
Shopify App BFF (Express)  →  API Gateway + Lambda  →  Pey /codi/qr
                                   ↕ DynamoDB
                              ← webhook codi.qr.payment_received
```

Detalle: [`arquitectura.md`](./arquitectura.md).

### Componentes

| Componente | Tecnología | Rol |
| --- | --- | --- |
| `infra/` | AWS CDK (Python) | HTTP API, 3 Lambdas, 4 tablas DynamoDB, Secrets Manager |
| `lambdas/create_charge` | Python 3.12 | QR CoDi + idempotencia + persistencia |
| `lambdas/webhook_pey` | Python 3.12 | Firma Standard Webhooks + deduplicación + `paid` |
| `lambdas/get_status` | Python 3.12 | Consulta de estado por comercio |
| `shopify-app/` | Node / Express | UI es-MX + BFF endurecido |

## Integración Pey

- Crear QR: `POST …/codi/qr` (monto en **MXN**)
- Webhook: `codi.qr.payment_received` → `/webhooks/pey`
- Verificación: Standard Webhooks siempre; sin `whsec_` el webhook responde `503` (fail-closed)
- Llave de Pey y `whsec_` en AWS Secrets Manager, cargados por el comercio; nunca en el repo
- Idempotencia: tabla `codi-shopify-Idempotency` (cobros) y `codi-shopify-ProcessedWebhooks` + TTL 7 días (webhooks)
- Sin modo simulado: sin llave de Pey, los cobros responden `503`.

## Estado

- [x] CDK (`CodiShopifyStack`) + 3 Lambdas + 4 tablas DynamoDB (`Charges`, `ProcessedWebhooks`, `ApiKeys`, `Idempotency`) + GSIs + throttling + PITR
- [x] Idempotencia atómica de cobros (`Idempotency-Key` / `orderId`) y deduplicación de webhooks (`ProcessedWebhooks`)
- [x] UI + BFF endurecido (CSP estricta sin inline, CSRF `Sec-Fetch-Site`, rate limit, anti-SSRF, sin modo simulado)
- [x] Autenticación por llave de comercio (`cgshp_`, hash SHA-256, revocable) y aislamiento por comercio
- [x] Sin CORS abierto (la API solo la llama el BFF)
- [x] Webhook de cumplimiento Shopify (`/webhooks/shopify/compliance` con HMAC-SHA256; sin borrado porque no guarda PII) + verificador JWT HS256 de Session Tokens
- [x] Pruebas aisladas: Python + Node BFF
- [ ] Prueba de pago QR de extremo a punta con Pey real (pendiente de API key real de Pey)
- [ ] Flujo de instalación OAuth Shopify (el comercio configura su llave `cgshp_` en el BFF)
- [ ] Extensión nativa Shopify Payments (`payments.offsite.render`, Payments Apps GraphQL API y mTLS — requiere aprobación de Shopify Payments Partner; no implementada)
