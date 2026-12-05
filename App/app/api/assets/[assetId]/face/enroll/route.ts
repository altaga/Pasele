import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { logAccessEvent } from "@/lib/access/events";
import { isDescriptor } from "@/lib/face/match";
import { crossSite, fail, readJson } from "@/lib/security/request";
import { isOperator } from "@/lib/security/session";

type Params = { params: Promise<{ assetId: string }> };

async function guard(req: Request, params: Params["params"]) {
  const blocked = crossSite(req);
  if (blocked) return blocked;
  if (!(await isOperator())) return fail("Requiere sesión de operador", 401);
  const asset = await prisma.asset.findUnique({ where: { id: (await params).assetId } });
  return asset ?? fail("Casillero no encontrado", 404);
}

export async function POST(req: Request, { params }: Params) {
  const asset = await guard(req, params);
  if (asset instanceof Response) return asset;

  const body = await readJson(req);
  if (body?.consent !== true) return fail("Se requiere el consentimiento de la persona a registrar.", 400);
  if (!isDescriptor(body.descriptor)) return fail("Descriptor facial inválido", 400);
  const userLabel = typeof body.userLabel === "string" ? body.userLabel.trim().slice(0, 60) : "";
  if (!userLabel) return fail("Indica el nombre de la persona autorizada.", 400);

  const enrollment = await prisma.enrollment.create({
    data: { assetId: asset.id, userLabel, faceDescriptor: JSON.stringify(body.descriptor), consentAt: new Date() },
  });
  await logAccessEvent({ assetId: asset.id, type: "face_enrolled", payload: { enrollmentId: enrollment.id } });
  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(req: Request, { params }: Params) {
  const asset = await guard(req, params);
  if (asset instanceof Response) return asset;
  const { count } = await prisma.enrollment.deleteMany({ where: { assetId: asset.id } });
  await logAccessEvent({ assetId: asset.id, type: "face_removed", payload: { count } });
  return NextResponse.json({ ok: true, removed: count });
}
