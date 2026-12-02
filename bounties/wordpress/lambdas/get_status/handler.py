"""GET /charges/{chargeId} — estado del cobro para el polling del plugin.

No devuelve el código de casillero: solo sale por POST /charges/{chargeId}/unlock.
"""

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from shared.db import get_charge
from shared.response import error, ok


def handler(event, _context):
    charge_id = (event.get("pathParameters") or {}).get("chargeId", "")
    if not charge_id:
        return error("chargeId requerido", 400)

    charge = get_charge(charge_id)
    if not charge:
        return error("Cobro no encontrado", 404)

    return ok(
        {
            "chargeId": charge["chargeId"],
            "orderId": charge.get("orderId", ""),
            "status": charge["status"],
            "amount": charge.get("amount", 0),
            "currency": "MXN",
            "numRef": charge.get("numRef", ""),
            "peyQrId": charge.get("peyQrId", ""),
            "qrString": charge.get("qrString", ""),
            "transactionId": charge.get("transactionId", ""),
            "paidAt": charge.get("paidAt"),
        }
    )
