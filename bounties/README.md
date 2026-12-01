# Bounties Pey — entregables separados

Pasele compite en **tres frentes**:

| Frente | Carpeta | Premio | IP |
| --- | --- | --- | --- |
| Ranking general | repo raíz (Next.js) | Top 1–100 | Se conserva |
| **Shopify bounty** | [`shopify/`](./shopify/) | $60,000 MXN + MAX | Cesión del entregable Shopify si ganas |
| **WordPress bounty** | [`wordpress/`](./wordpress/) | $60,000 MXN + MAX | Cesión del entregable WordPress si ganas |

Reglas §15: un proyecto puede ir a varios bounties solo con **entregables distintos**.  
Stacks independientes (`pasele-shopify-*` vs `pasele-wp-*`).

## Stack obligatorio (ambos)

- AWS **CDK** (deploy completo del backend)
- **Lambda + API Gateway**, handlers en **Python**
- **DynamoDB** para cargos / idempotencia webhook
- API Pey: crear QR CoDi + webhook `codi.qr.payment_received`

## Documentación por bounty

| Bounty | README | Reto | Arquitectura | Prueba |
| --- | --- | --- | --- | --- |
| Shopify | [`shopify/README.md`](./shopify/README.md) | [`RETO`](./shopify/docs/RETO.md) | [`arquitectura`](./shopify/docs/arquitectura.md) | [`prueba`](./shopify/docs/prueba.md) |
| WordPress | [`wordpress/README.md`](./wordpress/README.md) | [`RETO`](./wordpress/docs/RETO.md) | [`arquitectura`](./wordpress/docs/arquitectura.md) | [`prueba`](./wordpress/docs/prueba.md) |

## Probar en local (solo Docker)

```bash
docker compose -f bounties/local/docker-compose.yml up --build
```

| Superficie | URL |
| --- | --- |
| Shopify UI | http://127.0.0.1:3457 |
| Shopify API | http://127.0.0.1:4101/health |
| WordPress | http://127.0.0.1:8085 |
| WordPress API | http://127.0.0.1:4102/health |

Guía: [`local/README.md`](./local/README.md)

## Qué no mezclar

- El MVP Next.js (`app/`, Prisma, cara) **no** es el entregable del bounty.
- No ofrezcas el mismo zip de Lambdas a Shopify y WordPress.
- En pey.build (≤ **10 dic**): inscribe **cada** bounty con su entregable.

## Orden de prioridad demo

1. Pasele web (general) — demo &lt;3 min  
2. Shopify — CoDi → paid → unlock  
3. WordPress — mismo arco en Woo  

## Fuentes

- Premios: https://pey.build/prizes  
- Reglas §15: https://hackatonmexico.com/reglas  
- Resumen interno: [`docs/hackaton-mexico-2026.md`](../docs/hackaton-mexico-2026.md)
