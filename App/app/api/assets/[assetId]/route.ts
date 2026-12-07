import { NextResponse } from "next/server";
import { fail } from "@/lib/security/request";
import { holderHash, isOperator } from "@/lib/security/session";
import { assetView } from "@/lib/server/assets";

type Params = { params: Promise<{ assetId: string }> };

export async function GET(_req: Request, { params }: Params) {
  const asset = await assetView((await params).assetId, await holderHash());
  // Los datos de una entrega (pedido y destinatario) solo los ve el reparto.
  if (!asset || (asset.kind === "delivery" && !(await isOperator()))) return fail("Casillero no encontrado", 404);
  return NextResponse.json({ asset }, { headers: { "Cache-Control": "no-store" } });
}
