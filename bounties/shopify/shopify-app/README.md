# App — Pasele × Shopify

UI + BFF Express independiente para el bounty Shopify. El navegador **nunca** habla directo con Pey ni con el API Gateway; solo con este servidor, que añade `Authorization: Bearer pshp_…` hacia el backend del comercio.

> **Alcance:** este BFF opera con la llave de comercio (`PASELE_API_KEY`) configurada en el servidor, sin flujo OAuth de instalación. La extensión nativa de Shopify Payments (`payments.offsite.render` / mTLS / Payments Apps API) **no está implementada**.

## Variables de entorno

Copia `.env.example` → `.env`:

| Variable | Default | Uso |
| --- | --- | --- |
| `PORT` | `3457` | Puerto HTTP |
| `API_BASE_URL` | `http://127.0.0.1:4101` | Backend Pasele (`https://` obligatorio en producción; bloquea IPs privadas y `169.254.0.0/16`) |
| `ALLOW_HTTP_DEV` | `false` | Solo desarrollo local (`true` permite `http://` únicamente hacia `127.0.0.1`, `localhost`, `shopify-api` o `host.docker.internal`) |
| `FETCH_TIMEOUT_MS` | `15000` | Timeout hacia el backend |
| `PASELE_API_KEY` | *(vacío)* | Llave de comercio `pshp_live_…` (o `pshp_test_…`). Sin ella las rutas `/api/charges*` responden `503` (fail-closed) |
| `SHOPIFY_API_SECRET` | *(vacío)* | Secreto del app Shopify para verificar `X-Shopify-Hmac-Sha256` en `/webhooks/shopify/compliance`. Sin él responde `503` (fail-closed) |

En Docker Compose, `API_BASE_URL=http://shopify-api:8080`.

## Arranque y pruebas

```bash
npm install
npm test      # 8 pruebas de seguridad (HMAC, Session Token JWT, SSRF, CSP, CSRF, rate limit, fail-closed)
npm start     # http://127.0.0.1:3457
```

## Rutas BFF

| Ruta app | Backend / comportamiento |
| --- | --- |
| `GET /api/meta` | Estado de configuración (`apiBaseConfigured`, `merchantKeyConfigured`, `complianceWebhookConfigured`) |
| `GET /api/health` | `GET /health` |
| `POST /api/charges` | `POST /charges` (reenvía `Idempotency-Key`, rate limit 30 req/min) |
| `GET /api/charges/:id` | `GET /charges/:id` |
| `POST /api/charges/:id/unlock` | `POST /charges/:id/unlock` (rate limit 30 req/min) |
| `POST /webhooks/shopify/compliance` | Webhooks obligatorios Shopify (`customers/data_request`, `customers/redact`, `shop/redact`) verificados con HMAC-SHA256 sobre cuerpo crudo |

## Seguridad y límites

- **CSP estricta** sin `unsafe-inline` (`script-src 'self'; style-src 'self'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` en `/api/*`.
- **CSRF** en mutaciones `/api/*`: rechaza `Sec-Fetch-Site` externo (`403`) y exige `Content-Type: application/json` (`415`).
- **Idempotencia:** la UI envía `Idempotency-Key` (`ui-order-<orderId>` o UUID) en cada cobro.
- **Compliance webhook:** devuelve `200` tras verificar HMAC sin lógica de borrado porque esta app no almacena PII de compradores.
- **`shopify.app.toml`:** plantilla de referencia sin `client_id` y no validada contra el esquema de Shopify CLI.
