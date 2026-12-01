import { isMockPayments } from "@/lib/utils";

export type CreateQrInput = {
  amount: number;
  concept: string;
  expiration?: number;
  numRef: string;
  metadata?: Record<string, string>;
};

export type CreateQrResult = {
  mock: boolean;
  peyQrId: string;
  qrString: string;
  raw?: unknown;
};

function mockQrString(numRef: string, amount: number) {
  // Compact payload that qrcode can render; not a real Banxico string.
  return `pasele-mock|ref=${numRef}|mxn=${amount}|ts=${Date.now()}`;
}

export async function createCodiQr(input: CreateQrInput): Promise<CreateQrResult> {
  if (isMockPayments() || !process.env.PEY_API_KEY) {
    const peyQrId = `mock_qr_${input.numRef}`;
    return {
      mock: true,
      peyQrId,
      qrString: mockQrString(input.numRef, input.amount),
    };
  }

  const base = process.env.PEY_API_BASE || "https://api.pey.mx";
  const res = await fetch(`${base}/codi/qr`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.PEY_API_KEY}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      amount: input.amount,
      concept: input.concept,
      expiration: input.expiration ?? 600,
      numRef: input.numRef,
      metadata: input.metadata,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Pey create QR failed (${res.status}): ${text}`);
  }

  const data = (await res.json()) as Record<string, unknown>;
  const peyQrId = String(
    data.id ?? data.codiQrId ?? data.qrId ?? `pey_${input.numRef}`,
  );
  const qrString = String(
    data.qrString ?? data.qr ?? data.payload ?? data.codiString ?? "",
  );

  if (!qrString) {
    throw new Error("Pey response missing qrString");
  }

  return { mock: false, peyQrId, qrString, raw: data };
}
