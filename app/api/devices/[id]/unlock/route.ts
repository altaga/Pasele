import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { logAccessEvent } from "@/lib/access/events";

type Params = { params: Promise<{ id: string }> };

/**
 * Stub listo para ESP32 / relay.
 * Solo abre si algún asset ligado al device está en status unlocked.
 */
export async function POST(_req: Request, { params }: Params) {
  const { id } = await params;
  const device = await prisma.device.findUnique({
    where: { id },
    include: { assets: true },
  });

  if (!device) {
    return NextResponse.json({ error: "Device no encontrado" }, { status: 404 });
  }

  const authorized = device.assets.some((a) => a.status === "unlocked");
  if (!authorized) {
    for (const asset of device.assets) {
      await logAccessEvent({
        assetId: asset.id,
        type: "unlock_denied",
        payload: { deviceId: id, reason: "no_unlocked_asset" },
      });
    }
    return NextResponse.json(
      { ok: false, state: "locked", error: "Sin autorización de pago/cara" },
      { status: 403 },
    );
  }

  const updated = await prisma.device.update({
    where: { id },
    data: { state: "unlocked", lastSeenAt: new Date() },
  });

  return NextResponse.json({
    ok: true,
    deviceId: updated.id,
    state: updated.state,
    signal: "RELAY_OPEN",
    note: "Stub hardware: en v2 el ESP32 consume este endpoint o un MQTT gemelo.",
  });
}
