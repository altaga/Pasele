import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { expireStale } from "@/lib/access/unlock";
import {
  ensureSimulator,
  lastSimOpening,
  signedDevicePoll,
  SIM_ASSET_ID,
  SIM_DEVICE_ID,
  SIM_FW_VERSION,
  type SimPoll,
} from "@/lib/access/simulator";
import { crossSite, fail, limited } from "@/lib/security/request";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Varias pestañas comparten la misma consulta: la caja simulada es una, igual que la física. */
const SHARE_MS = 1500;
let shared: { at: number; poll: Promise<SimPoll> } | null = null;

function sharedPoll() {
  const now = Date.now();
  if (!shared || now - shared.at > SHARE_MS) shared = { at: now, poll: signedDevicePoll() };
  return shared.poll;
}

const clientKey = (req: Request) => (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local").trim().slice(0, 64);

/**
 * Consulta de la caja simulada. El navegador solo pregunta "¿qué ve la caja?"; la firma con DEVICE_SECRET
 * y la consulta a /api/devices/:id/unlock ocurren aquí. No entrega secretos ni abre nada por su cuenta:
 * la apertura sale de un pago confirmado, igual que con la caja física.
 */
export async function POST(req: Request) {
  const blocked = crossSite(req);
  if (blocked) return blocked;
  const throttled = (await limited(`sim:${clientKey(req)}`, 40)) ?? (await limited("sim:all", 600));
  if (throttled) return throttled;

  try {
    await ensureSimulator();
    const poll = await sharedPoll();
    await expireStale();
    const asset = await prisma.asset.findUnique({ where: { id: SIM_ASSET_ID }, select: { status: true } });
    return NextResponse.json(
      {
        http: poll.http,
        serverTime: new Date().toISOString(),
        assetId: SIM_ASSET_ID,
        deviceId: SIM_DEVICE_ID,
        fwVersion: SIM_FW_VERSION,
        status: asset?.status ?? "locked",
        lastOpenedAt: await lastSimOpening(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return fail("Servicio no disponible", 503);
  }
}
