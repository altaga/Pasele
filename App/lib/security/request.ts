import { NextResponse } from "next/server";

export const fail = (error: string, status: number, headers?: HeadersInit) =>
  NextResponse.json({ error }, { status, headers });

/** CSRF: cabecera propia obligatoria (un origen ajeno no puede enviarla sin CORS). */
export function crossSite(req: Request) {
  const site = req.headers.get("sec-fetch-site");
  if (req.headers.get("x-pasele-csrf") !== "1" || (site && site !== "same-origin")) {
    return fail("Petición no permitida", 403);
  }
  return null;
}

const buckets = new Map<string, { start: number; count: number }>();

/** Límite en memoria por clave (una sola instancia de servidor). */
export function limited(key: string, max: number, windowMs = 60_000) {
  const now = Date.now();
  if (buckets.size > 10_000) {
    for (const [k, b] of buckets) if (now - b.start >= windowMs) buckets.delete(k);
  }
  let bucket = buckets.get(key);
  if (!bucket || now - bucket.start >= windowMs) {
    bucket = { start: now, count: 0 };
    buckets.set(key, bucket);
  }
  if (++bucket.count <= max) return null;
  const retry = Math.max(1, Math.ceil((bucket.start + windowMs - now) / 1000));
  return fail("Demasiados intentos. Espera un momento.", 429, { "Retry-After": String(retry) });
}

export async function readJson(req: Request, maxBytes = 16_384): Promise<Record<string, unknown> | null> {
  const raw = await req.text();
  if (raw.length > maxBytes) return null;
  try {
    const body = JSON.parse(raw) as unknown;
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
