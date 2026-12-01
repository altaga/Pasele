# Probar Shopify + WordPress en local (solo Docker)

No necesitas instalar CDK, MySQL, WordPress ni Node de forma global. Todo corre en contenedores.

## Arranque

Desde la raíz del repo:

```bash
docker compose -f bounties/local/docker-compose.yml up --build
```

Primera vez tarda (pull de imágenes + `npm install` + setup WP).

## URLs

| Qué | URL |
| --- | --- |
| Shopify UI (demo CoDi) | http://127.0.0.1:3457 |
| Shopify API health | http://127.0.0.1:4101/health |
| WordPress | http://127.0.0.1:8085 |
| WP admin | http://127.0.0.1:8085/wp-admin · `admin` / `adminadmin` |
| WordPress API health | http://127.0.0.1:4102/health |

## Flujo Shopify (2 min)

1. Abre http://127.0.0.1:3457  
2. Order ID + monto MXN (ej. `1`) → **Generar QR CoDi**  
3. **Simular pago** → estado `paid`  
4. **Generar token de desbloqueo**

O por curl:

```bash
curl -s -X POST http://127.0.0.1:4101/charges -H "Content-Type: application/json" -d "{\"amount\":1,\"orderId\":\"5001\",\"shop\":\"demo.myshopify.com\"}"
curl -s -X POST http://127.0.0.1:4101/charges/CHARGE_ID/mock-pay
curl -s http://127.0.0.1:4101/charges/CHARGE_ID
curl -s -X POST http://127.0.0.1:4101/charges/CHARGE_ID/unlock
```

## Flujo WordPress (5 min)

1. Entra a WP admin → Plugins: **WooCommerce** y **Pasele CoDi** activos.  
2. WooCommerce → Ajustes → Pagos → **Pasele CoDi** → habilitar.  
   - API base (servidor WP en Docker): `http://wordpress-api:8080`  
   - Si el plugin llama desde tu browser al API, usa `http://127.0.0.1:4102`  
3. Crea un producto simple + checkout de prueba.  
4. En thank-you verás el QR; simula pago:

```bash
curl -s -X POST http://127.0.0.1:4102/charges/CHARGE_ID/mock-pay
```

La página hace poll y pasa a “Pago recibido”.

## Qué es “igual” a AWS

Los contenedores `shopify-api` / `wordpress-api` ejecutan **los mismos handlers** de `bounties/*/lambdas` contra **DynamoDB Local**.  
`cdk deploy` después solo cambia el transporte (API Gateway real); la lógica ya la validaste aquí.

## Parar / limpiar

```bash
docker compose -f bounties/local/docker-compose.yml down
# borrar datos WP/MySQL:
docker compose -f bounties/local/docker-compose.yml down -v
```

## Sin Docker (no recomendado)

Haría falta Python venv + DynamoDB Local jar + Node + PHP/MySQL locales = exactamente lo que queremos evitar.
