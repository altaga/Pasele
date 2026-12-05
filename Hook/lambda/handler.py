"""POST /pey — un solo webhook de Pey para varios proyectos.

Elige el destino por ``metadata.externalMetadata.product`` y reenvía el cuerpo y las
cabeceras de firma sin modificarlos. La firma la verifica cada destino (fail-closed);
aquí solo se elige entre destinos fijos definidos en el despliegue.
"""

import base64
import json
import os
import urllib.error
import urllib.request

ROUTES = {
    "pasele": "TARGET_PASELE",
    "codi-gateway-woo": "TARGET_WOO",
    "codi-gateway-shopify": "TARGET_SHOPIFY",
}
SIGNED_HEADERS = ("webhook-id", "webhook-timestamp", "webhook-signature")
MAX_BODY_BYTES = 65_536
TIMEOUT_SECONDS = 10


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


_opener = urllib.request.build_opener(_NoRedirect)


def _reply(status: int, body: dict) -> dict:
    return {"statusCode": status, "headers": {"Content-Type": "application/json"}, "body": json.dumps(body)}


def _product(raw: bytes) -> str:
    try:
        metadata = json.loads(raw)["metadata"]
        return str(metadata["externalMetadata"]["product"])
    except (ValueError, KeyError, TypeError):
        return ""


def forward(url: str, raw: bytes, headers: dict) -> tuple[int, str]:
    request = urllib.request.Request(url, data=raw, headers=headers, method="POST")
    try:
        with _opener.open(request, timeout=TIMEOUT_SECONDS) as response:
            return response.status, response.read(MAX_BODY_BYTES).decode("utf-8", "replace")
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read(MAX_BODY_BYTES).decode("utf-8", "replace")


def handler(event, _context):
    body = event.get("body") or ""
    raw = base64.b64decode(body) if event.get("isBase64Encoded") else body.encode("utf-8")
    if len(raw) > MAX_BODY_BYTES:
        return _reply(413, {"error": "Cuerpo demasiado grande"})

    incoming = {k.lower(): v for k, v in (event.get("headers") or {}).items()}
    if not all(incoming.get(h) for h in SIGNED_HEADERS):
        return _reply(401, {"error": "Faltan cabeceras de firma"})

    product = _product(raw)
    variable = ROUTES.get(product)
    if not variable:
        print("[WARN] aviso sin producto conocido")
        return _reply(422, {"error": "Producto desconocido"})
    url = os.environ.get(variable, "")
    if not url.startswith("https://"):
        print(f"[ERROR] sin destino configurado para {product}")
        return _reply(503, {"error": "Destino no disponible"})

    headers = {h: incoming[h] for h in SIGNED_HEADERS}
    headers["Content-Type"] = "application/json"
    try:
        status, text = forward(url, raw, headers)
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        print(f"[ERROR] {product}: {type(exc).__name__}")
        return _reply(502, {"error": "No se pudo entregar el aviso"})
    print(f"[INFO] {product} -> HTTP {status}")
    return {"statusCode": status, "headers": {"Content-Type": "application/json"}, "body": text}
