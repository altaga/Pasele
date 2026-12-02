"""Pruebas del módulo Shopify (entregable independiente de WordPress).

- Unitarias: sin llave → 401 (sin tocar la base), prefijo ajeno rechazado, webhook sin
  secreto → 503, copias de helpers idénticas a la fuente.
- Integración (solo si AWS_ENDPOINT_URL apunta a DynamoDB Local): crea tablas temporales
  propias, verifica aislamiento entre comercios y el flujo pagado → desbloqueo del dueño.
  No llama a Pey ni a AWS real. Las tablas temporales se borran al terminar.

Ejecución (desde la raíz del repo):
    AWS_ENDPOINT_URL=http://host.docker.internal:8000 AWS_ACCESS_KEY_ID=local \
    AWS_SECRET_ACCESS_KEY=local python -m unittest discover -s bounties/shopify/tests -p "test_*.py" -v
"""

from __future__ import annotations

import base64
import filecmp
import importlib.util
import json
import os
import secrets
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch

BOUNTIES = Path(__file__).resolve().parents[1]  # bounties/shopify
SHOPIFY_LAMBDAS = BOUNTIES / "lambdas"
SHOPIFY_SHARED = SHOPIFY_LAMBDAS / "shared"
SHOPIFY_OPS = BOUNTIES / "ops"

INTEGRATION = bool(os.environ.get("AWS_ENDPOINT_URL"))
HELPERS = ("ddb", "config", "auth", "response", "validation", "pey")

# Entorno mínimo para importar los handlers. Se aplica por clase (patch.dict) y se
# restaura al terminar, para no contaminar a las demás suites que corren en el mismo proceso.
UNIT_ENV = {
    "AWS_DEFAULT_REGION": "us-east-1",
    "CHARGES_TABLE": "pasele-shopify-unit-charges",
    "PROCESSED_WEBHOOKS_TABLE": "pasele-shopify-unit-processed",
    "API_KEYS_TABLE": "pasele-shopify-unit-keys",
}

sys.path.insert(0, str(SHOPIFY_SHARED))
from auth import KEY_RE, AuthError, authenticate, hash_key  # noqa: E402


def _load_handler(folder: str):
    """Carga los helpers de la carpeta de la lambda y luego su handler (nombres en conflicto)."""
    base = SHOPIFY_LAMBDAS / folder
    for helper in HELPERS:
        path = base / f"{helper}.py"
        if not path.exists():
            continue
        spec = importlib.util.spec_from_file_location(f"shopify_{folder}_{helper}", path)
        assert spec and spec.loader
        mod = importlib.util.module_from_spec(spec)
        sys.modules[helper] = mod
        spec.loader.exec_module(mod)
    spec = importlib.util.spec_from_file_location(f"shopify_{folder}_handler", base / "handler.py")
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.handler


def _event(raw_key: str | None = None, body: dict | None = None, path_params: dict | None = None) -> dict:
    headers = {}
    if raw_key is not None:
        headers["Authorization"] = f"Bearer {raw_key}"
    return {
        "headers": headers,
        "body": json.dumps(body) if body is not None else "",
        "pathParameters": path_params or {},
    }


def _new_key() -> str:
    raw = "pshp_live_" + secrets.token_urlsafe(32)
    assert KEY_RE.match(raw)
    return raw


def _status(resp: dict) -> int:
    return int(resp["statusCode"])


class AuthFormatTests(unittest.TestCase):
    def test_accepts_shopify_key_format(self) -> None:
        self.assertIsNotNone(KEY_RE.match(_new_key()))

    def test_rejects_wordpress_prefix(self) -> None:
        # Una llave de WordPress (psl_) no sirve en Shopify aunque tenga el mismo largo.
        self.assertIsNone(KEY_RE.match("psl_live_" + "a" * 43))

    def test_missing_or_malformed_header_never_reaches_database(self) -> None:
        for event in [{"headers": {}}, {"headers": {"Authorization": "Basic x"}},
                      {"headers": {"Authorization": "Bearer pshp_live_corta"}}]:
            with self.subTest(event=event):
                with self.assertRaises(AuthError):
                    authenticate(event)

    def test_hash_is_sha256_hex(self) -> None:
        h = hash_key("pshp_live_" + "a" * 43)
        self.assertEqual(len(h), 64)
        self.assertNotIn("pshp_", h)


