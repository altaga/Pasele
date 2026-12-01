# Pasele × WordPress / WooCommerce — Cobro CoDi

> Plugin WooCommerce + backend serverless (CDK · Lambda · API Gateway · DynamoDB) para aceptar **CoDi** con el API de Pey.  
> Entregable independiente del bounty Shopify — prefijos `pasele-wp-*`.

Humans: este README. Agentes: [`docs/arquitectura.md`](./docs/arquitectura.md) + [`docs/prueba.md`](./docs/prueba.md).

## Plugin `pasele-codi` 1.1.0

- Pasarela `WC_Payment_Gateway` compatible con **HPOS**
- Checkout / thank-you en **español (México)**
- QR en página (qrcode.js + fallback)
- Polling AJAX con nonce, **Simular pago**, código de casillero
- Validación de API al guardar ajustes · solo MXN opcional
- `readme.txt` + `uninstall.php` al estilo WordPress.org

## Arranque rápido (Docker)

```bash
docker compose -f bounties/local/docker-compose.yml up --build
```

| Recurso | URL |
| --- | --- |
| WordPress | http://127.0.0.1:8085 · `admin` / `adminadmin` |
| API | http://127.0.0.1:4102/health |

Configura la pasarela con URL `http://wordpress-api:8080` (desde el contenedor WP).  
Guía: [`docs/prueba.md`](./docs/prueba.md) · [`../local/README.md`](../local/README.md)

## Deploy backend (CDK)

```bash
cd bounties/wordpress/infra
python -m venv .venv
# Windows: .venv\Scripts\activate
pip install -r requirements.txt
pip install -r ../lambdas/requirements.txt -t ../lambdas/
cdk bootstrap   # primera vez
cdk deploy PaseleWpBountyStack
```

| Output CDK | Uso |
| --- | --- |
| `ApiUrl` | Pegar en Ajustes → Pagos → Pasele CoDi |
| `WebhookUrl` | Registrar en dashboard Pey (`codi.qr.payment_received`) |
| `TableName` | `pasele-wp-charges` |

Variables Lambda: `PEY_API_KEY`, `PEY_WEBHOOK_SECRET`, `MOCK_PAYMENTS`.

## Instalar el plugin

```powershell
cd bounties/wordpress/plugin
Compress-Archive -Path pasele-codi -DestinationPath pasele-codi.zip -Force
```

Sube el zip en **Plugins → Añadir nuevo**, o monta la carpeta en `wp-content/plugins/` (como hace Docker).

## API

| Método | Ruta | Descripción |
| --- | --- | --- |
| `POST` | `/charges` | Body: `order_id`, `amount`, `concept` |
| `GET` | `/charges/{chargeId}` | Estado + `transactionId` / `unlockCode` |
| `POST` | `/charges/{chargeId}/mock-pay` | Solo mock |
| `POST` | `/charges/{chargeId}/unlock` | Código casillero |
| `POST` | `/webhook/pey` | Callback Pey |

## Documentación

| Doc | Contenido |
| --- | --- |
| [`docs/RETO.md`](./docs/RETO.md) | Reto y criterios del bounty |
| [`docs/arquitectura.md`](./docs/arquitectura.md) | Capas, DynamoDB, plugin |
| [`docs/prueba.md`](./docs/prueba.md) | Smoke API / checkout / checklist |

## Estructura

```
bounties/wordpress/
├── README.md
├── docs/
├── infra/                 # CDK PaseleWpBountyStack
├── lambdas/               # shared + handlers
└── plugin/pasele-codi/    # GPL-2.0-or-later
```

## Notas

- Sin secretos en el plugin: solo URL del API.
- Webhook deduplica por `transactionId`.
- Código e infra **no** se reutilizan del entregable Shopify.
