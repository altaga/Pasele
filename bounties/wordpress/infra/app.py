#!/usr/bin/env python3
"""Pasele × WordPress/WooCommerce — punto de entrada de AWS CDK.

Parámetros (contexto de CDK, sin valores fijos en el código):

    cdk deploy -c stack_name=mi-tienda -c alarm_email=ops@ejemplo.com

La región y la cuenta vienen del entorno (CDK_DEFAULT_REGION / CDK_DEFAULT_ACCOUNT)
o de la configuración de AWS CLI del operador.
"""

import os

import aws_cdk as cdk

from stacks.wordpress_stack import PaseleWpBountyStack

app = cdk.App()

stack_name = app.node.try_get_context("stack_name") or "pasele-wp-bounty"
alarm_email = app.node.try_get_context("alarm_email") or None

PaseleWpBountyStack(
    app,
    "PaseleWpBountyStack",
    alarm_email=alarm_email,
    stack_name=stack_name,
    env=cdk.Environment(
        account=os.environ.get("CDK_DEFAULT_ACCOUNT"),
        region=os.environ.get("CDK_DEFAULT_REGION"),
    ),
    description="Pasele CoDi para WordPress/WooCommerce (API de cobros CoDi con Pey)",
)

app.synth()
