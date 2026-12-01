import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { parsePayload } from "@/lib/types";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const limit = Math.min(Number(searchParams.get("limit") ?? "50") || 50, 200);
  const after = searchParams.get("after");

  const events = await prisma.accessEvent.findMany({
    where: after ? { createdAt: { gt: new Date(after) } } : undefined,
    include: {
      asset: { select: { id: true, name: true, sensitivity: true } },
      charge: {
        select: { id: true, amount: true, status: true, transactionId: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return NextResponse.json({
    events: events.map((e) => ({
      ...e,
      payload: parsePayload(e.payload),
    })),
  });
}
