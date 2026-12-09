import { randomInt, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { logAccessEvent } from "@/lib/access/events";
import { expireStale } from "@/lib/access/unlock";
import { createCodiQr, PeyNotConfiguredError, peyConfigured } from "@/lib/pey/client";
import { crossSite, fail, limited } from "@/lib/security/request";
import { ensureHolder, isOperator } from "@/lib/security/session";
import { faceWindowMinutes, QR_GRACE_SECONDS, QR_TTL_SECONDS } from "@/lib/server/config";

type Params = { params: Promise<{ assetId: string }> };

const UNAVAILABLE = "El cobro con CoDi no está disponible en este momento.";

async function freeNumRef() {
  // Referencia numérica Banxico de 6 dígitos, sin repetir entre cobros pendientes.
  for (let i = 0; i < 10; i++) {
    const numRef = String(randomInt(100_000, 1_000_000));
    if (!(await prisma.charge.findFirst({ where: { numRef, status: "pending" } }))) return numRef;
  }
  throw new Error("Sin referencias libres");
}

export async function POST(req: Request, { params }: Params) {
  const blocked = crossSite(req);
  if (blocked) return blocked;
  const holder = await ensureHolder();
  const throttled = (await limited(`charge:${holder}`, 5)) ?? (await limited("charge:all", 60));
  if (throttled) return throttled;

  const { assetId } = await params;
  await expireStale();
  const asset = await prisma.asset.findUnique({
    where: { id: assetId },
    include: { _count: { select: { enrollments: true } } },
  });
  if (!asset) return fail("Casillero no encontrado", 404);
  // Solo el reparto cobra una entrega; si no, un desconocido podría quedarse con el cobro.
  if (asset.kind === "delivery" && !(await isOperator())) return fail("Requiere sesión de operador", 401);
  if (asset.sensitivity !== "none" && asset._count.enrollments === 0) {
    return fail("Este casillero aún no tiene una persona autorizada registrada.", 409);
  }
  if (!peyConfigured()) {
    console.error("[charge] faltan PEY_API_KEY o PEY_WEBHOOK_SECRET");
    return fail(UNAVAILABLE, 503);
  }

  // Reserva atómica: solo un titular puede tener el casillero a la vez.
  const chargeId = randomUUID();
  // Con verificación de rostro, primero se valida la cara y solo después se genera el QR (ver face/verify).
  const faceFirst = asset.sensitivity !== "none";
  const stateExpiresAt = faceFirst
    ? new Date(Date.now() + faceWindowMinutes() * 60_000)
    : new Date(Date.now() + (QR_TTL_SECONDS + QR_GRACE_SECONDS) * 1000);
  const { count } = await prisma.asset.updateMany({
    where: { id: asset.id, status: "locked" },
    data: { status: faceFirst ? "awaiting_face" : "awaiting_payment", activeChargeId: chargeId, stateExpiresAt },
  });
  if (!count) return fail("El casillero está ocupado.", 409);

  try {
    const numRef = await freeNumRef();
    const concept = `Pasele · ${asset.name}`.slice(0, 40);
    if (faceFirst) {
      await prisma.charge.create({
        data: { id: chargeId, assetId: asset.id, holderHash: holder, amount: asset.priceMxn, concept, numRef },
      });
      await logAccessEvent({ assetId: asset.id, chargeId, type: "face_required" });
      return NextResponse.json({ ok: true }, { status: 201 });
    }
    const qr = await createCodiQr({
      amount: asset.priceMxn,
      concept,
      expiration: QR_TTL_SECONDS,
      numRef,
      metadata: { assetId: asset.id, chargeId, product: "pasele" },
    });
    await prisma.charge.create({
      data: { id: chargeId, assetId: asset.id, holderHash: holder, amount: asset.priceMxn, concept, numRef, ...qr },
    });
    await logAccessEvent({ assetId: asset.id, chargeId, type: "charge_created", payload: { numRef, amount: asset.priceMxn } });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    await prisma.asset.updateMany({
      where: { id: asset.id, activeChargeId: chargeId },
      data: { status: "locked", activeChargeId: null, stateExpiresAt: null },
    });
    console.error("[charge]", err instanceof Error ? err.message : "error");
    return fail(UNAVAILABLE, err instanceof PeyNotConfiguredError ? 503 : 502);
  }
}
