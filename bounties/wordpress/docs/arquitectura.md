# Arquitectura — Bounty WordPress / WooCommerce

## Objetivo

Pasarela WooCommerce que cobra con CoDi vía Pey, confirma el pedido cuando el backend verifica el cobro y puede emitir un **código de casillero** tras el pago. Modelo de entrega: el comercio despliega el motor en su cuenta AWS y usa su propia llave de Pey.

## Vista general

```mermaid
flowchart TB
  Checkout["Checkout WooCommerce"] --> Plugin["Plugin pasele-codi<br/>WC_Payment_Gateway"]
  Plugin -->|"POST /charges (Bearer psl_)"| API["API Gateway + Lambda"]
  ThankYou["Confirmación + AJAX"] -->|"poll / unlock (nonce + order_key)"| Plugin
  Cron["Action Scheduler (5 min)"] -->|aplica pagos ya confirmados| Plugin
  Plugin --> API
  API --> Pey["Pey CoDi"]
  Pey -->|"POST /webhook/pey (Standard Webhooks)"| WH["webhook_pey"]
  WH --> DDB[(pasele-wp-charges)]
  API --> DDB
```

## Capas

| Capa | Tecnología | Responsabilidad |
| --- | --- | --- |
| Tienda | WordPress 6.5+, PHP 8.1+, WooCommerce 8.5+, HPOS, Checkout Blocks | UI, meta del pedido, AJAX con nonce y clave del pedido |
| Cliente API (plugin) | `Pasele_CoDi_API` | HTTP al backend, sin redirecciones, Bearer, errores tipados |
| Secretos (plugin) | `Pasele_CoDi_Secrets` | Llave de comercio cifrada con libsodium |
| Backend | Lambda Python 3.12 + API Gateway REST | Auth por llave, cobros, webhook, unlock |
| Secretos (backend) | AWS Secrets Manager | Llave de Pey y `whsec_` del webhook (caché 5 min) |
| Datos | DynamoDB single-table, PITR | Cobros, claims de pedido, webhooks, llaves |

## Esquema DynamoDB (`pasele-wp-charges`)

| Registro | PK | SK |
| --- | --- | --- |
| Cobro | `CHARGE#<chargeId>` | `META` |
| Claim de pedido (idempotencia, TTL 30 d) | `ORDER#<tenantId>#<orderId>` | `META` |
| Webhook procesado | `WEBHOOK#<transactionId>` | `META` |
| Llave de comercio | `KEY#<sha256>` | `META` |

GSI: `GSI-NumRef`, `GSI-PeyQrId`.

## Flujo de estados

```
(sin cobro) --POST /charges--> pending --(webhook de Pey)--> paid --(unlock)--> unlocked
```

Transiciones condicionales (`ConditionExpression`):

- `pending → paid` solo si el monto coincide (±0.01 MXN) y el estado sigue en `pending`.
- `paid → unlocked` solo si el cobro está en `paid`; un segundo desbloqueo devuelve el mismo código.

En WooCommerce: pedido `on-hold` → `payment_complete()` al detectar `paid` / `unlocked`, una sola vez (`pasele_codi_paid`).

## Creación de cobros

1. Valida llave (hash SHA-256, no revocada) → `tenantId`.
2. Valida y limita el body (máx. 8 KB), `orderId`, `amount`, `concept`.
3. Si el pedido ya tiene cobro, lo devuelve (mismo monto) sin llamar a Pey.
4. Reclama `ORDER#<tenant>#<orderId>` con escritura condicional; dos peticiones simultáneas no crean dos cobros.
5. Llama a Pey (`POST /codi/qr`, MXN, `numRef`). Si Pey o DynamoDB fallan, libera el claim y responde `502`/`503`.

## Seguridad

