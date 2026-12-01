import { test } from "node:test";
import assert from "node:assert/strict";
import { ConnectError } from "../src/errors";
import { decodeWebhookSecret, signWebhook, verifyWebhook } from "../src/webhook";

const SECRET = "whsec_" + Buffer.from("secreto-de-prueba-pasele-connect-v1").toString("base64");
const BODY = JSON.stringify({ type: "charge.paid", data: { chargeId: "ch_1" } });
const NOW = 1_800_000_000;

test("firma y verifica un webhook con el formato Standard Webhooks", () => {
  const headers = signWebhook({ secret: SECRET, msgId: "msg_1", timestampSeconds: NOW, body: BODY });
  assert.match(headers["webhook-signature"], /^v1,[A-Za-z0-9+/]+=*$/);
  const ok = verifyWebhook({
    secret: SECRET,
    msgId: headers["webhook-id"],
    timestamp: headers["webhook-timestamp"],
    body: BODY,
    signatureHeader: headers["webhook-signature"],
    nowSeconds: NOW + 10,
  });
  assert.equal(ok, true);
});

test("rechaza un cuerpo alterado", () => {
  const h = signWebhook({ secret: SECRET, msgId: "msg_2", timestampSeconds: NOW, body: BODY });
  const ok = verifyWebhook({
    secret: SECRET,
    msgId: h["webhook-id"],
    timestamp: h["webhook-timestamp"],
    body: BODY.replace("ch_1", "ch_2"),
    signatureHeader: h["webhook-signature"],
    nowSeconds: NOW,
  });
  assert.equal(ok, false);
});

test("rechaza timestamps fuera de la tolerancia (replay)", () => {
  const h = signWebhook({ secret: SECRET, msgId: "msg_3", timestampSeconds: NOW, body: BODY });
  const args = {
    secret: SECRET,
    msgId: h["webhook-id"],
    timestamp: h["webhook-timestamp"],
    body: BODY,
    signatureHeader: h["webhook-signature"],
  };
  assert.equal(verifyWebhook({ ...args, nowSeconds: NOW + 301 }), false);
  assert.equal(verifyWebhook({ ...args, nowSeconds: NOW - 301 }), false);
  assert.equal(verifyWebhook({ ...args, nowSeconds: NOW + 299 }), true);
});

test("acepta varias firmas en el encabezado (rotación de secreto) y ignora versiones desconocidas", () => {
  const h = signWebhook({ secret: SECRET, msgId: "msg_4", timestampSeconds: NOW, body: BODY });
  const header = `v2,AAAA ${h["webhook-signature"]}`;
  assert.equal(
    verifyWebhook({
      secret: SECRET,
      msgId: h["webhook-id"],
      timestamp: h["webhook-timestamp"],
      body: BODY,
      signatureHeader: header,
      nowSeconds: NOW,
    }),
    true,
  );
});

test("falla cerrado con timestamp no numérico o firma vacía", () => {
  const args = { secret: SECRET, msgId: "msg_5", body: BODY, nowSeconds: NOW };
  assert.equal(verifyWebhook({ ...args, timestamp: "abc", signatureHeader: "v1,AAAA" }), false);
  assert.equal(verifyWebhook({ ...args, timestamp: String(NOW), signatureHeader: "" }), false);
});

test("un secreto sin prefijo whsec_ se rechaza con CONFIG", () => {
  assert.throws(() => decodeWebhookSecret("secreto"), (e: unknown) => e instanceof ConnectError && e.code === "CONFIG");
});
