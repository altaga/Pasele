import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";

export type AccessEventType =
  | "charge_created"
  | "payment_received"
  | "payment_rejected"
  | "face_required"
  | "face_enrolled"
  | "face_removed"
  | "face_matched"
  | "face_rejected"
  | "unlocked"
  | "opened"
  | "lock_reset"
  | "delivery_created"
  | "delivered"
  | "expired";

export async function logAccessEvent(
  params: { assetId: string; chargeId?: string | null; type: AccessEventType; payload?: Record<string, unknown> },
  db: Prisma.TransactionClient = prisma,
) {
  return db.accessEvent.create({
    data: {
      assetId: params.assetId,
      chargeId: params.chargeId ?? undefined,
      type: params.type,
      payload: params.payload ? JSON.stringify(params.payload) : null,
    },
  });
}
