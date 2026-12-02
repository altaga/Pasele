/**
 * Pasele × Shopify — servidor BFF (estándar de seguridad 2026).
 *
 * - Proxy servidor-a-servidor hacia el backend Pasele (API Gateway en AWS o gateway local).
 * - Nunca expone llaves de comercio (`PASELE_API_KEY`) ni secretos de Shopify al navegador.
 * - Cabeceras OWASP ASVS V3 (CSP estricta sin inline, nosniff, Referrer-Policy, frame-ancestors none).
 * - Defensa CSRF por Fetch Metadata (`Sec-Fetch-Site`) + `Content-Type: application/json` en mutaciones.
 * - Rate limit por IP en rutas mutadoras con cabeceras `Retry-After` y `RateLimit-*`.
 * - Webhooks obligatorios de cumplimiento Shopify (`/webhooks/shopify/compliance`) con HMAC-SHA256.
 */

"use strict";

require("dotenv").config();
const express = require("express");
const path = require("path");
const {
  verifyShopifyWebhookHmac,
  validateUpstreamBaseUrl,
} = require("./lib/shopify-auth");

const KEY_RE = /^pshp_(live|test)_[A-Za-z0-9_-]{43}$/;
const IDEM_RE = /^[A-Za-z0-9._:-]{1,128}$/;
const COMPLIANCE_TOPICS = new Set([
  "customers/data_request",
  "customers/redact",
  "shop/redact",
]);

function isLocalDevUrl(raw) {
  try {
    const u = new URL(String(raw || ""));
    return (
      u.protocol === "http:" &&
      ["localhost", "127.0.0.1", "shopify-api", "host.docker.internal"].includes(
        u.hostname.toLowerCase()
      )
    );
  } catch {
    return false;
  }
}

function createRateLimiter({ windowMs = 60_000, max = 30 } = {}) {
  const buckets = new Map();
  return function rateLimit(req, res, next) {
    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const now = Date.now();
    let entry = buckets.get(ip);
    if (!entry || now - entry.start >= windowMs) {
      entry = { start: now, count: 0 };
      buckets.set(ip, entry);
    }
    entry.count += 1;
    const remaining = Math.max(0, max - entry.count);
    const resetSec = Math.ceil((entry.start + windowMs - now) / 1000);
    res.setHeader("RateLimit-Limit", String(max));
    res.setHeader("RateLimit-Remaining", String(remaining));
    res.setHeader("RateLimit-Reset", String(Math.max(1, resetSec)));
    if (entry.count > max) {
      res.setHeader("Retry-After", String(Math.max(1, resetSec)));
      return res
        .status(429)
        .json({ error: "Demasiadas peticiones. Espera unos segundos e intenta de nuevo." });
    }
    if (buckets.size > 5000) {
      buckets.clear();
    }
    return next();
  };
}

