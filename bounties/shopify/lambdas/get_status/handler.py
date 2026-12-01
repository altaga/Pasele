"""GET /charges/{chargeId} — return charge/order status."""

from __future__ import annotations

import boto3
from ddb import resource as ddb_resource
import os


from response import bad_request, internal_error, not_found, ok

dynamodb = ddb_resource()
charges_table = dynamodb.Table(os.environ["CHARGES_TABLE"])


def handler(event: dict, context) -> dict:
    charge_id = (event.get("pathParameters") or {}).get("chargeId", "")
    if not charge_id:
        return bad_request("Missing chargeId path parameter")

    try:
        resp = charges_table.get_item(Key={"chargeId": charge_id})
    except Exception as exc:
        print(f"[ERROR] DynamoDB get_item failed: {exc}")
        return internal_error("Failed to fetch charge")

    item = resp.get("Item")
    if not item:
        return not_found(f"Charge {charge_id} not found")

    return ok(
        {
            "chargeId": item["chargeId"],
            "status": item.get("status", "unknown"),
            "amount": item.get("amount"),
            "orderId": item.get("orderId", ""),
            "shop": item.get("shop", ""),
            "qrData": item.get("qrData", ""),
            "qrImageUrl": item.get("qrImageUrl", ""),
            "unlockToken": item.get("unlockToken", ""),
            "createdAt": item.get("createdAt", ""),
            "updatedAt": item.get("updatedAt", ""),
        }
    )
