"""POST /charges/{chargeId}/unlock — emite el token de casillero.

Solo si el cobro está en ``paid``. El token es aleatorio (uuid4) y se guarda en
DynamoDB. LÍMITE CONOCIDO: la integración con el casillero físico (fulfillment
real) todavía no está implementada; este endpoint solo emite el token.

La transición paid -> unlocked es condicional: dos peticiones simultáneas nunca
emiten dos tokens distintos (el segundo recibe el ya emitido).
"""

from __future__ import annotations

import os
import time
import uuid

from auth import AuthError, authenticate
from ddb import resource as ddb_resource
from response import bad_request, conflict, internal_error, not_found, ok, unauthorized

dynamodb = ddb_resource()
charges_table = dynamodb.Table(os.environ["CHARGES_TABLE"])


def _already_issued(item: dict, charge_id: str) -> dict:
    return ok(
        {
            "chargeId": charge_id,
            "unlockCode": item["unlockToken"],
            "unlockToken": item["unlockToken"],
            "status": "unlocked",
            "alreadyIssued": True,
        }
    )


def handler(event: dict, context) -> dict:
    try:
        tenant_id = authenticate(event)
    except AuthError:
        return unauthorized("Llave de comercio inválida o ausente")

    charge_id = (event.get("pathParameters") or {}).get("chargeId", "")
    if not charge_id:
        return bad_request("Falta el parámetro chargeId")

    try:
        resp = charges_table.get_item(Key={"chargeId": charge_id})
    except Exception as exc:
        print(f"[ERROR] DynamoDB get_item: {type(exc).__name__}")
        return internal_error("No se pudo leer el cobro")

    item = resp.get("Item")
    # Dueño por cobro (BOLA): sin esto cualquiera con un chargeId obtendría el token.
    if not item or item.get("tenantId") != tenant_id:
        return not_found("Cobro no encontrado")

    if item.get("status") == "unlocked" and item.get("unlockToken"):
        return _already_issued(item, charge_id)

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
            UpdateExpression="SET unlockToken = :tok, #s = :unlocked, updatedAt = :now",
            ConditionExpression="#s = :paid",
            ExpressionAttributeNames={"#s": "status"},
            ExpressionAttributeValues={
                ":tok": unlock_token,
                ":unlocked": "unlocked",
                ":paid": "paid",
                ":now": now_iso,
            },
        )
    except dynamodb.meta.client.exceptions.ConditionalCheckFailedException:
        # Otra petición ganó la carrera: se devuelve el token ya emitido.
        current = charges_table.get_item(Key={"chargeId": charge_id}).get("Item") or {}
        if current.get("status") == "unlocked" and current.get("unlockToken"):
            return _already_issued(current, charge_id)
        return conflict("El cobro cambió de estado; vuelve a consultarlo")
    except Exception as exc:
        print(f"[ERROR] DynamoDB update: {type(exc).__name__}")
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
