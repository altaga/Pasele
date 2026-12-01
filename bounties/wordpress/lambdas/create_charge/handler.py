"""POST /charges — create a CoDi QR charge for a WooCommerce order.

Expected JSON body (contrato Pasele Connect v1 + alias legado):
    {
        "orderId": "12345",          // alias legado: order_id
        "amount": 150.00,            // pesos MXN
        "concept": "Pasele · Orden #12345"   // opcional
    }
"""

import json
import os
import random
import string
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from shared.db import create_charge
from shared.pey_client import PeyNotConfigured, PeyUpstreamError, create_codi_qr
from shared.response import error, ok


def _make_num_ref() -> str:
    return "".join(random.choices(string.digits, k=6))


def handler(event, _context):
    try:
        body = json.loads(event.get("body") or "{}")
    except (json.JSONDecodeError, TypeError):
        return error("Cuerpo JSON inválido", 400)

    order_id = str(body.get("orderId") or body.get("order_id") or "").strip()
    amount = body.get("amount")
    concept = str(body.get("concept", "")).strip()

    if not order_id:
        return error("orderId es obligatorio", 400)
    if not isinstance(amount, (int, float)) or isinstance(amount, bool) or amount <= 0:
        return error("amount debe ser un número mayor a 0 (pesos MXN)", 400)

    amount = float(amount)
    if not concept:
        concept = f"Pasele · Orden #{order_id}"[:40]

    num_ref = _make_num_ref()

    try:
        qr = create_codi_qr(
            amount=amount,
            concept=concept,
            expiration=600,
            num_ref=num_ref,
            metadata={"orderId": order_id, "product": "pasele-wp"},
        )
    except PeyNotConfigured as exc:
        print(f"[ERROR] Pey no configurado: {exc}")
        return error("Pagos CoDi no configurados en el servidor", 503)
    except PeyUpstreamError as exc:
        print(f"[ERROR] Falló crear QR Pey: {exc}")
        return error("No se pudo crear el QR CoDi con Pey", 502)

    try:
        charge = create_charge(
            order_id=order_id,
            amount=amount,
            concept=concept,
            num_ref=num_ref,
            pey_qr_id=qr["peyQrId"],
            qr_string=qr["qrString"],
        )
    except Exception as exc:  # noqa: BLE001 - se registra y se responde genérico
        print(f"[ERROR] DynamoDB create_charge: {type(exc).__name__}")
        return error("No se pudo guardar el cobro", 500)

    return ok(
        {
            "chargeId": charge["chargeId"],
            "qrString": charge["qrString"],
            "peyQrId": charge["peyQrId"],
            "status": "pending",
            "amount": amount,
            "currency": "MXN",
            "numRef": charge["numRef"],
        },
        201,
    )
