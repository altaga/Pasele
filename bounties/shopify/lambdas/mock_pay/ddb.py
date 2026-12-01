"""DynamoDB resource that works on AWS and DynamoDB Local."""

from __future__ import annotations

import os

import boto3


def resource():
    kwargs: dict = {
        "region_name": os.environ.get("AWS_DEFAULT_REGION", "us-east-1"),
    }
    endpoint = os.environ.get("AWS_ENDPOINT_URL")
    if endpoint:
        kwargs["endpoint_url"] = endpoint
        kwargs["aws_access_key_id"] = os.environ.get("AWS_ACCESS_KEY_ID", "local")
        kwargs["aws_secret_access_key"] = os.environ.get(
            "AWS_SECRET_ACCESS_KEY", "local"
        )
    return boto3.resource("dynamodb", **kwargs)
