# Webhook único de Pey (cuenta de pruebas)

Una sola URL (`POST /pey`) para Pasele web, CoDi Gateway WooCommerce y CoDi Gateway Shopify.
Es infraestructura de operación: no forma parte de ningún entregable.

```mermaid
flowchart LR
  Pey["Pey"] -->|POST /pey| H["Hook"]
  H -->|product = pasele| A["Pasele Web"]
  H -->|product = codi-gateway-woo| W["Gateway WooCommerce"]
  H -->|product = codi-gateway-shopify| S["Gateway Shopify"]
```

El router mira el campo `product` de cada aviso y lo manda al proyecto correspondiente.

El destino se elige por el `product` que cada proyecto envía en la metadata del cobro.
Los tres deben usar la misma API key de Pey y el mismo secreto de webhook.

```bash
python -m unittest discover -s tests
npx aws-cdk deploy --profile bounties                       # WooCommerce y Shopify
npx aws-cdk deploy --profile bounties -c pasele_url=https://<dominio>/api/webhooks/pey
```
