# Bounties Pey — proyectos independientes

En este repositorio conviven **tres proyectos completamente independientes** (Reglas §15):

| Proyecto | Carpeta | Premio | IP |
| --- | --- | --- | --- |
| **Pasele Web** (ranking general) | repo raíz (Next.js) | Top 1–100 | Se conserva |
| **CoDi Gateway para Shopify** | [`shopify/`](./shopify/) | $60,000 MXN + MAX | Cesión del entregable Shopify si gana |
| **CoDi Gateway para WooCommerce** | [`wordpress/`](./wordpress/) | $60,000 MXN + MAX | Cesión del entregable WordPress si gana |

Cada bounty es una pasarela CoDi genérica e independiente — sin marca, conceptos ni código de Pasele ni del otro bounty.
Stacks independientes (`CodiShopifyStack` / `codi-shopify-*` vs `CodiWpStack` / `codi-wp-*`).

## Stack obligatorio (ambos bounties)

- AWS **CDK** (deploy completo del backend en la cuenta del comercio)
- **Lambda + API Gateway**, handlers en **Python 3.12**
- **DynamoDB** para cobros, llaves e idempotencia de webhooks
- API Pey: crear QR CoDi + webhook `codi.qr.payment_received` con firma Standard Webhooks

## Documentación por bounty

| Proyecto | README | Reto | Arquitectura | Prueba |
| --- | --- | --- | --- | --- |
| CoDi Gateway para Shopify | [`shopify/README.md`](./shopify/README.md) | [`RETO`](./shopify/docs/RETO.md) | [`arquitectura`](./shopify/docs/arquitectura.md) | [`prueba`](./shopify/docs/prueba.md) |
| CoDi Gateway para WooCommerce | [`wordpress/README.md`](./wordpress/README.md) | [`RETO`](./wordpress/docs/RETO.md) | [`arquitectura`](./wordpress/docs/arquitectura.md) | [`prueba`](./wordpress/docs/prueba.md) |

## Probar en local (solo Docker)

```bash
docker compose -f bounties/local/docker-compose.yml up --build
```

| Superficie | URL |
| --- | --- |
| CoDi Gateway para Shopify (UI) | http://127.0.0.1:3457 |
| Shopify API | http://127.0.0.1:4101/health |
| WordPress / WooCommerce | http://127.0.0.1:8085 |
| WordPress API | http://127.0.0.1:4102/health |

Guía: [`local/README.md`](./local/README.md)

## Separación estricta

- El MVP Next.js (`app/`, Prisma, verificación facial, casilleros) es el proyecto **Pasele** (ranking general) y **no** forma parte de ningún bounty.
- **CoDi Gateway para Shopify** y **CoDi Gateway para WooCommerce** no comparten código entre sí ni con la raíz.
- En pey.build (≤ **10 dic**): inscribir cada bounty con su propio entregable independiente.

## Fuentes

- Premios: https://pey.build/prizes
- Reglas §15: https://hackatonmexico.com/reglas
- Resumen interno: [`docs/hackaton-mexico-2026.md`](../docs/hackaton-mexico-2026.md)
