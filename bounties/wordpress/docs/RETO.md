# Reto WordPress / WooCommerce — Pasele CoDi

## Descripción del reto

Construir un **plugin de WooCommerce** que permita a tiendas WordPress aceptar pagos con **CoDi (QR Banxico)** a través del **API de Pey**. El flujo completo:

1. Cliente selecciona "Pago con CoDi (QR)" en checkout.
2. El plugin llama al backend (Lambda + API Gateway) para crear un cobro CoDi.
3. Se muestra un QR en la página de agradecimiento / pago.
4. El cliente escanea desde su app bancaria.
5. Pey envía un webhook `codi.qr.payment_received` al backend.
6. El backend marca el cobro como pagado en DynamoDB.
7. El plugin (polling) detecta el pago y marca el pedido como completado.
8. Opcionalmente se genera un código de desbloqueo (casillero Pasele).

## Stack técnico (obligatorio por reglas del bounty)

| Componente | Tecnología |
| --- | --- |
| Infraestructura | **AWS CDK** (Python) — stack `PaseleWpBountyStack` |
| Backend | **AWS Lambda** + **API Gateway** — handlers en **Python 3.12** |
| Persistencia | **Amazon DynamoDB** — tabla `pasele-wp-charges` |
| Frontend (tienda) | **Plugin WordPress/WooCommerce** — PHP 8.0+ |
| Pagos | **API de Pey** — CoDi QR + webhook |

## Endpoints del API

| Método | Ruta | Lambda | Descripción |
| --- | --- | --- | --- |
| `POST` | `/charges` | `create_charge` | Crea un cobro CoDi y devuelve chargeId + qrString |
| `GET` | `/charges/{chargeId}` | `get_status` | Consulta el estado del cobro (pending/paid/unlocked) |
| `POST` | `/charges/{chargeId}/mock-pay` | `mock_pay` | Simula un pago (solo con `MOCK_PAYMENTS=true`) |
| `POST` | `/charges/{chargeId}/unlock` | `unlock` | Genera código de desbloqueo (casillero) |
| `POST` | `/webhook/pey` | `webhook_pey` | Recibe webhook de Pey |

## Esquema DynamoDB

Tabla única `pasele-wp-charges` con clave compuesta:

| Tipo de registro | PK | SK |
| --- | --- | --- |
| Cargo | `CHARGE#<uuid>` | `META` |
| Desbloqueo | `CHARGE#<uuid>` | `UNLOCK` |
| Webhook procesado | `WEBHOOK#<txnId>` | `META` |

GSIs: `GSI-NumRef` (numRef + SK), `GSI-PeyQrId` (peyQrId).

## Diferencias con el bounty Shopify

| Aspecto | Shopify (`bounties/shopify/`) | WordPress (`bounties/wordpress/`) |
| --- | --- | --- |
| Stack name | `pasele-shopify` | `pasele-wp-bounty` |
| Prefijo recursos | `pasele-shopify-*` | `pasele-wp-*` |
| DynamoDB table | `pasele-shopify-charges` | `pasele-wp-charges` |
| Frontend | Shopify App (Remix + App Bridge) | WooCommerce gateway plugin (PHP) |
| Integración | Shopify Payments API + webhooks | WC_Payment_Gateway + wp-admin AJAX |

## Criterios del hackatón cubiertos

- **Uso de CoDi y del API de Pey (30%):** QR CoDi → pago → webhook → reacción.
- **Impacto y relevancia (25%):** Permite a cualquier tienda WooCommerce en México aceptar CoDi sin intermediarios bancarios adicionales.
- **Ejecución técnica (15%):** CDK, Lambda, DynamoDB, Gateway, webhook idempotente.
- **Experiencia y diseño (15%):** QR inline en checkout, polling automático, estados claros.
- **Originalidad (15%):** Integración casillero Pasele (unlock code) post-pago.
