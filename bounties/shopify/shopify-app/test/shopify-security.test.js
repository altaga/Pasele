"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const http = require("node:http");

const {
  verifyShopifyWebhookHmac,
  verifyShopifyQueryHmac,
  verifyShopifySessionToken,
  validateUpstreamBaseUrl,
} = require("../lib/shopify-auth");
const { createApp } = require("../server");

function b64url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function signJwt(header, payload, secret) {
  const h = b64url(JSON.stringify(header));
  const p = b64url(JSON.stringify(payload));
  const sig = b64url(
    crypto.createHmac("sha256", secret).update(`${h}.${p}`, "utf8").digest()
  );
  return `${h}.${p}.${sig}`;
}

describe("shopify-auth cryptographic & SSRF primitives", () => {
  const secret = "shpss_test_secret_0123456789abcdef";

  it("verifies Shopify webhook HMAC-SHA256 and fails closed", () => {
    const raw = Buffer.from(JSON.stringify({ shop_domain: "tienda.myshopify.com" }));
    const good = crypto.createHmac("sha256", secret).update(raw).digest("base64");
    assert.equal(verifyShopifyWebhookHmac(raw, good, secret), true);
    assert.equal(verifyShopifyWebhookHmac(Buffer.from("{}"), good, secret), false);
    assert.equal(verifyShopifyWebhookHmac(raw, good, ""), false);
    assert.equal(verifyShopifyWebhookHmac(raw, "", secret), false);
  });

  it("verifies Shopify OAuth query HMAC", () => {
    const params = {
      shop: "mi-tienda.myshopify.com",
      timestamp: "1733000000",
      code: "abc123",
    };
    const msg = Object.keys(params)
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join("&");
    const hmac = crypto.createHmac("sha256", secret).update(msg, "utf8").digest("hex");
    assert.equal(verifyShopifyQueryHmac({ ...params, hmac }, secret), true);
    assert.equal(verifyShopifyQueryHmac({ ...params, shop: "otra.myshopify.com", hmac }, secret), false);
  });

  it("verifies valid Shopify Session Token (HS256) and rejects alg:none / expired / bad shop", () => {
    const now = 1_800_000_000;
    const basePayload = {
      iss: "https://mi-tienda.myshopify.com/admin",
      dest: "https://mi-tienda.myshopify.com",
      aud: "client_id_123",
      sub: "42",
      exp: now + 300,
      nbf: now - 10,
    };
    const token = signJwt({ alg: "HS256", typ: "JWT" }, basePayload, secret);
    const decoded = verifyShopifySessionToken(token, {
      apiKey: "client_id_123",
      apiSecret: secret,
      nowSec: now,
    });
    assert.equal(decoded.dest, "https://mi-tienda.myshopify.com");

    // alg: none debe rechazarse siempre.
    const algNone = `${b64url(JSON.stringify({ alg: "none", typ: "JWT" }))}.${b64url(JSON.stringify(basePayload))}.`;
    assert.throws(() => verifyShopifySessionToken(algNone, { apiKey: "client_id_123", apiSecret: secret, nowSec: now }));

    // Expirado.
    const expired = signJwt({ alg: "HS256", typ: "JWT" }, { ...basePayload, exp: now - 60 }, secret);
    assert.throws(() => verifyShopifySessionToken(expired, { apiKey: "client_id_123", apiSecret: secret, nowSec: now }));

    // Dominio fuera de myshopify.com.
    const evilShop = signJwt(
      { alg: "HS256", typ: "JWT" },
      { ...basePayload, iss: "https://evil.example/admin", dest: "https://evil.example" },
      secret
    );
    assert.throws(() => verifyShopifySessionToken(evilShop, { apiKey: "client_id_123", apiSecret: secret, nowSec: now }));
  });

  it("blocks SSRF metadata and non-https URLs in production", () => {
    assert.equal(
      validateUpstreamBaseUrl("https://api.example.com/prod/", { allowHttpDev: false }),
      "https://api.example.com/prod"
    );
    assert.throws(() => validateUpstreamBaseUrl("http://169.254.169.254/latest", { allowHttpDev: true }));
    assert.throws(() => validateUpstreamBaseUrl("https://169.254.169.254", { allowHttpDev: true }));
    assert.throws(() => validateUpstreamBaseUrl("http://api.example.com", { allowHttpDev: false }));
    assert.throws(() => validateUpstreamBaseUrl("https://user:pass@api.example.com", { allowHttpDev: false }));
    assert.equal(
      validateUpstreamBaseUrl("http://127.0.0.1:4101", { allowHttpDev: true }),
      "http://127.0.0.1:4101"
    );
  });
});

describe("Express BFF security & compliance webhooks", () => {
  const shopifySecret = "shpss_compliance_secret_987654321";
  let server;
  let baseUrl;

  before(async () => {
    const app = createApp({
      apiBaseUrl: "http://127.0.0.1:4101",
      allowHttpDev: true,
      merchantApiKey: "", // Sin llave -> fail-closed 503 en rutas /api/charges
      shopifyApiSecret: shopifySecret,
      rateLimit: { windowMs: 60_000, max: 3 },
    });
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it("emits strict CSP without unsafe-inline and nosniff headers", async () => {
    const res = await fetch(`${baseUrl}/api/meta`);
    assert.equal(res.status, 200);
    const csp = res.headers.get("content-security-policy") || "";
    assert.match(csp, /script-src 'self'/);
    assert.doesNotMatch(csp, /unsafe-inline/);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("cache-control"), "no-store");
  });

  it("blocks cross-site CSRF via Sec-Fetch-Site and non-JSON content-type", async () => {
    const csrf = await fetch(`${baseUrl}/api/charges`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Sec-Fetch-Site": "cross-site",
      },
      body: JSON.stringify({ amount: 10 }),
    });
    assert.equal(csrf.status, 403);

    const wrongType = await fetch(`${baseUrl}/api/charges`, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: "amount=10",
    });
    assert.equal(wrongType.status, 415);
  });

  it("validates Shopify compliance webhooks with HMAC-SHA256", async () => {
    const payload = JSON.stringify({ shop_id: 1, shop_domain: "mi-tienda.myshopify.com" });
    const bad = await fetch(`${baseUrl}/webhooks/shopify/compliance`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Topic": "customers/redact",
        "X-Shopify-Hmac-Sha256": "invalida",
      },
      body: payload,
    });
    assert.equal(bad.status, 401);

    const goodHmac = crypto
      .createHmac("sha256", shopifySecret)
      .update(Buffer.from(payload, "utf8"))
      .digest("base64");
    const ok = await fetch(`${baseUrl}/webhooks/shopify/compliance`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Topic": "customers/redact",
        "X-Shopify-Hmac-Sha256": goodHmac,
      },
      body: payload,
    });
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.received, true);
    assert.equal(body.topic, "customers/redact");
  });

  it("enforces fail-closed 503 when MERCHANT_API_KEY is missing and rate-limits mutations", async () => {
    for (let i = 0; i < 3; i += 1) {
      const r = await fetch(`${baseUrl}/api/charges`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: 10 }),
      });
      assert.equal(r.status, 503);
    }
    const limited = await fetch(`${baseUrl}/api/charges`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: 10 }),
    });
    assert.equal(limited.status, 429);
    assert.ok(limited.headers.get("retry-after"));
  });
});
