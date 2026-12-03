import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { logAccessEvent } from "@/lib/access/events";
import { rejectFace, unlockAsset } from "@/lib/access/unlock";
import { cosineSimilarity, faceMatchThreshold } from "@/lib/utils";

type Params = { params: Promise<{ assetId: string }> };

export async function POST(req: Request, { params }: Params) {
  const { assetId } = await params;
  const body = (await req.json()) as {
    embedding?: number[];
    chargeId?: string;
  };

  const asset = await prisma.asset.findUnique({
    where: { id: assetId },
    include: {
      enrollments: { orderBy: { createdAt: "desc" }, take: 1 },
      charges: { where: { status: "paid" }, orderBy: { paidAt: "desc" }, take: 1 },
    },
  });

  if (!asset) {
    return NextResponse.json({ error: "Asset no encontrado" }, { status: 404 });
  }

  if (asset.status !== "awaiting_face") {
    return NextResponse.json(
      { error: "Este casillero no está esperando verificación facial." },
      { status: 409 },
    );
  }

  if (asset.sensitivity === "none") {
    return NextResponse.json(
      { error: "Este asset no requiere cara (sensitivity=none)." },
      { status: 400 },
    );
  }

  const chargeId = body.chargeId ?? asset.charges[0]?.id ?? null;
  const threshold = faceMatchThreshold();

  const enrollment = asset.enrollments[0];
  if (!enrollment) {
    return NextResponse.json(
      { error: "No hay enrolamiento. Captura y guarda tu cara primero." },
      { status: 400 },
    );
  }

  if (!body.embedding || !Array.isArray(body.embedding)) {
    return NextResponse.json({ error: "Embedding requerido" }, { status: 400 });
  }

  let stored: number[];
  try {
    stored = JSON.parse(enrollment.faceEmbedding) as number[];
  } catch {
    return NextResponse.json({ error: "Enrolamiento corrupto" }, { status: 500 });
  }

  const score = cosineSimilarity(stored, body.embedding);
  const matched = score >= threshold;

  if (!matched) {
    await rejectFace({
      assetId: asset.id,
      chargeId,
      score,
      reason: "cosine_below_threshold",
    });
    return NextResponse.json({ matched: false, score, threshold });
  }

  await logAccessEvent({
    assetId: asset.id,
    chargeId,
    type: "face_matched",
    payload: { score, threshold },
  });

  const unlocked = await unlockAsset({
    assetId: asset.id,
    chargeId,
    reason: "face_matched",
  });

  return NextResponse.json({
    matched: true,
    score,
    threshold,
    assetStatus: unlocked.asset.status,
  });
}
