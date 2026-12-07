import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import { logAccessEvent } from "@/lib/access/events";
import { enrollFace } from "@/lib/access/face";
import type { FaceEngine } from "@/lib/face/engine";
import { codIdentityThresholdMxn } from "@/lib/server/config";
import { toCents } from "@/lib/access/unlock";

export const MAX_DELIVERY_MXN = 100_000;

export type NewDelivery = {
  reference: string;
  recipient: string;
  amountMxn: number;
  /** Foto de quien recibirá el pedido. Obligatoria solo si el monto llega al umbral. */
  image?: Buffer;
};

/** ¿Este monto exige verificar la cara de quien recibe? Se decide en el servidor, nunca en el navegador. */
export const requiresIdentity = (amountMxn: number) => toCents(amountMxn) >= toCents(codIdentityThresholdMxn());

export class DeliveryInputError extends Error {}

/**
 * Crea una entrega contra pago. Si el monto llega al umbral, registra la cara del destinatario
 * (con su consentimiento) para compararla con quien reciba el pedido.
 */
export async function createDelivery(input: NewDelivery, engine: FaceEngine | null) {
  const { amountMxn } = input;
  if (!Number.isFinite(amountMxn) || amountMxn < 0.01 || amountMxn > MAX_DELIVERY_MXN) {
    throw new DeliveryInputError("El monto debe estar entre $0.01 y $100,000.");
  }
  const identity = requiresIdentity(amountMxn);
  if (identity && !input.image) throw new DeliveryInputError("Este monto exige la foto del destinatario.");
  if (identity && !engine) throw new DeliveryInputError("La verificación facial no está disponible.");

  const asset = await prisma.asset.create({
    data: {
      id: `del_${randomBytes(9).toString("base64url")}`,
      kind: "delivery",
      name: input.reference,
      description: `Entrega para ${input.recipient}`,
      sensitivity: identity ? "identity" : "none",
      priceMxn: Math.round(amountMxn * 100) / 100,
    },
  });
  try {
    if (identity) await enrollFace({ assetId: asset.id, userLabel: input.recipient, image: input.image! }, engine!);
  } catch (err) {
    await prisma.asset.delete({ where: { id: asset.id } });
    throw err;
  }
  await logAccessEvent({ assetId: asset.id, type: "delivery_created", payload: { amount: asset.priceMxn, identity } });
  return asset;
}

/** El repartidor confirma que entregó el paquete. Solo si el pago (y la cara, si aplica) ya quedaron verificados. */
export async function completeDelivery(assetId: string) {
  return prisma.$transaction(async (db) => {
    const { count } = await db.asset.updateMany({
      where: { id: assetId, kind: "delivery", status: "unlocked" },
      data: { status: "delivered", stateExpiresAt: null },
    });
    if (!count) return false;
    const asset = await db.asset.findUniqueOrThrow({ where: { id: assetId } });
    await logAccessEvent({ assetId, chargeId: asset.activeChargeId, type: "delivered" }, db);
    return true;
  });
}
