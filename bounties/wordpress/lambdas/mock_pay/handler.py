"""POST /charges/{chargeId}/mock-pay — simulate a CoDi payment in MOCK mode.

Only available when MOCK_PAYMENTS=true.  Mirrors the real webhook path:
records a fake transactionId, marks charge paid.
"""

import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from shared.db import get_charge, is_webhook_processed, mark_charge_paid, record_webhook
from shared.response import error, ok


def handler(event, _context):
    if os.environ.get("MOCK_PAYMENTS", "true").lower() not in ("true", "1", "yes"):
        return error(
            "MOCK_PAYMENTS está desactivado. Usa un pago CoDi real.",
            403,
        )

    charge_id = (event.get("pathParameters") or {}).get("chargeId", "")
    if not charge_id:
        return error("chargeId requerido", 400)

    charge = get_charge(charge_id)
    if not charge:
        return error("Cobro no encontrado", 404)

    if charge["status"] == "paid":
        return ok({"ok": True, "alreadyPaid": True})

    transaction_id = f"mock_txn_{charge.get('numRef', '')}_{int(time.time())}"

    if is_webhook_processed(transaction_id):
        return ok({"ok": True, "alreadyPaid": True})

    record_webhook(transaction_id, f"mock_{charge_id}")
    result = mark_charge_paid(charge_id, transaction_id, charge.get("amount", 0))

    return ok({"ok": True, **result, "transactionId": transaction_id})
