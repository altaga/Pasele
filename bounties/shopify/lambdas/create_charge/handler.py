"""POST /charges — crea un cobro CoDi (Pey) ligado a una orden Shopify."""

from __future__ import annotations

import json
import os
import secrets
import time
import uuid
from decimal import Decimal, InvalidOperation

from auth import AuthError, authenticate
from ddb import resource as ddb_resource
from pey import PeyNotConfigured, PeyUpstreamError, create_codi_qr
from response import bad_gateway, bad_request, created, internal_error, service_unavailable, unauthorized
from validation import ValidationError, clean_concept, parse_amount, validate_order_id, validate_shop

dynamodb = ddb_resource()
charges_table = dynamodb.Table(os.environ["CHARGES_TABLE"])


def _amount_from_body(body: dict) -> object:
    # Legado: amountCents (centavos). Preferido: amount (pesos MXN).
    if "amountCents" in body and "amount" not in body:
        raw = body.get("amountCents")
        if isinstance(raw, bool) or not isinstance(raw, (int, float, str)):
            raise ValidationError("'amountCents' debe ser numérico")
        try:
            return Decimal(str(raw)) / Decimal("100")
        except InvalidOperation as exc:
            raise ValidationError("'amountCents' debe ser numérico") from exc
    return body.get("amount")


def _parse_body(event: dict) -> dict:
    try:
        body = json.loads(event.get("body") or "{}")
    except json.JSONDecodeError as exc:
        raise ValidationError("Cuerpo JSON inválido") from exc
    if not isinstance(body, dict):
        raise ValidationError("El cuerpo debe ser un objeto JSON")
    return body


def handler(event: dict, context) -> dict:
    try:
        tenant_id = authenticate(event)
    except AuthError:
        return unauthorized("Llave de comercio inválida o ausente")

    try:
        body = _parse_body(event)
        amount = parse_amount(_amount_from_body(body))
        order_id = validate_order_id(body.get("orderId"), required=False)
        shop = validate_shop(body.get("shop"))
        concept = clean_concept(body.get("concept"))
    except ValidationError as exc:
        return bad_request(str(exc))

    charge_id = f"ch_{uuid.uuid4().hex[:16]}"
    # Referencia numérica de 6 dígitos generada con CSPRNG (no adivinable).
    num_ref = f"{secrets.randbelow(900000) + 100000}"

    try:
        pey_resp = create_codi_qr(
            amount=float(amount),
            concept=concept,
            num_ref=num_ref,
            metadata={
                "chargeId": charge_id,
                "orderId": order_id,
                "shop": shop,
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
        "tenantId": tenant_id,
        "numRef": num_ref,
        "peyQrId": pey_qr_id,
        "amount": Decimal(str(amount)),
        "concept": concept,
        "orderId": order_id,
        "shop": shop,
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
            "amount": float(amount),
            "currency": "MXN",
            "numRef": num_ref,
            "peyQrId": pey_qr_id,
            "qrString": qr_string,
        }
    )
