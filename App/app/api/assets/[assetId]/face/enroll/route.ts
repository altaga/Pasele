import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { enrollFace, removeFaces } from "@/lib/access/face";
import { FaceNotConfiguredError, FaceRejectedError, getFaceEngine } from "@/lib/face/engine";
import { MAX_IMAGE_JSON_BYTES, parseJpeg } from "@/lib/face/image";
import { crossSite, fail, readJson } from "@/lib/security/request";
import { isOperator } from "@/lib/security/session";

type Params = { params: Promise<{ assetId: string }> };

export const runtime = "nodejs";

async function guard(req: Request, params: Params["params"]) {
  const blocked = crossSite(req);
  if (blocked) return blocked;
  if (!(await isOperator())) return fail("Requiere sesión de operador", 401);
  const asset = await prisma.asset.findUnique({ where: { id: (await params).assetId } });
  return asset ?? fail("Casillero no encontrado", 404);
}

function engineOrFail() {
  try {
    return getFaceEngine();
  } catch (err) {
    if (err instanceof FaceNotConfiguredError) console.error("[face] faltan credenciales de Rekognition");
    return null;
  }
}

const UNAVAILABLE = "La verificación facial no está disponible en este momento.";

export async function POST(req: Request, { params }: Params) {
  const asset = await guard(req, params);
  if (asset instanceof Response) return asset;

  const body = await readJson(req, MAX_IMAGE_JSON_BYTES);
  if (body?.consent !== true) return fail("Se requiere el consentimiento de la persona a registrar.", 400);
  const image = parseJpeg(body.image);
  if (!image) return fail("Foto inválida", 400);
  const userLabel = typeof body.userLabel === "string" ? body.userLabel.trim().slice(0, 60) : "";
  if (!userLabel) return fail("Indica el nombre de la persona autorizada.", 400);

  const engine = engineOrFail();
  if (!engine) return fail(UNAVAILABLE, 503);
  try {
    await enrollFace({ assetId: asset.id, userLabel, image }, engine);
  } catch (err) {
    if (err instanceof FaceRejectedError) return fail(err.message, 422);
    console.error("[face/enroll]", err instanceof Error ? err.name : "error");
    return fail(UNAVAILABLE, 502);
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(req: Request, { params }: Params) {
  const asset = await guard(req, params);
  if (asset instanceof Response) return asset;
  const engine = engineOrFail();
  if (!engine) return fail(UNAVAILABLE, 503);
  try {
    return NextResponse.json({ ok: true, removed: await removeFaces(asset.id, engine) });
  } catch (err) {
    console.error("[face/remove]", err instanceof Error ? err.name : "error");
    return fail(UNAVAILABLE, 502);
  }
}
