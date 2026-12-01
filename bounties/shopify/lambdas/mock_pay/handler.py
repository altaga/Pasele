"""POST /charges/{chargeId}/mock-pay — simula pago CoDi (solo MOCK)."""

from __future__ import annotations

import os
import time

from ddb import resource as ddb_resource
from response import bad_request, forbidden, internal_error, not_found, ok

dynamodb = ddb_resource()
charges_table = dynamodb.Table(os.environ["CHARGES_TABLE"])
processed_table = dynamodb.Table(os.environ["PROCESSED_WEBHOOKS_TABLE"])
MOCK = os.environ.get("MOCK_PAYMENTS", "true").lower() in ("true", "1", "yes")


def handler(event: dict, context) -> dict:
    if not MOCK:
        return forbidden("MOCK_PAYMENTS=false — usa un pago CoDi real")

    charge_id = (event.get("pathParameters") or {}).get("chargeId", "")
    if not charge_id:
        return bad_request("chargeId requerido")

    try:
        resp = charges_table.get_item(Key={"chargeId": charge_id})
    except Exception as exc:
        print(f"[ERROR] get_item: {exc}")
        return internal_error("Error de DynamoDB")

    charge = resp.get("Item")
    if not charge:
        return not_found("Cobro no encontrado")
    if charge.get("status") in ("paid", "unlocked"):
        return ok(
            {
                "ok": True,
                "alreadyPaid": True,
                "chargeId": charge_id,
                "status": charge.get("status"),
            }
        )

    transaction_id = f"mock_txn_{charge.get('numRef', '')}_{int(time.time())}"
    now_iso = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    try:
        processed_table.put_item(
            Item={
                "transactionId": transaction_id,
                "processedAt": now_iso,
                "ttl": int(time.time()) + 7 * 24 * 3600,
            },
            ConditionExpression="attribute_not_exists(transactionId)",
        )
    except dynamodb.meta.client.exceptions.ConditionalCheckFailedException:
        return ok({"ok": True, "alreadyPaid": True})

    charges_table.update_item(
        Key={"chargeId": charge_id},
        UpdateExpression="SET #s = :paid, transactionId = :txid, updatedAt = :now",
        ExpressionAttributeNames={"#s": "status"},
        ExpressionAttributeValues={
            ":paid": "paid",
            ":txid": transaction_id,
            ":now": now_iso,
        },
    )
    return ok(
        {
            "ok": True,
            "chargeId": charge_id,
            "status": "paid",
            "transactionId": transaction_id,
            "orderId": charge.get("orderId", ""),
        }
    )
