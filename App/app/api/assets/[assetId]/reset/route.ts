import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { expireStale, releaseAsset } from "@/lib/access/unlock";
import { crossSite, fail } from "@/lib/security/request";
import { holderHash, isOperator } from "@/lib/security/session";

type Params = { params: Promise<{ assetId: string }> };

export async function POST(req: Request, { params }: Params) {
  const blocked = crossSite(req);
  if (blocked) return blocked;
  const { assetId } = await params;
  await expireStale();
  const asset = await prisma.asset.findUnique({ where: { id: assetId } });
  const operator = await isOperator();
  if (!operator) {
    const holder = await holderHash();
    const charge = asset?.activeChargeId
      ? await prisma.charge.findUnique({ where: { id: asset.activeChargeId } })
      : null;
    if (!holder || charge?.holderHash !== holder) return fail("No autorizado", 403);
  }
  if (!asset) return fail("Casillero no encontrado", 404);
  // Una entrega ya cobrada no se reinicia: el cliente pagó y debe poder recibirla.
  if (asset.kind === "delivery" && asset.status !== "awaiting_payment" && asset.status !== "awaiting_face") return fail("La entrega ya no se puede cancelar.", 409);
  await releaseAsset(assetId, operator ? "operator" : "holder");
  return NextResponse.json({ ok: true });
}
