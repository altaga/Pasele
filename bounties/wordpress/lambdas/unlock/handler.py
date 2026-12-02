"""POST /charges/{chargeId}/unlock — emite el código de casillero tras el pago.

- Requiere llave de comercio y que el cobro sea del mismo comercio (404 si no).
- Solo con estado ``paid``. La transición paid -> unlocked es condicional: dos
  peticiones simultáneas nunca emiten dos códigos (la segunda recibe el ya emitido).
- LÍMITE CONOCIDO: la integración con el casillero físico no está implementada; este
  endpoint solo emite el código.
"""

import os
import secrets
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from shared.auth import AuthError, authenticate
from shared.db import ChargeStateConflict, get_charge, mark_charge_unlocked
from shared.response import error, ok, unauthorized


def _already(charge: dict, charge_id: str):
    return ok(
        {
            "chargeId": charge_id,
            "status": "unlocked",
            "unlockCode": charge.get("unlockCode", ""),
            "alreadyUnlocked": True,
        }
    )


def handler(event, _context):
    try:
        tenant_id = authenticate(event)
    except AuthError:
        return unauthorized()

    charge_id = (event.get("pathParameters") or {}).get("chargeId", "")
    if not charge_id:
        return error("chargeId requerido", 400)

    charge = get_charge(charge_id)
    if not charge or charge.get("tenantId") != tenant_id:
        return error("Cobro no encontrado", 404)

    if charge["status"] == "unlocked":
        return _already(charge, charge_id)

    if charge["status"] != "paid":
        return error(
            f"El cobro tiene estado «{charge['status']}»; se requiere «paid» para desbloquear.",
            409,
        )

    unlock_code = secrets.token_hex(4).upper()
    try:
        result = mark_charge_unlocked(charge_id, unlock_code)
    except ChargeStateConflict:
        current = get_charge(charge_id) or {}
        if current.get("status") == "unlocked":
            return _already(current, charge_id)
        return error("El cobro cambió de estado; vuelve a consultarlo", 409)

    return ok({**result, "alreadyUnlocked": False})
