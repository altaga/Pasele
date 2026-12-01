#!/usr/bin/env python3
"""Pasele × Shopify — AWS CDK entry point."""

import aws_cdk as cdk

from stacks.shopify_stack import PaseleShopifyStack

app = cdk.App()

PaseleShopifyStack(
    app,
    "PaseleShopifyStack",
    stack_name="pasele-shopify",
    description="Pasele CoDi payment gateway for Shopify — Hackatón México bounty",
)

app.synth()
