# Pasele × WordPress / WooCommerce — Cobro CoDi

> Plugin WooCommerce + backend serverless (CDK · Lambda · API Gateway · DynamoDB) para aceptar **CoDi** con el API de Pey.
> Entregable independiente del bounty Shopify — prefijos `pasele-wp-*`.

Cada comercio despliega el backend en **su propia cuenta AWS** y usa **su propia llave de Pey**. Pasele entrega el motor; el comercio aporta su cuenta, su llave de Pey y su llave de comercio Pasele.

Humans: este README. Agentes: [`docs/arquitectura.md`](./docs/arquitectura.md) + [`docs/prueba.md`](./docs/prueba.md).

## Plugin `pasele-codi` 1.3.0

**Clasificación oficial WordPress / WooCommerce 2026:** *WooCommerce Payment Gateway Extension* (pasarela de pago push/QR asíncrona) con doble registro obligatorio: `WC_Payment_Gateway` (procesamiento + checkout clásico) e integración nativa de **Cart & Checkout Blocks** (`AbstractPaymentMethodType` + `wc.wcBlocksRegistry.registerPaymentMethod`).

- Compatible con **WooCommerce Checkout Blocks** (predeterminado en WooCommerce moderno) y **HPOS** (`custom_order_tables` + `cart_checkout_blocks`)
- Encabezado nativo `Requires Plugins: woocommerce` (WordPress 6.5+) y aviso de privacidad (`wp_add_privacy_policy_content`)
- Checkout / confirmación en **español (México)**, solo MXN (configurable)
- QR en página (librería local `qrcode.min.js`, con respaldo de texto del cobro) sin `<script>` inline (compatible con CSP estricta y WordPress Plugin Check)
- Llave de comercio **cifrada** (libsodium) · nunca se devuelve al navegador
- Protección SSRF en producción (`wp_safe_remote_*`) + cabecera `Idempotency-Key`
- Registro estructurado opcional en WooCommerce → Estado → Registros (`wc_get_logger`, sin llaves)
- Verificación de conexión al guardar ajustes (`GET /whoami`)
- Polling AJAX con **nonce + clave del pedido** · código de casillero solo tras pago confirmado
- Job cada 5 min (Action Scheduler) que aplica en WooCommerce los pagos ya confirmados por el webhook, para pedidos de las últimas 24 h (no consulta a Pey)
- Hooks públicos para integraciones (ver `plugin/pasele-codi/readme.txt`)
- Sin modo simulado: un pedido solo pasa a pagado cuando el backend confirma el cobro con Pey

## Qué pone cada parte

| Parte | Quién la pone |
| --- | --- |
| Código del motor (plugin, Lambdas, stack CDK) | Pasele |
| Cuenta AWS y despliegue (`cdk deploy`) | Comercio |
| Llave de Pey (`PEY_API_KEY`, `PEY_WEBHOOK_SECRET`) | Comercio, en Secrets Manager |
| Llave de comercio Pasele (`psl_live_…`) | Emitida con `ops/keys.py` en la cuenta del comercio |
| URL del backend (`ApiUrl`) | Comercio, pegada en los ajustes del plugin |

## Arranque local (Docker, solo desarrollo)

```bash
docker compose -f bounties/local/docker-compose.yml up --build
```

| Recurso | URL |
| --- | --- |
| WordPress | http://127.0.0.1:8085 · `admin` / `adminadmin` |
| API | http://127.0.0.1:4102/health |

Configura la pasarela con URL `http://wordpress-api:8080` (desde el contenedor WP). Para usar `http://` en local, define `PASELE_CODI_ALLOW_HTTP` en `wp-config.php` (solo acepta hosts locales).

Guía: [`docs/prueba.md`](./docs/prueba.md) · [`../local/README.md`](../local/README.md)

## Deploy backend (CDK)

```bash
cd bounties/wordpress/infra
python -m venv .venv
# Windows: .venv\Scripts\activate
pip install -r requirements.txt
pip install -r ../lambdas/requirements.txt -t ../lambdas/
cdk bootstrap   # primera vez, en la cuenta y región del comercio
cdk deploy PaseleWpBountyStack
```

La región no está fija en el código: la toma del perfil o de `CDK_DEFAULT_REGION`.

| Output CDK | Uso |
| --- | --- |
| `ApiUrl` | Pegar en Ajustes → Pagos → Pasele CoDi |
| `WebhookUrl` | Registrar en el dashboard de Pey (`codi.qr.payment_received`) |
| `TableName` | `pasele-wp-charges` |

Secretos (no van en variables de entorno ni en el código):

- `PEY_SECRET_ID` → secreto de Secrets Manager con la API key de Pey
- `PEY_WEBHOOK_SECRET_ID` → secreto con el `whsec_` del webhook

Después del deploy, carga los valores reales en esos secretos. Sin ellos el backend responde `503` (fail-closed).

## Emitir llave de comercio

Se corre con las credenciales AWS del propio comercio, apuntando a su tabla (`CHARGES_TABLE`). No es un endpoint HTTP.

```bash
cd bounties/wordpress
python ops/keys.py issue --label "Tienda principal"                 # tenantId nuevo
python ops/keys.py issue --label "Sucursal 2" --tenant <tenantId>   # tenantId existente
python ops/keys.py revoke --key psl_live_...
```

La llave se imprime una sola vez. Solo se guarda su SHA-256 (`KEY#<hash>`).

## Instalar el plugin

```powershell
cd bounties/wordpress/plugin
python build_zip.py          # genera dist/pasele-codi-1.3.0.zip
```

Sube el ZIP en **Plugins → Añadir nuevo**, o monta la carpeta `pasele-codi/` en `wp-content/plugins/`.

## API

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/whoami` | Verifica la llave de comercio · devuelve `tenantId`, `peyConfigured`, `webhookConfigured`, `version` |
| `POST` | `/charges` | Crea (o reutiliza) cobro CoDi. Body: `orderId`, `amount`, `concept` |
| `GET` | `/charges/{chargeId}` | Estado del cobro · nunca devuelve el código de casillero |
| `POST` | `/charges/{chargeId}/unlock` | Código de casillero (solo si el cobro está pagado) |
| `POST` | `/webhook/pey` | Callback de Pey con firma Standard Webhooks |

Todas las rutas de comercio requieren `Authorization: Bearer psl_…`. Las respuestas de error no incluyen detalles internos.

## Documentación

| Doc | Contenido |
| --- | --- |
| [`docs/RETO.md`](./docs/RETO.md) | Reto y criterios del bounty |
| [`docs/arquitectura.md`](./docs/arquitectura.md) | Capas, DynamoDB, plugin, seguridad |
| [`docs/prueba.md`](./docs/prueba.md) | Verificación local y checklist |

## Estructura

```
bounties/wordpress/
├── README.md
├── docs/
├── infra/                 # CDK PaseleWpBountyStack
├── lambdas/               # shared + handlers
├── ops/keys.py            # emisión/revocación de llaves (CLI, no HTTP)
└── plugin/
    ├── build_zip.py       # empaqueta pasele-codi-<versión>.zip
    └── pasele-codi/       # GPL-2.0-or-later
```

## Notas

- El plugin no conoce la llave de Pey: solo la URL del backend y la llave de comercio Pasele.
- Un webhook se deduplica por `transactionId`; un pedido solo se marca pagado con transición condicional.
- Límites conocidos: el código de casillero no está ligado a una cerradura física (el backend lo genera; la integración con hardware no está implementada); `numRef` de 6 dígitos puede colisionar a volumen alto.
