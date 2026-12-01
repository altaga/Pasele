"""POST /charges — create a CoDi QR charge for a WooCommerce order.

Expected JSON body:
    {
        "order_id": "12345",
        "amount": 150.00,
        "concept": "Pasele · Orden #12345"   // optional, auto-generated
    }
"""

import json
import random
import string
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from shared.pey_client import create_codi_qr, is_mock
from shared.db import create_charge
from shared.response import ok, error


def _make_num_ref() -> str:
    return "".join(random.choices(string.digits, k=6))


def handler(event, _context):
    try:
        body = json.loads(event.get("body") or "{}")
    except (json.JSONDecodeError, TypeError):
        return error("Cuerpo JSON inválido", 400)

    # Contrato Pasele Connect v1 usa orderId; se mantiene order_id por compatibilidad.
    order_id = str(body.get("orderId") or body.get("order_id") or "").strip()
    amount = body.get("amount")
    concept = str(body.get("concept", "")).strip()

    if not order_id:
        return error("order_id es obligatorio", 400)
    if not amount or float(amount) <= 0:
        return error("amount debe ser mayor a 0", 400)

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
    except Exception as exc:
        return error(f"Error al crear QR CoDi: {exc}", 502)

    charge = create_charge(
        order_id=order_id,
        amount=amount,
        concept=concept,
        num_ref=num_ref,
        pey_qr_id=qr["peyQrId"],
        qr_string=qr["qrString"],
        mock=qr["mock"],
    )

    return ok(
        {
            "chargeId": charge["chargeId"],
            "qrString": charge["qrString"],
            "peyQrId": charge["peyQrId"],
            "status": "pending",
            "amount": amount,
            "currency": "MXN",
            "numRef": charge["numRef"],
            "mock": qr["mock"],
            "message": (
                "Modo MOCK: usa el endpoint mock-pay para simular el pago."
                if qr["mock"]
                else "QR CoDi creado. Escanea con tu app bancaria."
            ),
        },
        201,
    )
