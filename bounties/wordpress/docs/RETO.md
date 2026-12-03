# Reto WordPress / WooCommerce — CoDi Gateway para WooCommerce

## Descripción

Plugin **WooCommerce** independiente que acepta **CoDi (QR Banxico)** vía **API de Pey**, con backend serverless propio.

1. Cliente elige «Pago con CoDi (QR)» en Checkout clásico o Checkout Blocks.
2. Plugin → `POST /charges` → el backend crea el cobro en Pey y devuelve el QR.
3. El cliente escanea el QR con su app bancaria.
4. Pey envía `codi.qr.payment_received` a `POST /webhook/pey` → el cobro pasa a `paid` en DynamoDB.
5. El plugin ve `paid` (polling AJAX o job de Action Scheduler) → marca el pedido como pagado con `payment_complete()`.

## Stack

| Pieza | Tecnología |
| --- | --- |
| Infra | AWS CDK · stack `CodiWpStack` |
| Backend | Lambda + API Gateway REST · Python 3.12 |
| Datos | DynamoDB `codi-wp-charges` (single-table + PITR) |
| Tienda | Plugin GPL-2.0+ · WordPress 6.5+ · PHP 8.1+ · WooCommerce 8.5+ · HPOS · Checkout Blocks |
| Pagos | Pey CoDi + Standard Webhooks |

Detalle: [`arquitectura.md`](./arquitectura.md) · prueba: [`prueba.md`](./prueba.md).

## Endpoints

| Método | Ruta | Lambda |
| --- | --- | --- |
| `GET` | `/whoami` | `whoami` |
| `POST` | `/charges` | `create_charge` |
| `GET` | `/charges/{chargeId}` | `get_status` |
| `POST` | `/webhook/pey` | `webhook_pey` |

## DynamoDB (single-table)

| Registro | PK | SK |
| --- | --- | --- |
| Cobro | `CHARGE#<chargeId>` | `META` |
| Claim de pedido | `ORDER#<tenantId>#<orderId>` | `META` |
| Webhook procesado | `WEBHOOK#<transactionId>` | `META` |
| Llave de comercio | `KEY#<sha256>` | `META` |

GSI: `GSI-NumRef`, `GSI-PeyQrId`.

## Criterios cubiertos

| Criterio | Evidencia |
| --- | --- |
| CoDi + Pey | Cobro creado en Pey → webhook firmado → pedido pagado (requiere llave de Pey real) |
| Impacto | Cualquier WooCommerce en MXN puede cobrar CoDi con su propia cuenta AWS y Pey |
| Ejecución | CDK, Lambda, HPOS, Checkout Blocks, AJAX con nonce y clave del pedido |
| UX | Confirmación con QR, estados accesibles y reconciliación en segundo plano |
| Seguridad | Llave de comercio `cgwp_` cifrada con libsodium, fail-closed, ownership por comercio, webhook firmado |

## Estado

- [x] Backend: `whoami`, cobros idempotentes, consulta de estado, webhook firmado, validación de entrada, ownership, throttling y PITR
- [x] Plugin 1.3.0: `WC_Payment_Gateway` + integración Checkout Blocks (`AbstractPaymentMethodType` + JS `registerPaymentMethod`), HPOS, `Requires Plugins: woocommerce`, cifrado libsodium, reconciliación Action Scheduler, `wp_safe_remote_*`, política de privacidad, ZIP (`dist/codi-gateway-woo-1.3.0.zip`)
- [x] Verificado en WordPress 6.7.2 + WooCommerce 9.8.5 local: registro en `WC_Payment_Gateways`, registro en `PaymentMethodRegistry` de Checkout Blocks, compatibilidad HPOS y Blocks declarada, fail-closed sin llave de comercio
- [x] Pruebas Python WordPress (motor, contrato 2026 del plugin, firma de webhook; integración con DynamoDB Local)
- [x] Lint PHP y JS
- [ ] Cobro real de extremo a punta con llave de Pey (pendiente de credenciales reales de Pey)
- [ ] Prueba de checkout completa en navegador (crear pedido → QR → webhook real → pedido pagado)
- [ ] Publicación en WordPress.org (fuera de alcance del hackatón)
