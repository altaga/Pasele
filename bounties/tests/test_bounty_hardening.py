"""Pruebas de endurecimiento de los bounties (Shopify y WordPress).

Sin mocks: la validación se prueba directamente y la firma Standard Webhooks
se genera y verifica con la librería real `standardwebhooks`.

Ejecución (desde la raíz del repo):
    python -m unittest discover -s bounties/tests -p "test_*.py" -v
"""

from __future__ import annotations

import base64
import filecmp
import json
import os
import sys
import unittest
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

BOUNTIES = Path(__file__).resolve().parents[1]
SHOPIFY_SHARED = BOUNTIES / "shopify" / "lambdas" / "shared"
WP_SHARED = BOUNTIES / "wordpress" / "lambdas" / "shared"
sys.path.insert(0, str(SHOPIFY_SHARED))

from validation import (  # noqa: E402
    ValidationError,
    amounts_match,
    clean_concept,
    parse_amount,
    validate_order_id,
    validate_shop,
)


class ParseAmountTests(unittest.TestCase):
    def test_accepts_valid_amounts(self) -> None:
        self.assertEqual(parse_amount(150), Decimal("150.00"))
        self.assertEqual(parse_amount("99.99"), Decimal("99.99"))
        self.assertEqual(parse_amount(0.5), Decimal("0.50"))

    def test_rejects_invalid_amounts(self) -> None:
        bad = [None, True, False, "", "abc", 0, -1, "0", "NaN", "Infinity", 100001, "1.005", [1], {}]
        for raw in bad:
            with self.subTest(raw=raw), self.assertRaises(ValidationError):
                parse_amount(raw)

    def test_accepts_exact_maximum(self) -> None:
        self.assertEqual(parse_amount(100000), Decimal("100000.00"))


class OrderIdTests(unittest.TestCase):
    def test_required_rejects_empty(self) -> None:
        with self.assertRaises(ValidationError):
            validate_order_id(None, required=True)
        with self.assertRaises(ValidationError):
            validate_order_id("   ", required=True)

    def test_optional_allows_empty(self) -> None:
        self.assertEqual(validate_order_id(None, required=False), "")

    def test_accepts_safe_ids(self) -> None:
        self.assertEqual(validate_order_id("12345", required=True), "12345")
        self.assertEqual(validate_order_id("ORD-2026.11_a", required=True), "ORD-2026.11_a")

    def test_rejects_unsafe_ids(self) -> None:
        for raw in ["a" * 65, "../etc", "id con espacio", "<script>", "id;drop"]:
            with self.subTest(raw=raw), self.assertRaises(ValidationError):
                validate_order_id(raw, required=True)


class ShopTests(unittest.TestCase):
    def test_accepts_myshopify_domain(self) -> None:
        self.assertEqual(validate_shop("Mi-Tienda.myshopify.com"), "mi-tienda.myshopify.com")

    def test_rejects_other_hosts(self) -> None:
        for raw in ["evil.com", "tienda.myshopify.com.evil.com", "http://x.myshopify.com", "-x.myshopify.com"]:
            with self.subTest(raw=raw), self.assertRaises(ValidationError):
                validate_shop(raw)

    def test_empty_is_allowed(self) -> None:
        self.assertEqual(validate_shop(None), "")


class ConceptTests(unittest.TestCase):
    def test_truncates_to_40(self) -> None:
        self.assertEqual(len(clean_concept("x" * 100)), 40)

    def test_default_when_empty(self) -> None:
        self.assertEqual(clean_concept("   ", default="Por defecto"), "Por defecto")


class AmountsMatchTests(unittest.TestCase):
    def test_exact_and_cent_tolerance(self) -> None:
        self.assertTrue(amounts_match(Decimal("150.00"), Decimal("150.00")))
        self.assertTrue(amounts_match(Decimal("150.01"), Decimal("150.00")))

    def test_mismatch_rejected(self) -> None:
        self.assertFalse(amounts_match(Decimal("1.00"), Decimal("150.00")))
        self.assertFalse(amounts_match(Decimal("150.02"), Decimal("150.00")))


class SharedCopiesTests(unittest.TestCase):
    """Las copias de validation.py en cada Lambda de Shopify deben ser idénticas a su fuente.

    WordPress es un entregable independiente y no comparte archivos con Shopify.
    """

    def test_lambda_copies_are_identical(self) -> None:
        source = SHOPIFY_SHARED / "validation.py"
        copies = [
            BOUNTIES / "shopify" / "lambdas" / "create_charge" / "validation.py",
            BOUNTIES / "shopify" / "lambdas" / "webhook_pey" / "validation.py",
        ]
        for copy in copies:
            with self.subTest(copy=str(copy)):
                self.assertTrue(copy.exists(), f"falta {copy}")
                self.assertTrue(filecmp.cmp(source, copy, shallow=False), f"difiere: {copy}")


