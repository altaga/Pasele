import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { logAccessEvent } from "@/lib/access/events";
import { nudgeAssetDevice } from "@/lib/access/nudge";
import { faceWindowMinutes, unlockTtlMinutes } from "@/lib/server/config";

type Db = Prisma.TransactionClient;

const inMinutes = (n: number) => new Date(Date.now() + n * 60_000);
export const toCents = (mxn: number) => Math.round(mxn * 100);

const LOCKED = { status: "locked", activeChargeId: null, stateExpiresAt: null };

/** El casillero puede estar reservado antes de que exista el cobro (mientras responde Pey). */
async function existingCharge(db: Db, id: string | null) {
  if (!id) return null;
  return (await db.charge.findUnique({ where: { id }, select: { id: true } }))?.id ?? null;
}

/** Cierra todo estado vencido. Se llama antes de cualquier lectura o decisión de acceso. */
export async function expireStale() {
  const stale = await prisma.asset.findMany({
    where: { status: { not: "locked" }, stateExpiresAt: { lt: new Date() } },
  });
  for (const asset of stale) {
    await prisma.$transaction(async (db) => {
      const { count } = await db.asset.updateMany({
        where: { id: asset.id, status: asset.status, stateExpiresAt: asset.stateExpiresAt },
        data: LOCKED,
      });
      if (!count) return;
      const chargeId = await existingCharge(db, asset.activeChargeId);
      if (chargeId) {
        await db.charge.updateMany({ where: { id: chargeId, status: "pending" }, data: { status: "expired" } });
      }
      await logAccessEvent({ assetId: asset.id, chargeId, type: "expired", payload: { from: asset.status } }, db);
    });
  }
}

/** Las entregas no vencen tras el pago: el repartidor confirma cuando entrega el paquete. */
const NO_EXPIRY = null;

async function openAccess(db: Db, assetId: string, chargeId: string, reason: string, kind: string) {
  const stateExpiresAt = kind === "delivery" ? NO_EXPIRY : inMinutes(unlockTtlMinutes());
  await db.asset.update({ where: { id: assetId }, data: { status: "unlocked", stateExpiresAt } });
  await logAccessEvent(
    { assetId, chargeId, type: "unlocked", payload: { reason, expiresAt: stateExpiresAt?.toISOString() ?? null } },
    db,
  );
}

export type PaymentOutcome =
  | "unlocked"
  | "awaiting_face"
  | "duplicate"
  | "unmatched"
  | "amount_mismatch"
  | "not_active";

/**
 * Aplica un pago ya autenticado (firma verificada). Todo ocurre en una transacción:
 * si algo falla no queda marcado como procesado y Pey puede reintentar.
 */
export async function applyPayment(input: {
  transactionId: string;
  webhookId?: string;
  codiQrId: string;
  numRef: string;
  amount: number;
}): Promise<PaymentOutcome> {
  await expireStale();
  let unlockedAssetId: string | null = null;
  try {
    const outcome = await prisma.$transaction(async (db) => {
      await db.processedWebhook.create({
        data: { transactionId: input.transactionId, webhookId: input.webhookId },
      });

      let charge = input.codiQrId
        ? await db.charge.findUnique({ where: { peyQrId: input.codiQrId }, include: { asset: true } })
        : null;
      if (!charge && !input.codiQrId && input.numRef) {
        const matches = await db.charge.findMany({
          where: { numRef: input.numRef, status: "pending" },
          include: { asset: true },
          take: 2,
        });
        charge = matches.length === 1 ? matches[0] : null;
      }
      if (!charge) return "unmatched";

      const { asset, id: chargeId, amount: expected } = charge;
      const reject = async (reason: "amount_mismatch" | "not_active") => {
        await logAccessEvent(
          {
            assetId: asset.id,
            chargeId,
            type: "payment_rejected",
            payload: { reason, transactionId: input.transactionId, paid: input.amount, expected },
          },
          db,
        );
        return reason;
      };

      if (toCents(input.amount) !== toCents(expected)) return reject("amount_mismatch");
      if (charge.status !== "pending" || asset.activeChargeId !== chargeId || asset.status !== "awaiting_payment") {
        return reject("not_active");
      }

      await db.charge.update({
        where: { id: chargeId },
        data: { status: "paid", transactionId: input.transactionId, paidAt: new Date() },
      });
      await logAccessEvent(
        { assetId: asset.id, chargeId, type: "payment_received", payload: { transactionId: input.transactionId, amount: input.amount } },
        db,
      );

      if (asset.sensitivity === "none") {
        await openAccess(db, asset.id, chargeId, "payment_only", asset.kind);
        unlockedAssetId = asset.id;
        return "unlocked";
      }
      await db.asset.update({
        where: { id: asset.id },
        data: {
          status: "awaiting_face",
          stateExpiresAt: asset.kind === "delivery" ? NO_EXPIRY : inMinutes(faceWindowMinutes()),
        },
      });
      await logAccessEvent({ assetId: asset.id, chargeId, type: "face_required" }, db);
      return "awaiting_face";
    });
    // Ya confirmado en la base: avisar a la caja (no abre nada, solo adelanta su consulta).
    if (unlockedAssetId) await nudgeAssetDevice(unlockedAssetId);
    return outcome;
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002" &&
      (await prisma.processedWebhook.findUnique({ where: { transactionId: input.transactionId } }))
    ) {
      return "duplicate";
    }
    throw err;
  }
}

export async function openAfterFace(assetId: string, chargeId: string) {
  const opened = await prisma.$transaction(async (db) => {
    const asset = await db.asset.findUnique({ where: { id: assetId } });
    if (asset?.status !== "awaiting_face" || asset.activeChargeId !== chargeId) return false;
    await logAccessEvent({ assetId, chargeId, type: "face_matched" }, db);
    await openAccess(db, assetId, chargeId, "face_matched", asset.kind);
    return true;
  });
  if (opened) await nudgeAssetDevice(assetId);
  return opened;
}

export async function releaseAsset(assetId: string, by: "holder" | "operator") {
  await prisma.$transaction(async (db) => {
    const asset = await db.asset.findUniqueOrThrow({ where: { id: assetId } });
    await db.asset.update({ where: { id: assetId }, data: LOCKED });
    const chargeId = await existingCharge(db, asset.activeChargeId);
    if (chargeId) {
      await db.charge.updateMany({ where: { id: chargeId, status: "pending" }, data: { status: "expired" } });
    }
    await logAccessEvent({ assetId, chargeId, type: "lock_reset", payload: { by, from: asset.status } }, db);
  });
}

/** Entrega al dispositivo las aperturas pendientes y las consume: 1 pago = 1 apertura. */
export async function consumeOpenings(deviceId: string) {
  // Consulta barata primero: la mayoría de las veces no hay nada que abrir.
  const pending = await prisma.asset.count({ where: { deviceId, status: "unlocked" } });
  if (!pending) return [];
  await expireStale();
  const ready = await prisma.asset.findMany({ where: { deviceId, status: "unlocked" } });
  const opened: string[] = [];
  for (const asset of ready) {
    const consumed = await prisma.$transaction(async (db) => {
      const { count } = await db.asset.updateMany({
        where: { id: asset.id, status: "unlocked", activeChargeId: asset.activeChargeId, stateExpiresAt: { gt: new Date() } },
        data: LOCKED,
      });
      if (!count) return false;
      await logAccessEvent({ assetId: asset.id, chargeId: asset.activeChargeId, type: "opened", payload: { deviceId } }, db);
      return true;
    });
    if (consumed) opened.push(asset.id);
  }
  return opened;
}
