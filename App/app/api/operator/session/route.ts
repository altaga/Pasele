import { NextResponse } from "next/server";
import { crossSite, fail, limited, readJson } from "@/lib/security/request";
import { endOperatorSession, operatorConfigured, startOperatorSession } from "@/lib/security/session";

export async function POST(req: Request) {
  const blocked = crossSite(req) ?? (await limited("operator-login", 8));
  if (blocked) return blocked;
  if (!operatorConfigured()) {
    console.error("[operator] OPERATOR_PASSWORD ausente o menor de 12 caracteres");
    return fail("El acceso de operador no está disponible.", 503);
  }
  const body = await readJson(req, 1024);
  if (typeof body?.password !== "string" || !(await startOperatorSession(body.password))) {
    return fail("Contraseña incorrecta", 401);
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const blocked = crossSite(req);
  if (blocked) return blocked;
  await endOperatorSession();
  return NextResponse.json({ ok: true });
}
