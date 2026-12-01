# Pasele × WordPress/WooCommerce — Bounty CoDi

> Plugin WooCommerce + backend serverless (Lambda/API Gateway/DynamoDB) para aceptar pagos CoDi vía el API de Pey.  
> Entregable independiente del bounty Shopify — código, infra y recursos con prefijo `pasele-wp-*`.

---

## Estructura

```
bounties/wordpress/
├── README.md                  ← este archivo
├── .env.example
├── .gitignore
├── docs/
│   └── RETO.md                ← descripción del reto y arquitectura
├── infra/                     ← AWS CDK (Python)
│   ├── app.py
│   ├── cdk.json
│   ├── requirements.txt
│   └── stacks/
│       └── wordpress_stack.py
├── lambdas/                   ← Handlers Python
│   ├── requirements.txt
│   ├── shared/
│   │   ├── db.py              ← DynamoDB helpers
│   │   ├── pey_client.py      ← Pey CoDi API client
│   │   └── response.py        ← Lambda response helpers
│   ├── create_charge/
│   │   └── handler.py
│   ├── webhook_pey/
│   │   └── handler.py
│   ├── get_status/
│   │   └── handler.py
│   ├── unlock/
│   │   └── handler.py
│   └── mock_pay/
│       └── handler.py
└── plugin/
    └── pasele-codi/           ← Plugin WP (zip e instala)
        ├── pasele-codi.php    ← Header GPL-2.0+
        ├── includes/
        │   ├── class-wc-gateway-pasele-codi.php
        │   └── class-pasele-codi-api.php
        └── assets/
            ├── css/pasele-codi.css
            └── js/
                ├── pasele-codi-checkout.js
                └── qrcode.min.js    ← placeholder; see below
```

---

## Requisitos

- **Python 3.12+**, **pip**, **AWS CLI** configurado, **AWS CDK** (`npm i -g aws-cdk`)
- **WordPress 6.0+** con **WooCommerce 7.0+**
- Credenciales Pey (API key + webhook secret) — o `MOCK_PAYMENTS=true` para desarrollo

---

## 1. Desplegar el backend (CDK)

```bash
cd bounties/wordpress/infra

# Entorno virtual
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt

# Instalar dependencias de los Lambdas
pip install -r ../lambdas/requirements.txt -t ../lambdas/

# Bootstrap CDK (solo la primera vez)
cdk bootstrap

# Desplegar
cdk deploy PaseleWpBountyStack
```

Al terminar, CDK imprime:

| Output | Valor |
| --- | --- |
| **ApiUrl** | `https://xxxxxxx.execute-api.us-east-1.amazonaws.com/prod/` |
| **WebhookUrl** | `https://xxxxxxx.execute-api.us-east-1.amazonaws.com/prod/webhook/pey` |
| **TableName** | `pasele-wp-charges` |

