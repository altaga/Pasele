# Probar Shopify + WordPress en local (solo Docker)

No hace falta instalar CDK, MySQL, WordPress ni Node de forma global. Todo corre en contenedores.

## Arranque

Desde la raíz del repo:

```bash
docker compose -f bounties/local/docker-compose.yml up --build
```

La primera vez tarda (pull de imágenes + `npm install` + setup WP).

## URLs

| Qué | URL |
| --- | --- |
| Shopify UI (CoDi) | http://127.0.0.1:3457 |
| Shopify API health | http://127.0.0.1:4101/health |
| WordPress | http://127.0.0.1:8085 |
| WP admin | http://127.0.0.1:8085/wp-admin · `admin` / `adminadmin` |
| WordPress API health | http://127.0.0.1:4102/health |

## Flujo Shopify (~2 min)

1. Abre http://127.0.0.1:3457  
2. Orden + monto MXN → **Generar QR CoDi**  
3. Pago real en la app bancaria (requiere llave de Pey) → webhook firmado → `paid`  
4. **Emitir token de casillero**

Curl / PowerShell: ver [`../shopify/docs/prueba.md`](../shopify/docs/prueba.md).

## Flujo WordPress (~5 min)

1. WP admin → Plugins: WooCommerce + **Pasele CoDi**  
2. Pagos → Pasele CoDi → API `http://wordpress-api:8080`  
3. Checkout con un cobro real de Pey (requiere `PEY_API_KEY` y `PEY_WEBHOOK_SECRET` en el gateway local, y `PASELE_API_KEY` en la UI de Shopify; esta última se emite con `bounties/shopify/ops/keys.py`) → QR → pago en la app bancaria → webhook → código de casillero. Sin llave de Pey el cobro responde 503; no hay pago simulado.

Detalle: [`../wordpress/docs/prueba.md`](../wordpress/docs/prueba.md).

## Paridad con AWS

`shopify-api` / `wordpress-api` ejecutan **los mismos handlers** de `bounties/*/lambdas` contra **DynamoDB Local**.  
`cdk deploy` solo cambia el transporte (API Gateway real).

## Parar / limpiar

```bash
docker compose -f bounties/local/docker-compose.yml down
# borrar datos WP/MySQL:
docker compose -f bounties/local/docker-compose.yml down -v
```
