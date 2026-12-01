"""GET /charges/{chargeId} — consulta el estado del cobro."""

from __future__ import annotations

import os

from ddb import resource as ddb_resource
from response import bad_request, internal_error, not_found, ok

dynamodb = ddb_resource()
charges_table = dynamodb.Table(os.environ["CHARGES_TABLE"])


def handler(event: dict, context) -> dict:
    charge_id = (event.get("pathParameters") or {}).get("chargeId", "")
    if not charge_id:
        return bad_request("Falta el parámetro chargeId")

    try:
        resp = charges_table.get_item(Key={"chargeId": charge_id})
    except Exception as exc:
        print(f"[ERROR] DynamoDB get_item: {exc}")
        return internal_error("No se pudo leer el cobro")

    item = resp.get("Item")
    if not item:
        return not_found(f"Cobro {charge_id} no encontrado")

    qr = item.get("qrString") or item.get("qrData") or ""
    unlock = item.get("unlockToken", "")

    return ok(
        {
            "chargeId": item["chargeId"],
            "status": item.get("status", "unknown"),
            "amount": item.get("amount"),
            "currency": "MXN",
            "mock": bool(item.get("mock", False)),
            "orderId": item.get("orderId", ""),
            "shop": item.get("shop", ""),
            "numRef": item.get("numRef", ""),
            "peyQrId": item.get("peyQrId", ""),
            "qrString": qr,
            "qrData": qr,
            "transactionId": item.get("transactionId", ""),
            # unlockCode es el nombre v1; unlockToken se mantiene como alias histórico.
            "unlockCode": unlock,
            "unlockToken": unlock,
            "createdAt": item.get("createdAt", ""),
            "updatedAt": item.get("updatedAt", ""),
        }
    )
