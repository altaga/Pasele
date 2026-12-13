# Evidencia de producción (leída de AWS)

Salida real de `aws cloudformation` sobre los dos backends desplegados, el 6 dic 2026. Se omiten el ID de cuenta, los ARN y las URLs.

Cualquiera con acceso a la cuenta puede repetirla: `aws cloudformation describe-stacks --stack-name <stack>`.

## Shopify: `codi-gateway-shopify`

- Estado: **UPDATE_COMPLETE**, región us-east-1
- Creado: 2026-12-03T23:15:36 UTC · Última actualización: 2026-12-07T01:48:52 UTC

| Recurso de AWS | Cantidad |
| --- | --- |
| `ApiGatewayV2::Api` | 1 |
| `ApiGatewayV2::Integration` | 3 |
| `ApiGatewayV2::Route` | 3 |
| `ApiGatewayV2::Stage` | 1 |
| `DynamoDB::Table` | 4 |
| `IAM::Policy` | 3 |
| `IAM::Role` | 3 |
| `Lambda::Function` | 3 |
| `Lambda::Permission` | 3 |
| `Logs::LogGroup` | 3 |
| `SecretsManager::Secret` | 3 |

Funciones Lambda:

- `codi-shopify-create-charge` · UPDATE_COMPLETE
- `codi-shopify-get-status` · UPDATE_COMPLETE
- `codi-shopify-webhook-pey` · UPDATE_COMPLETE

## WooCommerce: `codi-gateway-woo`

- Estado: **UPDATE_COMPLETE**, región us-east-1
- Creado: 2026-12-03T23:23:13 UTC · Última actualización: 2026-12-05T06:37:06 UTC

| Recurso de AWS | Cantidad |
| --- | --- |
| `ApiGateway::Account` | 1 |
| `ApiGateway::Deployment` | 1 |
| `ApiGateway::Method` | 4 |
| `ApiGateway::Resource` | 5 |
| `ApiGateway::RestApi` | 1 |
| `ApiGateway::Stage` | 1 |
| `CloudWatch::Alarm` | 4 |
| `DynamoDB::Table` | 1 |
| `IAM::Policy` | 4 |
| `IAM::Role` | 5 |
| `Lambda::Function` | 4 |
| `Lambda::Permission` | 8 |
| `Logs::LogGroup` | 4 |
| `SNS::Topic` | 1 |
| `SecretsManager::Secret` | 2 |

Funciones Lambda:

- `codi-gateway-woo-CreateChargeFn` · UPDATE_COMPLETE
- `codi-gateway-woo-GetStatusFn` · UPDATE_COMPLETE
- `codi-gateway-woo-WebhookPeyFn` · UPDATE_COMPLETE
- `codi-gateway-woo-WhoamiFn` · UPDATE_COMPLETE

## Capturas

Las capturas de la consola de AWS, del admin de Shopify, del panel de Pey y de la app del banco están en la sección «Las pruebas por dentro» de cada README:

- [CoDi Gateway para Shopify](./shopify/README.md#las-pruebas-por-dentro)
- [CoDi Gateway para WooCommerce](./wordpress/README.md#las-pruebas-por-dentro)
