#!/usr/bin/env python3
"""Pasele × WordPress — AWS CDK entry point."""

import aws_cdk as cdk

from stacks.wordpress_stack import PaseleWpBountyStack

app = cdk.App()

PaseleWpBountyStack(
    app,
    "PaseleWpBountyStack",
    stack_name="pasele-wp-bounty",
    description="Pasele CoDi payment gateway for WordPress/WooCommerce — Hackatón México bounty",
)

app.synth()
