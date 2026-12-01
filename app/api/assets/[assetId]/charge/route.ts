import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { createCodiQr } from "@/lib/pey/client";
import { logAccessEvent } from "@/lib/access/events";
import { isMockPayments } from "@/lib/utils";

type Params = { params: Promise<{ assetId: string }> };

function makeNumRef() {
  // Banxico numRef is typically short numeric; keep under ~7 digits for mock/real.
  return String(Math.floor(100000 + Math.random() * 899999));
}

export async function POST(_req: Request, { params }: Params) {
  const { assetId } = await params;
  const asset = await prisma.asset.findUnique({ where: { id: assetId } });

  if (!asset) {
    return NextResponse.json({ error: "Asset no encontrado" }, { status: 404 });
  }

  if (asset.status === "unlocked") {
    return NextResponse.json(
      { error: "El casillero ya está abierto. Reinicia el flujo para un nuevo cobro." },
      { status: 409 },
    );
  }

  const numRef = makeNumRef();
  const concept = `Pasele · ${asset.name}`.slice(0, 40);

  try {
    const qr = await createCodiQr({
      amount: asset.priceMxn,
      concept,
      expiration: 600,
      numRef,
      metadata: {
        assetId: asset.id,
        sensitivity: asset.sensitivity,
        product: "pasele",
      },
    });

    const charge = await prisma.charge.create({
      data: {
        assetId: asset.id,
        peyQrId: qr.peyQrId,
        amount: asset.priceMxn,
        concept,
        numRef,
        status: "pending",
        qrString: qr.qrString,
        metadataJson: JSON.stringify({ mock: qr.mock }),
      },
    });

    await prisma.asset.update({
      where: { id: asset.id },
      data: { status: "awaiting_payment" },
    });

    await logAccessEvent({
      assetId: asset.id,
      chargeId: charge.id,
      type: "charge_created",
      payload: {
        peyQrId: qr.peyQrId,
        mock: qr.mock,
        amount: asset.priceMxn,
        numRef,
      },
    });

    return NextResponse.json({
      charge,
      mock: qr.mock || isMockPayments(),
      message: qr.mock
        ? "Modo MOCK: usa «Simular pago» para continuar sin Pey."
        : "QR CoDi creado con Pey. Escanea o espera el webhook.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al crear cobro";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
