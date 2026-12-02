# Reto WordPress / WooCommerce — Pasele CoDi

## Descripción

Plugin **WooCommerce** que acepta **CoDi (QR Banxico)** vía **API de Pey**, con backend serverless obligatorio del bounty.

1. Cliente elige «Pago con CoDi (QR)».
2. Plugin → `POST /charges` → el backend crea el cobro en Pey y devuelve el QR.
3. El cliente escanea el QR con su app bancaria.
4. Pey envía `codi.qr.payment_received` a `POST /webhook/pey` → el cobro pasa a `paid` en DynamoDB.
5. El plugin ve `paid` (polling AJAX o job de WordPress) → pedido pagado.
6. Opcional: código de casillero (`POST /charges/{id}/unlock`), solo tras el pago.

## Stack obligatorio

| Pieza | Tecnología |
| --- | --- |
| Infra | AWS CDK · stack `PaseleWpBountyStack` |
| Backend | Lambda + API Gateway REST · Python 3.12 |
| Datos | DynamoDB `pasele-wp-charges` |
| Tienda | Plugin GPL-2.0+ · PHP 8.1+ · WooCommerce 7+ · HPOS |
| Pagos | Pey CoDi + Standard Webhooks |

Detalle: [`arquitectura.md`](./arquitectura.md) · prueba: [`prueba.md`](./prueba.md).

## Endpoints

| Método | Ruta | Lambda |
| --- | --- | --- |
| `GET` | `/whoami` | `whoami` |
| `POST` | `/charges` | `create_charge` |
| `GET` | `/charges/{chargeId}` | `get_status` |
| `POST` | `/charges/{chargeId}/unlock` | `unlock` |
| `POST` | `/webhook/pey` | `webhook_pey` |

## DynamoDB (single-table)

| Registro | PK | SK |
| --- | --- | --- |
| Cobro | `CHARGE#<chargeId>` | `META` |
| Claim de pedido | `ORDER#<tenantId>#<orderId>` | `META` |
| Webhook procesado | `WEBHOOK#<transactionId>` | `META` |
| Llave de comercio | `KEY#<sha256>` | `META` |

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
| CoDi + Pey | Cobro creado en Pey → webhook firmado → pedido pagado (requiere llave de Pey real) |
| Impacto | Cualquier WooCommerce en MXN puede cobrar CoDi con su propia cuenta |
| Ejecución | CDK, Lambda, HPOS, AJAX con nonce y clave del pedido |
| UX | Confirmación con QR, estados y código legible |
| Seguridad | Llave de comercio cifrada, fail-closed, ownership por comercio, webhook firmado |
| Originalidad | Código de casillero Pasele post-pago |

## Estado

- [x] Backend: `whoami`, cobros, unlock, webhook firmado, validación de entrada, ownership
- [x] Plugin 1.2.0: pasarela, cifrado de llave, reconciliación por job, hooks, ZIP
- [x] Pruebas Python: 42 (incluye integración con DynamoDB Local)
- [x] Lint PHP y JS
- [ ] Cobro real de extremo a extremo con llave de Pey (pendiente de credenciales)
- [ ] Prueba E2E en WooCommerce real
- [ ] Publicación WordPress.org (fuera de alcance del hackatón)
