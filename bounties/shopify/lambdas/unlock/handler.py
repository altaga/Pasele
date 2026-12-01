"""POST /charges/{chargeId}/unlock — emite token de casillero / fulfillment.

Solo si el cobro está en ``paid``. Stub de hackatón: token aleatorio en DynamoDB.
En producción llamaría al API del casillero físico.
"""

from __future__ import annotations

import os
import time
import uuid

from ddb import resource as ddb_resource
from response import bad_request, conflict, internal_error, not_found, ok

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

    if item.get("status") == "unlocked" and item.get("unlockToken"):
        return ok(
            {
                "chargeId": charge_id,
                "unlockCode": item["unlockToken"],
                "unlockToken": item["unlockToken"],
                "status": "unlocked",
                "alreadyIssued": True,
            }
        )

    if item.get("status") != "paid":
        return conflict(
            f"El cobro está en «{item.get('status', 'desconocido')}»; "
            "debe estar en «paid» antes de desbloquear"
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
        print(f"[ERROR] DynamoDB update: {exc}")
        return internal_error("No se pudo emitir el token")

    print(f"[INFO] Token emitido para {charge_id}")

    return ok(
        {
            "chargeId": charge_id,
            "unlockCode": unlock_token,
            "unlockToken": unlock_token,
            "status": "unlocked",
            "alreadyIssued": False,
        }
    )
