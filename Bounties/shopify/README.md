# <img src="./docs/img/logo.svg" width="36" height="36" alt=""> CoDi Gateway para Shopify

> **Hackatón México 2026 · Bounty Shopify**
> Cobra pedidos de Shopify con **CoDi** (QR de tu banco) y deja el pedido **marcado como pagado** solo, sin que tengas que revisar nada a mano.

**En una frase:** tu cliente escanea un QR con su app del banco, paga, y el pedido de Shopify pasa de *Pago pendiente* a *Pagado*, con el número de transacción de Pey anotado.

## Ya está probado en producción

No es una maqueta. Funciona hoy contra el backend real en AWS, el API real de Pey y una tienda real de Shopify (de desarrollo):

| Qué | Resultado |
| --- | --- |
| Pedidos | **#1003** y **#1004**, de *Pago pendiente* a **Pagado** |
| Cobros | 2 de $0.01 MXN **reales**, pagados con una app bancaria el 6 dic 2026 |
| Transacciones de Pey | `01M970PAYDK0S5QXRD2TPQZWH8` (#1003) y `01M979NDT6MY9FCP4A564GWXZN` (#1004, ya con la versión final del backend); ambas están en la nota del pedido en Shopify |
| Quién marcó el pedido | El backend, sin intervención humana, al confirmar el pago con Pey |
| Demo viva | https://codi-shopify-prueba.vercel.app |

**Compruébalo tú en 2 minutos:** abre la demo, pulsa *Generar QR de cobro*, escanea el QR y paga un centavo. La página te muestra el pedido pasando a *Pagado*. El cargo es real y no se devuelve.

![La demo en producción](./docs/img/demo-pagina.png)

*La demo pública. Arriba, el botón que crea el pedido y el QR. Abajo, el pedido pagado y las comprobaciones en vivo.*

![Pedido #1003 pagado, con su transacción de Pey, y las comprobaciones del backend](./docs/img/demo-pedido-pagado.png)

*Cada vez que abres la página consulta la tienda y el backend de verdad: la app instalada, la moneda, la llave aceptada, y que sin llave o sin firma el backend rechaza (401).*

### Las pruebas por dentro

Capturas reales del 6 dic 2026, con el ID de cuenta y las URLs tapados. Cada una responde una pregunta distinta.

**¿Está en AWS?** Los stacks de CloudFormation, `codi-gateway-shopify` entre ellos, están en `UPDATE_COMPLETE`:

![CloudFormation](./docs/img/aws-cloudformation.png)

**¿Es código real?** Las 3 funciones Lambda de este proyecto, en Python 3.12:

![Lambda](./docs/img/aws-lambda.png)

**¿Guarda los pagos?** La tabla `codi-shopify-Charges`: los dos cobros pagados llevan su transacción de Pey; los dos sin pagar siguen en `pending`.

![DynamoDB](./docs/img/aws-dynamodb.png)

**¿Hay una API pública?** API Gateway con la API `codi-shopify-api`:

![API Gateway](./docs/img/aws-api-gateway.png)

**¿Lo ve el comerciante?** Los pedidos en el admin de Shopify, y el #1004 con la nota que escribió el backend y la línea de tiempo:

![Pedidos de Shopify](./docs/img/shopify-pedidos.png)

![Pedido #1004](./docs/img/shopify-pedido-1004.png)

**¿Se movió dinero de verdad?** Las mismas transacciones en el panel de Pey y en la app del banco:

![Panel de Pey](./docs/img/pey-transacciones.png)

![App del banco](./docs/img/banco.png)

En el panel de Pey se ven las transacciones de este proyecto (`01M979NDT6MY9FCP4A564GWXZN` y `01M970PAYDK0S5QXRD2TPQZWH8`). Lo que no pertenece a él está tapado en las capturas.

## Úsalo en tu tienda en 6 pasos

Necesitas: una cuenta de AWS con AWS CLI configurado, Python 3.12, Node.js, una llave de API de Pey y una tienda Shopify.

**1. Despliega el backend** (una sola vez, en tu cuenta de AWS):

```powershell
cd infra
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
cd ../lambdas
pip install -r requirements.txt -t .
cd ../infra
cdk deploy
```

Al terminar te da `ApiUrl`, `WebhookUrl` y los nombres de tres secretos. Los vas a usar abajo.

**2. Guarda tu llave de Pey** en AWS (nunca en el código):

```bash
aws secretsmanager put-secret-value --secret-id <PeyApiKeySecretName> --secret-string "<tu llave de Pey>"
aws secretsmanager put-secret-value --secret-id <PeyWebhookSecretName> --secret-string "whsec_..."
```

**3. En Pey, registra el aviso de pago:** pon la `WebhookUrl` de tu despliegue como destino del evento `codi.qr.payment_received`. El secreto `whsec_...` que Pey te da para ese destino es el que guardaste en el paso 2.

El webhook es parte de este proyecto y corre en tu cuenta: `POST /webhooks/pey`, atendido por [`lambdas/webhook_pey`](./lambdas/webhook_pey/handler.py). No pasa por ningún intermediario.

- Rechaza todo aviso sin una firma Standard Webhooks válida.
- Procesa cada transacción una sola vez; si falla al guardar, la libera para que Pey reintente.
- Solo marca como pagado un cobro pendiente cuyo monto coincide con lo pagado.

Para comprobar que quedó publicado y protegido, un aviso sin firma debe responder `401`:

```powershell
curl.exe -i -X POST "<WebhookUrl>" -d "{}"
```

**4. Conecta tu tienda Shopify:** en el Dev Dashboard crea una app con permisos `read_orders` y `write_orders`, instálala en tu tienda y activa el acceso a datos protegidos de clientes. Guarda sus credenciales en AWS:

```bash
aws secretsmanager put-secret-value --secret-id <ShopifyAdminSecretName> --secret-string '{"shop":"tu-tienda.myshopify.com","clientId":"...","clientSecret":"..."}'
```

**5. Crea tu llave de comercio:**

```powershell
cd ..   # raíz del proyecto
$env:API_KEYS_TABLE = "codi-shopify-ApiKeys"
python ops/keys.py issue --label "Mi tienda"
```

Se muestra una sola vez. Guárdala.

**6. Cobra un pedido.** Desde tu servidor, cuando el cliente elija pagar con CoDi:

```bash
curl -X POST "<ApiUrl>/charges"   -H "Authorization: Bearer cgshp_live_..."   -H "Idempotency-Key: order:<id del pedido>"   -H "Content-Type: application/json"   -d '{"amount": 0.01, "orderId": "<id del pedido>", "shop": "tu-tienda.myshopify.com", "concept": "Pedido #1003"}'
```

La respuesta trae `qrString`: dibújalo como QR. Después consulta `GET <ApiUrl>/charges/<chargeId>` cada pocos segundos. Cuando el cliente paga, el cobro pasa a `paid` y Shopify marca el pedido como pagado.

**Un ejemplo completo que ya hace todo esto** es la página de la demo: [`demo-prod/web`](./demo-prod/web) (crea el pedido, pide el cobro, muestra el QR y espera el pago). Copia de ahí.

Si algo falta, el sistema no inventa nada: sin llave de Pey responde `503`, sin firma válida el aviso se rechaza con `401`, y un pedido solo se marca como pagado si debe exactamente el importe cobrado, en MXN.

## Qué es y qué no es

- **Es** un backend serverless (AWS CDK, Lambda Python 3.12, DynamoDB) que cobra con CoDi y marca el pedido de Shopify como pagado, más un ejemplo completo en [`demo-prod/web`](./demo-prod/web) que puedes copiar.
- **No es** un método de pago dentro del checkout nativo de Shopify (`payments.offsite.render`): eso requiere aprobación como Shopify Payments Partner y mTLS, y no está construido.
- **No incluye** instalación por OAuth: tú creas la app en el Dev Dashboard y guardas sus credenciales en AWS (paso 4).

## Cómo se marca el pedido

El pedido solo se marca como pagado si pertenece a la tienda configurada y debe exactamente el importe cobrado, en MXN. Si Shopify falla, el cobro sigue pagado y se reintenta en la siguiente consulta del cobro; no hay tarea en segundo plano. Sin credenciales válidas de Shopify, los pedidos no se tocan.

Los cobros y sus claves de idempotencia se borran 90 días después de crearse. El acuerdo de privacidad lo redacta y adopta quien opera la app ([borrador](./docs/acuerdo-privacidad.md)).

## API

| Método | Ruta | Descripción |
| --- | --- | --- |
| `POST` | `/charges` | Crea cobro y QR (`amount` en MXN, idempotente por `Idempotency-Key`) |
| `GET` | `/charges/{chargeId}` | Estado del cobro (`pending` → `paid`); concilia con Pey y sincroniza el pedido |
| `POST` | `/webhooks/pey` | Aviso de Pey (firma Standard Webhooks, sin llave de comercio) |

Las rutas de `/charges` exigen `Authorization: Bearer cgshp_live_…`. Un cobro solo es visible para el comercio que lo creó; otro comercio recibe `404`. La API no tiene CORS: su único cliente es un servidor.

## Estructura

```
.
├── README.md
├── docs/            arquitectura, prueba y borrador de acuerdo de privacidad
├── infra/           CDK (CodiShopifyStack)
├── lambdas/
│   ├── shared/      código común, una sola copia
│   └── create_charge · get_status · webhook_pey   (un handler cada una)
├── ops/keys.py      emisión y revocación de llaves cgshp_
├── local/           backend en Docker con DynamoDB Local
├── demo-prod/       ejemplo completo y demo pública (Next.js en Vercel)
└── tests/           46 pruebas (unitarias y con DynamoDB Local)
```

Más detalle: [arquitectura](./docs/arquitectura.md) · [guía de prueba](./docs/prueba.md).

## Uso de IA

Para este proyecto se usaron herramientas de inteligencia artificial como apoyo en el código, el diseño y la documentación.
