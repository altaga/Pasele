# Bounties Pey — entregables separados

Pasele compite en **tres frentes**:

| Frente | Carpeta | Premio | IP |
| --- | --- | --- | --- |
| Ranking general | repo raíz (Next.js) | Top 1–100 | Se conserva |
| **Shopify bounty** | [`shopify/`](./shopify/) | $60,000 MXN + MAX | Cesión del **entregable Shopify** si ganas |
| **WordPress bounty** | [`wordpress/`](./wordpress/) | $60,000 MXN + MAX | Cesión del **entregable WordPress** si ganas |

Reglas §15: un proyecto puede ir a varios bounties solo con **entregables distintos**.  
Estos dos stacks son **código e infra independientes** (prefijos `pasele-shopify-*` vs `pasele-wp-*`).

## Stack obligatorio (ambos)

- AWS **CDK** (todo el deploy del backend)
- **Lambda + API Gateway**, handlers en **Python**
- **DynamoDB** para cargos / idempotencia webhook
- API Pey: crear QR CoDi + webhook `codi.qr.payment_received`

## Qué NO mezclar

- El MVP Next.js (`app/`, Prisma, cara) **no** es el entregable del bounty.
- No ofrecer el mismo zip/repo de Lambda a Shopify y WordPress.
- Al postular en pey.build (≤ **10 dic**): inscribir **cada** bounty con su entregable.

## Probar en local (sin installs globales)

```bash
docker compose -f bounties/local/docker-compose.yml up --build
```

Guía: [`local/README.md`](./local/README.md)  
Shopify UI `:3457` · WordPress `:8085` · mismas Lambdas + DynamoDB Local.

## Orden de prioridad demo

1. Pasele web (general) — demo <3 min impecable  
2. Shopify bounty — CoDi → order paid / unlock  
3. WordPress/WooCommerce — mismo arco en WP  

## Fuentes

- Premios: https://pey.build/prizes  
- Reglas §15: https://hackatonmexico.com/reglas  
- Resumen interno: [`docs/hackaton-mexico-2026.md`](../docs/hackaton-mexico-2026.md)
