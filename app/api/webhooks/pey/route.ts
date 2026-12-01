import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { verifyPeyWebhook } from "@/lib/pey/webhooks";
import { applyPaymentReceived } from "@/lib/access/unlock";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const rawBody = await req.text();

  let payload: Record<string, unknown>;
  try {
    payload = verifyPeyWebhook(rawBody, req.headers);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Firma inválida";
    return NextResponse.json({ error: message }, { status: 401 });
  }

  const type = String(payload.type ?? "");
  if (type !== "codi.qr.payment_received") {
    return NextResponse.json({ ok: true, ignored: true, type });
  }

  const transactionId = String(payload.transactionId ?? "");
  const codiQrId = String(payload.codiQrId ?? "");
  const numRef = String(payload.numRef ?? "");
  const amount =
    typeof payload.amount === "number" ? payload.amount : Number(payload.amount);

  if (!transactionId) {
    return NextResponse.json({ error: "transactionId required" }, { status: 400 });
  }

  const already = await prisma.processedWebhook.findUnique({
    where: { transactionId },
  });
  if (already) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  const charge =
    (await prisma.charge.findFirst({
      where: {
        OR: [
          ...(codiQrId ? [{ peyQrId: codiQrId }] : []),
          ...(numRef ? [{ numRef, status: "pending" as const }] : []),
        ],
      },
      orderBy: { createdAt: "desc" },
    })) ?? null;

  if (!charge) {
    // Ack to avoid endless retries; ops can inspect payload later.
    await prisma.processedWebhook.create({
      data: {
        transactionId,
        webhookId: req.headers.get("webhook-id") ?? undefined,
      },
    });
    return NextResponse.json({ ok: true, unmatched: true });
  }

  await prisma.processedWebhook.create({
    data: {
      transactionId,
      webhookId: req.headers.get("webhook-id") ?? undefined,
    },
  });

  if (codiQrId && !charge.peyQrId) {
    await prisma.charge.update({
      where: { id: charge.id },
      data: { peyQrId: codiQrId },
    });
  }

  const result = await applyPaymentReceived({
    chargeId: charge.id,
    transactionId,
    amount: Number.isFinite(amount) ? amount : charge.amount,
    source: "webhook",
  });

  return NextResponse.json({
    ok: true,
    assetId: result.asset.id,
    status: result.asset.status,
    needsFace: result.needsFace,
  });
}
