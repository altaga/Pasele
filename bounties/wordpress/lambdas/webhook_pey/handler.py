"""POST /webhook/pey — receive Pey CoDi payment webhook.

Pey sends ``codi.qr.payment_received`` with Standard Webhooks headers.
We verify the signature, deduplicate by transactionId, match to a charge,
and mark it paid.
"""

import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from shared.db import (
    find_charge_by_num_ref,
    find_charge_by_qr_id,
    is_webhook_processed,
    mark_charge_paid,
    record_webhook,
)
from shared.response import error, ok


def _verify_signature(raw_body: str, headers: dict) -> dict:
    """Verify Standard Webhooks signature. Returns parsed payload."""
    secret = os.environ.get("PEY_WEBHOOK_SECRET", "")
    if not secret:
        raise ValueError("PEY_WEBHOOK_SECRET no configurado")

    from standardwebhooks import Webhook

    wh = Webhook(secret)
    normalised = {k.lower(): v for k, v in headers.items()}
    return wh.verify(raw_body, normalised)


def handler(event, _context):
    raw_body = event.get("body", "")
    headers = event.get("headers", {})

    mock_mode = os.environ.get("MOCK_PAYMENTS", "true").lower() in ("true", "1", "yes")

    if mock_mode:
        try:
            payload = json.loads(raw_body)
        except (json.JSONDecodeError, TypeError):
            return error("JSON inválido", 400)
    else:
        try:
            payload = _verify_signature(raw_body, headers)
        except Exception as exc:
            return error(f"Firma inválida: {exc}", 401)

    event_type = str(payload.get("type", ""))
    if event_type != "codi.qr.payment_received":
        return ok({"ok": True, "ignored": True, "type": event_type})

    transaction_id = str(payload.get("transactionId", ""))
    codi_qr_id = str(payload.get("codiQrId", ""))
    num_ref = str(payload.get("numRef", ""))
    amount = float(payload.get("amount", 0))

    if not transaction_id:
        return error("transactionId requerido", 400)

    if is_webhook_processed(transaction_id):
        return ok({"ok": True, "duplicate": True})

    charge = None
    if codi_qr_id:
        charge = find_charge_by_qr_id(codi_qr_id)
    if not charge and num_ref:
        charge = find_charge_by_num_ref(num_ref)

    webhook_id = headers.get("webhook-id", "")
    record_webhook(transaction_id, webhook_id)

    if not charge:
        return ok({"ok": True, "unmatched": True})

    if charge.get("status") == "paid":
        return ok({"ok": True, "alreadyPaid": True})

    result = mark_charge_paid(
        charge["chargeId"],
        transaction_id,
        amount if amount > 0 else charge.get("amount", 0),
    )

    return ok({"ok": True, **result})
