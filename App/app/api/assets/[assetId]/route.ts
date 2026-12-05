import { NextResponse } from "next/server";
import { fail } from "@/lib/security/request";
import { holderHash } from "@/lib/security/session";
import { assetView } from "@/lib/server/assets";

type Params = { params: Promise<{ assetId: string }> };

export async function GET(_req: Request, { params }: Params) {
  const asset = await assetView((await params).assetId, await holderHash());
  if (!asset) return fail("Casillero no encontrado", 404);
  return NextResponse.json({ asset }, { headers: { "Cache-Control": "no-store" } });
}
