"""DynamoDB helpers for the pasele-wp-charges table.

Key schema
----------
Charges    PK = CHARGE#<chargeId>    SK = META
Webhooks   PK = WEBHOOK#<txnId>     SK = META
Unlock     PK = CHARGE#<chargeId>    SK = UNLOCK

GSI-NumRef   numRef (partition)  SK (sort)  — look up pending charges by reference.
GSI-PeyQrId  peyQrId (partition)            — look up charge by Pey QR id.
"""

import os
import time
import uuid
from decimal import Decimal
from typing import Any

import boto3
from boto3.dynamodb.conditions import Key

_table_name = os.environ.get("CHARGES_TABLE", "pasele-wp-charges")


def _resource():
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


_ddb = _resource()
_table = _ddb.Table(_table_name)


def _now_iso() -> str:
    from datetime import datetime, timezone

    return datetime.now(timezone.utc).isoformat()


def create_charge(
    *,
    order_id: str,
    amount: float,
    concept: str,
    num_ref: str,
    pey_qr_id: str,
    qr_string: str,
) -> dict[str, Any]:
    charge_id = str(uuid.uuid4())
    now = _now_iso()
    item = {
        "PK": f"CHARGE#{charge_id}",
        "SK": "META",
        "chargeId": charge_id,
        "orderId": order_id,
        "amount": Decimal(str(amount)),
        "concept": concept,
        "numRef": num_ref,
        "peyQrId": pey_qr_id,
        "qrString": qr_string,
        "status": "pending",
        "createdAt": now,
        "ttl": int(time.time()) + 86400,
    }
    _table.put_item(Item=item)
    return {k: (float(v) if isinstance(v, Decimal) else v) for k, v in item.items()}


def get_charge(charge_id: str) -> dict[str, Any] | None:
    resp = _table.get_item(Key={"PK": f"CHARGE#{charge_id}", "SK": "META"})
    item = resp.get("Item")
    if not item:
        return None
    return {k: (float(v) if isinstance(v, Decimal) else v) for k, v in item.items()}


def find_charge_by_qr_id(pey_qr_id: str) -> dict[str, Any] | None:
    resp = _table.query(
        IndexName="GSI-PeyQrId",
        KeyConditionExpression=Key("peyQrId").eq(pey_qr_id),
        Limit=1,
    )
    items = resp.get("Items", [])
    if not items:
        return None
    item = items[0]
    return {k: (float(v) if isinstance(v, Decimal) else v) for k, v in item.items()}


def find_charge_by_num_ref(num_ref: str) -> dict[str, Any] | None:
    resp = _table.query(
        IndexName="GSI-NumRef",
        KeyConditionExpression=Key("numRef").eq(num_ref) & Key("SK").eq("META"),
        Limit=1,
    )
    items = resp.get("Items", [])
    if not items:
        return None
    item = items[0]
    return {k: (float(v) if isinstance(v, Decimal) else v) for k, v in item.items()}


class ChargeStateConflict(Exception):
    """El cobro ya no estaba en el estado esperado (transición rechazada)."""


def mark_charge_paid(charge_id: str, transaction_id: str, amount: float) -> dict:
    """Transición pending -> paid. Lanza ChargeStateConflict si el cobro no estaba pending."""
    now = _now_iso()
    try:
        _table.update_item(
            Key={"PK": f"CHARGE#{charge_id}", "SK": "META"},
            UpdateExpression="SET #s = :s, transactionId = :tid, paidAt = :pa, paidAmount = :amt",
            ConditionExpression="#s = :pending",
            ExpressionAttributeNames={"#s": "status"},
            ExpressionAttributeValues={
                ":s": "paid",
                ":pending": "pending",
                ":tid": transaction_id,
                ":pa": now,
                ":amt": Decimal(str(amount)),
            },
        )
    except _table.meta.client.exceptions.ConditionalCheckFailedException as exc:
        raise ChargeStateConflict(charge_id) from exc
    return {"chargeId": charge_id, "status": "paid", "paidAt": now}


def mark_charge_unlocked(charge_id: str, unlock_code: str) -> dict:
    """Transición paid -> unlocked, una sola vez. Lanza ChargeStateConflict si ya no es paid."""
    now = _now_iso()
    try:
        _table.update_item(
            Key={"PK": f"CHARGE#{charge_id}", "SK": "META"},
            UpdateExpression="SET #s = :s, unlockCode = :uc, unlockedAt = :ua",
            ConditionExpression="#s = :paid",
            ExpressionAttributeNames={"#s": "status"},
            ExpressionAttributeValues={
                ":s": "unlocked",
                ":paid": "paid",
                ":uc": unlock_code,
                ":ua": now,
            },
        )
    except _table.meta.client.exceptions.ConditionalCheckFailedException as exc:
        raise ChargeStateConflict(charge_id) from exc
    _table.put_item(
        Item={
            "PK": f"CHARGE#{charge_id}",
            "SK": "UNLOCK",
            "unlockCode": unlock_code,
            "unlockedAt": now,
        }
    )
    return {"chargeId": charge_id, "status": "unlocked", "unlockCode": unlock_code}


def is_webhook_processed(transaction_id: str) -> bool:
    resp = _table.get_item(Key={"PK": f"WEBHOOK#{transaction_id}", "SK": "META"})
    return "Item" in resp


def record_webhook(transaction_id: str, webhook_id: str = "") -> None:
    _table.put_item(
        Item={
            "PK": f"WEBHOOK#{transaction_id}",
            "SK": "META",
            "transactionId": transaction_id,
            "webhookId": webhook_id,
            "processedAt": _now_iso(),
            "ttl": int(time.time()) + 7 * 86400,
        }
    )
