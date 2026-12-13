"""Punto de entrada de CDK para actualizar los stacks que ya están desplegados.

Los stacks vivos tienen nombres fijos (secretos y, en WooCommerce, funciones y grupos de
logs) que el código del repo no declara. Desplegar sin ellos reemplazaría las Lambdas y los
secretos. Este archivo los reproduce sin cambiar los stacks. Lo usa deploy-live.ps1.
"""

import importlib
import os
import sys
import types
from pathlib import Path

import aws_cdk as cdk
from aws_cdk import aws_lambda as lam
from aws_cdk import aws_logs as logs
from aws_cdk import aws_secretsmanager as sm

which = os.environ["WHICH"]  # "wordpress" | "shopify"
sys.path.insert(0, str(Path(__file__).resolve().parent / which / "infra"))
woo = which == "wordpress"
mod = importlib.import_module("stacks.wordpress_stack" if woo else "stacks.shopify_stack")
name = "codi-gateway-woo" if woo else "codi-gateway-shopify"
suffix = {"PeyApiKeySecret": "pey-api", "PeyWebhookSecret": "pey-webhook", "ShopifyAdminSecret": "shopify-admin"}


class Overlay(types.SimpleNamespace):
    """Un módulo de CDK con algunos constructores sustituidos."""

    def __init__(self, base, **overrides):
        super().__init__(**overrides)
        self._base = base

    def __getattr__(self, attr):
        return getattr(self._base, attr)


mod.secretsmanager = Overlay(sm, Secret=lambda s, i, **k: sm.Secret(s, i, secret_name=f"{name}-{suffix[i]}", **k))
if woo:
    mod._lambda = Overlay(lam, Function=lambda s, i, **k: lam.Function(s, i, function_name=f"{name}-{i}", **k))
    mod.logs = Overlay(
        logs,
        LogGroup=lambda s, i, **k: logs.LogGroup(s, i, log_group_name=f"/aws/lambda/{name}-{i.removesuffix('Logs')}", **k),
    )

app = cdk.App()
if woo:
    mod.CodiWpStack(
        app,
        "CodiWpStack",
        alarm_email=None,
        stack_name=name,
        env=cdk.Environment(account=os.environ.get("CDK_DEFAULT_ACCOUNT"), region=os.environ.get("CDK_DEFAULT_REGION")),
        description="CoDi Gateway para WordPress/WooCommerce (API de cobros CoDi con Pey)",
    )
else:
    mod.CodiShopifyStack(app, "CodiShopifyStack", stack_name=name, description="CoDi payment gateway for Shopify (Pey API) — serverless AWS backend")
app.synth()