class HandlerWithoutKeyTests(unittest.TestCase):
    """Sin llave válida la respuesta es 401 y no se llega a DynamoDB."""

    @classmethod
    def setUpClass(cls) -> None:
        cls._env = patch.dict(os.environ, UNIT_ENV)
        cls._env.start()
        # staticmethod: los handlers son funciones de módulo, no métodos de la clase.
        cls.create = staticmethod(_load_handler("create_charge"))
        cls.status = staticmethod(_load_handler("get_status"))
        cls.unlock = staticmethod(_load_handler("unlock"))

    @classmethod
    def tearDownClass(cls) -> None:
        cls._env.stop()

    def test_create_requires_key(self) -> None:
        resp = self.create(_event(None, {"amount": 10}), None)
        self.assertEqual(_status(resp), 401)

    def test_status_requires_key(self) -> None:
        resp = self.status(_event(None, path_params={"chargeId": "ch_x"}), None)
        self.assertEqual(_status(resp), 401)

    def test_unlock_requires_key(self) -> None:
        resp = self.unlock(_event(None, path_params={"chargeId": "ch_x"}), None)
        self.assertEqual(_status(resp), 401)

    def test_wordpress_key_is_rejected_on_shopify(self) -> None:
        resp = self.status(_event("psl_live_" + "a" * 43, path_params={"chargeId": "ch_x"}), None)
        self.assertEqual(_status(resp), 401)


class WebhookWithoutSecretTests(unittest.TestCase):
    def test_missing_secret_fails_closed_with_503(self) -> None:
        event = {"headers": {"webhook-id": "x", "webhook-timestamp": "1", "webhook-signature": "v1,x"},
                 "body": "{}"}
        # Aislado: el entorno se restaura al salir, aunque otra clase haya puesto un secreto.
        with patch.dict(os.environ, UNIT_ENV):
            os.environ.pop("PEY_WEBHOOK_SECRET", None)
            os.environ.pop("PEY_WEBHOOK_SECRET_ID", None)
            handler = _load_handler("webhook_pey")
            self.assertEqual(_status(handler(event, None)), 503)


class SharedHelperCopiesTests(unittest.TestCase):
    """Cada copia de un helper en una lambda debe ser idéntica a la fuente en shared/."""

    def test_copies_match_source(self) -> None:
        plan = {
            "auth.py": ["create_charge", "get_status", "unlock"],
            "config.py": ["create_charge", "webhook_pey"],
            "pey.py": ["create_charge", "webhook_pey"],
            "response.py": ["create_charge", "get_status", "unlock", "webhook_pey"],
            "validation.py": ["create_charge", "webhook_pey"],
        }
        for name, folders in plan.items():
            for folder in folders:
                copy = SHOPIFY_LAMBDAS / folder / name
                with self.subTest(copy=str(copy)):
                    self.assertTrue(copy.exists(), f"falta {copy}")
                    self.assertTrue(filecmp.cmp(SHOPIFY_SHARED / name, copy, shallow=False))

    def test_pey_copies_do_not_read_key_from_env_directly(self) -> None:
        source = (SHOPIFY_SHARED / "pey.py").read_text(encoding="utf-8")
        self.assertNotIn('os.environ.get("PEY_API_KEY"', source)
        self.assertIn("pey_api_key()", source)


