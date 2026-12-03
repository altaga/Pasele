# Pasele

**Pásale. Cara solo si importa.**

Pasele permite acceder a casilleros, equipos o entregas mediante un pago con CoDi: al confirmarse el cobro, el acceso se libera de inmediato. En operaciones cotidianas, el pago es suficiente para completar el flujo sin pasos adicionales. Cuando el contenido o el uso requieren mayor control —documentos, bienes de alto valor o verificación de identidad—, el sistema solicita una confirmación facial con la cámara antes de abrir.

> Proyecto para Hackatón México 2026. No es un producto bancario oficial. Cobros vía [API Pey](https://docs.pey.mx/).

## Estructura del repositorio

Este repositorio contiene **tres proyectos completamente independientes** (Reglas §15):

| Proyecto | Carpeta | Stack | Estado |
| --- | --- | --- | --- |
| **Pasele Web** (ranking general) | raíz (`app/`, `components/`, `lib/`, `prisma/`) | Next.js 16 + TypeScript + Prisma/SQLite + Pey CoDi | Sin mocks; `npm run lint` y `npm run build` OK |
| **CoDi Gateway para Shopify** (bounty) | [`bounties/shopify/`](./bounties/shopify/) | AWS CDK (`CodiShopifyStack`) + Lambda Python 3.12 + DynamoDB + Express BFF | 100 % independiente; 36 tests Python + 8 Node OK |
| **CoDi Gateway para WooCommerce** (bounty) | [`bounties/wordpress/`](./bounties/wordpress/) | AWS CDK (`CodiWpStack`) + Lambda Python 3.12 + DynamoDB + Plugin `codi-gateway-woo` 1.3.0 | 100 % independiente; 28 tests Python + Woo 9.8.5 local OK |

- [`docs/`](./docs/) — documentación general del proyecto Pasele Web y reglas/checklist del hackatón.
- [`bounties/README.md`](./bounties/README.md) — índice de los dos proyectos de bounty y entorno local Docker ([`bounties/local/`](./bounties/local/)).
- [`bounties/textos-entrega-pey-build.md`](./bounties/textos-entrega-pey-build.md) — borradores de entrega en pey.build por bounty.

> Los dos bounties no tienen relación de código, marca ni funcionalidad con Pasele Web ni entre sí.

---

## Pasele Web (raíz)

### Stack

- Next.js (App Router) + TypeScript + Tailwind CSS + primitivas Radix UI
- SQLite + Prisma
- Pey CoDi QR + webhooks firmados (Standard Webhooks)
- Confirmación facial en navegador: embedding local + similitud coseno con cámara real

### Arranque local

```bash
cp .env.example .env
npm install
npx prisma db push
npm run db:seed
npm run dev
```

Abre [http://127.0.0.1:3456](http://127.0.0.1:3456).

| Script | Qué hace |
| --- | --- |
| `npm run dev` | Next.js en puerto **3456** |
| `npm run lint` | ESLint (solo app web raíz) |
| `npm run build` | Build de producción + verificación TypeScript |
| `npm run db:push` | Aplica schema Prisma |
| `npm run db:seed` | Crea 2 casilleros y 1 dispositivo iniciales |

### Configurar Pey + webhook (sin modo simulado)

No existe modo simulado: sin `PEY_API_KEY`, crear un cobro responde `503` explícito.

1. Crea tu API key productiva en [portal.pey.mx](https://portal.pey.mx)
2. Configura `PEY_API_KEY` y `PEY_WEBHOOK_SECRET` en `.env` (nunca en el cliente)
3. Expón tu entorno local o despliega en un dominio público con HTTPS:
   ```bash
   cloudflared tunnel --url http://127.0.0.1:3456
   ```
4. Registra el webhook en Pey: `https://<tu-dominio>/api/webhooks/pey`
5. Genera un QR desde `/demo` y págalo con una app bancaria CoDi

El handler verifica la firma Standard Webhooks, deduplica por `transactionId` y aplica la regla de sensibilidad del casillero.

### Regla de negocio

- `sensitivity = none` → apertura solo con pago CoDi confirmado por webhook
- `sensitivity = identity | age | authorized | high_value` → pago confirmado + verificación facial con cámara → apertura
- La biometría nunca sustituye el pago
- Default: **1 pago = 1 apertura** (`UNLOCK_TTL_MINUTES`)

### Límite de hardware

`POST /api/devices/:id/unlock` devuelve `RELAY_OPEN` solo si el dispositivo tiene un asset en estado `unlocked`. No hay integración con chapa física conectada en esta versión.

### Variables de entorno

Copia `.env.example`. Claves: `PEY_API_KEY`, `PEY_WEBHOOK_SECRET`, `PEY_API_BASE`, `NEXT_PUBLIC_APP_URL`, `DATABASE_URL`, `FACE_MATCH_THRESHOLD`, `UNLOCK_TTL_MINUTES`.

### Documentación

- [Reglas, fechas y premios](./docs/hackaton-mexico-2026.md)
- [Checklist de entrega (§10)](./docs/entrega-hackaton.md)
- [Arquitectura Pasele Web](./docs/arquitectura.md)
- [Integración Pey](./docs/integracion-pey.md)
- [Componentes previos y de terceros](./docs/componentes-terceros.md)
