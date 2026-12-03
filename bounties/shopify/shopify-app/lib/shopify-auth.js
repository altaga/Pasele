/**
 * Primitivas criptográficas y de frontera de red para Shopify (estándar 2026).
 *
 * - Verificación HMAC-SHA256 de webhooks de cumplimiento (timingSafeEqual, fail-closed).
 * - Verificación HMAC-SHA256 de redirección de instalación OAuth.
 * - Verificación JWT HS256 de Shopify Session Tokens (Checkout UI Extensions / App Bridge v4),
 *   rechazando alg != HS256 (previene `alg: none` y confusión de algoritmo).
 * - Validación anti-SSRF para la URL del backend de pagos.
 */

"use strict";

const crypto = require("crypto");

const SHOP_DOMAIN_RE = /^[a-z0-9][a-z0-9-]{0,60}\.myshopify\.com$/;
const LOCAL_DEV_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "shopify-api",
  "host.docker.internal",
]);
// Bloquea rango link-local (metadatos AWS/GCP/Azure), metadata interna y RFC1918 en producción.
const SSRF_BLOCKED_IP_RE =
  /^(169\.254\.|10\.|127\.|0\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|\[?::1\]?$|\[?fe80:|\[?fc|\[?fd)/i;
const SSRF_BLOCKED_HOSTS = new Set(["metadata.google.internal", "metadata"]);

function timingSafeEqualsUtf8(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifica `X-Shopify-Hmac-Sha256` sobre los bytes crudos del webhook.
 * Fail-closed: devuelve false si falta secreto, firma o cuerpo.
 */
function verifyShopifyWebhookHmac(rawBody, hmacHeader, secret) {
  if (!secret || typeof secret !== "string" || !secret.trim()) return false;
  if (!hmacHeader || typeof hmacHeader !== "string") return false;
  if (!Buffer.isBuffer(rawBody)) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("base64");
  return timingSafeEqualsUtf8(expected, hmacHeader.trim());
}

/**
 * Verifica el parámetro `hmac` de redirección en la instalación de una app Shopify.
 */
function verifyShopifyQueryHmac(query, secret) {
  if (!secret || typeof secret !== "string" || !secret.trim()) return false;
  if (!query || typeof query !== "object") return false;
  const provided = typeof query.hmac === "string" ? query.hmac.trim() : "";
  if (!/^[a-f0-9]{64}$/i.test(provided)) return false;

  const message = Object.keys(query)
    .filter((k) => k !== "hmac" && k !== "signature")
    .sort()
    .map((k) => `${k}=${Array.isArray(query[k]) ? query[k].join(",") : query[k]}`)
    .join("&");

  const expected = crypto
    .createHmac("sha256", secret)
    .update(message, "utf8")
    .digest("hex");
  return timingSafeEqualsUtf8(expected, provided.toLowerCase());
}

function base64UrlDecodeToBuffer(segment) {
  if (typeof segment !== "string" || !/^[A-Za-z0-9_-]+$/.test(segment)) {
    throw new Error("invalid_base64url");
  }
  const padded = segment + "=".repeat((4 - (segment.length % 4)) % 4);
  return Buffer.from(padded.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

function base64UrlEncode(buf) {
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/**
 * Verifica un Shopify Session Token (JWT HS256) emitido por Checkout UI Extension o App Bridge.
 * Devuelve el payload validado o lanza Error (fail-closed).
 */
function verifyShopifySessionToken(token, { apiKey, apiSecret, nowSec } = {}) {
  if (!apiSecret || typeof apiSecret !== "string" || !apiSecret.trim()) {
    throw new Error("missing_api_secret");
  }
  if (!token || typeof token !== "string") {
    throw new Error("missing_token");
  }

  const parts = token.trim().split(".");
  if (parts.length !== 3) {
    throw new Error("malformed_jwt");
  }
  const [headerB64, payloadB64, sigB64] = parts;

  let header;
  let payload;
  try {
    header = JSON.parse(base64UrlDecodeToBuffer(headerB64).toString("utf8"));
    payload = JSON.parse(base64UrlDecodeToBuffer(payloadB64).toString("utf8"));
  } catch {
    throw new Error("invalid_jwt_json");
  }

  if (!header || header.alg !== "HS256" || (header.typ && header.typ !== "JWT")) {
    throw new Error("unsupported_jwt_alg");
  }

  const expectedSig = base64UrlEncode(
    crypto
      .createHmac("sha256", apiSecret)
      .update(`${headerB64}.${payloadB64}`, "utf8")
      .digest()
  );
  if (!timingSafeEqualsUtf8(expectedSig, sigB64)) {
    throw new Error("invalid_signature");
  }

  const now = typeof nowSec === "number" ? nowSec : Math.floor(Date.now() / 1000);
  const leeway = 5;
  if (typeof payload.exp !== "number" || payload.exp + leeway < now) {
    throw new Error("token_expired");
  }
  if (typeof payload.nbf === "number" && payload.nbf - leeway > now) {
    throw new Error("token_not_yet_valid");
  }
  if (apiKey && payload.aud !== apiKey) {
    throw new Error("invalid_audience");
  }

  // `dest` debe ser https://<tienda>.myshopify.com y `iss` debe empezar por `dest`.
  let destUrl;
  try {
    destUrl = new URL(String(payload.dest || ""));
  } catch {
    throw new Error("invalid_dest");
  }
  if (destUrl.protocol !== "https:" || !SHOP_DOMAIN_RE.test(destUrl.hostname)) {
    throw new Error("invalid_shop_domain");
  }
  if (typeof payload.iss !== "string" || !payload.iss.startsWith(destUrl.origin)) {
    throw new Error("issuer_dest_mismatch");
  }

  return payload;
}

/**
 * Valida la URL del backend de pagos para prevenir SSRF hacia metadatos cloud o esquemas inseguros.
 */
function validateUpstreamBaseUrl(rawUrl, { allowHttpDev = false } = {}) {
  const trimmed = String(rawUrl || "").trim().replace(/\/+$/, "");
  if (!trimmed) {
    throw new Error("Falta API_BASE_URL");
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("API_BASE_URL no es una URL válida");
  }
  if (parsed.username || parsed.password) {
    throw new Error("API_BASE_URL no puede incluir credenciales");
  }
  const host = parsed.hostname.toLowerCase();
  if (SSRF_BLOCKED_HOSTS.has(host) || /^169\.254\./.test(host)) {
    throw new Error("API_BASE_URL apunta a un destino bloqueado (SSRF)");
  }
  if (parsed.protocol === "http:" && allowHttpDev && LOCAL_DEV_HOSTS.has(host)) {
    return trimmed;
  }
  if (SSRF_BLOCKED_IP_RE.test(host)) {
    throw new Error("API_BASE_URL no puede apuntar a direcciones privadas o locales en producción");
  }
  if (parsed.protocol === "https:") {
    return trimmed;
  }
  throw new Error(
    "API_BASE_URL debe usar https (usa http solo en desarrollo local con ALLOW_HTTP_DEV=true)"
  );
}

module.exports = {
  verifyShopifyWebhookHmac,
  verifyShopifyQueryHmac,
  verifyShopifySessionToken,
  validateUpstreamBaseUrl,
};
