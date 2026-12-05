import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { logAccessEvent } from "@/lib/access/events";
import { expireStale, openAfterFace } from "@/lib/access/unlock";
import { euclideanDistance, isDescriptor } from "@/lib/face/match";
import { crossSite, fail, limited, readJson } from "@/lib/security/request";
import { holderHash } from "@/lib/security/session";
import { faceMaxDistance, MAX_FACE_ATTEMPTS } from "@/lib/server/config";

type Params = { params: Promise<{ assetId: string }> };

export async function POST(req: Request, { params }: Params) {
  const blocked = crossSite(req);
  if (blocked) return blocked;
  const holder = await holderHash();
  if (!holder) return fail("Sesión de pago no encontrada", 401);
  const throttled = limited(`face:${holder}`, 10);
  if (throttled) return throttled;

  const { assetId } = await params;
  await expireStale();
  const asset = await prisma.asset.findUnique({ where: { id: assetId }, include: { enrollments: true } });
  const charge = asset?.activeChargeId
    ? await prisma.charge.findUnique({ where: { id: asset.activeChargeId } })
    : null;
  // Mismo 404 para casillero inexistente o de otro titular.
  if (!asset || !charge || charge.holderHash !== holder) return fail("No hay una verificación pendiente", 404);
  if (asset.status !== "awaiting_face" || charge.status !== "paid") {
    return fail("El casillero no está esperando verificación facial.", 409);
  }

  const body = await readJson(req);
  if (!body || !isDescriptor(body.descriptor)) return fail("Descriptor facial inválido", 400);
  const descriptor = body.descriptor;

  const { count } = await prisma.charge.updateMany({
    where: { id: charge.id, faceAttempts: { lt: MAX_FACE_ATTEMPTS } },
    data: { faceAttempts: { increment: 1 } },
  });
  if (!count) return fail("Se agotaron los intentos. Acude con el operador.", 429);

  const max = faceMaxDistance();
  const matched = asset.enrollments.some((e) => {
    const stored: unknown = JSON.parse(e.faceDescriptor);
    return isDescriptor(stored) && euclideanDistance(stored, descriptor) <= max;
  });

  if (!matched) {
    await logAccessEvent({ assetId, chargeId: charge.id, type: "face_rejected" });
    return NextResponse.json({ matched: false, attemptsLeft: MAX_FACE_ATTEMPTS - charge.faceAttempts - 1 });
  }
  if (!(await openAfterFace(assetId, charge.id))) return fail("El estado del casillero cambió.", 409);
  return NextResponse.json({ matched: true });
}
