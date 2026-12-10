import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import {
  createDelivery, createQuickDelivery, DeliveryInputError, MAX_DELIVERY_MXN, QUICK_DELIVERY_MXN, registeredPeople, requiresIdentity,
} from "@/lib/access/deliveries";
import { expireStale } from "@/lib/access/unlock";
import { FaceNotConfiguredError, FaceRejectedError, getFaceEngine } from "@/lib/face/engine";
import { MAX_IMAGE_JSON_BYTES, parseJpeg } from "@/lib/face/image";
import { crossSite, fail, readJson } from "@/lib/security/request";
import { isOperator } from "@/lib/security/session";
import { codIdentityThresholdMxn } from "@/lib/server/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Entregas pendientes y recientes. Solo para el operador (reparto). */
export async function GET() {
  if (!(await isOperator())) return fail("Requiere sesión de operador", 401);
  await expireStale();
  const deliveries = await prisma.asset.findMany({
    where: { kind: "delivery" },
    select: { id: true, name: true, description: true, sensitivity: true, priceMxn: true, status: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  return NextResponse.json(
    { deliveries, thresholdMxn: codIdentityThresholdMxn(), people: await registeredPeople(), quickMxn: QUICK_DELIVERY_MXN },
    { headers: { "Cache-Control": "no-store" } },
  );
}

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(req: Request) {
  const blocked = crossSite(req);
  if (blocked) return blocked;
  if (!(await isOperator())) return fail("Requiere sesión de operador", 401);

  const body = await readJson(req, MAX_IMAGE_JSON_BYTES);
  if (!body) return fail("Datos inválidos", 400);

  // Entrega en un clic para una persona con rostro ya registrado.
  if (body.quickFor !== undefined) {
    if (typeof body.quickFor !== "string" || body.quickFor.length > 40) return fail("Datos inválidos", 400);
    try {
      const asset = await createQuickDelivery(body.quickFor);
      return NextResponse.json({ id: asset.id }, { status: 201 });
    } catch (err) {
      if (err instanceof DeliveryInputError) return fail(err.message, 422);
      console.error("[deliveries] rápida", err instanceof Error ? err.name : "error");
      return fail("No se pudo crear la entrega.", 502);
    }
  }
  const reference = clean(body.reference, 40);
  const recipient = clean(body.recipient, 60);
  const amountMxn = Number(body.amountMxn);
  if (!reference || !recipient) return fail("Indica el pedido y el nombre del destinatario.", 400);
  if (!Number.isFinite(amountMxn) || amountMxn < 0.01 || amountMxn > MAX_DELIVERY_MXN) {
    return fail("El monto debe estar entre $0.01 y $100,000.", 400);
  }

  let image: Buffer | undefined;
  let engine = null;
  if (requiresIdentity(amountMxn)) {
    if (body.consent !== true) return fail("Se requiere el consentimiento del destinatario.", 400);
    image = parseJpeg(body.image) ?? undefined;
    if (!image) return fail("Este monto exige la foto del destinatario.", 400);
    try {
      engine = getFaceEngine();
    } catch (err) {
      if (err instanceof FaceNotConfiguredError) console.error("[face] faltan credenciales de Rekognition");
      return fail("La verificación facial no está disponible en este momento.", 503);
    }
  }

  try {
    const asset = await createDelivery({ reference, recipient, amountMxn, image }, engine);
    return NextResponse.json({ id: asset.id }, { status: 201 });
  } catch (err) {
    if (err instanceof FaceRejectedError || err instanceof DeliveryInputError) return fail(err.message, 422);
    console.error("[deliveries]", err instanceof Error ? err.name : "error");
    return fail("No se pudo crear la entrega.", 502);
  }
}
