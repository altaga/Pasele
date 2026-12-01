# Arquitectura — Bounty WordPress / WooCommerce

## Objetivo

Pasarela WooCommerce que cobra con CoDi vía Pey, confirma el pedido al llegar el webhook y puede emitir un **código de casillero**. Entregable distinto al de Shopify (§15).

## Vista general

```mermaid
flowchart TB
  Checkout["Checkout WooCommerce"] --> Plugin["Plugin pasele-codi<br/>WC_Payment_Gateway"]
  Plugin -->|POST /charges| API["API Gateway + Lambda"]
  ThankYou["Thank-you + AJAX"] -->|poll / mock / unlock| Plugin
  Plugin --> API
  API --> Pey["Pey CoDi"]
  Pey -->|webhook /webhook/pey| WH["webhook_pey"]
  WH --> DDB[(pasele-wp-charges)]
  API --> DDB
```

## Capas

| Capa | Tecnología | Responsabilidad |
| --- | --- | --- |
| Tienda | PHP 8.1+, WooCommerce 7+, HPOS | UI, meta del pedido, AJAX con nonce |
| BFF implícito | `admin-ajax.php` | No expone el API al browser sin nonce/order check |
| Backend | Lambda Python 3.12 + API GW REST | Cobros, webhook, unlock |
| Datos | DynamoDB single-table | Cargos, webhooks, unlock |

## Esquema DynamoDB (`pasele-wp-charges`)

| Registro | PK | SK |
| --- | --- | --- |
| Cargo | `CHARGE#<uuid>` | `META` |
| Unlock | `CHARGE#<uuid>` | `UNLOCK` |
| Webhook | `WEBHOOK#<txnId>` | `META` |

GSI: `GSI-NumRef`, `GSI-PeyQrId`.

## Flujo de estados

```
pending  --(webhook|mock-pay)-->  paid  --(unlock)-->  unlocked
```

En WooCommerce: pedido `on-hold` → `payment_complete` al detectar `paid`/`unlocked`.

## Plugin (v1.1.0)

| Archivo | Rol |
| --- | --- |
| `pasele-codi.php` | Bootstrap, HPOS, assets |
| `class-pasele-codi-api.php` | Cliente HTTP tipado |
| `class-wc-gateway-pasele-codi.php` | Pasarela, thank-you, AJAX |
| `pasele-codi-checkout.js` | QR, poll 3s, simular, unlock |
| `uninstall.php` | Limpia opciones al desinstalar |

Reglas de negocio del plugin:

- Solo MXN (opción)
- Health check al guardar ajustes
- Simular pago solo si el create devolvió `mock=true`
- Nonce por `order_id` en todos los AJAX

## Separación de IP

Prefijos `pasele-wp-*`. Sin código compartido con `bounties/shopify`.
