import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { ConnectError, PaseleHttpClient } from "@pasele/connect-core";
import { ShopifyPaseleConnector, loadShopifyManifest } from "../src/index";

const SECRET = "shpss_secreto_de_prueba";
const BODY = JSON.stringify({ id: 42, name: "#42", currency: "MXN", total_price: "99.50" });

// Cliente apuntando a un puerto sin servicio: si el conector llegara a la red, fallaría con UNAVAILABLE.
// Así se demuestra que las validaciones ocurren antes de cualquier llamada real al backend.
const UNREACHABLE = new PaseleHttpClient({ baseUrl: "http://127.0.0.1:9", allowInsecureHttp: true, timeoutMs: 1000 });

function signedHeaders(body: string, shop = "mi-tienda.myshopify.com", topic = "orders/create") {
  return {
    "X-Shopify-Hmac-Sha256": createHmac("sha256", SECRET).update(body, "utf8").digest("base64"),
    "X-Shopify-Topic": topic,
    "X-Shopify-Shop-Domain": shop,
  };
}

test("una firma inválida responde 401 antes de cualquier llamada al backend", async () => {
  const connector = new ShopifyPaseleConnector({ provider: UNREACHABLE, webhookSecret: SECRET });
  await assert.rejects(
    connector.handleOrderCreate({ rawBody: BODY, headers: { ...signedHeaders(BODY), "X-Shopify-Hmac-Sha256": "AAAA" } }),
    (e: unknown) => e instanceof ConnectError && e.code === "FORBIDDEN" && e.httpStatus === 401,
  );
});

test("un tópico distinto de orders/create se rechaza antes de cualquier llamada al backend", async () => {
  const connector = new ShopifyPaseleConnector({ provider: UNREACHABLE, webhookSecret: SECRET });
  await assert.rejects(
    connector.handleOrderCreate({ rawBody: BODY, headers: signedHeaders(BODY, "mi-tienda.myshopify.com", "orders/paid") }),
    (e: unknown) => e instanceof ConnectError && e.code === "VALIDATION",
  );
});

test("sin secreto configurado el conector no arranca (falla cerrado)", () => {
  assert.throws(
    () => new ShopifyPaseleConnector({ provider: UNREACHABLE, webhookSecret: "" }),
    (e: unknown) => e instanceof ConnectError && e.code === "CONFIG",
  );
});

test("el manifiesto del conector es válido para el núcleo y de tipo order-source", () => {
  const manifest = loadShopifyManifest();
  assert.equal(manifest.id, "pasele-shopify");
  assert.equal(manifest.kind, "order-source");
  assert.ok(manifest.capabilities.includes("verify-webhook"));
});
