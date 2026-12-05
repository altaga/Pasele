import json
import os
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lambda"))
import handler as router  # noqa: E402

SIGNED = {"Webhook-Id": "i", "Webhook-Timestamp": "1", "Webhook-Signature": "v1,x"}


def event(product, headers=SIGNED):
    body = json.dumps({"metadata": {"externalMetadata": {"product": product}}}, indent=1)
    return {"body": body, "headers": headers}


@mock.patch.dict(os.environ, {"TARGET_WOO": "https://woo.example/h", "TARGET_PASELE": ""})
class RouterTest(unittest.TestCase):
    def test_forwards_raw_body_and_signature(self):
        with mock.patch.object(router, "forward", return_value=(200, "{}")) as forward:
            e = event("codi-gateway-woo")
            self.assertEqual(router.handler(e, None)["statusCode"], 200)
        url, raw, headers = forward.call_args.args
        self.assertEqual(url, "https://woo.example/h")
        self.assertEqual(raw, e["body"].encode())
        self.assertEqual(headers["webhook-signature"], "v1,x")

    def test_rejects_without_forwarding(self):
        with mock.patch.object(router, "forward") as forward:
            self.assertEqual(router.handler(event("codi-gateway-woo", {}), None)["statusCode"], 401)
            self.assertEqual(router.handler(event("otro"), None)["statusCode"], 422)
            self.assertEqual(router.handler(event("pasele"), None)["statusCode"], 503)
        forward.assert_not_called()

    def test_downstream_status_is_preserved(self):
        with mock.patch.object(router, "forward", return_value=(401, "{}")):
            self.assertEqual(router.handler(event("codi-gateway-woo"), None)["statusCode"], 401)


if __name__ == "__main__":
    unittest.main()
