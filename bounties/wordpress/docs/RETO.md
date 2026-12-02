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
| Tienda | Plugin GPL-2.0+ · WordPress 6.5+ · PHP 8.1+ · WooCommerce 8.5+ · HPOS · Checkout Blocks |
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

- [x] Backend: `whoami`, cobros idempotentes, unlock, webhook firmado, validación de entrada, ownership, throttling y PITR
- [x] Plugin 1.3.0: `WC_Payment_Gateway` + integración Checkout Blocks (`AbstractPaymentMethodType` + JS `registerPaymentMethod`), HPOS, `Requires Plugins: woocommerce`, cifrado libsodium, reconciliación Action Scheduler, `wp_safe_remote_*`, política de privacidad, ZIP (`dist/pasele-codi-1.3.0.zip`)
- [x] Verificado en WordPress 6.7.2 + WooCommerce 9.8.5 local: registro en `WC_Payment_Gateways`, registro en `PaymentMethodRegistry` de Checkout Blocks, compatibilidad HPOS y Blocks declarada, fail-closed sin llave de comercio
- [x] Pruebas Python WordPress: 28 (motor, contrato 2026 del plugin, firma de webhook; integración con DynamoDB Local)
- [x] Lint PHP (9 archivos) y JS
- [ ] Cobro real de extremo a punta con llave de Pey (pendiente de credenciales reales de Pey)
- [ ] Prueba de checkout completa en navegador (crear pedido → QR → webhook real → pedido pagado)
- [ ] Publicación en WordPress.org (fuera de alcance del hackatón)
