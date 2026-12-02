"""POST /charges/{chargeId}/unlock — generate an unlock code after payment.

Only succeeds if the charge status is ``paid``.  Generates a one-time code
(or retrieves the existing one) and transitions the charge to ``unlocked``.
"""

import os
import secrets
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from shared.db import ChargeStateConflict, get_charge, mark_charge_unlocked
from shared.response import error, ok


def _generate_code() -> str:
    return secrets.token_hex(4).upper()


def handler(event, _context):
    charge_id = (event.get("pathParameters") or {}).get("chargeId", "")
    if not charge_id:
        return error("chargeId requerido", 400)

    charge = get_charge(charge_id)
    if not charge:
        return error("Cobro no encontrado", 404)

    if charge["status"] == "unlocked":
        return ok(
            {
                "chargeId": charge_id,
                "status": "unlocked",
                "unlockCode": charge.get("unlockCode", ""),
                "alreadyUnlocked": True,
            }
        )

    if charge["status"] != "paid":
        return error(
            f"El cobro tiene estado «{charge['status']}»; se requiere «paid» para desbloquear.",
            409,
        )

    unlock_code = _generate_code()
    try:
        result = mark_charge_unlocked(charge_id, unlock_code)
    except ChargeStateConflict:
        # Otra petición ganó la carrera: se devuelve el código ya emitido, nunca se sobrescribe.
        current = get_charge(charge_id) or {}
        if current.get("status") == "unlocked":
            return ok(
                {
                    "chargeId": charge_id,
                    "status": "unlocked",
                    "unlockCode": current.get("unlockCode", ""),
                    "alreadyUnlocked": True,
                }
            )
        return error("El cobro cambió de estado; vuelve a consultarlo", 409)

    return ok({**result, "alreadyUnlocked": False})
