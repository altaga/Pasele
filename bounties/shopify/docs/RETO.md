# Reto Shopify — Pasele CoDi Locker/Pickup

## Qué es este entregable

Este es el entregable de **Pasele** para el **bounty de Shopify** en Hackatón México 2026 ($60,000 MXN + kit MAX).

**Pasele CoDi Locker/Pickup** permite a un merchant de Shopify aceptar pagos vía CoDi (transferencia interbancaria instantánea) usando la API de Pey.  Cuando el cliente paga, la orden se marca como pagada y se emite un token de desbloqueo para casilleros de pickup o como señal de fulfillment.

## Arquitectura

```
┌─────────────┐    POST /charges     ┌──────────────┐    POST /codi/qr    ┌──────────┐
│  Shopify    │ ──────────────────▸  │  API Gateway  │ ─────────────────▸ │  Pey API │
│  App (Node) │ ◂────────────────── │  + Lambda     │ ◂───────────────── │          │
└─────────────┘    QR data           └──────────────┘    QR response      └──────────┘
                                           │                                    │
                                           ▼                                    │
                                     ┌──────────┐    webhook POST               │
                                     │ DynamoDB │ ◂─────────────────────────────┘
                                     │ Charges  │    codi.qr.payment_received
                                     └──────────┘
```

### Componentes

| Componente | Tecnología | Descripción |
|---|---|---|
| `infra/` | AWS CDK (Python) | API Gateway HTTP API, 4 Lambdas, 2 tablas DynamoDB |
| `lambdas/create_charge` | Python | Crea QR CoDi vía Pey, almacena cargo en DynamoDB |
| `lambdas/webhook_pey` | Python | Recibe webhook, verifica firma, actualiza status, idempotente |
| `lambdas/get_status` | Python | Consulta status de cargo |
| `lambdas/unlock` | Python | Genera token de desbloqueo (locker/fulfillment) |
| `shopify-app/` | Node/Express | UI: genera QR, muestra status en tiempo real, desbloqueo |

### Todo desplegado con CDK

```bash
cd bounties/shopify/infra
pip install -r requirements.txt
cdk synth
cdk deploy
```

Un solo comando despliega: API Gateway, Lambdas, DynamoDB, permisos IAM.

## Integración Pey CoDi

- **Crear QR:** `POST https://api.pey.mx/codi/qr` con Bearer token
- **Webhook:** Pey envía `codi.qr.payment_received` al endpoint `/webhooks/pey`
- **Verificación:** Standard Webhooks (HMAC) con `PEY_WEBHOOK_SECRET`
- **Idempotencia:** tabla `ProcessedWebhooks` con TTL de 7 días, dedup por `transactionId`
- **Mock mode:** `MOCK_PAYMENTS=true` para demo sin API real

## Flujo de Demo

1. Merchant abre la app de Shopify
2. Ingresa orden + monto → se genera QR CoDi
3. Cliente escanea QR con su app bancaria
4. Pey envía webhook → cargo se marca como "paid"
5. Merchant genera token de desbloqueo → casillero se abre

## Diferenciación vs WordPress Bounty

| Aspecto | Shopify (`bounties/shopify/`) | WordPress (`bounties/wordpress/`) |
|---|---|---|
| Frontend | Node/Express + Shopify App Bridge | PHP plugin WooCommerce |
| Prefijo infra | `pasele-shopify-*` | `pasele-wp-*` |
| Integración | Shopify Admin API, Orders | WooCommerce REST, Payment Gateway |
| Código compartido | Ninguno | Ninguno |

Son entregables completamente independientes, como exige §15 del reglamento.

## Estado

- [x] CDK stack completo
- [x] 4 Lambdas con handlers
- [x] DynamoDB + GSIs
- [x] Webhook idempotente con Standard Webhooks
- [x] Mock mode para demo
- [x] Shopify app UI funcional
- [x] README + docs
- [ ] OAuth completo con Shopify (documentado, no bloqueante para demo)
- [ ] Integración con API real de lockers
- [ ] Tests automatizados
