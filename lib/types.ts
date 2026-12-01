import type {
  AccessEvent,
  Asset,
  Charge,
  Device,
  Enrollment,
} from "@prisma/client";

export type AssetWithRelations = Asset & {
  device: Device;
  charges: Charge[];
  enrollments: Enrollment[];
};

export type EventWithRelations = AccessEvent & {
  asset: Pick<Asset, "id" | "name" | "sensitivity">;
  charge: Pick<Charge, "id" | "amount" | "status" | "transactionId"> | null;
};

export function parsePayload(payload: string | null): Record<string, unknown> | null {
  if (!payload) return null;
  try {
    return JSON.parse(payload) as Record<string, unknown>;
  } catch {
    return { raw: payload };
  }
}
