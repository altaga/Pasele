import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { createTestSchema } from "./helpers";

const db = createTestSchema();

type Sim = typeof import("../lib/access/simulator");
type Access = typeof import("../lib/access/unlock");
let sim: Sim;
let access: Access;
let prisma: typeof import("../lib/db/prisma").prisma;

before(async () => {
  db.push();
  process.env.DEVICE_SECRET = "whsec_cHJ1ZWJhLXNpbXVsYWRvcg==";
  sim = await import("../lib/access/simulator");
  access = await import("../lib/access/unlock");
  ({ prisma } = await import("../lib/db/prisma"));
});

after(async () => {
  await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${db.schema}" CASCADE`);
  await prisma.$disconnect();
});

beforeEach(async () => {
  sim.resetSimulatorCache();
  await prisma.accessEvent.deleteMany();
  await prisma.charge.deleteMany();
  await prisma.deviceNonce.deleteMany();
  await prisma.rateBucket.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.device.deleteMany();
});

test("la caja simulada se crea sola, con su propia identidad", async () => {
  await sim.ensureSimulator();
  const asset = await prisma.asset.findUniqueOrThrow({ where: { id: sim.SIM_ASSET_ID } });
  assert.equal(asset.deviceId, sim.SIM_DEVICE_ID);
  assert.equal(asset.priceMxn, 0.01);
  assert.notEqual(sim.SIM_DEVICE_ID, "dev_caja_01");
});

test("la consulta firmada del simulador es aceptada por la ruta real y no abre nada sin pago", async () => {
  await sim.ensureSimulator();
  const poll = await sim.signedDevicePoll();
  assert.deepEqual(poll, { http: 200, opened: [] });
  assert.equal(await sim.lastSimOpening(), null);
});

test("un pago confirmado se entrega una sola vez y queda registrado", async () => {
  await sim.ensureSimulator();
  await prisma.asset.update({
    where: { id: sim.SIM_ASSET_ID },
    data: { status: "awaiting_payment", activeChargeId: "c", stateExpiresAt: new Date(Date.now() + 60_000) },
  });
  await prisma.charge.create({
    data: { id: "c", assetId: sim.SIM_ASSET_ID, holderHash: "h", amount: 0.01, concept: "x", numRef: "654321", peyQrId: "q" },
  });
  assert.equal(await access.applyPayment({ transactionId: "t", codiQrId: "q", numRef: "654321", amount: 0.01 }), "unlocked");

  const first = await sim.signedDevicePoll();
  assert.deepEqual(first.opened, [sim.SIM_ASSET_ID]);
  assert.deepEqual((await sim.signedDevicePoll()).opened, []); // 1 pago = 1 apertura
  assert.ok(await sim.lastSimOpening());
});

test("sin DEVICE_SECRET falla cerrado", async () => {
  const saved = process.env.DEVICE_SECRET;
  delete process.env.DEVICE_SECRET;
  try {
    assert.deepEqual(await sim.signedDevicePoll(), { http: 503, opened: [] });
  } finally {
    process.env.DEVICE_SECRET = saved;
  }
});
