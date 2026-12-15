import { randomUUID } from "node:crypto";
import { Webhook } from "standardwebhooks";
import { prisma } from "@/lib/db/prisma";
import { SIM_ASSET_ID, SIM_DEVICE_ID, SIM_FW_VERSION } from "@/lib/access/simulator-ids";
import { POST as deviceUnlock } from "@/app/api/devices/[id]/unlock/route";

/**
 * Caja simulada para que cualquiera (un juez, por ejemplo) vea cómo responde el equipo.
 * Es un dispositivo más de Pasele, con su propio id y su propio casillero: no comparte identidad con la caja física,
 * así que no le quita aperturas (cada apertura se entrega una sola vez).
 *
 * La consulta es la misma que hace el firmware: se firma con DEVICE_SECRET (Standard Webhooks) y entra por la
 * misma ruta POST /api/devices/:id/unlock, con su verificación de firma, su anti-repetición y su límite.
 * La firma se hace aquí, en el servidor: la clave nunca llega al navegador.
 */
export { SIM_ASSET_ID, SIM_DEVICE_ID, SIM_FW_VERSION };

let ensured: Promise<void> | null = null;

/** Solo para pruebas: olvida que la caja simulada ya existe (la base se vació). */
export const resetSimulatorCache = () => {
  ensured = null;
};

/** Crea la caja simulada la primera vez; si ya existe no cambia nada (no pisa un cobro en curso). */
export function ensureSimulator() {
  ensured ??= (async () => {
    await prisma.device.upsert({
      where: { id: SIM_DEVICE_ID },
      create: { id: SIM_DEVICE_ID, name: "Caja simulada" },
      update: {},
    });
    await prisma.asset.upsert({
      where: { id: SIM_ASSET_ID },
      create: {
        id: SIM_ASSET_ID,
        name: "Caja simulada",
        description: "Paga y mira cómo se abre en el simulador de la página principal.",
        sensitivity: "none",
        priceMxn: 0.01,
        deviceId: SIM_DEVICE_ID,
      },
      update: {},
    });
  })().catch((err) => {
    ensured = null;
    throw err;
  });
  return ensured;
}

export type SimPoll = {
  /** Código HTTP de la consulta firmada, como lo ve el firmware (200 = Pasele contestó bien). */
  http: number;
  /** Casilleros que esta consulta entregó para abrir. */
  opened: string[];
};

/** Una consulta firmada del dispositivo simulado. Falla cerrado: sin clave o con error no abre nada. */
export async function signedDevicePoll(): Promise<SimPoll> {
  const secret = process.env.DEVICE_SECRET;
  if (!secret) return { http: 503, opened: [] };
  const body = JSON.stringify({ deviceId: SIM_DEVICE_ID });
  const id = `msg_${randomUUID()}`;
  const now = new Date();
  const signature = new Webhook(secret).sign(id, now, body);
  const req = new Request(`http://pasele.internal/api/devices/${SIM_DEVICE_ID}/unlock`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "webhook-id": id,
      "webhook-timestamp": String(Math.floor(now.getTime() / 1000)),
      "webhook-signature": signature,
    },
    body,
  });
  const res = await deviceUnlock(req, { params: Promise.resolve({ id: SIM_DEVICE_ID }) });
  if (!res.ok) return { http: res.status, opened: [] };
  const json = (await res.json().catch(() => null)) as { open?: unknown } | null;
  const open = Array.isArray(json?.open) ? json.open.filter((x): x is string => typeof x === "string") : [];
  return { http: 200, opened: open };
}

/** Última vez que la caja simulada recibió una apertura (de cualquier visitante). */
export async function lastSimOpening(): Promise<string | null> {
  const row = await prisma.accessEvent.findFirst({
    where: { assetId: SIM_ASSET_ID, type: "opened", createdAt: { gt: new Date(Date.now() - 15 * 60_000) } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  return row?.createdAt.toISOString() ?? null;
}
