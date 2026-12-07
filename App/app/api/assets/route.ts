import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { expireStale } from "@/lib/access/unlock";

export const dynamic = "force-dynamic";

export async function GET() {
  await expireStale();
  const assets = await prisma.asset.findMany({
    where: { kind: "locker" },
    select: { id: true, name: true, description: true, sensitivity: true, priceMxn: true, status: true },
    orderBy: { name: "asc" },
  });
  return NextResponse.json({ assets });
}
