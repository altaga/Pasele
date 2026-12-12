# Pasele

**Pásale. Cara solo si importa.**

Pasele permite acceder a casilleros, equipos o entregas mediante un pago con CoDi: al confirmarse el cobro, el acceso se libera de inmediato. En operaciones cotidianas, el pago es suficiente para completar el flujo sin pasos adicionales. Cuando el contenido o el uso requieren mayor control —documentos, bienes de alto valor o verificación de identidad—, el sistema solicita una confirmación facial con la cámara antes de abrir.

> Proyecto para Hackatón México 2026. No es un producto bancario oficial. Cobros vía [API Pey](https://docs.pey.mx/).

## Estructura del repositorio

Este repositorio contiene **tres proyectos completamente independientes** (Reglas §15), más el firmware de la caja que acompaña a Pasele Web:

| Proyecto | Carpeta | Stack | Estado |
| --- | --- | --- | --- |
| **Pasele Web** (ranking general) | [`App/`](./App/) | Next.js 16 + TypeScript + Prisma/PostgreSQL + Pey CoDi + Amazon Rekognition | `npm test`, `npm run lint` y `npm run build` |
| **Caja física** (hardware de Pasele Web) | [`Firmware/caja-core2/`](./Firmware/caja-core2/README.md) | M5Stack Core2 + servo, PlatformIO, AWS IoT + consulta firmada, actualización por Wi-Fi | Firmware 0.2.15; compila y se sube por OTA |
| **CoDi Gateway para Shopify** (bounty) | [`Bounties/shopify/`](./Bounties/shopify/) | AWS CDK (`CodiShopifyStack`) + Lambda Python 3.12 + DynamoDB | 100 % independiente; probado en producción; 46 pruebas |
| **CoDi Gateway para WooCommerce** (bounty) | [`Bounties/wordpress/`](./Bounties/wordpress/) | AWS CDK (`CodiWpStack`) + Lambda Python 3.12 + DynamoDB + Plugin `codi-gateway-woo` 1.3.0 | 100 % independiente; probado en producción; 33 pruebas |

- [`Docs/docs/`](./Docs/docs/) — documentación general del proyecto Pasele Web y reglas/checklist del hackatón.
- [`Hook/`](./Hook/README.md) — una sola URL de webhook de Pey que reparte cada aviso al proyecto que corresponde.
- [`Bounties/README.md`](./Bounties/README.md) — índice de los dos proyectos de bounty ; cada uno trae su entorno local Docker en `local/`.
- [`Bounties/textos-entrega-pey-build.md`](./Bounties/textos-entrega-pey-build.md) — borradores de entrega en pey.build por bounty.

> Los dos bounties no tienen relación de código, marca ni funcionalidad con Pasele Web ni entre sí.

---

## Pasele Web (`App/`)

### Stack

- Next.js (App Router) + TypeScript + Tailwind CSS + primitivas Radix UI
- PostgreSQL + Prisma
- Pey CoDi QR + webhooks firmados (Standard Webhooks)
- Reconocimiento facial en el servidor con Amazon Rekognition ([cómo se configura](./Docs/docs/rekognition.md))
- PWA de quiosco para el celular junto a la caja ([cómo se conectará la chapa](./Docs/docs/iot-caja.md))

### Arranque local

```bash
cd App
cp .env.example .env
docker compose up -d db
npm install
npx prisma db push
npm run db:seed
npm run dev
```

Abre [http://localhost:3456](http://localhost:3456).

| Script | Qué hace |
| --- | --- |
| `npm run dev` | Next.js en puerto **3456** |
| `npm test` | Pruebas de cobro, apertura, rostros y entregas (esquema temporal en la base local; no llama a AWS ni a Pey) |
| `npm run lint` | ESLint |
| `npm run build` | Build de producción + verificación TypeScript |
| `npm run db:push` | Aplica schema Prisma |
| `npm run db:seed` | **Borra los datos** y crea la caja con sus 2 demos |

### Configuración

Variables en `App/.env` (ver `App/.env.example`):

| Variable | Para qué |
| --- | --- |
| `PEY_API_KEY`, `PEY_WEBHOOK_SECRET` | Obligatorias juntas: sin ambas no se generan cobros |
| `OPERATOR_PASSWORD` | Acceso a `/ops` (mínimo 12 caracteres) |
| `DEVICE_SECRET` | Firma del controlador de la chapa (`whsec_<base64>`) |
| `REKOGNITION_*`, `FACE_MIN_SIMILARITY` | Verificación facial (obligatorias para los demos con cara) |
| `COD_IDENTITY_THRESHOLD_MXN` | Monto desde el cual una entrega verifica la cara de quien recibe |
| `FACE_WINDOW_MINUTES`, `UNLOCK_TTL_MINUTES` | Plazos |

Webhook de Pey: expón la app con HTTPS (por ejemplo `cloudflared tunnel --url http://127.0.0.1:3456`) y registra `https://<tu-dominio>/api/webhooks/pey`.

### Los tres demos

| Demo | Ruta | Qué pasa |
| --- | --- | --- |
| 1. Caja | `/kiosko/asset_caja` | Pagas $0.01 con CoDi y la caja se abre |
| 2. Caja valiosa | `/kiosko/asset_caja_valiosa` | Primero se confirma la cara de la persona autorizada; solo si coincide aparece el QR de pago |
| 3. Contra entrega | `/entregas` (operador) | El repartidor cobra con CoDi; desde `COD_IDENTITY_THRESHOLD_MXN` primero se confirma la cara de quien recibe y luego aparece el QR. El botón **Entrega rápida** crea en un clic una entrega con un rostro ya registrado ($0.01) |

El celular de la caja abre `/kiosko` y se instala como app («Agregar a la pantalla de inicio»). Mientras no esté el firmware, `node App/scripts/device-poll.mjs` hace de chapa.

### Reglas de acceso

- El monto pagado debe ser igual al cobrado; si no, no se abre y queda registrado.
- Un casillero tiene un solo titular a la vez: el navegador que generó el cobro.
- `sensitivity = none`: el pago confirmado libera el acceso.
- Cualquier otra sensibilidad: rostro que coincida (se valida antes de generar el QR) y pago confirmado con una persona que el **operador** registró antes en `/ops` (máximo 5 intentos).
- Un pago permite una apertura, y vence a los `UNLOCK_TTL_MINUTES`.

### Chapa

`POST /api/devices/:id/unlock` recibe `{"deviceId":"<id>"}` firmado con Standard Webhooks y `DEVICE_SECRET`, y responde `{"open":[...]}`. Cada apertura se entrega una sola vez.

### Documentación

- [Reglas, fechas y premios](./Docs/docs/hackaton-mexico-2026.md)
- [Checklist de entrega (§10)](./Docs/docs/entrega-hackaton.md)
- [Arquitectura Pasele Web](./Docs/docs/arquitectura.md)
- [Integración Pey](./Docs/docs/integracion-pey.md)
- [Componentes previos y de terceros](./Docs/docs/componentes-terceros.md)
- [Alertas de dependencias y cómo se resolvieron](./Docs/docs/dependencias-seguridad.md)
- [Contexto completo para otro agente](./Docs/docs/contexto-para-agentes.md)
- [Firmware de la caja](./Firmware/caja-core2/README.md)

## Uso de IA

Para este proyecto se usaron herramientas de inteligencia artificial como apoyo en el código, el diseño y la documentación.
