# Textos de entrega — pey.build (Hackatón México 2026)

Borradores independientes por bounty para pegar en el Portal (§10 de las reglas). Límites: descripción ≤500 palabras, instrucciones de prueba ≤1000 palabras. Idioma: español (permitido por §10.7).

---

## Entregable A · Bounty Shopify — CoDi Gateway para Shopify

### 1. Nombre y descripción

**CoDi Gateway para Shopify**

**Probado en producción:** un cobro real de $0.01 MXN pagado con una app bancaria el 6 dic 2026 dejó el pedido #1003 de una tienda Shopify como pagado, con la transacción de Pey en su nota y backend real en AWS. Demo viva: https://codi-shopify-prueba.vercel.app. **Para usarlo:** despliega el backend con `cdk deploy`, guarda tu llave de Pey, conecta tu app de Shopify, emite tu llave de comercio y pide el cobro de cada pedido al backend. Pasos con comandos en el `README.md` del repositorio.

Pasarela de cobros CoDi (QR Banxico) independiente para tiendas Shopify. El comercio genera un cobro CoDi para una orden en MXN, muestra el código QR al cliente y confirma el pago únicamente cuando el backend verifica el evento firmado por Pey.

**Cómo usa el API de Pey**

1. Crea el cobro con `POST /codi/qr` en MXN usando la llave de API de Pey guardada en AWS Secrets Manager del comercio.
2. Recibe el evento `codi.qr.payment_received` en `POST /webhooks/pey`, verifica su firma con Standard Webhooks (`webhook-id`, `webhook-timestamp`, `webhook-signature`) y lo deduplica por `transactionId`.
3. Al confirmarse el pago, el cobro pasa a `paid` con el `transactionId` verificado y la página de la tienda muestra el comprobante de pago.
4. Con ese pago verificado, el backend marca el pedido como pagado en Shopify (Admin GraphQL `orderMarkAsPaid`) solo si el pedido debe exactamente el importe cobrado, en MXN, y guarda en su nota la transacción de Pey. Los cobros se borran a los 90 días.

**Arquitectura BYO (Bring Your Own Infrastructure)**

Cada comercio despliega `CodiShopifyStack` en su propia cuenta AWS con AWS CDK (HTTP API Gateway, Lambdas Python 3.12, 4 tablas DynamoDB `codi-shopify-*`, Secrets Manager) y emite su llave de comercio (`cgshp_live_…`) vía CLI. Como ejemplo incluye una página Next.js que usa Server Actions como proxy, de modo que la llave de comercio y las URLs nunca llegan al navegador. No hay modo simulado: sin llave de Pey, el cobro responde `503`.

Para este proyecto se usaron herramientas de inteligencia artificial como apoyo en el código, el diseño y la documentación.

---

## Entregable B · Bounty WordPress / WooCommerce — CoDi Gateway para WooCommerce

### 1. Nombre y descripción

**CoDi Gateway para WooCommerce**

Plugin nativo de WooCommerce (`codi-gateway-woo` 1.3.0, GPL-2.0+) y backend serverless propio para cobrar pedidos en MXN con CoDi (QR Banxico) mediante Pey.

**Probado en producción:** tres cobros reales de $0.01 MXN pagados con una app bancaria el 5 dic 2026 dejaron el pedido como pagado en una tienda WooCommerce real, con backend real en AWS. Demo viva, con capturas y las transacciones de Pey: https://codi-woo-prueba.vercel.app. **Para usarlo:** despliega el backend con `cdk deploy`, guarda tu llave de Pey, emite tu llave de comercio, sube el zip a WordPress y pega la URL y la llave en los ajustes. Pasos con comandos en el `README.md` del repositorio.

**El problema**

Una tienda WooCommerce que quiere cobrar con CoDi necesita crear el QR, confirmar el pago sin confiar en el navegador y marcar el pedido correcto una sola vez. Este entregable resuelve ese recorrido dentro del checkout, con la infraestructura y la llave de Pey del propio comercio.

**Cómo usa el API de Pey**