class WebhookSignatureTests(unittest.TestCase):
    """Firma Standard Webhooks real (librería standardwebhooks)."""

    @classmethod
    def setUpClass(cls) -> None:
        try:
            from standardwebhooks import Webhook  # noqa: F401
        except ImportError as exc:  # pragma: no cover
            raise unittest.SkipTest("standardwebhooks no instalado") from exc
        import pey  # noqa: F401  (módulo real de Shopify)

        cls.pey = pey
        cls.secret = "whsec_" + base64.b64encode(b"clave-de-prueba-pasele-0123456789").decode()

    def _sign(self, body: str, secret: str | None = None) -> dict[str, str]:
        from standardwebhooks import Webhook

        msg_id = "msg_test_1"
        ts = datetime.now(timezone.utc)
        sig = Webhook(secret or self.secret).sign(msg_id, ts, body)
        return {
            "webhook-id": msg_id,
            "webhook-timestamp": str(int(ts.timestamp())),
            "webhook-signature": sig,
        }

    def test_valid_signature_accepted(self) -> None:
        body = json.dumps({"type": "codi.qr.payment_received", "amount": 150})
        self.assertTrue(self.pey.verify_webhook_signature(body.encode(), self._sign(body), self.secret))

    def test_tampered_body_rejected(self) -> None:
        body = json.dumps({"type": "codi.qr.payment_received", "amount": 150})
        headers = self._sign(body)
        tampered = body.replace("150", "1")
        self.assertFalse(self.pey.verify_webhook_signature(tampered.encode(), headers, self.secret))

    def test_wrong_secret_rejected(self) -> None:
        body = "{}"
        other = "whsec_" + base64.b64encode(b"otra-clave-distinta-0123456789ab").decode()
        self.assertFalse(self.pey.verify_webhook_signature(body.encode(), self._sign(body), other))

    def test_missing_secret_fails_closed(self) -> None:
        body = "{}"
        self.assertFalse(self.pey.verify_webhook_signature(body.encode(), self._sign(body), ""))

    def test_missing_headers_rejected(self) -> None:
        self.assertFalse(self.pey.verify_webhook_signature(b"{}", {}, self.secret))


class WordPressWebhookSignatureTests(unittest.TestCase):
    """Regresión: standardwebhooks v1 devuelve el dict ya parseado; el handler debe aceptarlo."""

    @classmethod
    def setUpClass(cls) -> None:
        try:
            from standardwebhooks import Webhook  # noqa: F401
            import boto3  # noqa: F401
        except ImportError as exc:  # pragma: no cover
            raise unittest.SkipTest("standardwebhooks/boto3 no instalados") from exc
        import importlib.util

        wp_dir = BOUNTIES / "wordpress" / "lambdas"
        sys.path.insert(0, str(wp_dir))
        spec = importlib.util.spec_from_file_location(
            "pasele_wp_webhook_handler", wp_dir / "webhook_pey" / "handler.py"
        )
        assert spec and spec.loader
        cls.module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.module)
        cls.secret = "whsec_" + base64.b64encode(b"clave-de-prueba-wp-0123456789abcdef").decode()

    def setUp(self) -> None:
        self._old = os.environ.get("PEY_WEBHOOK_SECRET")
        os.environ["PEY_WEBHOOK_SECRET"] = self.secret

    def tearDown(self) -> None:
        if self._old is None:
            os.environ.pop("PEY_WEBHOOK_SECRET", None)
        else:
            os.environ["PEY_WEBHOOK_SECRET"] = self._old

    def _signed(self, body: str) -> dict[str, str]:
        from standardwebhooks import Webhook

        ts = datetime.now(timezone.utc)
        return {
            "webhook-id": "msg_wp_test",
            "webhook-timestamp": str(int(ts.timestamp())),
            "webhook-signature": Webhook(self.secret).sign("msg_wp_test", ts, body),
        }

    def test_valid_signature_returns_payload_dict(self) -> None:
        body = json.dumps({"type": "codi.qr.payment_received", "transactionId": "t1", "amount": 150})
        payload = self.module._verify_signature(body, self._signed(body))
        self.assertIsInstance(payload, dict)
        self.assertEqual(payload["transactionId"], "t1")

    def test_tampered_body_returns_none(self) -> None:
        body = json.dumps({"type": "codi.qr.payment_received", "transactionId": "t1", "amount": 150})
        headers = self._signed(body)
        self.assertIsNone(self.module._verify_signature(body.replace("150", "1"), headers))

    def test_missing_secret_raises_runtime_error(self) -> None:
        os.environ.pop("PEY_WEBHOOK_SECRET", None)
        with self.assertRaises(RuntimeError):
            self.module._verify_signature("{}", {})


if __name__ == "__main__":
    os.environ.setdefault("PYTHONDONTWRITEBYTECODE", "1")
    unittest.main()
