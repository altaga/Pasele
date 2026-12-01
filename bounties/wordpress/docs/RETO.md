# Reto WordPress / WooCommerce — Pasele CoDi

## Descripción

Plugin **WooCommerce** que acepta **CoDi (QR Banxico)** vía **API de Pey**, con backend serverless obligatorio del bounty.

1. Cliente elige «Pago con CoDi (QR)»
2. Plugin → `POST /charges` → QR en thank-you
3. Escaneo bancario (o simulación)
4. Webhook `codi.qr.payment_received` → DynamoDB `paid`
5. Polling AJAX → pedido pagado
6. Opcional: código de casillero (`/unlock`)

## Stack obligatorio

| Pieza | Tecnología |
| --- | --- |
| Infra | AWS CDK · stack `PaseleWpBountyStack` |
| Backend | Lambda + API Gateway · Python 3.12 |
| Datos | DynamoDB `pasele-wp-charges` |
| Tienda | Plugin GPL-2.0+ · PHP 8.1+ · WC 7+ |
| Pagos | Pey CoDi + Standard Webhooks |

Detalle: [`arquitectura.md`](./arquitectura.md) · prueba: [`prueba.md`](./prueba.md).

## Endpoints

| Método | Ruta | Lambda |
| --- | --- | --- |
| `POST` | `/charges` | `create_charge` |
| `GET` | `/charges/{chargeId}` | `get_status` |
| `POST` | `/charges/{chargeId}/mock-pay` | `mock_pay` |
| `POST` | `/charges/{chargeId}/unlock` | `unlock` |
| `POST` | `/webhook/pey` | `webhook_pey` |

## DynamoDB (single-table)

| Registro | PK | SK |
| --- | --- | --- |
| Cargo | `CHARGE#<uuid>` | `META` |
| Unlock | `CHARGE#<uuid>` | `UNLOCK` |
| Webhook | `WEBHOOK#<txnId>` | `META` |

GSI: `GSI-NumRef`, `GSI-PeyQrId`.

## Vs Shopify

| | Shopify | WordPress |
| --- | --- | --- |
| Stack | `pasele-shopify` | `pasele-wp-bounty` |
| Tabla | `pasele-shopify-Charges` | `pasele-wp-charges` |
| Frontend | App Express | `WC_Payment_Gateway` |
| Código compartido | Ninguno | Ninguno |

## Criterios cubiertos

| Criterio | Evidencia |
| --- | --- |
| CoDi + Pey | QR → webhook → pedido pagado |
| Impacto | Cualquier Woo MXN puede cobrar CoDi |
| Ejecución | CDK, Lambda, HPOS, AJAX con nonce |
| UX | Thank-you con QR, estados y código legible |
| Originalidad | Unlock de casillero Pasele post-pago |

## Estado

- [x] CDK + Lambdas + plugin 1.1.0
- [x] Mock + Docker local
- [x] Docs ES completas
- [ ] Publicación WordPress.org (fuera de alcance del hackatón)
