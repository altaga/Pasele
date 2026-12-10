import { prisma } from "@/lib/db/prisma";
import { expireStale } from "@/lib/access/unlock";
import { reconcileAsset } from "@/lib/access/reconcile";

/** Vista pública de un casillero. Los datos del cobro solo se entregan a su titular. */
export async function assetView(assetId: string, viewer: string | null) {
  await reconcileAsset(assetId, viewer);
  await expireStale();
  const asset = await prisma.asset.findUnique({
    where: { id: assetId },
    include: { device: true, _count: { select: { enrollments: true } } },
  });
  if (!asset) return null;
  const charge = asset.activeChargeId
    ? await prisma.charge.findUnique({ where: { id: asset.activeChargeId } })
    : null;
  const mine = !!charge && !!viewer && charge.holderHash === viewer;
  // Nombre registrado del rostro que pasó la verificación de este cobro (solo lo ve su titular).
  const matched = mine
    ? await prisma.accessEvent.findFirst({ where: { chargeId: charge.id, type: "face_matched" }, orderBy: { createdAt: "desc" } })
    : null;
  let verifiedName: string | null = null;
  try {
    const name = matched?.payload ? (JSON.parse(matched.payload) as { name?: unknown }).name : null;
    verifiedName = typeof name === "string" ? name : null;
  } catch {
    verifiedName = null;
  }

  // Último pago de este titular: permite al quiosco decir si la caja llegó a abrirse.
  const paid = viewer
    ? await prisma.charge.findFirst({
        where: { assetId, holderHash: viewer, status: "paid", paidAt: { gt: new Date(Date.now() - 15 * 60_000) } },
        orderBy: { paidAt: "desc" },
      })
    : null;
  const opened = paid
    ? await prisma.accessEvent.findFirst({ where: { chargeId: paid.id, type: "opened" }, orderBy: { createdAt: "desc" } })
    : null;
  return {
    id: asset.id,
    kind: asset.kind,
    name: asset.name,
    description: asset.description,
    sensitivity: asset.sensitivity,
    priceMxn: asset.priceMxn,
    status: asset.status,
    stateExpiresAt: asset.stateExpiresAt?.toISOString() ?? null,
    device: asset.device?.name ?? null,
    hasAuthorizedFace: asset._count.enrollments > 0,
    mine,
    charge: mine ? { numRef: charge.numRef, qrString: charge.qrString } : null,
    verifiedName,
    lastPaid:
      paid && paid.paidAt
        ? { numRef: paid.numRef, paidAt: paid.paidAt.toISOString(), openedAt: opened?.createdAt.toISOString() ?? null }
        : null,
  };
}

export type AssetView = NonNullable<Awaited<ReturnType<typeof assetView>>>;