Registra el **WebhookUrl** en tu [dashboard de Pey](https://dashboard.pey.mx/) para recibir el evento `codi.qr.payment_received`.

### Variables de entorno en Lambda

Después del deploy, configura en la consola de Lambda (o vía CDK context/SSM):

| Variable | Descripción |
| --- | --- |
| `PEY_API_KEY` | API key de Pey (nunca en código) |
| `PEY_WEBHOOK_SECRET` | Secreto para verificar Standard Webhooks de Pey |
| `MOCK_PAYMENTS` | `true` para desarrollo sin Pey real; `false` en producción |

---

## 2. Instalar el plugin en WordPress

### Opción A: Desde zip

```bash
cd bounties/wordpress/plugin

# Descargar QR library real (recomendado)
curl -o pasele-codi/assets/js/qrcode.min.js \
  https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js

# Crear zip
# Windows (PowerShell):
Compress-Archive -Path pasele-codi -DestinationPath pasele-codi.zip
# macOS/Linux:
# zip -r pasele-codi.zip pasele-codi/
```

1. Ve a **wp-admin → Plugins → Añadir nuevo → Subir plugin**.
2. Sube `pasele-codi.zip` → **Instalar** → **Activar**.

### Opción B: Manual

Copia la carpeta `pasele-codi/` a `wp-content/plugins/` y activa desde wp-admin.

### Configurar

1. **WooCommerce → Ajustes → Pagos → Pasele CoDi**.
2. Pega la **URL Base del API** (el `ApiUrl` que imprimió CDK).
3. Ajusta el título, descripción y nota de modo mock si aplica.
4. **Guardar cambios**.

---

## 3. Probar con mock pay

Con `MOCK_PAYMENTS=true` en los Lambdas:

1. Agrega un producto al carrito en tu tienda WooCommerce.
2. Ve al checkout → selecciona **Pago con CoDi (QR)** → **Realizar pedido**.
3. En la página de agradecimiento verás el QR y el mensaje "Esperando pago…".
4. Simula el pago con curl:

```bash
# Reemplaza <chargeId> y <API_URL>
curl -X POST https://<API_URL>/charges/<chargeId>/mock-pay
```

5. En ~3 segundos el polling detecta el pago y la página muestra "¡Pago recibido!".
6. El pedido en WooCommerce pasa a **Procesando**.

### Endpoint mock-pay desde el navegador

También puedes llamar al mock-pay desde la consola del navegador:

```js
fetch(paseleCoDiConfig.apiBase + '/charges/' + paseleCoDiConfig.chargeId + '/mock-pay', { method: 'POST' })
  .then(r => r.json()).then(console.log);
```

---

## 4. Flujo en producción (MOCK_PAYMENTS=false)

1. El plugin crea un cobro CoDi real vía Pey → se genera un QR Banxico válido.
2. El cliente escanea con su app bancaria (BBVA, Banorte, Santander, etc.).
3. Pey envía `codi.qr.payment_received` al **WebhookUrl**.
4. El Lambda `webhook_pey` verifica la firma, deduplica y marca pagado en DynamoDB.
5. El polling del plugin detecta `status: paid` y marca el pedido WooCommerce como completado.
6. Opcionalmente, el plugin llama a `/charges/{chargeId}/unlock` para obtener el código de desbloqueo del casillero Pasele.

---

## 5. Arquitectura

```
┌──────────────────┐    POST /charges     ┌──────────────────┐
│  WooCommerce     │ ───────────────────→ │  API Gateway     │
│  (Plugin PHP)    │ ←─────────────────── │  + Lambda        │
│                  │    { chargeId, QR }   │  (Python 3.12)   │
│                  │                       │                  │
│  Polling cada 3s │    GET /charges/{id}  │                  │
│ ────────────────→│ ───────────────────→ │  get_status      │
│                  │ ←─── { status }       │                  │
└──────────────────┘                       └────────┬─────────┘
                                                    │
                    ┌─── Pey webhook ───┐           │
                    │ POST /webhook/pey │           │ DynamoDB
                    │ codi.qr.payment_  │           │ pasele-wp-charges
                    │ received          │───────────┤
                    └───────────────────┘           │
                                                    │
                    ┌───────────────────┐           │
                    │ POST /charges/    │           │
                    │ {id}/unlock       │───────────┘
                    └───────────────────┘
```

---

## Notas

- **Sin secretos en código.** Las API keys se inyectan como variables de entorno en Lambda.
- **Idempotencia.** El webhook deduplica por `transactionId` antes de marcar pagado.
- **GPL-2.0-or-later.** El plugin cumple la licencia requerida por WordPress.org.
- **Independiente de Shopify.** Stack name, tabla DynamoDB, prefijos de Lambda y Gateway son completamente distintos.
- **QR library.** El archivo `qrcode.min.js` incluido es un placeholder. Descarga la versión real antes de publicar (ver paso 2).

---

## Licencia

Plugin WordPress: [GPL-2.0-or-later](https://www.gnu.org/licenses/gpl-2.0.html)  
Backend (Lambdas + CDK): misma licencia que el repositorio principal de Pasele.
