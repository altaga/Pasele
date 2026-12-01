import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatMxn(amount: number) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(amount);
}

export function isMockPayments() {
  return process.env.MOCK_PAYMENTS !== "false";
}

export function faceMatchThreshold() {
  const n = Number(process.env.FACE_MATCH_THRESHOLD ?? "0.6");
  return Number.isFinite(n) ? n : 0.6;
}

export function unlockTtlMinutes() {
  const n = Number(process.env.UNLOCK_TTL_MINUTES ?? "5");
  return Number.isFinite(n) && n > 0 ? n : 5;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}
