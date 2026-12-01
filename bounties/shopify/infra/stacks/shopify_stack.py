"""CDK stack: API Gateway HTTP API + Lambdas + DynamoDB (pasele-shopify-*).

Packaging: each lambda folder is an asset. Run once before deploy (no Docker):
  pip install -r requirements.txt -t .
inside each lambda dir that has requirements.txt — or use the sync script in README.
"""

from pathlib import Path

import aws_cdk as cdk
from aws_cdk import (
    CfnOutput,
    Duration,
    RemovalPolicy,
    aws_apigatewayv2 as apigwv2,
    aws_apigatewayv2_integrations as integrations,
    aws_dynamodb as dynamodb,
    aws_lambda as _lambda,
)
from constructs import Construct

LAMBDAS_DIR = Path(__file__).resolve().parents[2] / "lambdas"


class PaseleShopifyStack(cdk.Stack):
    def __init__(self, scope: Construct, construct_id: str, **kwargs) -> None:
        super().__init__(scope, construct_id, **kwargs)

        charges_table = dynamodb.Table(
            self,
            "ChargesTable",
            table_name="pasele-shopify-Charges",
            partition_key=dynamodb.Attribute(
                name="chargeId", type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=RemovalPolicy.DESTROY,
        )
        charges_table.add_global_secondary_index(
            index_name="numRef-index",
            partition_key=dynamodb.Attribute(
                name="numRef", type=dynamodb.AttributeType.STRING
            ),
        )
        charges_table.add_global_secondary_index(
            index_name="peyQrId-index",
            partition_key=dynamodb.Attribute(
                name="peyQrId", type=dynamodb.AttributeType.STRING
            ),
        )

        processed_webhooks_table = dynamodb.Table(
            self,
            "ProcessedWebhooksTable",
            table_name="pasele-shopify-ProcessedWebhooks",
            partition_key=dynamodb.Attribute(
                name="transactionId", type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=RemovalPolicy.DESTROY,
            time_to_live_attribute="ttl",
        )

        shared_env = {
            "CHARGES_TABLE": charges_table.table_name,
            "PROCESSED_WEBHOOKS_TABLE": processed_webhooks_table.table_name,
            "PEY_API_KEY": "",
            "PEY_API_BASE": "https://api.pey.mx",
            "PEY_WEBHOOK_SECRET": "",
            "MOCK_PAYMENTS": "true",
        }

        def _make_lambda(name: str, handler_dir: str, timeout: int = 15) -> _lambda.Function:
            return _lambda.Function(
                self,
                f"{name}Lambda",
                function_name=f"pasele-shopify-{name}",
                runtime=_lambda.Runtime.PYTHON_3_12,
                handler="handler.handler",
                code=_lambda.Code.from_asset(
                    str(LAMBDAS_DIR / handler_dir),
                    exclude=["__pycache__", "*.pyc", ".venv"],
                ),
                environment=shared_env,
                timeout=Duration.seconds(timeout),
                memory_size=256,
            )

        create_charge_fn = _make_lambda("create-charge", "create_charge")
        webhook_pey_fn = _make_lambda("webhook-pey", "webhook_pey")
        get_status_fn = _make_lambda("get-status", "get_status")
        unlock_fn = _make_lambda("unlock", "unlock")
        mock_pay_fn = _make_lambda("mock-pay", "mock_pay")

        charges_table.grant_read_write_data(create_charge_fn)
        charges_table.grant_read_write_data(webhook_pey_fn)
        charges_table.grant_read_data(get_status_fn)
        charges_table.grant_read_write_data(unlock_fn)
        charges_table.grant_read_write_data(mock_pay_fn)
        processed_webhooks_table.grant_read_write_data(webhook_pey_fn)
        processed_webhooks_table.grant_read_write_data(mock_pay_fn)

        api = apigwv2.HttpApi(
            self,
            "PaseleShopifyApi",
            api_name="pasele-shopify-api",
            cors_preflight=apigwv2.CorsPreflightOptions(
                allow_origins=["*"],
                allow_methods=[
                    apigwv2.CorsHttpMethod.GET,
                    apigwv2.CorsHttpMethod.POST,
                    apigwv2.CorsHttpMethod.OPTIONS,
                ],
                allow_headers=["Content-Type", "Authorization", "X-Shopify-Shop"],
            ),
        )

        api.add_routes(
            path="/charges",
            methods=[apigwv2.HttpMethod.POST],
            integration=integrations.HttpLambdaIntegration(
                "CreateChargeIntegration", create_charge_fn
            ),
        )
        api.add_routes(
            path="/webhooks/pey",
            methods=[apigwv2.HttpMethod.POST],
            integration=integrations.HttpLambdaIntegration(
                "WebhookPeyIntegration", webhook_pey_fn
            ),
        )
        api.add_routes(
            path="/charges/{chargeId}",
            methods=[apigwv2.HttpMethod.GET],
            integration=integrations.HttpLambdaIntegration(
                "GetStatusIntegration", get_status_fn
            ),
        )
        api.add_routes(
            path="/charges/{chargeId}/unlock",
            methods=[apigwv2.HttpMethod.POST],
            integration=integrations.HttpLambdaIntegration(
                "UnlockIntegration", unlock_fn
            ),
        )
        api.add_routes(
            path="/charges/{chargeId}/mock-pay",
            methods=[apigwv2.HttpMethod.POST],
            integration=integrations.HttpLambdaIntegration(
                "MockPayIntegration", mock_pay_fn
            ),
        )

        CfnOutput(self, "ApiUrl", value=api.url or "", description="HTTP API base URL")
        CfnOutput(
            self,
            "WebhookUrl",
            value=f"{api.url}webhooks/pey",
            description="Pey webhook callback URL",
        )
