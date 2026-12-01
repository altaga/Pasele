/**
 * Validación del contrato v1 en ambos sentidos:
 * - entrada: se valida antes de llamar al backend (falla rápido, sin red).
 * - salida: tolerant reader; acepta alias históricos y campos extra, rechaza lo que rompe el contrato.
 */

import { ConnectError } from "./errors";
import { CONNECT_CURRENCY, type Charge, type ChargeStatus, type CreateChargeInput } from "./ports";

const STATUSES: readonly string[] = ["pending", "paid", "unlocked"];
const ORDER_ID_RE = /^[A-Za-z0-9._-]{1,64}$/;
const CHARGE_ID_RE = /^[A-Za-z0-9_-]{1,80}$/;

/** Límite de seguridad de v1 para evitar cobros accidentales desproporcionados. */
export const MAX_AMOUNT_MXN = 100_000;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Devuelve el primer valor string no vacío. */
export function pickString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string" && value.length > 0) return value;
  }
  return undefined;
}

function isCentPrecise(amount: number): boolean {
  return Math.abs(Math.round(amount * 100) - amount * 100) < 1e-6;
}

function validation(message: string): ConnectError {
  return new ConnectError("VALIDATION", message);
}

export function validateCreateInput(input: unknown): CreateChargeInput {
  if (!isRecord(input)) throw validation("La entrada debe ser un objeto");

  const { orderId, amount, concept, shop } = input;

  if (typeof orderId !== "string" || !ORDER_ID_RE.test(orderId)) {
    throw validation("orderId debe tener entre 1 y 64 caracteres: letras, números, punto, guion o guion bajo");
  }
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
    throw validation("amount debe ser un número mayor que cero (pesos MXN)");
  }
  if (amount > MAX_AMOUNT_MXN) {
    throw validation(`amount excede el límite de ${MAX_AMOUNT_MXN} MXN de Pasele Connect v1`);
  }
  if (!isCentPrecise(amount)) {
    throw validation("amount admite como máximo 2 decimales");
  }
  if (concept !== undefined && (typeof concept !== "string" || concept.length > 40)) {
    throw validation("concept debe ser texto de máximo 40 caracteres");
  }
  if (shop !== undefined && (typeof shop !== "string" || shop.length > 128)) {
    throw validation("shop debe ser texto de máximo 128 caracteres");
  }

  return {
    orderId,
    amount,
    concept: concept || undefined,
    shop: shop || undefined,
  };
}

export function assertChargeId(chargeId: unknown): string {
  if (typeof chargeId !== "string" || !CHARGE_ID_RE.test(chargeId)) {
    throw validation("chargeId inválido");
  }
  return chargeId;
}

function mismatch(message: string): ConnectError {
  return new ConnectError("CONTRACT_MISMATCH", `Respuesta fuera de contrato: ${message}`);
}

/** Convierte la respuesta del backend al tipo Charge; acepta alias v1 (chargeId/id, unlockToken/unlockCode). */
export function parseCharge(raw: unknown): Charge {
  if (!isRecord(raw)) throw mismatch("no es un objeto JSON");

  const id = pickString(raw["chargeId"], raw["id"]);
  if (!id) throw mismatch("falta chargeId");

  const status = raw["status"];
  if (typeof status !== "string" || !STATUSES.includes(status)) {
    throw mismatch(`estado desconocido "${String(status)}"`);
  }

  // Algunos backends serializan Decimal como string; se normaliza aquí.
  const rawAmount = raw["amount"];
  const amount = typeof rawAmount === "string" ? Number(rawAmount) : rawAmount;
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) {
    throw mismatch("amount inválido");
  }

  return {
    id,
    status: status as ChargeStatus,
    amount,
    currency: CONNECT_CURRENCY,
    qrString: pickString(raw["qrString"], raw["qrData"]) ?? "",
    mock: raw["mock"] === true,
    orderId: pickString(raw["orderId"]),
    numRef: pickString(raw["numRef"]),
    unlockCode: pickString(raw["unlockCode"], raw["unlockToken"]),
  };
}
