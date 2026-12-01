import { prisma } from "@/lib/db/prisma";

export type AccessEventType =
  | "charge_created"
  | "payment_received"
  | "face_required"
  | "face_enrolled"
  | "face_matched"
  | "face_rejected"
  | "unlocked"
  | "lock_reset"
  | "unlock_denied";

export async function logAccessEvent(params: {
  assetId: string;
  chargeId?: string | null;
  type: AccessEventType;
  payload?: Record<string, unknown> | null;
}) {
  return prisma.accessEvent.create({
    data: {
      assetId: params.assetId,
      chargeId: params.chargeId ?? undefined,
      type: params.type,
      payload: params.payload ? JSON.stringify(params.payload) : null,
    },
  });
}
