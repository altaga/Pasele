import { prisma } from "@/lib/db/prisma";
import { applyPayment, toCents } from "@/lib/access/unlock";
import { listQrTransactions } from "@/lib/pey/client";
import { limited } from "@/lib/security/request";

const MIN_INTERVAL_MS = 15_000;

/**
 * Respaldo del webhook: si el titular sigue esperando su pago, se pregunta a Pey por el QR.
 * El pago se aplica por el mismo camino atómico del webhook. Ante cualquier error no cambia nada.
 */
export async function reconcileAsset(assetId: string, viewer: string | null) {
  if (!viewer) return;
  const asset = await prisma.asset.findUnique({ where: { id: assetId } });
  if (asset?.status !== "awaiting_payment" || !asset.activeChargeId) return;
  const charge = await prisma.charge.findUnique({ where: { id: asset.activeChargeId } });
  if (charge?.status !== "pending" || !charge.peyQrId || charge.holderHash !== viewer) return;

  // Una consulta a Pey por cobro cada 15 s, compartida entre instancias.
  if (await limited(`reconcile:${charge.id}`, 1, MIN_INTERVAL_MS)) return;

  try {
    const paid = (await listQrTransactions(charge.peyQrId))
      .reverse() // Pey las entrega de la más nueva a la más antigua
      .find((t) => t.id && t.status === "PAID" && toCents(t.amount) === toCents(charge.amount));
    if (!paid) return;
    await applyPayment({
      transactionId: paid.id,
      webhookId: "reconcile",
      codiQrId: charge.peyQrId,
      numRef: charge.numRef,
      amount: paid.amount,
    });
  } catch (err) {
    console.warn(`Conciliación no disponible: ${err instanceof Error ? err.message : "error"}`);
  }
}
