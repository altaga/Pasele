import { prisma } from "@/lib/db/prisma";
import { logAccessEvent } from "@/lib/access/events";
import { unlockTtlMinutes } from "@/lib/utils";

export async function applyPaymentReceived(params: {
  chargeId: string;
  transactionId: string;
  amount?: number;
  source: "webhook" | "mock";
}) {
  const charge = await prisma.charge.findUnique({
    where: { id: params.chargeId },
    include: { asset: true },
  });

  if (!charge) {
    throw new Error("Charge not found");
  }

  if (charge.status === "paid") {
    return { alreadyPaid: true as const, asset: charge.asset, charge };
  }

  const asset = charge.asset;
  const needsFace = asset.sensitivity !== "none";

  await prisma.charge.update({
    where: { id: charge.id },
    data: {
      status: "paid",
      transactionId: params.transactionId,
      paidAt: new Date(),
    },
  });

  await logAccessEvent({
    assetId: asset.id,
    chargeId: charge.id,
    type: "payment_received",
    payload: {
      transactionId: params.transactionId,
      amount: params.amount ?? charge.amount,
      source: params.source,
    },
  });

  if (needsFace) {
    const updated = await prisma.asset.update({
      where: { id: asset.id },
      data: { status: "awaiting_face" },
    });

    await logAccessEvent({
      assetId: asset.id,
      chargeId: charge.id,
      type: "face_required",
      payload: { sensitivity: asset.sensitivity },
    });

    return {
      alreadyPaid: false as const,
      asset: updated,
      charge,
      needsFace: true as const,
    };
  }

  return unlockAsset({
    assetId: asset.id,
    chargeId: charge.id,
    reason: "payment_only",
  });
}

export async function unlockAsset(params: {
  assetId: string;
  chargeId?: string | null;
  reason: string;
}) {
  const ttl = unlockTtlMinutes();
  const now = new Date();
  const expires = new Date(now.getTime() + ttl * 60_000);

  const asset = await prisma.asset.update({
    where: { id: params.assetId },
    data: {
      status: "unlocked",
      unlockedAt: now,
      unlockExpiresAt: expires,
    },
  });

  await prisma.device.update({
    where: { id: asset.deviceId },
    data: {
      state: "unlocked",
      lastSeenAt: now,
    },
  });

  await logAccessEvent({
    assetId: asset.id,
    chargeId: params.chargeId,
    type: "unlocked",
    payload: {
      reason: params.reason,
      unlockExpiresAt: expires.toISOString(),
      ttlMinutes: ttl,
    },
  });

  return {
    alreadyPaid: false as const,
    asset,
    needsFace: false as const,
  };
}

export async function rejectFace(params: {
  assetId: string;
  chargeId?: string | null;
  score?: number;
  reason: string;
}) {
  await logAccessEvent({
    assetId: params.assetId,
    chargeId: params.chargeId,
    type: "face_rejected",
    payload: {
      score: params.score,
      reason: params.reason,
    },
  });

  const asset = await prisma.asset.update({
    where: { id: params.assetId },
    data: { status: "awaiting_face" },
  });

  return asset;
}

export async function resetAssetLock(assetId: string) {
  const asset = await prisma.asset.update({
    where: { id: assetId },
    data: {
      status: "locked",
      unlockedAt: null,
      unlockExpiresAt: null,
    },
  });

  await prisma.device.update({
    where: { id: asset.deviceId },
    data: { state: "locked", lastSeenAt: new Date() },
  });

  await logAccessEvent({
    assetId,
    type: "lock_reset",
    payload: { policy: "1 pago = 1 unlock" },
  });

  return asset;
}
