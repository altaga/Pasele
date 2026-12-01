import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { PaseleHttpClient, assertConformance, runConformance } from "@pasele/connect-core";
import { createShopifyConnector } from "../src/index";

/**
 * Integración contra el backend REAL (stack Docker de bounties/local, DynamoDB Local incluido).
 * Se activa con PASELE_CONNECT_URL. Sin esa variable el caso queda omitido explícitamente.
 *
 *   PASELE_CONNECT_URL=http://host.docker.internal:4101 npm test
 */
const LIVE_URL = process.env["PASELE_CONNECT_URL"];
const LIVE_SKIP = LIVE_URL ? false : "define PASELE_CONNECT_URL para ejecutar contra el backend real";
const WEBHOOK_SECRET = process.env["SHOPIFY_WEBHOOK_SECRET"] ?? "";
/** Opcional: un cobro que el operador ya pagó con un QR CoDi real. */
const PAID_CHARGE_ID = process.env["PASELE_PAID_CHARGE_ID"];

test("conformidad Pasele Connect v1 contra el backend real", { skip: LIVE_SKIP, timeout: 120_000 }, async () => {
  const client = new PaseleHttpClient({ baseUrl: LIVE_URL ?? "", allowInsecureHttp: true });
  const results = await runConformance(
    { payment: client, fulfillment: client },
    { orderPrefix: "shopifylive", paidChargeId: PAID_CHARGE_ID },
  );
  for (const r of results) {
    console.log(`${r.status.toUpperCase().padEnd(5)} ${r.name}${r.detail ? ` — ${r.detail}` : ""}`);
  }
  assertConformance(results);
});

test("webhook orders/create firmado crea un cobro real en el backend", { skip: LIVE_SKIP || (WEBHOOK_SECRET ? false : "define SHOPIFY_WEBHOOK_SECRET"), timeout: 30_000 }, async () => {
  const connector = createShopifyConnector({
    baseUrl: LIVE_URL ?? "",
    webhookSecret: WEBHOOK_SECRET,
    allowInsecureHttp: true,
  });
  const body = JSON.stringify({ id: Date.now(), name: "#E2E", currency: "MXN", total_price: "12.50" });
  const headers = {
    "X-Shopify-Hmac-Sha256": createHmac("sha256", WEBHOOK_SECRET).update(body, "utf8").digest("base64"),
    "X-Shopify-Topic": "orders/create",
    "X-Shopify-Shop-Domain": "demo-tienda.myshopify.com",
  };
  const charge = await connector.handleOrderCreate({ rawBody: body, headers });
  assert.equal(charge.status, "pending");
  assert.equal(charge.amount, 12.5);
  assert.ok(charge.qrString.length > 0);
});