1. Al finalizar el pedido con «Pago con CoDi (QR)», el plugin llama a `POST /charges` en el backend del comercio, que crea el QR en Pey (`POST /codi/qr`) en MXN con idempotencia por pedido.
2. Pey notifica el pago en `POST /webhook/pey`; el backend verifica la firma Standard Webhooks, valida el monto (±0.01 MXN) y marca el cobro como `paid` una sola vez.
3. Como respaldo del webhook, cuando la tienda pregunta por un cobro pendiente el backend consulta las transacciones del QR en Pey (`GET /transaction/codi/qr/{id}`, como máximo una vez cada 15 segundos) y solo acepta una transacción `PAID` por el monto exacto.
4. El plugin detecta `paid` mediante polling AJAX (protegido con nonce + `order_key`) o con su revisión cada 5 minutos en Action Scheduler (pedidos de las últimas 24 h), y llama a `payment_complete()` en WooCommerce.

**Demo en producción**

https://codi-woo-prueba.vercel.app muestra el módulo activo en una tienda WooCommerce alojada en AWS, permite descargar el ZIP instalable (con su SHA-256) y generar un cobro real de $0.01 MXN. Al pagarlo, el pedido cambia a pagado y muestra la transacción de Pey. El 5 de diciembre de 2026 se comprobó con dinero real desde la página: transacción de Pey `01M92PZ66DHJRFA59RBTNSW1JB`.

**Estándares 2026 y seguridad**

Compatible con WooCommerce Checkout Blocks (`AbstractPaymentMethodType` + `registerPaymentMethod`) y HPOS (`custom_order_tables`). Cada comercio despliega `CodiWpStack` (AWS CDK, API Gateway REST, Lambdas Python 3.12, DynamoDB single-table `codi-wp-charges`, Secrets Manager) en su propia cuenta AWS. La llave de comercio (`cgwp_live_…`) se almacena como hash SHA-256 en DynamoDB y cifrada con `libsodium` en WordPress. Fail-closed: sin llave de Pey, responde `503`.

Para este proyecto se usaron herramientas de inteligencia artificial como apoyo en el código, el diseño y la documentación.

---

## Instrucciones de prueba · WooCommerce

**Demo pública (sin cuenta ni instalación): https://codi-woo-prueba.vercel.app**

1. Revise «Lo que WordPress responde ahora mismo»: la página consulta en ese momento la tienda y muestra versiones de WordPress, WooCommerce y del módulo, y sus comprobaciones.
2. En «El entregable», descargue el ZIP. La página muestra su SHA-256 y la lista de archivos.
3. En «Pedidos en la tienda» y «Pagos anteriores en el mismo backend» puede ver cobros reales y sus transacciones de Pey.
4. Opcional, mueve dinero real: pulse «Generar QR de cobro», escanee el QR con una app bancaria con CoDi y pague $0.01 MXN. La página consulta el estado sola y muestra el comprobante. No hay devoluciones. El QR se muestra durante 10 minutos y la creación de pedidos tiene límite de frecuencia.

Alcance de la demo: la página crea el pedido en WooCommerce mediante una API de prueba firmada que ejecuta el método de pago del módulo. El administrador y el checkout de esa tienda no están expuestos a internet; la página incluye capturas de ambos.

**Instalarlo en una tienda propia**

1. Despliegue el backend con AWS CDK (`CodiWpStack`) y cargue la llave de Pey y el secreto del webhook en Secrets Manager.
2. Registre en Pey la URL `WebhookUrl` para el evento `codi.qr.payment_received`.
3. Emita una llave de comercio con `ops/keys.py`.
4. Suba `codi-gateway-woo-1.3.0.zip` en WordPress (WooCommerce activo, moneda MXN) y pegue la URL del backend y la llave en WooCommerce → Ajustes → Pagos.

Guía completa: el `README.md` del repositorio.

**Pruebas automatizadas:** `python -m unittest discover -s tests -p "test_*.py"` (33 pruebas). Las de integración requieren DynamoDB Local en el puerto 8000 con las tablas creadas y la variable `AWS_ENDPOINT_URL`; sin ella se omiten 12. No llaman a Pey ni a AWS real. Pasos en `docs/prueba.md`.

---

## Instrucciones de prueba · Shopify

Requisito: Docker. Los comandos corren desde la raíz del repositorio.

**Pruebas automatizadas**

- **CoDi Gateway para Shopify (backend):** `python -m unittest discover -s tests -p "test_*.py"` (46 pruebas).

Las pruebas de integración usan DynamoDB Local y no llaman a Pey ni a AWS real.

