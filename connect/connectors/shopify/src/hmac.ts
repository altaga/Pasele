/**
 * Verificación de webhooks de Shopify: X-Shopify-Hmac-Sha256 es HMAC-SHA256 en base64
 * del cuerpo CRUDO con el secreto de la app. Comparación en tiempo constante.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyShopifyHmac(rawBody: string, headerValue: string | undefined, secret: string): boolean {
  if (!headerValue || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest();
  const received = Buffer.from(headerValue, "base64");
  return received.length === expected.length && timingSafeEqual(received, expected);
}
