"""POST /charges — crea un cobro CoDi (Pey) ligado a una orden Shopify."""

from __future__ import annotations

import json
import os
import random
import time
import uuid
from decimal import Decimal

from ddb import resource as ddb_resource
from pey import PeyNotConfigured, PeyUpstreamError, create_codi_qr
from response import bad_gateway, bad_request, created, internal_error, service_unavailable

dynamodb = ddb_resource()
charges_table = dynamodb.Table(os.environ["CHARGES_TABLE"])


def handler(event: dict, context) -> dict:
    try:
        body = json.loads(event.get("body") or "{}")
    except json.JSONDecodeError:
        return bad_request("Cuerpo JSON inválido")

    # Preferimos MXN pesos (Pey). Aceptamos amountCents legado.
    if "amountCents" in body and "amount" not in body:
        amount = float(body["amountCents"]) / 100.0
    else:
        amount = body.get("amount")

    concept = str(body.get("concept") or "Pasele × Shopify · CoDi")[:40]
    order_id = body.get("orderId")
    shop = body.get("shop")

    if amount is None or not isinstance(amount, (int, float)):
        return bad_request("'amount' es obligatorio (pesos MXN)")
    amount = float(amount)
    if amount <= 0:
        return bad_request("'amount' debe ser mayor a 0")

    charge_id = f"ch_{uuid.uuid4().hex[:16]}"
    num_ref = str(random.randint(100000, 999999))

    try:
        pey_resp = create_codi_qr(
            amount=amount,
            concept=concept,
            num_ref=num_ref,
            metadata={
                "chargeId": charge_id,
                "orderId": str(order_id or ""),
                "shop": str(shop or ""),
                "product": "pasele-shopify",
            },
        )
    except PeyNotConfigured as exc:
        print(f"[ERROR] Pey no configurado: {exc}")
        return service_unavailable("Pagos CoDi no configurados en el servidor")
    except PeyUpstreamError as exc:
        print(f"[ERROR] Falló crear QR Pey: {exc}")
        return bad_gateway("No se pudo crear el QR CoDi con Pey")

    now_iso = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    pey_qr_id = pey_resp["peyQrId"]
    qr_string = pey_resp["qrString"]

    item = {
        "chargeId": charge_id,
        "numRef": num_ref,
        "peyQrId": pey_qr_id,
        "amount": Decimal(str(amount)),
        "concept": concept,
        "orderId": order_id or "",
        "shop": shop or "",
        "status": "pending",
        "qrString": qr_string,
        "qrData": qr_string,
        "unlockToken": "",
        "createdAt": now_iso,
        "updatedAt": now_iso,
    }
    try:
        charges_table.put_item(Item=item)
    except Exception as exc:
        print(f"[ERROR] DynamoDB put_item: {exc}")
        return internal_error("No se pudo guardar el cobro")

    return created(
        {
            "chargeId": charge_id,
            "status": "pending",
            "amount": amount,
            "currency": "MXN",
            "numRef": num_ref,
            "peyQrId": pey_qr_id,
            "qrString": qr_string,
        }
    )
