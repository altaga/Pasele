import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db/prisma";

const HOLDER_COOKIE = "__Host-pasele_holder";
const OPERATOR_COOKIE = "__Host-pasele_op";
const OPERATOR_HOURS = 8;

const cookieOptions = { httpOnly: true, secure: true, sameSite: "strict", path: "/" } as const;

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");

/** Hash del titular de este navegador, o null si no tiene sesión. */
export async function holderHash() {
  const token = (await cookies()).get(HOLDER_COOKIE)?.value;
  return token ? sha256(token) : null;
}

export async function ensureHolder() {
  const jar = await cookies();
  let token = jar.get(HOLDER_COOKIE)?.value;
  if (!token) {
    token = newToken();
    jar.set(HOLDER_COOKIE, token, { ...cookieOptions, maxAge: 60 * 60 * 24 });
  }
  return sha256(token);
}

export function operatorConfigured() {
  return (process.env.OPERATOR_PASSWORD ?? "").length >= 12;
}

export async function isOperator() {
  if (!operatorConfigured()) return false;
  const token = (await cookies()).get(OPERATOR_COOKIE)?.value;
  if (!token) return false;
  const session = await prisma.operatorSession.findUnique({ where: { tokenHash: sha256(token) } });
  return !!session && session.expiresAt > new Date();
}

export async function startOperatorSession(password: string) {
  if (!operatorConfigured()) return false;
  const expected = Buffer.from(sha256(process.env.OPERATOR_PASSWORD!));
  if (!timingSafeEqual(expected, Buffer.from(sha256(password)))) return false;
  const token = newToken();
  const expiresAt = new Date(Date.now() + OPERATOR_HOURS * 3_600_000);
  await prisma.operatorSession.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await prisma.operatorSession.create({ data: { tokenHash: sha256(token), expiresAt } });
  (await cookies()).set(OPERATOR_COOKIE, token, { ...cookieOptions, maxAge: OPERATOR_HOURS * 3600 });
  return true;
}

export async function endOperatorSession() {
  const jar = await cookies();
  const token = jar.get(OPERATOR_COOKIE)?.value;
  if (token) await prisma.operatorSession.deleteMany({ where: { tokenHash: sha256(token) } });
  jar.set(OPERATOR_COOKIE, "", { ...cookieOptions, maxAge: 0 });
}