**Entorno local**

La carpeta `local/` de cada proyecto levanta DynamoDB Local y su backend.

- `GET /health` de cada backend responde `200`.
- Crear un cobro sin llave de comercio responde `401`.
- Crear un cobro sin llave de Pey configurada responde `503` y no simula ningún pago.

**Demo pública con una tienda de desarrollo de Shopify**

https://codi-shopify-prueba.vercel.app

1. Revise «Lo que la tienda y el backend responden ahora mismo»: en ese momento la página consulta la tienda de Shopify y el backend de producción (app instalada con permisos de pedidos, moneda MXN, llave de comercio aceptada, peticiones sin llave rechazadas con 401, aviso de pago sin firma rechazado con 401).
2. En «El entregable», descargue el ZIP. La página muestra su SHA-256 y la lista de archivos.
3. En «Pedidos en la tienda de Shopify» puede ver pedidos reales de la tienda y su estado. Prueba de extremo a extremo ya hecha: los pedidos #1003 y #1004 (6 dic 2026) pasaron de pendiente a pagado tras un cobro CoDi real de $0.01 MXN cada uno; sus notas guardan las transacciones de Pey 01M970PAYDK0S5QXRD2TPQZWH8 y 01M979NDT6MY9FCP4A564GWXZN.
4. Opcional, mueve dinero real: pulse «Generar QR de cobro», escanee el QR con una app bancaria con CoDi y pague $0.01 MXN. La página consulta el estado sola y, cuando Shopify marca el pedido como pagado, muestra la transacción de Pey. No hay devoluciones. El QR dura 10 minutos y la creación de pedidos tiene límite de frecuencia.

Alcance: no es un método de pago dentro del checkout nativo de Shopify, que requiere aprobación como Payments Partner. La página crea el pedido con la Admin API y queda pendiente hasta que se confirma el cobro.

**Instalarlo en una tienda propia**

1. Despliegue el backend con AWS CDK (`CodiShopifyStack`) y cargue la llave de Pey y el secreto del webhook en Secrets Manager.
2. Cree una app en el Dev Dashboard de Shopify con permisos de pedidos, instálela y guarde sus credenciales en el secreto `…-shopify-admin` del backend.
3. Emita su llave de comercio (`cgshp_`) y envíe el número y el dominio de cada pedido al crear su cobro.

Guía completa: el `README.md` del repositorio.

---

## Componentes previos y de terceros

Todo el código de ambos bounties se creó durante el Periodo de Construcción.

| Entregable | Componente | Uso |
| --- | --- | --- |
| CoDi Gateway para Shopify | boto3, requests, standardwebhooks (pip) | Backend Lambda y verificación de firma |
| CoDi Gateway para Shopify | aws-cdk-lib, constructs (pip) | Infraestructura CDK (`CodiShopifyStack`) |
| Demo pública de Shopify | Next.js, React, qrcode y server-only (npm); tipografías Schibsted Grotesk e IBM Plex Mono | Página publicada en Vercel |
| CoDi Gateway para WooCommerce | WooCommerce (plugin requerido) | Pasarela, HPOS y Checkout Blocks |
| CoDi Gateway para WooCommerce | libsodium (extensión PHP) | Cifrado de la llave de comercio |
| CoDi Gateway para WooCommerce | boto3, requests, standardwebhooks (pip) | Backend Lambda y verificación de firma |
| CoDi Gateway para WooCommerce | aws-cdk-lib, constructs (pip) | Infraestructura CDK (`CodiWpStack`) |
| CoDi Gateway para WooCommerce | qrcode (JavaScript), archivo vendoreado | Render del QR en la página |
| Demo pública de WooCommerce | Next.js, React, qrcode y server-only (npm); tipografías Schibsted Grotesk e IBM Plex Mono | Página publicada en Vercel |
| Demo pública de WooCommerce | WordPress 6.7, WooCommerce 9.8.5, MySQL 8.4 (imágenes Docker); Amazon EC2 y CloudFront | Tienda de prueba |

Los entornos locales (DynamoDB Local, FastAPI, uvicorn, WordPress y MySQL en Docker) son herramientas de desarrollo y no forman parte de los entregables.

En ambos entregables se usaron herramientas de inteligencia artificial como apoyo en el código, el diseño y la documentación.
