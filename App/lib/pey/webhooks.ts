import { Webhook } from "standardwebhooks";

export function verifyPeyWebhook(
  rawBody: string,
  headers: Headers,
): Record<string, unknown> {
  const secret = process.env.PEY_WEBHOOK_SECRET;
  if (!secret) {
    throw new Error("PEY_WEBHOOK_SECRET is not configured");
  }

  // Standard Webhooks secrets are often stored with or without the whsec_ prefix.
  const wh = new Webhook(secret);
  const headerMap: Record<string, string> = {};
  headers.forEach((value, key) => {
    headerMap[key] = value;
  });

  return wh.verify(rawBody, headerMap) as Record<string, unknown>;
}
