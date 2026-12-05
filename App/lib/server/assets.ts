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
  return {
    id: asset.id,
    name: asset.name,
    description: asset.description,
    sensitivity: asset.sensitivity,
    priceMxn: asset.priceMxn,
    status: asset.status,
    stateExpiresAt: asset.stateExpiresAt?.toISOString() ?? null,
    device: asset.device.name,
    hasAuthorizedFace: asset._count.enrollments > 0,
    mine,
    charge: mine ? { numRef: charge.numRef, qrString: charge.qrString } : null,
  };
}

export type AssetView = NonNullable<Awaited<ReturnType<typeof assetView>>>;
