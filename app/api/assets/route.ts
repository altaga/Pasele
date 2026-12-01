import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";

export async function GET() {
  const assets = await prisma.asset.findMany({
    include: {
      device: true,
      enrollments: { select: { id: true, userLabel: true, consentAt: true } },
      charges: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ assets });
}
