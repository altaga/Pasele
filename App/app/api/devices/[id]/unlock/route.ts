import { NextResponse } from "next/server";
import { Webhook } from "standardwebhooks";
import { prisma } from "@/lib/db/prisma";
import { consumeOpenings } from "@/lib/access/unlock";
import { fail, limited } from "@/lib/security/request";

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";

/**
 * Consulta firmada del controlador de la chapa (Standard Webhooks con DEVICE_SECRET).
 * Cuerpo: {"deviceId": "<id>"}. Cada webhook-id se acepta una sola vez.
 * Respuesta: {"open": [ids de casilleros a abrir]}; cada apertura se entrega una vez.
 */
export async function POST(req: Request, { params }: Params) {
  const { id } = await params;
  const secret = process.env.DEVICE_SECRET;
  if (!secret) return fail("Servicio no disponible", 503);

  const raw = await req.text();
  const webhookId = req.headers.get("webhook-id") ?? "";
  try {
    new Webhook(secret).verify(raw, Object.fromEntries(req.headers));
    if ((JSON.parse(raw) as { deviceId?: unknown }).deviceId !== id) throw new Error("device");
  } catch {
    return fail("Firma inválida", 401);
  }
  // Tras la firma: un tercero sin la clave no puede agotar el cupo de la chapa.
  const throttled = await limited(`device:${id.slice(0, 64)}`, 120);
  if (throttled) return throttled;

  await prisma.deviceNonce.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  try {
    await prisma.deviceNonce.create({ data: { id: webhookId, expiresAt: new Date(Date.now() + 15 * 60_000) } });
  } catch {
    return fail("Petición repetida", 409);
  }

  const { count } = await prisma.device.updateMany({ where: { id }, data: { lastSeenAt: new Date() } });
  if (!count) return fail("Dispositivo no encontrado", 404);
  return NextResponse.json({ open: await consumeOpenings(id) });
}
