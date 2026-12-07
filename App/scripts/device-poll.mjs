// Cliente de referencia de la chapa: pregunta a Pasele si hay una caja que abrir.
// Es lo mismo que hará el firmware: POST firmado (Standard Webhooks) cada ~2 s.
//
//   DEVICE_SECRET=whsec_... node scripts/device-poll.mjs <deviceId> [urlBase]
//
// Imprime los ids de casilleros que Pasele manda abrir; ahí el firmware activaría el relé.
import { randomUUID } from "node:crypto";
import { Webhook } from "standardwebhooks";

const [deviceId, base = "http://127.0.0.1:3456"] = process.argv.slice(2);
const secret = process.env.DEVICE_SECRET;
if (!deviceId || !secret) {
  console.error("Uso: DEVICE_SECRET=whsec_... node scripts/device-poll.mjs <deviceId> [urlBase]");
  process.exit(2);
}

const signer = new Webhook(secret);
const body = JSON.stringify({ deviceId });

async function poll() {
  const id = `msg_${randomUUID()}`;
  const now = new Date();
  const res = await fetch(`${base}/api/devices/${deviceId}/unlock`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "webhook-id": id,
      "webhook-timestamp": String(Math.floor(now.getTime() / 1000)),
      "webhook-signature": signer.sign(id, now, body),
    },
    body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return console.error(`${res.status} ${data.error ?? ""}`);
  if (data.open?.length) console.log(new Date().toISOString(), "ABRIR", data.open.join(","));
}

console.log(`Consultando ${base} como ${deviceId}…`);
for (;;) {
  await poll().catch((err) => console.error(err.message));
  await new Promise((r) => setTimeout(r, 2000));
}
