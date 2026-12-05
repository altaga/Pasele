import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { expireStale } from "@/lib/access/unlock";
import { fail } from "@/lib/security/request";
import { isOperator } from "@/lib/security/session";
import { parsePayload } from "@/lib/types";

export async function GET(req: Request) {
  if (!(await isOperator())) return fail("Requiere sesión de operador", 401);
  const requested = Math.trunc(Number(new URL(req.url).searchParams.get("limit")));
  const take = requested > 0 ? Math.min(requested, 200) : 50;
  await expireStale();
  const events = await prisma.accessEvent.findMany({
    include: { asset: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
    take,
  });
  return NextResponse.json(
    { events: events.map((e) => ({ ...e, payload: parsePayload(e.payload) })) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
