import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { resetAssetLock } from "@/lib/access/unlock";

type Params = { params: Promise<{ assetId: string }> };

export async function POST(_req: Request, { params }: Params) {
  const { assetId } = await params;
  const asset = await prisma.asset.findUnique({ where: { id: assetId } });
  if (!asset) {
    return NextResponse.json({ error: "Asset no encontrado" }, { status: 404 });
  }

  const updated = await resetAssetLock(assetId);
  return NextResponse.json({ ok: true, asset: updated });
}
