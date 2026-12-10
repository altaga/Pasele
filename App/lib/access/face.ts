import { prisma } from "@/lib/db/prisma";
import { logAccessEvent } from "@/lib/access/events";
import { startPayment, type IssueQr } from "@/lib/access/payment";
import { FaceRejectedError, type FaceEngine } from "@/lib/face/engine";
import { MAX_FACE_ATTEMPTS } from "@/lib/server/config";

/** Registra a la persona autorizada de un casillero. La imagen se descarta; solo queda el id del rostro. */
export async function enrollFace(input: { assetId: string; userLabel: string; image: Buffer }, engine: FaceEngine) {
  const faceId = await engine.index(input.image);
  try {
    const enrollment = await prisma.enrollment.create({
      data: { assetId: input.assetId, userLabel: input.userLabel, faceId, consentAt: new Date() },
    });
    await logAccessEvent({ assetId: input.assetId, type: "face_enrolled", payload: { enrollmentId: enrollment.id } });
  } catch (err) {
    await engine.remove([faceId]).catch(() => undefined); // sin registro local no debe quedar el rostro en AWS
    throw err;
  }
}

/**
 * Borra los rostros autorizados de un casillero. En Rekognition solo se borra un rostro si ya no lo usa ningún otro
 * casillero (una entrega puede reutilizar un rostro registrado en otro lado).
 */
export async function removeFaces(assetId: string, engine: FaceEngine) {
  const rows = await prisma.enrollment.findMany({ where: { assetId }, select: { faceId: true } });
  const ids = rows.map((r) => r.faceId);
  const stillUsed = new Set(
    (await prisma.enrollment.findMany({ where: { faceId: { in: ids }, assetId: { not: assetId } }, select: { faceId: true } }))
      .map((r) => r.faceId),
  );
  await engine.remove(ids.filter((id) => !stillUsed.has(id)));
  const { count } = await prisma.enrollment.deleteMany({ where: { assetId } });
  await logAccessEvent({ assetId, type: "face_removed", payload: { count } });
  return count;
}

export type FaceOutcome =
  | { result: "matched"; name: string }
  | { result: "no_match"; attemptsLeft: number }
  | { result: "no_attempts" }
  | { result: "state_changed" };

/** Compara la foto del titular con las personas autorizadas y, solo si coincide, genera el QR de pago. */
export async function verifyFace(
  input: { assetId: string; chargeId: string; image: Buffer },
  engine: FaceEngine,
  issueQr: IssueQr,
): Promise<FaceOutcome> {
  const { count } = await prisma.charge.updateMany({
    where: { id: input.chargeId, faceAttempts: { lt: MAX_FACE_ATTEMPTS } },
    data: { faceAttempts: { increment: 1 } },
  });
  if (!count) return { result: "no_attempts" };
  const used = (await prisma.charge.findUniqueOrThrow({ where: { id: input.chargeId } })).faceAttempts;

  const found = new Set(await engine.search(input.image));
  const allowed = await prisma.enrollment.findMany({
    where: { assetId: input.assetId },
    select: { faceId: true, userLabel: true },
  });
  const match = allowed.find((e) => found.has(e.faceId));
  if (!match) {
    await logAccessEvent({ assetId: input.assetId, chargeId: input.chargeId, type: "face_rejected" });
    return { result: "no_match", attemptsLeft: Math.max(0, MAX_FACE_ATTEMPTS - used) };
  }
  // El nombre es el que el operador guardó al registrar ese rostro: nunca se adivina.
  await logAccessEvent({ assetId: input.assetId, chargeId: input.chargeId, type: "face_matched", payload: { name: match.userLabel } });
  return (await startPayment(input.assetId, input.chargeId, issueQr))
    ? { result: "matched", name: match.userLabel }
    : { result: "state_changed" };
}

export { FaceRejectedError };
