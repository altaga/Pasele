import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { createTestSchema } from "./helpers";

const db = createTestSchema();

type Face = typeof import("../lib/access/face");
type Engine = import("../lib/face/engine").FaceEngine;
let face: Face;
let access: typeof import("../lib/access/unlock");
let image: typeof import("../lib/face/image");
let prisma: typeof import("../lib/db/prisma").prisma;

/** Motor de pruebas: reconoce como misma persona las fotos con el mismo contenido. */
function fakeEngine() {
  const faces = new Map<string, string>(); // faceId -> contenido de la foto registrada
  const engine: Engine & { faces: typeof faces } = {
    faces,
    async index(img) {
      const id = `f${faces.size + 1}`;
      faces.set(id, img.toString());
      return id;
    },
    async search(img) {
      return [...faces].filter(([, v]) => v === img.toString()).map(([id]) => id);
    },
    async remove(ids) {
      ids.forEach((id) => faces.delete(id));
    },
  };
  return engine;
}

before(async () => {
  db.push();
  face = await import("../lib/access/face");
  access = await import("../lib/access/unlock");
  image = await import("../lib/face/image");
  ({ prisma } = await import("../lib/db/prisma"));
});

after(async () => {
  await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${db.schema}" CASCADE`);
  await prisma.$disconnect();
});

beforeEach(async () => {
  for (const m of ["accessEvent", "enrollment", "charge", "asset", "device", "processedWebhook"] as const) {
    await (prisma[m] as unknown as { deleteMany(): Promise<unknown> }).deleteMany();
  }
  await prisma.device.create({ data: { id: "d", name: "d" } });
  await prisma.asset.create({
    data: {
      id: "a", name: "a", description: "a", sensitivity: "identity", priceMxn: 0.01, deviceId: "d",
      status: "awaiting_face", activeChargeId: "c", stateExpiresAt: new Date(Date.now() + 60_000),
    },
  });
  await prisma.charge.create({
    data: { id: "c", assetId: "a", holderHash: "h", amount: 0.01, concept: "x", numRef: "123456", status: "paid" },
  });
});

const photo = (s: string) => Buffer.from(s);
const assetStatus = async () => (await prisma.asset.findUniqueOrThrow({ where: { id: "a" } })).status;

test("la persona autorizada abre y su foto no se guarda", async () => {
  const engine = fakeEngine();
  await face.enrollFace({ assetId: "a", userLabel: "Ana", image: photo("ana") }, engine);
  const [row] = await prisma.enrollment.findMany();
  assert.equal(row.faceId, "f1");
  assert.ok(!JSON.stringify(row).includes("ana"));

  assert.deepEqual(await face.verifyFace({ assetId: "a", chargeId: "c", image: photo("ana") }, engine), { result: "matched" });
  assert.equal(await assetStatus(), "unlocked");
});

test("otra persona no abre y gasta un intento", async () => {
  const engine = fakeEngine();
  await face.enrollFace({ assetId: "a", userLabel: "Ana", image: photo("ana") }, engine);
  assert.deepEqual(await face.verifyFace({ assetId: "a", chargeId: "c", image: photo("luis") }, engine), {
    result: "no_match",
    attemptsLeft: 4,
  });
  assert.equal(await assetStatus(), "awaiting_face");
});

test("un rostro registrado en otro casillero no abre este", async () => {
  const engine = fakeEngine();
  await prisma.asset.create({ data: { id: "b", name: "b", description: "b", sensitivity: "identity", priceMxn: 1, deviceId: "d" } });
  await face.enrollFace({ assetId: "b", userLabel: "Luis", image: photo("luis") }, engine);
  const out = await face.verifyFace({ assetId: "a", chargeId: "c", image: photo("luis") }, engine);
  assert.equal(out.result, "no_match");
});

test("tras 5 intentos fallidos ya no se intenta más", async () => {
  const engine = fakeEngine();
  await face.enrollFace({ assetId: "a", userLabel: "Ana", image: photo("ana") }, engine);
  for (let i = 0; i < 5; i++) await face.verifyFace({ assetId: "a", chargeId: "c", image: photo("x") }, engine);
  assert.deepEqual(await face.verifyFace({ assetId: "a", chargeId: "c", image: photo("ana") }, engine), { result: "no_attempts" });
  assert.equal(await assetStatus(), "awaiting_face");
});

test("si no se pudo guardar el registro, el rostro no queda en AWS", async () => {
  const engine = fakeEngine();
  await assert.rejects(face.enrollFace({ assetId: "no-existe", userLabel: "Ana", image: photo("ana") }, engine));
  assert.equal(engine.faces.size, 0);
});

test("borrar los rostros autorizados también los quita del motor", async () => {
  const engine = fakeEngine();
  await face.enrollFace({ assetId: "a", userLabel: "Ana", image: photo("ana") }, engine);
  assert.equal(await face.removeFaces("a", engine), 1);
  assert.equal(engine.faces.size, 0);
  assert.equal(await prisma.enrollment.count(), 0);
});

test("solo se aceptan fotos JPEG de tamaño razonable", () => {
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100)]);
  assert.ok(image.parseJpeg(jpeg.toString("base64")));
  assert.ok(image.parseJpeg(`data:image/jpeg;base64,${jpeg.toString("base64")}`));
  assert.equal(image.parseJpeg(Buffer.from("no soy jpeg").toString("base64")), null);
  assert.equal(image.parseJpeg("<script>"), null);
  assert.equal(image.parseJpeg(Buffer.concat([jpeg, Buffer.alloc(image.MAX_IMAGE_BYTES)]).toString("base64")), null);
  assert.equal(image.parseJpeg(42), null);
});

