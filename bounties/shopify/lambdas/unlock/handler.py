"""POST /charges/{chargeId}/unlock — issue unlock token / fulfillment signal.

This is the "locker pickup" endpoint.  When a charge is paid, this route
generates a one-time unlock token that the merchant's locker system can
consume.  In this hackathon stub the token is a random string stored in
DynamoDB; a production version would call the locker hardware API.
"""

from __future__ import annotations

import boto3
from ddb import resource as ddb_resource
import os
import time
import uuid


from response import bad_request, conflict, internal_error, not_found, ok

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

    if item.get("status") != "paid":
        return conflict(
            f"Charge {charge_id} is '{item.get('status', 'unknown')}'; "
            "must be 'paid' before unlocking"
        )

    if item.get("unlockToken"):
        return ok(
            {
                "chargeId": charge_id,
                "unlockToken": item["unlockToken"],
                "alreadyIssued": True,
            }
        )

    unlock_token = f"ulk_{uuid.uuid4().hex}"
    now_iso = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())

    try:
        charges_table.update_item(
            Key={"chargeId": charge_id},
            UpdateExpression=(
                "SET unlockToken = :tok, #s = :unlocked, updatedAt = :now"
            ),
            ExpressionAttributeNames={"#s": "status"},
            ExpressionAttributeValues={
                ":tok": unlock_token,
                ":unlocked": "unlocked",
                ":now": now_iso,
            },
        )
    except Exception as exc:
        print(f"[ERROR] DynamoDB update failed: {exc}")
        return internal_error("Failed to issue unlock token")

    print(f"[INFO] Unlock token issued for charge {charge_id}")

    return ok(
        {
            "chargeId": charge_id,
            "unlockToken": unlock_token,
            "alreadyIssued": False,
        }
    )
