# Pasele × Shopify — Cobro CoDi / casillero

> **Hackatón México 2026 · Bounty Shopify ($60,000 MXN + kit MAX)**  
> Merchant Shopify cobra con CoDi (API Pey). Al confirmarse el pago se emite un token de casillero / fulfillment.

Humans: este README. Agentes: [`docs/arquitectura.md`](./docs/arquitectura.md) + [`docs/prueba.md`](./docs/prueba.md).

## Qué entrega

| Pieza | Descripción |
| --- | --- |
| Backend | CDK + Lambda Python + API Gateway + DynamoDB |
| App | Express + UI es-MX (demo de orden → QR → pago → unlock) |
| Pey | Crear QR CoDi + webhook `codi.qr.payment_received` (idempotente) |

IP (§15): solo el subtree `bounties/shopify/`. Independiente del MVP Next.js y de WordPress.

## Arranque rápido (Docker, sin installs globales)

```bash
docker compose -f bounties/local/docker-compose.yml up --build
```

- UI: http://127.0.0.1:3457  
- API: http://127.0.0.1:4101/health  

Detalle: [`../local/README.md`](../local/README.md) · [`docs/prueba.md`](./docs/prueba.md)

## Deploy AWS (CDK)

```bash
cd bounties/shopify/infra
python -m venv .venv
# Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Vendor deps por lambda (PowerShell)
cd ../lambdas
foreach ($d in "create_charge","webhook_pey","get_status","unlock") {
  pip install -r "$d/requirements.txt" -t $d
}
cd ../infra
cdk synth
cdk deploy
```

Salidas: `ApiUrl`, `WebhookUrl`. Los secretos de Pey se configuran en las Lambdas (`PEY_API_KEY`, `PEY_WEBHOOK_SECRET`). Sin ellos, los cobros y el webhook responden `503`; no hay modo simulado.

### App local apuntando a AWS

```bash
cd bounties/shopify/shopify-app
cp .env.example .env   # API_BASE_URL = ApiUrl
npm install
npm start              # :3457
```

## API

| Método | Ruta | Descripción |
| --- | --- | --- |
| `POST` | `/charges` | Crea cobro + QR (`amount` en MXN) |
| `GET` | `/charges/{chargeId}` | Estado |
| `POST` | `/charges/{chargeId}/unlock` | Token casillero |
| `POST` | `/webhooks/pey` | Callback Pey |

## Documentación

| Doc | Contenido |
| --- | --- |
| [`docs/RETO.md`](./docs/RETO.md) | Contexto del bounty y criterios |
| [`docs/arquitectura.md`](./docs/arquitectura.md) | Diseño, datos, seguridad |
| [`docs/prueba.md`](./docs/prueba.md) | Smoke UI / curl / checklist |

## Estructura

```
bounties/shopify/
├── README.md
├── docs/
├── infra/                 # CDK
├── lambdas/               # Handlers Python
└── shopify-app/           # Express + public/index.html
```

## Decisiones

- DynamoDB on-demand + GSI por `peyQrId` / `numRef`
- Tabla de webhooks con TTL (idempotencia)
- Sin modo simulado: el pedido pasa a `paid` solo con el webhook firmado de Pey.
- Prefijos `pasele-shopify-*` (cero overlap con WP)