test("el pago sigue exigiendo la cara antes de abrir", async () => {
  await prisma.asset.update({ where: { id: "a" }, data: { status: "awaiting_payment" } });
  await prisma.charge.update({ where: { id: "c" }, data: { status: "pending", peyQrId: "q" } });
  const outcome = await access.applyPayment({ transactionId: "t", codiQrId: "q", numRef: "123456", amount: 0.01 });
  assert.equal(outcome, "awaiting_face");
});

// --- Contra entrega ---------------------------------------------------------------------

test("bajo el umbral la entrega no pide cara; desde el umbral sí, y registra al destinatario", async () => {
  const deliveries = await import("../lib/access/deliveries");
  process.env.COD_IDENTITY_THRESHOLD_MXN = "500";
  try {
    const engine = fakeEngine();
    const small = await deliveries.createDelivery({ reference: "P-1", recipient: "Ana", amountMxn: 499.99 }, null);
    assert.equal(small.sensitivity, "none");

    await assert.rejects(deliveries.createDelivery({ reference: "P-2", recipient: "Ana", amountMxn: 500 }, engine));
    const big = await deliveries.createDelivery({ reference: "P-2", recipient: "Ana", amountMxn: 500, image: photo("ana") }, engine);
    assert.equal(big.sensitivity, "identity");
    assert.equal(await prisma.enrollment.count({ where: { assetId: big.id } }), 1);

    await assert.rejects(deliveries.createDelivery({ reference: "P-3", recipient: "Ana", amountMxn: 0 }, null));
  } finally {
    delete process.env.COD_IDENTITY_THRESHOLD_MXN;
  }
});

test("si falla registrar la cara, la entrega no queda creada", async () => {
  const deliveries = await import("../lib/access/deliveries");
  const broken: Engine = { index: async () => { throw new Error("aws caído"); }, search: async () => [], remove: async () => {} };
  const before = await prisma.asset.count();
  await assert.rejects(deliveries.createDelivery({ reference: "P", recipient: "Ana", amountMxn: 5000, image: photo("a") }, broken));
  assert.equal(await prisma.asset.count(), before);
});

test("una entrega cobrada espera al repartidor sin vencer y se cierra una sola vez", async () => {
  const deliveries = await import("../lib/access/deliveries");
  const d = await deliveries.createDelivery({ reference: "P-9", recipient: "Luis", amountMxn: 10 }, null);
  await prisma.asset.update({
    where: { id: d.id },
    data: { status: "awaiting_payment", activeChargeId: "cd", stateExpiresAt: new Date(Date.now() + 60_000) },
  });
  await prisma.charge.create({
    data: { id: "cd", assetId: d.id, holderHash: "h", amount: 10, concept: "x", numRef: "999999", peyQrId: "qd" },
  });
  assert.equal(await deliveries.completeDelivery(d.id), false); // aún sin pago

  assert.equal(await access.applyPayment({ transactionId: "td", codiQrId: "qd", numRef: "999999", amount: 10 }), "unlocked");
  const paid = await prisma.asset.findUniqueOrThrow({ where: { id: d.id } });
  assert.equal(paid.stateExpiresAt, null);
  assert.deepEqual(await access.consumeOpenings("d"), []); // sin chapa: nada que abrir

  assert.equal(await deliveries.completeDelivery(d.id), true);
  assert.equal(await deliveries.completeDelivery(d.id), false);
  assert.equal((await prisma.asset.findUniqueOrThrow({ where: { id: d.id } })).status, "delivered");
  await access.expireStale();
  assert.equal((await prisma.asset.findUniqueOrThrow({ where: { id: d.id } })).status, "delivered");
});

test("una entrega con monto alto exige la cara después del pago", async () => {
  const deliveries = await import("../lib/access/deliveries");
  const engine = fakeEngine();
  process.env.COD_IDENTITY_THRESHOLD_MXN = "5";
  try {
    const d = await deliveries.createDelivery({ reference: "P-8", recipient: "Ana", amountMxn: 10, image: photo("ana") }, engine);
    await prisma.asset.update({ where: { id: d.id }, data: { status: "awaiting_payment", activeChargeId: "ce", stateExpiresAt: new Date(Date.now() + 60_000) } });
    await prisma.charge.create({ data: { id: "ce", assetId: d.id, holderHash: "h", amount: 10, concept: "x", numRef: "888888", peyQrId: "qe" } });
    assert.equal(await access.applyPayment({ transactionId: "te", codiQrId: "qe", numRef: "888888", amount: 10 }), "awaiting_face");
    assert.equal((await face.verifyFace({ assetId: d.id, chargeId: "ce", image: photo("otra") }, engine)).result, "no_match");
    assert.equal(await deliveries.completeDelivery(d.id), false);
    assert.equal((await face.verifyFace({ assetId: d.id, chargeId: "ce", image: photo("ana") }, engine)).result, "matched");
    assert.equal(await deliveries.completeDelivery(d.id), true);
  } finally {
    delete process.env.COD_IDENTITY_THRESHOLD_MXN;
  }
});
