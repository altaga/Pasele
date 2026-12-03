# Textos de entrega — pey.build (Hackatón México 2026)

Borradores para pegar en el Portal (§10 de las reglas). Límites: descripción ≤500 palabras, instrucciones de prueba ≤1000 palabras. Idioma: español (permitido por §10.7).

---

## 1. Nombre y descripción

**Pasele: cobros CoDi para tiendas en Shopify y WooCommerce**

Pasele permite que un comercio cobre con CoDi mediante un código QR. La tienda crea el cobro, muestra el QR al cliente y confirma el pedido solo cuando recibe el evento de pago firmado por pey.

**Cómo usa el API de pey**

1. Crea el cobro con `POST /codi/qr` en MXN, usando la llave de API de pey guardada en AWS Secrets Manager del comercio.
2. Recibe el evento `codi.qr.payment_received` en un endpoint público, verifica su firma con Standard Webhooks (`webhook-id`, `webhook-timestamp`, `webhook-signature`) y lo procesa una sola vez.
3. Solo después de ese evento confirmado el pedido pasa a pagado, y entonces se habilita el código de acceso del casillero.

**Dos entregables separados para los bounties**

- **Shopify:** una app BFF en Express con su propia llave de comercio, más un backend serverless.
- **WordPress / WooCommerce:** un plugin de pasarela compatible con Checkout Blocks y HPOS, más el mismo tipo de backend serverless.

Cada comercio despliega su backend en su propia cuenta de AWS con AWS CDK (Lambda y API Gateway en Python, DynamoDB) y usa su propia llave de pey. No hay modo simulado: sin llave de pey, el cobro responde con un error explícito.

**Seguridad**

Las llaves de comercio se guardan solo como hash SHA-256 (WordPress además las cifra en el sitio). Las llaves de pey y el secreto del webhook viven en Secrets Manager. El webhook y las rutas de cobro fallan cerrado, un comercio no puede leer los cobros de otro, y las respuestas de error no exponen detalles internos.

**Estado de verificación**

Pruebas automatizadas del motor de cobros, del plugin y del BFF, y verificación local del plugin con WooCommerce y del BFF con su gateway. El detalle de cada bounty está en `bounties/shopify/docs/` y `bounties/wordpress/docs/`.

---

## 2. Instrucciones para probar el Proyecto

Requisito: Docker. Los comandos corren desde la raíz del repositorio.

**Pruebas automatizadas, por bounty**

- Shopify (backend): `python -m unittest discover -s bounties/shopify/tests -p "test_*.py"` (38 pruebas).
- Shopify (BFF): en `bounties/shopify/shopify-app`, ejecutar `npm test` (8 pruebas).
- WordPress (backend y plugin): `python -m unittest discover -s bounties/wordpress/tests -p "test_*.py"` (28 pruebas).

Las pruebas de integración usan DynamoDB Local y no llaman a pey ni a AWS real.

**Entorno local**

El repositorio incluye `bounties/local/` con DynamoDB Local, los gateways de cada bounty, la app Shopify y WordPress con WooCommerce. Con el entorno levantado:

- `GET /health` del backend de cada bounty responde 200.
- Crear un cobro sin llave de comercio responde 401.
- Crear un cobro sin llave de pey configurada responde 503 y no crea un cobro falso. Este caso lo cubre la suite de WordPress.

**Cobro real con QR**

El cobro de extremo a extremo requiere una llave productiva de pey cargada en Secrets Manager del backend. Sin esa llave, el sistema falla de forma explícita y no simula el pago.

---

## 3. Componentes previos y de terceros

**Periodo de construcción.** Todo el código de los bounties se creó durante el Periodo de Construcción. El historial del repositorio empieza el 1 de diciembre de 2026 y los commits de los bounties son de esa fecha.

**Dependencias de terceros usadas por cada entregable**

| Entregable | Componente | Uso |
| --- | --- | --- |
| Shopify | Express, dotenv (npm) | BFF y configuración |
| Shopify | boto3, requests, standardwebhooks (pip) | Backend Lambda y verificación de firma |
| Shopify | aws-cdk-lib, constructs (pip) | Infraestructura |
| Shopify | qrcode (JavaScript), archivo vendoreado | Render del QR en la UI |
| WordPress | WooCommerce (plugin requerido) | Pasarela y Checkout Blocks |
| WordPress | libsodium (extensión PHP) | Cifrado de la llave de comercio |
| WordPress | boto3, requests, standardwebhooks (pip) | Backend Lambda y verificación de firma |
| WordPress | aws-cdk-lib, constructs (pip) | Infraestructura |
| WordPress | qrcode (JavaScript), archivo vendoreado | Render del QR en la página |

Los entornos locales (DynamoDB Local, FastAPI, uvicorn, WordPress y MySQL en Docker) son herramientas de desarrollo y no forman parte de los entregables de los bounties.
