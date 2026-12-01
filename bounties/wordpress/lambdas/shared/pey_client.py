"""Pey CoDi API client — mirrors lib/pey/client.ts from the main app."""

import os
import time
from typing import Any


def is_mock() -> bool:
    return os.environ.get("MOCK_PAYMENTS", "true").lower() in ("true", "1", "yes")


def _mock_qr_string(num_ref: str, amount: float) -> str:
    return f"pasele-mock|ref={num_ref}|mxn={amount}|ts={int(time.time())}"


def create_codi_qr(
    *,
    amount: float,
    concept: str,
    expiration: int = 600,
    num_ref: str,
    metadata: dict[str, str] | None = None,
) -> dict[str, Any]:
    if is_mock() or not os.environ.get("PEY_API_KEY"):
        pey_qr_id = f"mock_qr_{num_ref}"
        return {
            "mock": True,
            "peyQrId": pey_qr_id,
            "qrString": _mock_qr_string(num_ref, amount),
        }

    import requests

    base = os.environ.get("PEY_API_BASE", "https://api.pey.mx")
    resp = requests.post(
        f"{base}/codi/qr",
        json={
            "amount": amount,
            "concept": concept,
            "expiration": expiration,
            "numRef": num_ref,
            "metadata": metadata or {},
        },
        headers={
            "Authorization": f"Bearer {os.environ['PEY_API_KEY']}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        timeout=10,
    )
    resp.raise_for_status()
    data = resp.json()

    pey_qr_id = str(
        data.get("id")
        or data.get("codiQrId")
        or data.get("qrId")
        or f"pey_{num_ref}"
    )
    qr_string = str(
        data.get("qrString")
        or data.get("qr")
        or data.get("payload")
        or data.get("codiString")
        or ""
    )
    if not qr_string:
        raise ValueError("Pey response missing qrString")

    return {"mock": False, "peyQrId": pey_qr_id, "qrString": qr_string, "raw": data}
