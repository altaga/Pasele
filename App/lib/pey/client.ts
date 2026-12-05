export type CreateQrInput = {
  amount: number;
  concept: string;
  expiration: number;
  numRef: string;
  metadata?: Record<string, string>;
};

export class PeyNotConfiguredError extends Error {}
export class PeyUpstreamError extends Error {}

export function peyConfigured() {
  return !!process.env.PEY_API_KEY && !!process.env.PEY_WEBHOOK_SECRET;
}

export async function createCodiQr(input: CreateQrInput) {
  // Sin secreto de webhook no se podría confirmar el pago: no se genera el cobro.
  if (!peyConfigured()) throw new PeyNotConfiguredError("Faltan PEY_API_KEY o PEY_WEBHOOK_SECRET");

  const base = process.env.PEY_API_BASE || "https://api.pey.mx";
  if (!base.startsWith("https://")) throw new PeyNotConfiguredError("PEY_API_BASE debe usar https");

  let res: Response;
  try {
    res = await fetch(`${base}/codi/qr`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.PEY_API_KEY}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(input),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    throw new PeyUpstreamError(`Sin respuesta de Pey (${err instanceof Error ? err.name : "error"})`);
  }
  if (!res.ok) throw new PeyUpstreamError(`Pey respondió HTTP ${res.status}`);

  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  const peyQrId = String(data?.id ?? data?.codiQrId ?? data?.qrId ?? "");
  const qrString = String(data?.qrString ?? data?.qr ?? data?.payload ?? data?.codiString ?? "");
  if (!peyQrId || !qrString) throw new PeyUpstreamError("Respuesta de Pey sin id o qrString");
  return { peyQrId, qrString };
}

export type QrTransaction = { id: string; status: string; amount: number };

/**
 * Transacciones de un QR (solo lectura), para conciliar. Devuelve solo id, status y amount:
 * la metadata de Pey trae la CLABE del pagador y no se propaga.
 */
export async function listQrTransactions(peyQrId: string): Promise<QrTransaction[]> {
  if (!peyConfigured()) throw new PeyNotConfiguredError("Faltan PEY_API_KEY o PEY_WEBHOOK_SECRET");
  if (!/^[A-Za-z0-9]{1,64}$/.test(peyQrId)) throw new PeyUpstreamError("Identificador de QR inválido");

  const base = process.env.PEY_API_BASE || "https://api.pey.mx";
  if (!base.startsWith("https://")) throw new PeyNotConfiguredError("PEY_API_BASE debe usar https");

  let res: Response;
  try {
    res = await fetch(`${base}/transaction/codi/qr/${peyQrId}`, {
      headers: { Authorization: `Bearer ${process.env.PEY_API_KEY}`, Accept: "application/json" },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
  } catch (err) {
    throw new PeyUpstreamError(`Sin respuesta de Pey (${err instanceof Error ? err.name : "error"})`);
  }
  if (!res.ok) throw new PeyUpstreamError(`Pey respondió HTTP ${res.status}`);

  const data = (await res.json().catch(() => null)) as { items?: unknown } | null;
  if (!Array.isArray(data?.items)) throw new PeyUpstreamError("Respuesta de Pey fuera de contrato");
  return (data.items as Record<string, unknown>[]).map((t) => ({
    id: String(t?.id ?? ""),
    status: String(t?.status ?? ""),
    amount: Number(t?.amount),
  }));
}