function createApp(config = {}) {
  const rawApiBase = config.apiBaseUrl ?? process.env.API_BASE_URL ?? "http://127.0.0.1:4101";
  const allowHttpDev =
    config.allowHttpDev ??
    (process.env.ALLOW_HTTP_DEV === "true" || isLocalDevUrl(rawApiBase));
  const API_BASE = validateUpstreamBaseUrl(rawApiBase, { allowHttpDev });
  const FETCH_TIMEOUT_MS = Number(config.fetchTimeoutMs ?? process.env.FETCH_TIMEOUT_MS ?? 15000);
  const PASELE_API_KEY = String(config.paseleApiKey ?? process.env.PASELE_API_KEY ?? "").trim();
  const SHOPIFY_API_SECRET = String(
    config.shopifyApiSecret ?? process.env.SHOPIFY_API_SECRET ?? ""
  ).trim();
  const fetchImpl = config.fetchImpl || global.fetch;

  const app = express();
  app.disable("x-powered-by");

  // Cabeceras de seguridad (OWASP ASVS 5.0.0 V3): CSP estricta sin inline.
  app.use((_req, res, next) => {
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });

  // Webhooks obligatorios de cumplimiento Shopify (cuerpo crudo para HMAC-SHA256).
  app.post(
    "/webhooks/shopify/compliance",
    express.raw({ type: "application/json", limit: "64kb" }),
    (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      if (!SHOPIFY_API_SECRET) {
        return res
          .status(503)
          .json({ error: "SHOPIFY_API_SECRET no configurado en el servidor" });
      }
      const hmac = req.get("X-Shopify-Hmac-Sha256") || "";
      if (!verifyShopifyWebhookHmac(req.body, hmac, SHOPIFY_API_SECRET)) {
        return res.status(401).json({ error: "Firma HMAC de Shopify inválida" });
      }
      const topic = (req.get("X-Shopify-Topic") || "").toLowerCase();
      if (!COMPLIANCE_TOPICS.has(topic)) {
        return res.status(400).json({ error: "Tópico de cumplimiento no soportado" });
      }
      // Esta app no almacena PII de compradores (solo chargeId, monto, referencia CoDi y orderId).
      return res.status(200).json({ received: true, topic });
    }
  );

  app.use(express.json({ limit: "32kb" }));
  app.use(express.static(path.join(__dirname, "public")));

  // Defensa CSRF por Fetch Metadata + no-store en todas las rutas /api/*.
  app.use("/api", (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== "GET" && req.method !== "HEAD") {
      const fetchSite = (req.get("Sec-Fetch-Site") || "").toLowerCase();
      if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
        return res.status(403).json({ error: "Origen cruzado no permitido" });
      }
      const ct = (req.get("Content-Type") || "").toLowerCase();
      if (!ct.includes("application/json")) {
        return res.status(415).json({ error: "Se requiere Content-Type: application/json" });
      }
    }
    return next();
  });

  const mutateLimit = createRateLimiter(config.rateLimit || { windowMs: 60_000, max: 30 });

  async function proxyJson(
    res,
    method,
    apiPath,
    body,
    { authenticated = true, extraHeaders = {} } = {}
  ) {
    // Fail-closed: sin llave válida no se llama al API en rutas de comercio.
    if (authenticated && !KEY_RE.test(PASELE_API_KEY)) {
      return res.status(503).json({
        error: "Falta PASELE_API_KEY válida en la configuración del servidor",
      });
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    try {
      const headers = {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...extraHeaders,
      };
      if (authenticated) headers.Authorization = `Bearer ${PASELE_API_KEY}`;
      const resp = await fetchImpl(`${API_BASE}${apiPath}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: "error",
        signal: ctrl.signal,
      });
      const text = await resp.text();
      let data;
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        return res.status(502).json({
          error: "El API devolvió una respuesta no JSON",
        });
      }
      const replayed = resp.headers && resp.headers.get && resp.headers.get("Idempotent-Replayed");
      if (replayed) res.setHeader("Idempotent-Replayed", replayed);
      return res.status(resp.status).json(data);
    } catch (err) {
      const message =
        err && err.name === "AbortError"
          ? "Tiempo de espera agotado al contactar el API"
          : "Error de red hacia el API Pasele";
      console.error("[pasele-shopify]", message, err && err.name ? err.name : "");
      return res.status(502).json({ error: message });
    } finally {
      clearTimeout(timer);
    }
  }

  app.get("/api/health", async (_req, res) => {
    return proxyJson(res, "GET", "/health", undefined, { authenticated: false });
  });

  app.post("/api/charges", mutateLimit, async (req, res) => {
    const amount = Number(req.body && req.body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: "Indica un monto MXN válido" });
    }
    const rawIdem = (req.get("Idempotency-Key") || "").trim();
    const extraHeaders = {};
    if (rawIdem) {
      if (!IDEM_RE.test(rawIdem)) {
        return res.status(400).json({ error: "Cabecera Idempotency-Key inválida" });
      }
      extraHeaders["Idempotency-Key"] = rawIdem;
    }
    return proxyJson(
      res,
      "POST",
      "/charges",
      {
        amount,
        orderId: String((req.body && req.body.orderId) || "").slice(0, 64),
        shop: String((req.body && req.body.shop) || "").slice(0, 128),
        concept: String(
          (req.body && req.body.concept) || "Pasele × Shopify · CoDi"
        ).slice(0, 40),
      },
      { extraHeaders }
    );
  });

  app.get("/api/charges/:chargeId", async (req, res) => {
    const id = encodeURIComponent(req.params.chargeId);
    return proxyJson(res, "GET", `/charges/${id}`);
  });

  app.post("/api/charges/:chargeId/unlock", mutateLimit, async (req, res) => {
    const id = encodeURIComponent(req.params.chargeId);
    return proxyJson(res, "POST", `/charges/${id}/unlock`, {});
  });

  app.get("/api/meta", (_req, res) => {
    res.json({
      product: "Pasele × Shopify",
      locale: "es-MX",
      apiBaseConfigured: Boolean(API_BASE),
      merchantKeyConfigured: KEY_RE.test(PASELE_API_KEY),
      complianceWebhookConfigured: Boolean(SHOPIFY_API_SECRET),
    });
  });

  return app;
}

if (require.main === module) {
  const PORT = Number(process.env.PORT || 3457);
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`Pasele Shopify (es-MX) → http://127.0.0.1:${PORT}`);
  });
}

module.exports = { createApp };
