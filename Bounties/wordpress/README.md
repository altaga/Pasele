# <img src="./docs/img/logo.svg" width="36" height="36" alt=""> CoDi Gateway para WooCommerce

> Plugin WooCommerce + backend serverless (CDK · Lambda · API Gateway · DynamoDB) para aceptar **CoDi (QR Banxico)** con el API de Pey.
> Proyecto 100 % independiente — prefijos `codi-wp-*`, llave de comercio `cgwp_live_…`.

Cada comercio despliega el backend en **su propia cuenta AWS** y usa **su propia llave de Pey**. Nosotros entregamos el motor; el comercio aporta su cuenta AWS, su llave de Pey y su llave de comercio emitida localmente.

**En una frase:** tu cliente elige "Pago con CoDi (QR)" en el checkout de WooCommerce, escanea el QR con la app de su banco, paga, y el pedido pasa solo de *En espera* a *Pagado*.

## Ya está probado en producción

No es una maqueta. Funciona hoy en una tienda WooCommerce real, con el backend real en AWS y el API real de Pey. Se han hecho **tres cobros reales** de $0.01 MXN con una app bancaria y los tres pasaron a *Pagado*:

| Cobro | Transacción de Pey | Fecha |
| --- | --- | --- |
| $0.01 MXN | `01M92PZ66DHJRFA59RBTNSW1JB` | 5 dic 2026 |
| $0.01 MXN | `01M92D60S7BQED13VCP9YC6D2K` | 5 dic 2026 |
| $0.01 MXN | `01M92CP5QT71A9C4VB94YEMJQF` | 5 dic 2026 |

Demo viva: https://codi-woo-prueba.vercel.app

**Compruébalo tú en 2 minutos:** abre la demo, pulsa *Generar QR de cobro*, escanea el QR y paga un centavo. La página crea un pedido en la tienda, y lo ves pasar a *Pagado*. El cargo es real y no se devuelve.

![La demo en producción: el módulo instalado, su zip y las comprobaciones en vivo](./docs/img/demo-modulo.png)

*Lo que la tienda responde en vivo: versión de WordPress y WooCommerce, el módulo activo, y el zip que puedes descargar con su huella SHA-256 (la misma del archivo instalado en la tienda).*

![Los cobros reales y sus transacciones de Pey](./docs/img/demo-pagos.png)

*Los cobros reales hechos en esta tienda, con el número de transacción de Pey de cada uno. Tu banco muestra el mismo cargo.*

### Cómo se ve dentro de WordPress

| Plugin instalado | Ajustes de pago | Checkout |
| --- | --- | --- |
| ![Plugins](./docs/img/plugins.png) | ![Ajustes](./docs/img/ajustes.png) | ![Checkout](./docs/img/checkout.png) |

La URL del backend sale difuminada a propósito en la captura.

### Las pruebas por dentro

Capturas reales del 6 dic 2026, con el ID de cuenta y las URLs tapados. Cada una responde una pregunta distinta.

**¿Está en AWS?** Los stacks de CloudFormation, `codi-gateway-woo` entre ellos, están en `UPDATE_COMPLETE`:

![CloudFormation](./docs/img/aws-cloudformation.png)

**¿Es código real?** Las 4 funciones Lambda de este proyecto, en Python 3.12:

![Lambda](./docs/img/aws-lambda.png)

**¿Guarda los pagos?** La tabla de cobros: los tres cobros pagados llevan su transacción de Pey, y hay una fila `WEBHOOK#` por cada aviso firmado que Pey envió.

![DynamoDB](./docs/img/aws-dynamodb.png)

**¿Hay una API pública?** API Gateway con la API `CodiWpApi`:

![API Gateway](./docs/img/aws-api-gateway.png)

**¿Se movió dinero de verdad?** Las mismas transacciones en el panel de Pey y en la app del banco:

![Panel de Pey](./docs/img/pey-transacciones.png)

![App del banco](./docs/img/banco.png)

En el panel de Pey se ven las transacciones de este proyecto (`01M92PZ66DHJRFA59RBTNSW1JB`, `01M92D60S7BQED13VCP9YC6D2K` y `01M92CP5QT71A9C4VB94YEMJQF`). Lo que no pertenece a él está tapado en las capturas.

## Úsalo en tu tienda en 5 pasos

Necesitas: una cuenta de AWS con AWS CLI configurado, Python 3.12, Node.js, una llave de API de Pey y una tienda WordPress 6.5+ con WooCommerce y PHP 8.1+.

**1. Despliega el backend** (una sola vez, en tu cuenta de AWS):

```powershell
cd infra
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
pip install -r ../lambdas/requirements.txt -t ../lambdas/
cdk bootstrap
cdk deploy CodiWpStack
```

Al terminar te da `ApiUrl`, `WebhookUrl` y los nombres de dos secretos. Los vas a usar abajo.

**2. Guarda tu llave de Pey** en AWS (nunca en el código):

```bash
aws secretsmanager put-secret-value --secret-id <PeyApiKeySecretName> --secret-string "<tu llave de Pey>"
aws secretsmanager put-secret-value --secret-id <PeyWebhookSecretName> --secret-string "whsec_..."
```

