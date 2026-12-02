/**
 * Pasele × Shopify — servidor de demo del bounty.
 * Proxy BFF hacia el API (Lambda local o API Gateway) sin exponer secretos.
 */

require("dotenv").config();
const express = require("express");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT || 3457);
const API_BASE = (process.env.API_BASE_URL || "http://127.0.0.1:4101").replace(
  /\/$/,
  ""
);
const FETCH_TIMEOUT_MS = Number(process.env.FETCH_TIMEOUT_MS || 15000);
// Llave de comercio Shopify (pshp_…), emitida con ops/keys.py. Vive solo en el servidor.
const PASELE_API_KEY = (process.env.PASELE_API_KEY || "").trim();
const KEY_RE = /^pshp_(live|test)_[A-Za-z0-9_-]{43}$/;

app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));
app.use(express.static(path.join(__dirname, "public")));

async function proxyJson(res, method, apiPath, body, { authenticated = true } = {}) {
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
    };
    if (authenticated) headers.Authorization = `Bearer ${PASELE_API_KEY}`;
    const resp = await fetch(`${API_BASE}${apiPath}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctrl.signal,
    });
    const text = await resp.text();
    let data;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      return res.status(502).json({
        error: "El API devolvió una respuesta no JSON",
        detail: text.slice(0, 200),
      });
    }
    return res.status(resp.status).json(data);
  } catch (err) {
    const message =
      err && err.name === "AbortError"
        ? "Tiempo de espera agotado al contactar el API"
        : "Error de red hacia el API Pasele";
    console.error("[pasele-shopify]", message, err);
    return res.status(502).json({ error: message });
  } finally {
    clearTimeout(timer);
  }
}

app.get("/api/health", async (_req, res) => {
  return proxyJson(res, "GET", "/health", undefined, { authenticated: false });
});

app.post("/api/charges", async (req, res) => {
  const amount = Number(req.body && req.body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: "Indica un monto MXN válido" });
  }
  return proxyJson(res, "POST", "/charges", {
    amount,
    orderId: String((req.body && req.body.orderId) || "").slice(0, 64),
    shop: String((req.body && req.body.shop) || "").slice(0, 128),
    concept: String((req.body && req.body.concept) || "Pasele × Shopify · CoDi").slice(
      0,
      40
    ),
  });
});

app.get("/api/charges/:chargeId", async (req, res) => {
  const id = encodeURIComponent(req.params.chargeId);
  return proxyJson(res, "GET", `/charges/${id}`);
});

app.post("/api/charges/:chargeId/unlock", async (req, res) => {
  const id = encodeURIComponent(req.params.chargeId);
  return proxyJson(res, "POST", `/charges/${id}/unlock`, {});
});

app.get("/api/meta", (_req, res) => {
  res.json({
    product: "Pasele × Shopify",
    locale: "es-MX",
    apiBaseConfigured: Boolean(API_BASE),
    port: PORT,
  });
});

app.listen(PORT, () => {
  console.log(`Pasele Shopify (es-MX) → http://127.0.0.1:${PORT}`);
  console.log(`API backend → ${API_BASE}`);
});
