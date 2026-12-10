import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { verifyFace } from "@/lib/access/face";
import type { IssueQr } from "@/lib/access/payment";
import { expireStale } from "@/lib/access/unlock";
import { FaceNotConfiguredError, getFaceEngine } from "@/lib/face/engine";
import { createCodiQr } from "@/lib/pey/client";
import { MAX_IMAGE_JSON_BYTES, parseJpeg } from "@/lib/face/image";
import { crossSite, fail, limited, readJson } from "@/lib/security/request";
import { holderHash } from "@/lib/security/session";
import { QR_TTL_SECONDS } from "@/lib/server/config";

type Params = { params: Promise<{ assetId: string }> };

export const runtime = "nodejs";

/** El QR de Pey solo se genera cuando el rostro ya coincidió. */
const issueQr: IssueQr = ({ assetId, chargeId, amount, concept, numRef }) =>
  createCodiQr({ amount, concept, expiration: QR_TTL_SECONDS, numRef, metadata: { assetId, chargeId, product: "pasele" } });

export async function POST(req: Request, { params }: Params) {
  const blocked = crossSite(req);
  if (blocked) return blocked;
  const holder = await holderHash();
  if (!holder) return fail("Sesión de pago no encontrada", 401);
  const throttled = await limited(`face:${holder}`, 10);
  if (throttled) return throttled;

  const { assetId } = await params;
  await expireStale();
  const asset = await prisma.asset.findUnique({ where: { id: assetId } });
  const charge = asset?.activeChargeId
    ? await prisma.charge.findUnique({ where: { id: asset.activeChargeId } })
    : null;
  // Mismo 404 para casillero inexistente o de otro titular.
  if (!asset || !charge || charge.holderHash !== holder) return fail("No hay una verificación pendiente", 404);
  if (asset.status !== "awaiting_face" || charge.status !== "pending") {
    return fail("El casillero no está esperando verificación facial.", 409);
  }

  const body = await readJson(req, MAX_IMAGE_JSON_BYTES);
  const image = parseJpeg(body?.image);
  if (!image) return fail("Foto inválida", 400);

  let engine;
  try {
    engine = getFaceEngine();
  } catch (err) {
    if (err instanceof FaceNotConfiguredError) console.error("[face] faltan credenciales de Rekognition");
    return fail("La verificación facial no está disponible en este momento.", 503);
  }

  try {
    const outcome = await verifyFace({ assetId, chargeId: charge.id, image }, engine, issueQr);
    if (outcome.result === "no_attempts") return fail("Se agotaron los intentos. Acude con el operador.", 429);
    if (outcome.result === "state_changed") return fail("El estado del casillero cambió.", 409);
    return NextResponse.json(
      outcome.result === "matched" ? { matched: true, name: outcome.name } : { matched: false, attemptsLeft: outcome.attemptsLeft },
    );
  } catch (err) {
    console.error("[face/verify]", err instanceof Error ? err.name : "error");
    return fail("La verificación facial no está disponible en este momento.", 502);
  }
}
