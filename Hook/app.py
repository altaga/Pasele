"""Enrutador único del webhook de Pey para la cuenta de pruebas.

    cdk deploy -c woo_url=https://... -c shopify_url=https://... -c pasele_url=https://...
"""

from pathlib import Path

import aws_cdk as cdk
from aws_cdk import aws_apigatewayv2 as apigwv2
from aws_cdk import aws_apigatewayv2_integrations as integrations
from aws_cdk import aws_lambda as _lambda
from aws_cdk import aws_logs as logs


class HookStack(cdk.Stack):
    def __init__(self, scope, construct_id, **kwargs):
        super().__init__(scope, construct_id, **kwargs)
        targets = {
            f"TARGET_{name.upper()}": self.node.try_get_context(f"{name}_url") or ""
            for name in ("pasele", "woo", "shopify")
        }
        log_group = logs.LogGroup(
            self,
            "Logs",
            log_group_name="/aws/lambda/codi-gateway-hook",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=cdk.RemovalPolicy.DESTROY,
        )
        function = _lambda.Function(
            self,
            "Router",
            function_name="codi-gateway-hook",
            runtime=_lambda.Runtime.PYTHON_3_12,
            handler="handler.handler",
            code=_lambda.Code.from_asset(str(Path(__file__).parent / "lambda"), exclude=["__pycache__", "*.pyc"]),
            timeout=cdk.Duration.seconds(15),
            memory_size=128,
            environment=targets,
            log_group=log_group,
        )
        api = apigwv2.HttpApi(self, "Api", api_name="codi-gateway-hook")
        stage = api.default_stage.node.default_child
        stage.default_route_settings = apigwv2.CfnStage.RouteSettingsProperty(
            throttling_burst_limit=40, throttling_rate_limit=20
        )
        api.add_routes(
            path="/pey",
            methods=[apigwv2.HttpMethod.POST],
            integration=integrations.HttpLambdaIntegration("RouterIntegration", function),
        )
        cdk.CfnOutput(self, "WebhookUrl", value=f"{api.url}pey")


app = cdk.App()
HookStack(app, "CodiHookStack", stack_name="codi-gateway-hook")
app.synth()
