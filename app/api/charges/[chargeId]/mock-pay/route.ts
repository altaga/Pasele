import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { applyPaymentReceived } from "@/lib/access/unlock";
import { isMockPayments } from "@/lib/utils";

type Params = { params: Promise<{ chargeId: string }> };

export async function POST(_req: Request, { params }: Params) {
  if (!isMockPayments()) {
    return NextResponse.json(
      {
        error:
          "MOCK_PAYMENTS=false. Usa un pago CoDi real; el botón de simulación está desactivado.",
      },
      { status: 403 },
    );
  }

  const { chargeId } = await params;
  const charge = await prisma.charge.findUnique({ where: { id: chargeId } });

  if (!charge) {
    return NextResponse.json({ error: "Cobro no encontrado" }, { status: 404 });
  }

  if (charge.status === "paid") {
    return NextResponse.json({ ok: true, alreadyPaid: true });
  }

  const transactionId = `mock_txn_${charge.numRef}_${Date.now()}`;

  // Idempotency mirror of real webhook path
  const existing = await prisma.processedWebhook.findUnique({
    where: { transactionId },
  });
  if (existing) {
    return NextResponse.json({ ok: true, alreadyPaid: true });
  }

  await prisma.processedWebhook.create({
    data: { transactionId, webhookId: `mock_${chargeId}` },
  });

  const result = await applyPaymentReceived({
    chargeId: charge.id,
    transactionId,
    amount: charge.amount,
    source: "mock",
  });

  return NextResponse.json({
    ok: true,
    needsFace: result.needsFace,
    assetStatus: result.asset.status,
    transactionId,
  });
}
