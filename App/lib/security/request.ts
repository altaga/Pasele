import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";

export const fail = (error: string, status: number, headers?: HeadersInit) =>
  NextResponse.json({ error }, { status, headers });

/** CSRF: cabecera propia obligatoria (un origen ajeno no puede enviarla sin CORS). */
export function crossSite(req: Request) {
  const site = req.headers.get("sec-fetch-site");
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  const foreignOrigin = origin !== null && (!host || new URL(origin).host !== host);
  if (req.headers.get("x-pasele-csrf") !== "1" || (site && site !== "same-origin") || foreignOrigin) {
    return fail("Petición no permitida", 403);
  }
  return null;
}

/**
 * Límite por clave y ventana, compartido entre instancias (vive en la base de datos:
 * en Vercel cada petición puede caer en una instancia distinta, la memoria no sirve).
 * Si la base falla, se rechaza (falla cerrado).
 */
export async function limited(key: string, max: number, windowMs = 60_000) {
  try {
    const rows = await prisma.$queryRaw<{ count: number; retry: number }[]>`
      INSERT INTO "RateBucket" ("key", "count", "windowStart")
      VALUES (${key}, 1, now())
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "RateBucket"."windowStart" < now() - make_interval(secs => ${windowMs / 1000}) THEN 1 ELSE "RateBucket"."count" + 1 END,
        "windowStart" = CASE WHEN "RateBucket"."windowStart" < now() - make_interval(secs => ${windowMs / 1000}) THEN now() ELSE "RateBucket"."windowStart" END
      RETURNING "count",
        GREATEST(1, CEIL(EXTRACT(EPOCH FROM ("windowStart" + make_interval(secs => ${windowMs / 1000}) - now()))))::int AS retry`;
    const row = rows[0];
    if (!row) return fail("Servicio no disponible", 503);
    if (row.count <= max) return null;
    return fail("Demasiados intentos. Espera un momento.", 429, { "Retry-After": String(row.retry) });
  } catch {
    return fail("Servicio no disponible", 503);
  }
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
