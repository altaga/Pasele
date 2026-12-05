import { NextResponse } from "next/server";
import { applyPayment } from "@/lib/access/unlock";
import { verifyPeyWebhook } from "@/lib/pey/webhooks";
import { fail } from "@/lib/security/request";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!process.env.PEY_WEBHOOK_SECRET) return fail("Servicio no disponible", 503);
  const rawBody = await req.text();
  if (rawBody.length > 65_536) return fail("Cuerpo demasiado grande", 413);

  let payload: Record<string, unknown>;
  try {
    payload = verifyPeyWebhook(rawBody, req.headers);
  } catch {
    return fail("Firma inválida", 401);
  }

  if (payload.type !== "codi.qr.payment_received") return NextResponse.json({ ok: true, ignored: true });

  const transactionId = String(payload.transactionId ?? "");
  const amount = Number(payload.amount);
  if (!transactionId || transactionId.length > 128 || !Number.isFinite(amount) || amount <= 0) {
    return fail("Evento de pago inválido", 400);
  }

  try {
    const outcome = await applyPayment({
      transactionId,
      amount,
      webhookId: req.headers.get("webhook-id") ?? undefined,
      codiQrId: String(payload.codiQrId ?? ""),
      numRef: String(payload.numRef ?? ""),
    });
    return NextResponse.json({ ok: true, outcome });
  } catch (err) {
    // 500: Pey reintenta; la transacción no dejó el pago marcado como procesado.
    console.error("[webhook]", err instanceof Error ? err.name : "error");
    return fail("No se pudo aplicar el pago", 500);
  }
}