| Control | Dónde |
| --- | --- |
| Llave de comercio solo como hash; revocación con `revoked` | `shared/auth.py`, `shared/db.py`, `ops/keys.py` |
| Ownership (BOLA): un cobro de otro comercio responde `404` | `get_status`, `unlock` |
| Fail-closed: sin secreto de Pey → `503`; firma inválida → `401` | `shared/config.py`, `webhook_pey` |
| Webhook con Standard Webhooks; deduplicado por `transactionId` | `webhook_pey` |
| Código de casillero fuera de `GET`; solo tras pago | `get_status`, `unlock` |
| Plugin: AJAX con nonce **y** clave del pedido (`hash_equals`) | `class-wc-gateway-pasele-codi.php` |
| Plugin: llave cifrada, nunca en HTML ni en respuestas | `class-pasele-codi-secrets.php` |
| Plugin: `http://` solo en local con `PASELE_CODI_ALLOW_HTTP` | `class-pasele-codi-api.php` |
| Sin CORS en API Gateway (la tienda llama al backend desde PHP) | `infra/stacks/wordpress_stack.py` |
| Límites: throttling de stage, body de 8 KB | `infra`, `shared/http.py` |

## Plugin (v1.3.0 — estándares WooCommerce 2026)

Clasificación oficial: **WooCommerce Payment Gateway Extension** (pasarela asíncrona QR sin manejo de tarjetas / fuera de alcance PCI SAQ-D), con registro dual para Checkout clásico (`WC_Payment_Gateway`) y **Checkout Blocks** (`AbstractPaymentMethodType`).

| Archivo | Rol |
| --- | --- |
| `pasele-codi.php` | Bootstrap, `Requires Plugins: woocommerce`, HPOS + `cart_checkout_blocks`, privacidad, assets |
| `includes/class-pasele-codi-blocks.php` | Integración servidor para WooCommerce Checkout Blocks (`AbstractPaymentMethodType`) |
| `assets/js/pasele-codi-blocks.js` | Registro cliente (`wc.wcBlocksRegistry.registerPaymentMethod`) con `content` y `edit` |
| `includes/class-pasele-codi-api.php` | Cliente HTTP del backend (`wp_safe_remote_*` en prod, `Idempotency-Key`) |
| `includes/class-pasele-codi-secrets.php` | Cifrado de la llave de comercio (libsodium) |
| `includes/class-wc-gateway-pasele-codi.php` | Pasarela, ajustes, `wc_get_logger`, checkout, confirmación sin `<script>` inline, AJAX |
| `includes/class-pasele-codi-reconciler.php` | Job de Action Scheduler cada 5 min |
| `assets/js/pasele-codi-checkout.js` | QR, polling de 3 s, lectura `data-*` CSP-safe, código de casillero |
| `assets/css/pasele-codi.css` | Tokens OKLCH, propiedades lógicas CSS, WCAG 2.2 AA (`:focus-visible`, ≥44px) |
| `uninstall.php` | Borra ajustes y llave cifrada |
| `build_zip.py` (en `plugin/`) | Empaqueta el ZIP instalable (`pasele-codi-1.3.0.zip`) |

Reglas del plugin:

- Solo MXN (opción activable).
- Al guardar ajustes se verifica `GET /whoami`; se informa si Pey no está configurado en el backend.
- El método de pago no aparece si falta URL o llave.
- El reintento de checkout reutiliza el cobro existente.

## Separación de IP

Prefijos `pasele-wp-*`. Sin código compartido con `bounties/shopify`.

## Límites conocidos

- El código de casillero se genera en el backend; no está ligado a una cerradura física. La integración con hardware no está implementada.
- `numRef` de 6 dígitos puede colisionar a volumen alto.
- **El backend no consulta a Pey para confirmar pagos.** `GET /charges` lee DynamoDB; solo el webhook firmado pasa un cobro a `paid`. Si Pey no entrega el evento, el pedido queda en espera. Un reconciliador contra un endpoint de estado de Pey requiere confirmar ese endpoint en la documentación de Pey; no está implementado.
- El reconciliador del plugin solo aplica en WooCommerce pagos ya confirmados por el backend, en pedidos de las últimas 24 h.
- **Verificado en vivo (local):** WordPress 6.7.2 + WooCommerce 9.8.5 + `pasele-codi` 1.3.0: registro en `WC_Payment_Gateways` y en el `PaymentMethodRegistry` de Checkout Blocks, HPOS y Blocks declarados, fail-closed sin llave.
- **No verificado todavía:** recorrido de checkout en navegador (pedido → QR → confirmación) y cobro real con Pey (webhook firmado con llave real). Ninguno de los dos está probado en esta entrega.