**3. En Pey, registra el aviso de pago:** pon la `WebhookUrl` de tu despliegue como destino del evento `codi.qr.payment_received`. El secreto `whsec_...` que Pey te da para ese destino es el que guardaste en el paso 2.

El webhook es parte de este proyecto y corre en tu cuenta: `POST /webhook/pey`, atendido por [`lambdas/webhook_pey`](./lambdas/webhook_pey/handler.py). No pasa por ningún intermediario.

- Rechaza todo aviso sin una firma Standard Webhooks válida.
- Registra el aviso como procesado solo después de marcar el cobro; si falla al guardar, Pey puede reintentar.
- Solo marca como pagado un cobro pendiente cuyo monto coincide con lo pagado.

Para comprobar que quedó publicado y protegido, un aviso sin firma debe responder `401`:

```powershell
curl.exe -i -X POST "<WebhookUrl>" -d "{}"
```

**4. Crea tu llave de comercio:**

```powershell
cd ..   # raíz del proyecto
$env:CHARGES_TABLE = "codi-wp-charges"
python ops/keys.py issue --label "Mi tienda"
```

Se muestra una sola vez. Guárdala.

**5. Instala el plugin:** en WordPress, **Plugins → Añadir nuevo → Subir plugin** y sube `codi-gateway-woo-1.3.0.zip` (descárgalo de la demo o genéralo con `python plugin/build_zip.py`). Actívalo, ve a **WooCommerce → Ajustes → Pagos → CoDi Gateway**, pega la `ApiUrl` y tu llave `cgwp_live_…` y guarda. Al guardar, el plugin verifica la conexión.

Listo: el método "Pago con CoDi (QR)" ya aparece en tu checkout. Si algo falta, el sistema no inventa nada: sin llave de Pey responde `503` y un pedido solo pasa a pagado cuando el backend confirma el cobro con Pey.

Humans: este README. Agentes: [`docs/arquitectura.md`](./docs/arquitectura.md) + [`docs/prueba.md`](./docs/prueba.md).

## Qué incluye el plugin (1.3.0)

- Pasarela de WooCommerce para **Checkout con bloques** y checkout clásico, compatible con **HPOS**. Requiere WordPress 6.5+, WooCommerce 8.5+ y PHP 8.1+.
- Español (México) y solo MXN. QR en la página con librería local (sin scripts inline, compatible con CSP estricta).
- La llave de comercio se guarda **cifrada** (libsodium) y nunca se devuelve al navegador. El plugin no conoce tu llave de Pey, solo la URL del backend.
- El pedido pasa a pagado cuando el backend confirma el cobro con Pey: por consulta de la página o por una tarea cada 5 minutos que revisa los pedidos en espera de las últimas 24 h.
- Si el webhook no llega, el backend consulta a Pey las transacciones del QR (como máximo una vez cada 15 s) y solo acepta un pago `PAID` por el monto exacto.
- Sin modo simulado. Ganchos para integraciones: `codi_woo_charge_created`, `codi_woo_paid`, `codi_woo_concept`.

## Qué pone cada parte

| Parte | Quién la pone |
| --- | --- |
| Código (plugin, Lambdas, stack CDK) | Este proyecto |
| Cuenta AWS y despliegue (`cdk deploy`) | Tú |
| Llave de Pey y secreto del webhook | Tú, en Secrets Manager |
| Llave de comercio (`cgwp_live_…`) | Tú, con `ops/keys.py` |
| URL del backend (`ApiUrl`) | Tú, en los ajustes del plugin |

## API

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/whoami` | Verifica la llave de comercio; devuelve `tenantId`, `peyConfigured`, `webhookConfigured`, `version` |
| `POST` | `/charges` | Crea (o reutiliza) un cobro CoDi. Body: `orderId`, `amount`, `concept` |
| `GET` | `/charges/{chargeId}` | Estado del cobro (`pending` / `paid`) y `transactionId` |
| `POST` | `/webhook/pey` | Aviso de Pey con firma Standard Webhooks |

Las rutas de comercio exigen `Authorization: Bearer cgwp_…`. Los errores no incluyen detalles internos.

## Estructura

```
.
├── README.md
├── docs/            arquitectura, prueba, guion del video e imágenes
├── infra/           CDK (CodiWpStack)
├── lambdas/
│   ├── shared/      código común
│   └── whoami · create_charge · get_status · webhook_pey   (un handler cada una)
├── ops/keys.py      emisión y revocación de llaves cgwp_
├── plugin/          codi-gateway-woo (GPL-2.0-or-later) y build_zip.py
├── local/           backend y WordPress en Docker, con DynamoDB Local
├── demo-prod/       demo pública (Next.js en Vercel) y su tienda de prueba
└── tests/           pruebas unitarias, de integración y del contrato del plugin
```

Más detalle: [arquitectura](./docs/arquitectura.md) · [guía de prueba](./docs/prueba.md) · [guion del video](./docs/guion-video.md).

Límite conocido: el `numRef` de 6 dígitos puede colisionar con mucho volumen.

## Uso de IA

Para este proyecto se usaron herramientas de inteligencia artificial como apoyo en el código, el diseño y la documentación.
