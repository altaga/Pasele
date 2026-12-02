"""POST /charges — crea un cobro CoDi (Pey) para un pedido WooCommerce.

Cuerpo JSON (contrato Pasele Connect v1; ``order_id`` se acepta como alias legado):
    {
        "orderId": "12345",
        "amount": 150.00,                       // pesos MXN, máx. 2 decimales
        "concept": "Pasele · Pedido #12345"     // opcional, máx. 40 caracteres
    }
"""

import json
import os
import secrets
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from shared.db import create_charge
from shared.pey_client import PeyNotConfigured, PeyUpstreamError, create_codi_qr
from shared.response import error, ok
from shared.validation import ValidationError, clean_concept, parse_amount, validate_order_id


def _parse_body(event) -> dict:
    try:
        body = json.loads(event.get("body") or "{}")
    except (json.JSONDecodeError, TypeError) as exc:
        raise ValidationError("Cuerpo JSON inválido") from exc
    if not isinstance(body, dict):
        raise ValidationError("El cuerpo debe ser un objeto JSON")
    return body


def handler(event, _context):
    try:
        body = _parse_body(event)
        raw_order = body.get("orderId", body.get("order_id"))
        order_id = validate_order_id(raw_order, required=True)
        amount = float(parse_amount(body.get("amount")))
        concept = clean_concept(body.get("concept"), default=f"Pasele · Pedido #{order_id}"[:40])
    except ValidationError as exc:
        return error(str(exc), 400)

    # Referencia numérica de 6 dígitos con CSPRNG.
    num_ref = f"{secrets.randbelow(900000) + 100000}"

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
