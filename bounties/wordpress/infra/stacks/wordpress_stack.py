"""Pasele × WordPress/WooCommerce — CDK stack.

Resources use the ``pasele-wp-`` prefix to stay independent of the Shopify
bounty stack (``pasele-shopify-``).  All Lambda functions share one DynamoDB
table with a composite key scheme so charges, webhook idempotency, and unlock
state live side-by-side.
"""

from pathlib import Path

import aws_cdk as cdk
from aws_cdk import (
    Duration,
    RemovalPolicy,
    aws_apigateway as apigw,
    aws_dynamodb as ddb,
    aws_lambda as _lambda,
)
from constructs import Construct

LAMBDAS_DIR = str((Path(__file__).resolve().parents[2] / "lambdas").as_posix())


class PaseleWpBountyStack(cdk.Stack):
    def __init__(self, scope: Construct, construct_id: str, **kwargs) -> None:
        super().__init__(scope, construct_id, **kwargs)

        # ── DynamoDB ────────────────────────────────────────────────
        table = ddb.Table(
            self,
            "ChargesTable",
            table_name="pasele-wp-charges",
            partition_key=ddb.Attribute(name="PK", type=ddb.AttributeType.STRING),
            sort_key=ddb.Attribute(name="SK", type=ddb.AttributeType.STRING),
            billing_mode=ddb.BillingMode.PAY_PER_REQUEST,
            removal_policy=RemovalPolicy.DESTROY,
            time_to_live_attribute="ttl",
        )

        table.add_global_secondary_index(
            index_name="GSI-NumRef",
            partition_key=ddb.Attribute(name="numRef", type=ddb.AttributeType.STRING),
            sort_key=ddb.Attribute(name="SK", type=ddb.AttributeType.STRING),
            projection_type=ddb.ProjectionType.ALL,
        )

        table.add_global_secondary_index(
            index_name="GSI-PeyQrId",
            partition_key=ddb.Attribute(name="peyQrId", type=ddb.AttributeType.STRING),
            projection_type=ddb.ProjectionType.ALL,
        )

        # ── Shared environment for all Lambdas ─────────────────────
        shared_env = {
            "CHARGES_TABLE": table.table_name,
            "PEY_API_BASE": "https://api.pey.mx",
            "MOCK_PAYMENTS": "true",
            # PEY_API_KEY and PEY_WEBHOOK_SECRET injected via
            # aws ssm / secrets-manager at deploy time or manually.
        }

        lambda_defaults = dict(
            runtime=_lambda.Runtime.PYTHON_3_12,
            timeout=Duration.seconds(15),
            memory_size=256,
            environment=shared_env,
        )

        # ── Lambdas ────────────────────────────────────────────────
        create_charge_fn = _lambda.Function(
            self,
            "CreateChargeFn",
            function_name="pasele-wp-create-charge",
            handler="create_charge.handler.handler",
            code=_lambda.Code.from_asset(
                LAMBDAS_DIR,
                exclude=["__pycache__", "*.pyc", ".venv"],
            ),
            **lambda_defaults,
        )

        webhook_fn = _lambda.Function(
            self,
            "WebhookPeyFn",
            function_name="pasele-wp-webhook-pey",
            handler="webhook_pey.handler.handler",
            code=_lambda.Code.from_asset(
                LAMBDAS_DIR,
                exclude=["__pycache__", "*.pyc"],
            ),
            **lambda_defaults,
        )

        get_status_fn = _lambda.Function(
            self,
            "GetStatusFn",
            function_name="pasele-wp-get-status",
            handler="get_status.handler.handler",
            code=_lambda.Code.from_asset(
                LAMBDAS_DIR,
                exclude=["__pycache__", "*.pyc"],
            ),
            **lambda_defaults,
        )

        unlock_fn = _lambda.Function(
            self,
            "UnlockFn",
            function_name="pasele-wp-unlock",
            handler="unlock.handler.handler",
            code=_lambda.Code.from_asset(
                LAMBDAS_DIR,
                exclude=["__pycache__", "*.pyc"],
            ),
            **lambda_defaults,
        )

        mock_pay_fn = _lambda.Function(
            self,
            "MockPayFn",
            function_name="pasele-wp-mock-pay",
            handler="mock_pay.handler.handler",
            code=_lambda.Code.from_asset(
                LAMBDAS_DIR,
                exclude=["__pycache__", "*.pyc"],
            ),
            **lambda_defaults,
        )

        for fn in [create_charge_fn, webhook_fn, get_status_fn, unlock_fn, mock_pay_fn]:
            table.grant_read_write_data(fn)

        # ── API Gateway ────────────────────────────────────────────
        api = apigw.RestApi(
            self,
            "PaseleWpApi",
            rest_api_name="pasele-wp-api",
            description="Pasele WordPress/WooCommerce CoDi gateway API",
            default_cors_preflight_options=apigw.CorsOptions(
                allow_origins=apigw.Cors.ALL_ORIGINS,
                allow_methods=apigw.Cors.ALL_METHODS,
            ),
        )

        charges_resource = api.root.add_resource("charges")
        charges_resource.add_method(
            "POST",
            apigw.LambdaIntegration(create_charge_fn),
        )

        single_charge = charges_resource.add_resource("{chargeId}")
        single_charge.add_method(
            "GET",
            apigw.LambdaIntegration(get_status_fn),
        )

        mock_resource = single_charge.add_resource("mock-pay")
        mock_resource.add_method(
            "POST",
            apigw.LambdaIntegration(mock_pay_fn),
        )

        webhook_resource = api.root.add_resource("webhook").add_resource("pey")
        webhook_resource.add_method(
            "POST",
            apigw.LambdaIntegration(webhook_fn),
        )

        unlock_resource = single_charge.add_resource("unlock")
        unlock_resource.add_method(
            "POST",
            apigw.LambdaIntegration(unlock_fn),
        )

        # ── Outputs ────────────────────────────────────────────────
        cdk.CfnOutput(self, "ApiUrl", value=api.url, description="API Gateway base URL")
        cdk.CfnOutput(self, "TableName", value=table.table_name)
        cdk.CfnOutput(
            self,
            "WebhookUrl",
            value=f"{api.url}webhook/pey",
            description="Register this URL in Pey dashboard as webhook endpoint",
        )