@unittest.skipUnless(INTEGRATION, "requiere AWS_ENDPOINT_URL (DynamoDB Local)")
class OwnershipIntegrationTests(unittest.TestCase):
    """Dueño por cobro y flujo pagado → desbloqueo, contra tablas temporales."""

    @classmethod
    def setUpClass(cls) -> None:
        import boto3

        cls.suffix = secrets.token_hex(4)
        cls.names = {
            "CHARGES_TABLE": f"pasele-shopify-test-charges-{cls.suffix}",
            "PROCESSED_WEBHOOKS_TABLE": f"pasele-shopify-test-processed-{cls.suffix}",
            "API_KEYS_TABLE": f"pasele-shopify-test-keys-{cls.suffix}",
            "IDEMPOTENCY_TABLE": f"pasele-shopify-test-idem-{cls.suffix}",
        }
        # Entorno de la clase: tablas temporales y secreto de prueba (desarrollo local).
        cls._env = patch.dict(
            os.environ,
            {
                **cls.names,
                "AWS_DEFAULT_REGION": os.environ.get("AWS_DEFAULT_REGION", "us-east-1"),
                "PEY_WEBHOOK_SECRET": "whsec_" + base64.b64encode(b"clave-prueba-shopify-0123456789").decode(),
            },
        )
        cls._env.start()

        cls.ddb = boto3.resource(
            "dynamodb",
            endpoint_url=os.environ["AWS_ENDPOINT_URL"],
            region_name=os.environ.get("AWS_DEFAULT_REGION", "us-east-1"),
            aws_access_key_id=os.environ.get("AWS_ACCESS_KEY_ID", "local"),
            aws_secret_access_key=os.environ.get("AWS_SECRET_ACCESS_KEY", "local"),
        )
        cls._create_tables()

        cls.create = staticmethod(_load_handler("create_charge"))
        cls.status = staticmethod(_load_handler("get_status"))
        cls.unlock = staticmethod(_load_handler("unlock"))
        cls.webhook = staticmethod(_load_handler("webhook_pey"))

        cls.key_a = _new_key()
        cls.key_b = _new_key()
        cls.tenant_a = f"tenant-a-{cls.suffix}"
        cls.tenant_b = f"tenant-b-{cls.suffix}"
        cls.ddb.Table(cls.names["API_KEYS_TABLE"]).put_item(
            Item={"keyHash": hash_key(cls.key_a), "tenantId": cls.tenant_a, "revoked": False}
        )
        cls.ddb.Table(cls.names["API_KEYS_TABLE"]).put_item(
            Item={"keyHash": hash_key(cls.key_b), "tenantId": cls.tenant_b, "revoked": False}
        )

    @classmethod
    def tearDownClass(cls) -> None:
        for name in cls.names.values():
            try:
                cls.ddb.Table(name).delete()
            except Exception:  # noqa: BLE001 - limpieza best-effort de tablas temporales
                pass
        cls._env.stop()  # restaura el entorno original (incluido WordPress en la misma corrida)

    @classmethod
    def _create_tables(cls) -> None:
        cls.ddb.create_table(
            TableName=cls.names["CHARGES_TABLE"],
            KeySchema=[{"AttributeName": "chargeId", "KeyType": "HASH"}],
            AttributeDefinitions=[
                {"AttributeName": "chargeId", "AttributeType": "S"},
                {"AttributeName": "numRef", "AttributeType": "S"},
                {"AttributeName": "peyQrId", "AttributeType": "S"},
            ],
            GlobalSecondaryIndexes=[
                {"IndexName": "numRef-index", "KeySchema": [{"AttributeName": "numRef", "KeyType": "HASH"}],
                 "Projection": {"ProjectionType": "ALL"}},
                {"IndexName": "peyQrId-index", "KeySchema": [{"AttributeName": "peyQrId", "KeyType": "HASH"}],
                 "Projection": {"ProjectionType": "ALL"}},
            ],
            BillingMode="PAY_PER_REQUEST",
        ).wait_until_exists()
        for name, attr in (
            ("PROCESSED_WEBHOOKS_TABLE", "transactionId"),
            ("API_KEYS_TABLE", "keyHash"),
            ("IDEMPOTENCY_TABLE", "idempotencyKey"),
        ):
            cls.ddb.create_table(
                TableName=cls.names[name],
                KeySchema=[{"AttributeName": attr, "KeyType": "HASH"}],
                AttributeDefinitions=[{"AttributeName": attr, "AttributeType": "S"}],
                BillingMode="PAY_PER_REQUEST",
            ).wait_until_exists()

    def _seed_pending_charge(self, tenant: str) -> dict:
        """Cobro pendiente guardado directamente en la tabla temporal (sin llamar a Pey)."""
        charge = {
            "chargeId": f"ch_{secrets.token_hex(8)}",
            "tenantId": tenant,
            "numRef": str(secrets.randbelow(900000) + 100000),
            "peyQrId": f"qr_{secrets.token_hex(8)}",
            "amount": 150,
            "status": "pending",
            "orderId": "5001",
            "qrString": "00020101...",
        }
        self.ddb.Table(self.names["CHARGES_TABLE"]).put_item(Item=charge)
        return charge

    def _signed_payment_event(self, charge: dict, transaction_id: str) -> dict:
        from standardwebhooks import Webhook

        body = json.dumps({
            "type": "codi.qr.payment_received",
            "transactionId": transaction_id,
            "codiQrId": charge["peyQrId"],
            "amount": 150,
        })
        ts = datetime.now(timezone.utc)
        sig = Webhook(os.environ["PEY_WEBHOOK_SECRET"]).sign(f"msg_{transaction_id}", ts, body)
        return {
            "headers": {
                "webhook-id": f"msg_{transaction_id}",
                "webhook-timestamp": str(int(ts.timestamp())),
                "webhook-signature": sig,
            },
            "body": body,
        }

    def test_other_tenant_gets_404_on_status_and_unlock(self) -> None:
        charge = self._seed_pending_charge(self.tenant_a)
        resp = self.status(_event(self.key_b, path_params={"chargeId": charge["chargeId"]}), None)
        self.assertEqual(_status(resp), 404)
        resp = self.unlock(_event(self.key_b, path_params={"chargeId": charge["chargeId"]}), None)
        self.assertEqual(_status(resp), 404)

    def test_owner_sees_own_charge(self) -> None:
        charge = self._seed_pending_charge(self.tenant_a)
        resp = self.status(_event(self.key_a, path_params={"chargeId": charge["chargeId"]}), None)
        self.assertEqual(_status(resp), 200)

    def test_unlock_before_payment_is_conflict_for_owner(self) -> None:
        charge = self._seed_pending_charge(self.tenant_a)
        resp = self.unlock(_event(self.key_a, path_params={"chargeId": charge["chargeId"]}), None)
        self.assertEqual(_status(resp), 409)

    def test_paid_charge_unlocks_once_for_owner_only(self) -> None:
        charge = self._seed_pending_charge(self.tenant_a)
        tx = f"tx_{secrets.token_hex(8)}"

        resp = self.webhook(self._signed_payment_event(charge, tx), None)
        self.assertEqual(_status(resp), 200)
        self.assertEqual(json.loads(resp["body"]).get("status"), "paid")

        # El segundo webhook con el mismo transactionId no vuelve a pagar.
        dup = self.webhook(self._signed_payment_event(charge, tx), None)
        self.assertTrue(json.loads(dup["body"]).get("duplicate"))

        intruder = self.unlock(_event(self.key_b, path_params={"chargeId": charge["chargeId"]}), None)
        self.assertEqual(_status(intruder), 404)

        first = self.unlock(_event(self.key_a, path_params={"chargeId": charge["chargeId"]}), None)
        self.assertEqual(_status(first), 200)
        token = json.loads(first["body"])["unlockToken"]
        self.assertTrue(token.startswith("ulk_"))

        second = self.unlock(_event(self.key_a, path_params={"chargeId": charge["chargeId"]}), None)
        self.assertEqual(json.loads(second["body"])["unlockToken"], token)

    def test_revoked_key_is_rejected(self) -> None:
        raw = _new_key()
        table = self.ddb.Table(self.names["API_KEYS_TABLE"])
        table.put_item(Item={"keyHash": hash_key(raw), "tenantId": "tenant-rev", "revoked": True})
        charge = self._seed_pending_charge("tenant-rev")
        resp = self.status(_event(raw, path_params={"chargeId": charge["chargeId"]}), None)
        self.assertEqual(_status(resp), 401)
        self.assertEqual(resp["headers"].get("WWW-Authenticate"), "Bearer")
        self.assertIn("Strict-Transport-Security", resp["headers"])
        with self.assertRaises(AuthError):
            authenticate(_event(raw))

    def test_idempotency_replay_conflict_and_release_on_pey_missing(self) -> None:
        # 1) Si ya existe un claim completado para una orden/clave, reintentar con el mismo
        #    monto devuelve el mismo cobro (200 + Idempotent-Replayed: true) sin tocar Pey.
        charge = self._seed_pending_charge(self.tenant_a)
        idem_table = self.ddb.Table(self.names["IDEMPOTENCY_TABLE"])
        idem_key = f"order-replay-{secrets.token_hex(4)}"
        idem_table.put_item(
            Item={
                "idempotencyKey": f"{self.tenant_a}#{idem_key}",
                "tenantId": self.tenant_a,
                "chargeId": charge["chargeId"],
                "amount": 150,
                "status": "created",
            }
        )

        ev = _event(self.key_a, {"amount": 150, "orderId": "5001"})
        ev["headers"]["Idempotency-Key"] = idem_key
        replay = self.create(ev, None)
        self.assertEqual(_status(replay), 200)
        self.assertEqual(replay["headers"].get("Idempotent-Replayed"), "true")
        self.assertEqual(json.loads(replay["body"])["chargeId"], charge["chargeId"])

        # 2) Misma clave con monto distinto -> 409 Conflict (fail-closed).
        ev_diff = _event(self.key_a, {"amount": 200, "orderId": "5001"})
        ev_diff["headers"]["Idempotency-Key"] = idem_key
        conflict = self.create(ev_diff, None)
        self.assertEqual(_status(conflict), 409)

        # 3) Sin llave de Pey -> 503 y el claim temporal se libera (no queda atascado en 409).
        fresh_key = f"fresh-{secrets.token_hex(4)}"
        ev_fresh = _event(self.key_a, {"amount": 99, "orderId": "5002"})
        ev_fresh["headers"]["Idempotency-Key"] = fresh_key
        first_fail = self.create(ev_fresh, None)
        self.assertEqual(_status(first_fail), 503)
        second_fail = self.create(ev_fresh, None)
        self.assertEqual(_status(second_fail), 503)

    def test_rejects_oversized_body_and_invalid_idempotency_key(self) -> None:
        ev_bad_key = _event(self.key_a, {"amount": 10})
        ev_bad_key["headers"]["Idempotency-Key"] = "clave con espacios!!"
        self.assertEqual(_status(self.create(ev_bad_key, None)), 400)

        ev_big = {
            "headers": {"Authorization": f"Bearer {self.key_a}"},
            "body": json.dumps({"amount": 10, "concept": "x" * 40000}),
            "pathParameters": {},
        }
        self.assertEqual(_status(self.create(ev_big, None)), 413)


if __name__ == "__main__":
    unittest.main()
