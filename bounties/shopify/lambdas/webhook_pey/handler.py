"""POST /webhooks/pey — evento ``codi.qr.payment_received`` (plano o anidado)."""

from __future__ import annotations

import json
import os
import time

from boto3.dynamodb.conditions import Key

from ddb import resource as ddb_resource
from pey import verify_webhook_signature
from response import bad_request, internal_error, ok, unauthorized

dynamodb = ddb_resource()
charges_table = dynamodb.Table(os.environ["CHARGES_TABLE"])
processed_table = dynamodb.Table(os.environ["PROCESSED_WEBHOOKS_TABLE"])
WEBHOOK_SECRET: str = os.environ.get("PEY_WEBHOOK_SECRET", "")
MOCK = os.environ.get("MOCK_PAYMENTS", "true").lower() in ("true", "1", "yes")
IDEMPOTENCY_TTL_SECONDS = 7 * 24 * 60 * 60


def handler(event: dict, context) -> dict:
    raw_body = event.get("body", "") or ""
    try:
        body = json.loads(raw_body)
    except json.JSONDecodeError:
        return bad_request("Cuerpo JSON inválido")

    if WEBHOOK_SECRET and not MOCK:
        headers_raw = event.get("headers", {}) or {}
        headers_lc = {k.lower(): v for k, v in headers_raw.items()}
        sig_headers = {
            "webhook-id": headers_lc.get("webhook-id", ""),
            "webhook-signature": headers_lc.get("webhook-signature", ""),
            "webhook-timestamp": headers_lc.get("webhook-timestamp", ""),
        }
        if not verify_webhook_signature(
            raw_body.encode("utf-8"), sig_headers, WEBHOOK_SECRET
        ):
            return unauthorized("Firma de webhook inválida")

    event_type = body.get("type", "")
    if event_type != "codi.qr.payment_received":
        return ok(
            {
                "ignored": True,
                "reason": f"Tipo de evento no manejado: {event_type}",
            }
        )

    data = body.get("data") if isinstance(body.get("data"), dict) else {}
    transaction_id = str(
        body.get("transactionId")
        or data.get("transactionId")
        or data.get("id")
        or ""
    )
    pey_qr_id = str(
        body.get("codiQrId")
        or body.get("peyQrId")
        or data.get("codiQrId")
        or data.get("qrId")
        or data.get("peyQrId")
        or ""
    )
    num_ref = str(body.get("numRef") or data.get("numRef") or "")

    if not transaction_id:
        return bad_request("Falta transactionId")

    now_epoch = int(time.time())
    try:
        processed_table.put_item(
            Item={
                "transactionId": transaction_id,
                "processedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "ttl": now_epoch + IDEMPOTENCY_TTL_SECONDS,
            },
            ConditionExpression="attribute_not_exists(transactionId)",
        )
    except dynamodb.meta.client.exceptions.ConditionalCheckFailedException:
        return ok({"duplicate": True, "transactionId": transaction_id})

    charge = None
    try:
        if pey_qr_id:
            query_resp = charges_table.query(
                IndexName="peyQrId-index",
                KeyConditionExpression=Key("peyQrId").eq(pey_qr_id),
                Limit=1,
            )
            items = query_resp.get("Items", [])
            if items:
                charge = items[0]
        if not charge and num_ref:
            query_resp = charges_table.query(
                IndexName="numRef-index",
                KeyConditionExpression=Key("numRef").eq(num_ref),
                Limit=1,
            )
            items = query_resp.get("Items", [])
            if items:
                charge = items[0]
    except Exception as exc:
        print(f"[ERROR] Consulta DynamoDB: {exc}")
        return internal_error("No se pudo localizar el cobro")

    if not charge:
        return ok(
            {
                "ok": True,
                "unmatched": True,
                "transactionId": transaction_id,
            }
        )

    charge_id = charge["chargeId"]
    now_iso = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    try:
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
    except Exception as exc:
        print(f"[ERROR] Update DynamoDB: {exc}")
        return internal_error("No se pudo actualizar el cobro")

    return ok(
        {
            "chargeId": charge_id,
            "status": "paid",
            "transactionId": transaction_id,
            "orderId": charge.get("orderId", ""),
        }
    )
