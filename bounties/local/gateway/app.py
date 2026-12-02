"""Local HTTP gateway that invokes the same Lambda handlers as AWS.

  BOUNTY=shopify|wordpress uvicorn app:app --host 0.0.0.0 --port 8080
"""

from __future__ import annotations

import importlib
import importlib.util
import json
import os
import sys
from pathlib import Path
from typing import Any, Callable

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

BOUNTY = os.environ.get("BOUNTY", "shopify").lower()
if os.environ.get("BOUNTY_ROOT"):
    ROOT = Path(os.environ["BOUNTY_ROOT"])
else:
    # Repo layout: bounties/local/gateway/app.py → parents[2] == bounties/
    ROOT = Path(__file__).resolve().parents[2]

if BOUNTY == "shopify":
    LAMBDAS = ROOT / "shopify" / "lambdas"
    ROUTES: list[tuple[str, str, str]] = [
        ("POST", "/charges", "create_charge"),
        ("GET", "/charges/{chargeId}", "get_status"),
        ("POST", "/charges/{chargeId}/unlock", "unlock"),
        ("POST", "/webhooks/pey", "webhook_pey"),
    ]
else:
    LAMBDAS = ROOT / "wordpress" / "lambdas"
    ROUTES = [
        ("GET", "/whoami", "whoami"),
        ("POST", "/charges", "create_charge"),
        ("GET", "/charges/{chargeId}", "get_status"),
        ("POST", "/charges/{chargeId}/unlock", "unlock"),
        ("POST", "/webhook/pey", "webhook_pey"),
    ]

sys.path.insert(0, str(LAMBDAS))

app = FastAPI(title=f"Pasele local gateway ({BOUNTY})")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _load_shopify_handler(module_dir: str) -> Callable:
    folder = LAMBDAS / module_dir
    # Orden: config antes que pey (pey lo importa); auth usa ddb.
    for helper in ("ddb", "config", "auth", "response", "validation", "pey"):
        helper_path = folder / f"{helper}.py"
        if not helper_path.exists():
            continue
        name = f"pasele_shopify_{module_dir}_{helper}"
        spec = importlib.util.spec_from_file_location(name, helper_path)
        assert spec and spec.loader
        mod = importlib.util.module_from_spec(spec)
        sys.modules[name] = mod
        sys.modules[helper] = mod
        spec.loader.exec_module(mod)

    handler_path = folder / "handler.py"
    hname = f"pasele_shopify_{module_dir}_handler"
    spec = importlib.util.spec_from_file_location(hname, handler_path)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    sys.modules[hname] = mod
    spec.loader.exec_module(mod)
    return mod.handler


def _load_wordpress_handler(module_dir: str) -> Callable:
    mod = importlib.import_module(f"{module_dir}.handler")
    return mod.handler


def _load_handler(module_dir: str) -> Callable:
    if BOUNTY == "shopify":
        return _load_shopify_handler(module_dir)
    return _load_wordpress_handler(module_dir)


def _match(method: str, path: str) -> tuple[str, dict[str, str]] | None:
    for m, pattern, module_dir in ROUTES:
        if m != method:
            continue
        p_parts = pattern.strip("/").split("/")
        a_parts = path.strip("/").split("/")
        if len(p_parts) != len(a_parts):
            continue
        params: dict[str, str] = {}
        ok = True
        for pp, ap in zip(p_parts, a_parts):
            if pp.startswith("{") and pp.endswith("}"):
                params[pp[1:-1]] = ap
            elif pp != ap:
                ok = False
                break
        if ok:
            return module_dir, params
    return None


_CACHE: dict[str, Callable] = {}


def _handler_for(module_dir: str) -> Callable:
    if module_dir not in _CACHE:
        _CACHE[module_dir] = _load_handler(module_dir)
    return _CACHE[module_dir]


@app.get("/health")
def health() -> dict[str, Any]:
    return {"ok": True, "bounty": BOUNTY, "lambdas": str(LAMBDAS)}


@app.api_route("/{full_path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
async def proxy(full_path: str, request: Request) -> Response:
    path = "/" + full_path
    matched = _match(request.method, path)
    if not matched:
        return Response(
            content=json.dumps({"error": f"No route {request.method} {path}"}),
            status_code=404,
            media_type="application/json",
        )

    module_dir, path_params = matched
    # Shopify: reload each time so pey/response aliases match the folder
    if BOUNTY == "shopify":
        fn = _load_shopify_handler(module_dir)
    else:
        fn = _handler_for(module_dir)

    body = await request.body()
    headers = {k.lower(): v for k, v in request.headers.items()}
    event = {
        "resource": path,
        "path": path,
        "httpMethod": request.method,
        "headers": headers,
        "queryStringParameters": dict(request.query_params) or None,
        "pathParameters": path_params or None,
        "body": body.decode("utf-8") if body else None,
        "isBase64Encoded": False,
    }
    result = fn(event, None)
    status = int(result.get("statusCode", 200))
    out_headers = result.get("headers") or {"Content-Type": "application/json"}
    return Response(
        content=result.get("body") or "",
        status_code=status,
        headers=out_headers,
        media_type=out_headers.get("Content-Type", "application/json"),
    )
