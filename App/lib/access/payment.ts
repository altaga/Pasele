import { prisma } from "@/lib/db/prisma";
import { logAccessEvent } from "@/lib/access/events";
import { QR_GRACE_SECONDS, QR_TTL_SECONDS } from "@/lib/server/config";

export type QrFields = { peyQrId: string; qrString: string };
export type IssueQr = (charge: {
  assetId: string;
  chargeId: string;
  amount: number;
  concept: string;
  numRef: string;
}) => Promise<QrFields>;

const LOCKED = { status: "locked", activeChargeId: null, stateExpiresAt: null };

/**
 * Pasa un casillero de «esperando rostro» a «esperando pago» y genera el QR. Solo se llama cuando el rostro
 * ya coincidió. La transición es atómica: dos verificaciones simultáneas no generan dos QR. Si Pey falla se
 * libera el casillero (hay que empezar de nuevo): nunca queda un cobro sin QR ni una apertura sin verificar.
 */
export async function startPayment(assetId: string, chargeId: string, issueQr: IssueQr): Promise<boolean> {
  const stateExpiresAt = new Date(Date.now() + (QR_TTL_SECONDS + QR_GRACE_SECONDS) * 1000);
  const { count } = await prisma.asset.updateMany({
    where: { id: assetId, status: "awaiting_face", activeChargeId: chargeId },
    data: { status: "awaiting_payment", stateExpiresAt },
  });
  if (!count) return false;

  try {
    const charge = await prisma.charge.findUniqueOrThrow({ where: { id: chargeId } });
    const qr = await issueQr({
      assetId,
      chargeId,
      amount: charge.amount,
      concept: charge.concept,
      numRef: charge.numRef,
    });
    await prisma.charge.update({ where: { id: chargeId }, data: qr });
    await logAccessEvent({ assetId, chargeId, type: "charge_created", payload: { numRef: charge.numRef, amount: charge.amount } });
    return true;
  } catch (err) {
    await prisma.asset.updateMany({ where: { id: assetId, activeChargeId: chargeId }, data: LOCKED });
    await prisma.charge.updateMany({ where: { id: chargeId, status: "pending" }, data: { status: "expired" } });
    throw err;
  }
}
