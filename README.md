# Pasele

**Pásale. Cara solo si importa.**

Pasele permite acceder a casilleros, equipos o entregas mediante un pago con CoDi: al confirmarse el cobro, el acceso se libera de inmediato. En operaciones cotidianas, el pago es suficiente para completar el flujo sin pasos adicionales. Cuando el contenido o el uso requieren mayor control —documentos, bienes de alto valor o verificación de identidad—, el sistema solicita una confirmación facial antes de abrir. El resultado es una experiencia ágil en el día a día, con verificación reforzada solo en los casos que lo ameritan.

> Demo del Hackatón México 2026. No es un producto bancario oficial. Cobros vía [API Pey](https://docs.pey.mx/).

## Stack

- Next.js (App Router) + TypeScript + Tailwind + componentes estilo shadcn/ui
- SQLite + Prisma
- Pey CoDi QR + webhooks (Standard Webhooks)
- Cara MVP: embedding en browser + cosine similarity (cámara real + botones demo)

## Arranque local

```bash
cp .env.example .env
npm install
npx prisma db push
npm run db:seed
npm run dev
```

Abre [http://127.0.0.1:3456](http://127.0.0.1:3456).

Scripts útiles:

| Script | Qué hace |
| --- | --- |
| `npm run dev` | Next en puerto **3456** |
| `npm run build` | Build de producción |
| `npm run db:push` | Aplica schema Prisma |
| `npm run db:seed` | 2 casilleros + 1 device |

## Demo sin Pey (MOCK)

Por defecto `MOCK_PAYMENTS=true`:

1. Entra a `/demo`
2. **Casillero comida** → Generar QR → **Simular pago** → LED verde / ABIERTO
3. **Casillero documentos** → QR → Simular pago → cara (cámara o **Simular match**) → ABIERTO
4. Reinicia documentos → pago → **Simular reject** → permanece CERRADO
5. Mira `/ops` (payment_received, face_required, face_matched, face_rejected, unlocked)

Para apagar mock: `MOCK_PAYMENTS=false` + keys Pey reales.

## Configurar Pey + webhook

1. Crea API key en [portal.pey.mx](https://portal.pey.mx)
2. Pon `PEY_API_KEY` y `PEY_WEBHOOK_SECRET` en `.env`
3. `MOCK_PAYMENTS=false`
4. Expón tu local:

```bash
# ejemplo cloudflare
cloudflared tunnel --url http://127.0.0.1:3456

# o ngrok
ngrok http 3456
```

5. En el portal Pey, webhook URL: `https://<tu-tunel>/api/webhooks/pey`
6. Genera un QR desde la demo y paga con un monto pequeño (p. ej. $1.00 / $0.01 según tu cuenta)

El handler verifica firma Standard Webhooks, deduplica por `transactionId` y luego aplica la regla de sensitivity.

**Nunca** expongas `PEY_API_KEY` al cliente.

## Regla de negocio

- `sensitivity = none` → unlock solo con pago CoDi confirmado
- `sensitivity = identity | age | authorized | high_value` → pago + match facial → unlock
- Biometría **nunca** sustituye el pago
- Default: **1 pago = 1 unlock** (`UNLOCK_TTL_MINUTES`)

## Hardware stub

`POST /api/devices/:id/unlock` responde `RELAY_OPEN` solo si hay un asset del device en `unlocked`. La UI simula chapa con LED verde/rojo.

## Guion video (≤3 min)

1. Casillero comida: QR → simular/pago → abre
2. Casillero documentos: QR → pago → cara → abre
3. Otra persona / reject → no abre
4. Tablero `/ops` con eventos

## Checklist entrega hackatón

Fechas, premios, bounties y reglas: [docs/hackaton-mexico-2026.md](docs/hackaton-mexico-2026.md).  
Checklist §10: [docs/entrega-hackaton.md](docs/entrega-hackaton.md).

Carpetas listas:

- `docs/` — arquitectura, Pey, terceros, checklist
- `privateDocs/` — notas internas de ensayo (no entregable)

## Estructura

```
app/               # rutas UI + API (ranking general)
components/        # UI demo, ops, shadcn-like
docs/              # docs públicas hackatón
privateDocs/       # notas internas
lib/               # pey, access, face, db
prisma/            # schema + seed
bounties/shopify/  # entregable Shopify bounty (CDK + Lambda + app)
bounties/wordpress/# entregable WordPress bounty (CDK + Lambda + plugin)
```

## Variables de entorno

Copia `.env.example`. Claves: `PEY_API_KEY`, `PEY_WEBHOOK_SECRET`, `PEY_API_BASE`, `NEXT_PUBLIC_APP_URL`, `DATABASE_URL`, `MOCK_PAYMENTS`, `FACE_MATCH_THRESHOLD`.
