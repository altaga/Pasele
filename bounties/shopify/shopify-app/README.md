# App demo — Pasele × Shopify

UI + BFF Express para el bounty. El navegador **nunca** habla directo con Pey; solo con este servidor, que proxya al API (Lambda local o API Gateway).

## Variables

Copia `.env.example` → `.env`:

| Variable | Default | Uso |
| --- | --- | --- |
| `PORT` | `3457` | Puerto HTTP |
| `API_BASE_URL` | `http://127.0.0.1:4101` | Backend Pasele |
| `FETCH_TIMEOUT_MS` | `15000` | Timeout hacia el API |

En Docker Compose, `API_BASE_URL=http://shopify-api:8080`.

## Arranque

```bash
npm install
npm start
```

Abre http://127.0.0.1:3457

## Rutas BFF

| Ruta app | Backend |
| --- | --- |
| `GET /api/health` | `GET /health` |
| `POST /api/charges` | `POST /charges` |
| `GET /api/charges/:id` | `GET /charges/:id` |
| `POST /api/charges/:id/mock-pay` | igual |
| `POST /api/charges/:id/unlock` | igual |

## Notas

- Locale UI: `es-MX`
- Validación de monto en el servidor
- Sin secretos Pey en el cliente
