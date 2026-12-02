"""Cliente real de Pey (CoDi) para el bounty WordPress/WooCommerce.

Sin mock: si falta ``PEY_API_KEY`` se lanza ``PeyNotConfigured`` y el handler
responde 503. La verificación de webhooks es fail-closed.
"""

import os
from typing import Any

from shared.config import SecretNotConfigured, pey_api_key

PEY_DEFAULT_BASE = "https://api.pey.mx"
PEY_TIMEOUT_SECONDS = 10


class PeyNotConfigured(RuntimeError):
    """Falta configuración real de Pey (p. ej. PEY_API_KEY)."""


class PeyUpstreamError(RuntimeError):
    """Pey respondió con error o con una respuesta fuera de contrato."""


def _api_key() -> str:
    try:
        return pey_api_key()
    except SecretNotConfigured as exc:
        raise PeyNotConfigured(str(exc)) from exc


def create_codi_qr(
    *,
    amount: float,
    concept: str,
    num_ref: str,
    expiration: int = 600,
    metadata: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Crea un QR CoDi real en Pey. ``amount`` son pesos MXN."""
    import requests

    key = _api_key()
    base = os.environ.get("PEY_API_BASE", PEY_DEFAULT_BASE)
    try:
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
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            timeout=PEY_TIMEOUT_SECONDS,
            allow_redirects=False,
        )
    except requests.RequestException as exc:
        raise PeyUpstreamError(f"No se pudo contactar a Pey: {type(exc).__name__}") from exc

    if resp.status_code >= 400:
        raise PeyUpstreamError(f"Pey respondió HTTP {resp.status_code}")

    try:
        data = resp.json()
    except ValueError as exc:
        raise PeyUpstreamError("Respuesta de Pey no es JSON") from exc

    pey_qr_id = str(data.get("id") or data.get("codiQrId") or data.get("qrId") or "")
    qr_string = str(
        data.get("qrString")
        or data.get("qr")
        or data.get("payload")
        or data.get("codiString")
        or ""
    )
    if not pey_qr_id or not qr_string:
        raise PeyUpstreamError("Respuesta de Pey fuera de contrato (faltan id o qrString)")
    return {"peyQrId": pey_qr_id, "qrString": qr_string}
