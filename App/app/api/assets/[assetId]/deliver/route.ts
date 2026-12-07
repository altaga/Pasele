import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { completeDelivery } from "@/lib/access/deliveries";
import { expireStale } from "@/lib/access/unlock";
import { crossSite, fail } from "@/lib/security/request";
import { holderHash, isOperator } from "@/lib/security/session";

type Params = { params: Promise<{ assetId: string }> };

/** El repartidor que cobró confirma la entrega. Exige ser el mismo teléfono que generó el cobro. */
export async function POST(req: Request, { params }: Params) {
  const blocked = crossSite(req);
  if (blocked) return blocked;
  if (!(await isOperator())) return fail("Requiere sesión de operador", 401);
  const holder = await holderHash();
  if (!holder) return fail("Sesión de pago no encontrada", 401);

  const { assetId } = await params;
  await expireStale();
  const asset = await prisma.asset.findUnique({ where: { id: assetId } });
  const charge = asset?.activeChargeId ? await prisma.charge.findUnique({ where: { id: asset.activeChargeId } }) : null;
  if (!asset || asset.kind !== "delivery" || !charge || charge.holderHash !== holder) return fail("Entrega no encontrada", 404);
  if (charge.status !== "paid" || !(await completeDelivery(assetId))) return fail("El pago aún no está verificado.", 409);
  return NextResponse.json({ ok: true });
}
