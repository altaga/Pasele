"""POST /charges — create a Pey CoDi QR charge for a Shopify order."""

from __future__ import annotations

import boto3
from ddb import resource as ddb_resource
import json
import os
import random
import time
import uuid
from decimal import Decimal

from pey import create_codi_qr
from response import bad_request, created, internal_error

dynamodb = ddb_resource()
charges_table = dynamodb.Table(os.environ["CHARGES_TABLE"])


def handler(event: dict, context) -> dict:
    try:
        body = json.loads(event.get("body") or "{}")
    except json.JSONDecodeError:
        return bad_request("Invalid JSON body")

    # Prefer MXN pesos (Pey). Accept legacy `amountCents` if sent.
    if "amountCents" in body and "amount" not in body:
        amount = float(body["amountCents"]) / 100.0
    else:
        amount = body.get("amount")

    concept = body.get("concept", "Pasele × Shopify · CoDi")
    order_id = body.get("orderId")
    shop = body.get("shop")

    if amount is None or not isinstance(amount, (int, float)):
        return bad_request("'amount' is required (MXN pesos)")
    amount = float(amount)
    if amount <= 0:
        return bad_request("'amount' must be positive")

    charge_id = f"ch_{uuid.uuid4().hex[:16]}"
    num_ref = str(random.randint(100000, 999999))

    try:
        pey_resp = create_codi_qr(
            amount=amount,
            concept=str(concept)[:40],
            num_ref=num_ref,
            metadata={
                "chargeId": charge_id,
                "orderId": str(order_id or ""),
                "shop": str(shop or ""),
                "product": "pasele-shopify",
            },
        )
    except Exception as exc:
        print(f"[ERROR] Pey create QR failed: {exc}")
        return internal_error("Failed to create CoDi QR")

    now_iso = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    pey_qr_id = pey_resp.get("peyQrId") or pey_resp.get("id") or ""
    qr_string = pey_resp.get("qrString") or pey_resp.get("qrData") or ""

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
    charges_table.put_item(Item=item)

    return created(
        {
            "chargeId": charge_id,
            "status": "pending",
            "amount": amount,
            "numRef": num_ref,
            "peyQrId": pey_qr_id,
            "qrString": qr_string,
            "mock": bool(pey_resp.get("mock")),
        }
    )
