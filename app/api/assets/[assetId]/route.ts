import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";

type Params = { params: Promise<{ assetId: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { assetId } = await params;
  const asset = await prisma.asset.findUnique({
    where: { id: assetId },
    include: {
      device: true,
      enrollments: {
        select: { id: true, userLabel: true, consentAt: true, createdAt: true },
      },
      charges: { orderBy: { createdAt: "desc" }, take: 5 },
      events: { orderBy: { createdAt: "desc" }, take: 20 },
    },
  });

  if (!asset) {
    return NextResponse.json({ error: "Asset no encontrado" }, { status: 404 });
  }

  return NextResponse.json({ asset });
}
