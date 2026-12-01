/**
 * Firma y verificación de webhooks según Standard Webhooks (https://www.standardwebhooks.com).
 * Pasele Connect usa esta misma firma para publicar eventos y para recibir eventos de Pey.
 *
 * Cabeceras: webhook-id, webhook-timestamp, webhook-signature (v1,<base64>).
 * Firma: HMAC-SHA256(clave, "<id>.<timestamp>.<cuerpo>") en base64.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { ConnectError } from "./errors";

export const WEBHOOK_TOLERANCE_SECONDS = 300;
const SECRET_PREFIX = "whsec_";
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

export function decodeWebhookSecret(secret: string): Buffer {
  if (!secret.startsWith(SECRET_PREFIX)) {
    throw new ConnectError("CONFIG", `El secreto de webhook debe empezar por ${SECRET_PREFIX}`);
  }
  const encoded = secret.slice(SECRET_PREFIX.length);
  if (encoded.length < 16 || !BASE64_RE.test(encoded)) {
    throw new ConnectError("CONFIG", "El secreto de webhook no es base64 válido");
  }
  return Buffer.from(encoded, "base64");
}

function computeSignature(key: Buffer, msgId: string, timestamp: string, body: string): string {
  return createHmac("sha256", key).update(`${msgId}.${timestamp}.${body}`).digest("base64");
}

export interface SignWebhookInput {
  readonly secret: string;
  readonly msgId: string;
  readonly timestampSeconds: number;
  readonly body: string;
}

export interface SignedWebhookHeaders {
  readonly "webhook-id": string;
  readonly "webhook-timestamp": string;
  readonly "webhook-signature": string;
}

export function signWebhook(input: SignWebhookInput): SignedWebhookHeaders {
  const key = decodeWebhookSecret(input.secret);
  const timestamp = String(Math.trunc(input.timestampSeconds));
  const signature = computeSignature(key, input.msgId, timestamp, input.body);
  return {
    "webhook-id": input.msgId,
    "webhook-timestamp": timestamp,
    "webhook-signature": `v1,${signature}`,
  };
}

export interface VerifyWebhookInput {
  readonly secret: string;
  readonly msgId: string;
  readonly timestamp: string;
  readonly body: string;
  /** Puede contener varias firmas separadas por espacio (rotación de secretos). */
  readonly signatureHeader: string;
  readonly nowSeconds: number;
  readonly toleranceSeconds?: number;
}

/** Devuelve true solo si la firma coincide y el timestamp está dentro de la tolerancia. Falla cerrado. */
export function verifyWebhook(input: VerifyWebhookInput): boolean {
  const timestamp = Number(input.timestamp);
  if (!Number.isInteger(timestamp)) return false;

  const tolerance = input.toleranceSeconds ?? WEBHOOK_TOLERANCE_SECONDS;
  if (Math.abs(input.nowSeconds - timestamp) > tolerance) return false;

  const key = decodeWebhookSecret(input.secret);
  const expected = Buffer.from(computeSignature(key, input.msgId, input.timestamp, input.body), "base64");

  for (const token of input.signatureHeader.split(" ")) {
    if (!token.startsWith("v1,")) continue;
    const candidate = Buffer.from(token.slice(3), "base64");
    if (candidate.length === expected.length && timingSafeEqual(candidate, expected)) {
      return true;
    }
  }
  return false;
}
