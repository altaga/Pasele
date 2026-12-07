import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatMxn(amount: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(amount);
}

export const STATUS_LABEL: Record<string, string> = {
  locked: "Disponible",
  awaiting_payment: "Esperando pago",
  awaiting_face: "Esperando verificación",
  unlocked: "Abierta",
};

/** Tono del punto de estado de cada caja. */
export const STATUS_TONE: Record<string, "ok" | "wait" | "bad" | "idle"> = {
  locked: "ok",
  awaiting_payment: "wait",
  awaiting_face: "wait",
  unlocked: "wait",
  delivered: "idle",
};

export const SENSITIVITY_LABEL: Record<string, string> = {
  none: "Solo pago",
  identity: "Pago + identidad",
  age: "Pago + edad",
  authorized: "Pago + persona autorizada",
  high_value: "Pago + verificación reforzada",
};

/** fetch de mutación con la cabecera CSRF; lanza el error del servidor. */
export async function send<T>(url: string, method: "POST" | "DELETE", body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { "x-pasele-csrf": "1", "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || "No se pudo completar la operación");
  return data;
}
