# Textos de entrega — pey.build (Hackatón México 2026)

Borradores independientes por bounty para pegar en el Portal (§10 de las reglas). Límites: descripción ≤500 palabras, instrucciones de prueba ≤1000 palabras. Idioma: español (permitido por §10.7).

---

## Entregable A · Bounty Shopify — CoDi Gateway para Shopify

### 1. Nombre y descripción

**CoDi Gateway para Shopify**

Pasarela de cobros CoDi (QR Banxico) independiente para tiendas Shopify. El comercio genera un cobro CoDi para una orden en MXN, muestra el código QR al cliente y confirma el pago únicamente cuando el backend verifica el evento firmado por Pey.

**Cómo usa el API de Pey**

1. Crea el cobro con `POST /codi/qr` en MXN usando la llave de API de Pey guardada en AWS Secrets Manager del comercio.
2. Recibe el evento `codi.qr.payment_received` en `POST /webhooks/pey`, verifica su firma con Standard Webhooks (`webhook-id`, `webhook-timestamp`, `webhook-signature`) y lo deduplica por `transactionId`.
3. Al confirmarse el pago, el cobro pasa a `paid` con el `transactionId` verificado y el BFF muestra el comprobante de pago.

**Arquitectura BYO (Bring Your Own Infrastructure)**

Cada comercio despliega `CodiShopifyStack` en su propia cuenta AWS con AWS CDK (HTTP API Gateway, Lambdas Python 3.12, 4 tablas DynamoDB `codi-shopify-*`, Secrets Manager) y emite su llave de comercio (`cgshp_live_…`) vía CLI. El frontend es una app BFF en Express endurecida (CSP estricta, cookie/header CSRF, protección anti-SSRF, rate limiting, verificación HMAC de webhooks de cumplimiento Shopify). No hay modo simulado: sin llave de Pey, el cobro responde `503`.

---

## Entregable B · Bounty WordPress / WooCommerce — CoDi Gateway para WooCommerce

### 1. Nombre y descripción

**CoDi Gateway para WooCommerce**

Plugin nativo de WooCommerce (`codi-gateway-woo` 1.3.0, GPL-2.0+) y backend serverless propio para cobrar pedidos en MXN con CoDi (QR Banxico) mediante Pey.

**Cómo usa el API de Pey**

1. Al finalizar el pedido con «Pago con CoDi (QR)», el plugin llama a `POST /charges` en el backend del comercio, que crea el QR en Pey (`POST /codi/qr`) en MXN con idempotencia por pedido.
2. Pey notifica el pago en `POST /webhook/pey`; el backend verifica la firma Standard Webhooks, valida el monto (±0.01 MXN) y marca el cobro como `paid` una sola vez.
3. El plugin detecta `paid` mediante polling AJAX (protegido con nonce + `order_key`) o reconciliación automática cada 5 minutos con Action Scheduler, y llama a `payment_complete()` en WooCommerce.

**Estándares 2026 y seguridad**

Compatible con WooCommerce Checkout Blocks (`AbstractPaymentMethodType` + `registerPaymentMethod`) y HPOS (`custom_order_tables`). Cada comercio despliega `CodiWpStack` (AWS CDK, API Gateway REST, Lambdas Python 3.12, DynamoDB single-table `codi-wp-charges`, Secrets Manager) en su propia cuenta AWS. La llave de comercio (`cgwp_live_…`) se almacena como hash SHA-256 en DynamoDB y cifrada con `libsodium` en WordPress. Fail-closed: sin llave de Pey, responde `503`.

---

## Instrucciones de prueba (por bounty)

Requisito: Docker. Los comandos corren desde la raíz del repositorio.

**Pruebas automatizadas independientes**

- **CoDi Gateway para Shopify (backend):** `python -m unittest discover -s bounties/shopify/tests -p "test_*.py"` (36 pruebas).
- **CoDi Gateway para Shopify (BFF):** en `bounties/shopify/shopify-app`, ejecutar `npm test` (8 pruebas).
- **CoDi Gateway para WooCommerce (backend y plugin):** `python -m unittest discover -s bounties/wordpress/tests -p "test_*.py"` (28 pruebas).

Las pruebas de integración usan DynamoDB Local y no llaman a Pey ni a AWS real.

**Entorno local**

`bounties/local/` levanta DynamoDB Local, los gateways de cada bounty, la app Shopify (`http://127.0.0.1:3457`) y WordPress + WooCommerce (`http://127.0.0.1:8085`).

- `GET /health` de cada backend responde `200`.
- Crear un cobro sin llave de comercio responde `401`.
- Crear un cobro sin llave de Pey configurada responde `503` y no simula ningún pago.

**Cobro real con QR**

El cobro de extremo a extremo requiere una llave productiva de Pey cargada en Secrets Manager del backend. Sin esa llave, ambos sistemas fallan de forma explícita.

---

## Componentes previos y de terceros

Todo el código de ambos bounties se creó durante el Periodo de Construcción.

| Entregable | Componente | Uso |
| --- | --- | --- |
| CoDi Gateway para Shopify | Express, dotenv (npm) | BFF y configuración |
| CoDi Gateway para Shopify | boto3, requests, standardwebhooks (pip) | Backend Lambda y verificación de firma |
| CoDi Gateway para Shopify | aws-cdk-lib, constructs (pip) | Infraestructura CDK (`CodiShopifyStack`) |
| CoDi Gateway para Shopify | qrcode (JavaScript), archivo vendoreado | Render del QR en la UI |
| CoDi Gateway para WooCommerce | WooCommerce (plugin requerido) | Pasarela, HPOS y Checkout Blocks |
| CoDi Gateway para WooCommerce | libsodium (extensión PHP) | Cifrado de la llave de comercio |
| CoDi Gateway para WooCommerce | boto3, requests, standardwebhooks (pip) | Backend Lambda y verificación de firma |
| CoDi Gateway para WooCommerce | aws-cdk-lib, constructs (pip) | Infraestructura CDK (`CodiWpStack`) |
| CoDi Gateway para WooCommerce | qrcode (JavaScript), archivo vendoreado | Render del QR en la página |

Los entornos locales (DynamoDB Local, FastAPI, uvicorn, WordPress y MySQL en Docker) son herramientas de desarrollo y no forman parte de los entregables.
