import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { logAccessEvent } from "@/lib/access/events";

type Params = { params: Promise<{ assetId: string }> };

export async function POST(req: Request, { params }: Params) {
  const { assetId } = await params;
  const body = (await req.json()) as {
    embedding?: number[];
    userLabel?: string;
    consent?: boolean;
  };

  if (!body.consent) {
    return NextResponse.json(
      { error: "Se requiere consentimiento explícito antes de enrolar la cara." },
      { status: 400 },
    );
  }

  if (!body.embedding || !Array.isArray(body.embedding) || body.embedding.length < 8) {
    return NextResponse.json({ error: "Embedding facial inválido" }, { status: 400 });
  }

  const asset = await prisma.asset.findUnique({ where: { id: assetId } });
  if (!asset) {
    return NextResponse.json({ error: "Asset no encontrado" }, { status: 404 });
  }

  const enrollment = await prisma.enrollment.create({
    data: {
      assetId: asset.id,
      userLabel: body.userLabel?.trim() || "Titular",
      faceEmbedding: JSON.stringify(body.embedding),
      consentAt: new Date(),
    },
  });

  await logAccessEvent({
    assetId: asset.id,
    type: "face_enrolled",
    payload: {
      enrollmentId: enrollment.id,
      userLabel: enrollment.userLabel,
      dims: body.embedding.length,
    },
  });

  return NextResponse.json({
    ok: true,
    enrollment: {
      id: enrollment.id,
      userLabel: enrollment.userLabel,
      consentAt: enrollment.consentAt,
    },
  });
}
