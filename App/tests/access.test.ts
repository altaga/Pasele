import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";

// Base SQLite temporal: las pruebas nunca tocan la base de la aplicación.
const dir = mkdtempSync(join(tmpdir(), "pasele-test-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replace(/\\/g, "/")}`;

type Access = typeof import("../lib/access/unlock");
let access: Access;
let prisma: typeof import("../lib/db/prisma").prisma;

before(async () => {
  execSync("npx prisma db push --skip-generate", { env: process.env, stdio: "ignore" });
  access = await import("../lib/access/unlock");
  ({ prisma } = await import("../lib/db/prisma"));
});

after(async () => {
  await prisma.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

beforeEach(async () => {
  await prisma.accessEvent.deleteMany();
  await prisma.charge.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.device.deleteMany();
  await prisma.processedWebhook.deleteMany();
  await prisma.device.create({ data: { id: "d", name: "d" } });
});

async function reserved(sensitivity = "none", expiresIn = 60_000) {
  await prisma.asset.create({
    data: {
      id: "a", name: "a", description: "a", sensitivity, priceMxn: 100, deviceId: "d",
      status: "awaiting_payment", activeChargeId: "c", stateExpiresAt: new Date(Date.now() + expiresIn),
    },
  });
  await prisma.charge.create({
    data: { id: "c", assetId: "a", holderHash: "h", amount: 100, concept: "x", numRef: "123456", peyQrId: "q" },
  });
}

const pay = (amount: number, transactionId = "t1") =>
  access.applyPayment({ transactionId, codiQrId: "q", numRef: "123456", amount });
const status = async () => (await prisma.asset.findUniqueOrThrow({ where: { id: "a" } })).status;

test("un pago incompleto no abre", async () => {
  await reserved();
  assert.equal(await pay(0.01), "amount_mismatch");
  assert.equal(await status(), "awaiting_payment");
});

test("sin aviso, la conciliación abre con el pago que confirma Pey", async () => {
  const { reconcileAsset } = await import("../lib/access/reconcile");
  const env = { PEY_API_KEY: "prueba", PEY_WEBHOOK_SECRET: "whsec_cHJ1ZWJh", PEY_API_BASE: "https://pey.test" };
  Object.assign(process.env, env);
  const real = globalThis.fetch;
  let calls = 0;
  // Pey sustituido solo dentro de la prueba.
  globalThis.fetch = (async () => {
    calls++;
    return Response.json({ items: [{ id: "tx-r", status: "PAID", amount: 100 }] });
  }) as typeof fetch;
  try {
    await reserved();
    await reconcileAsset("a", "otro");
    assert.equal(calls, 0);
    await reconcileAsset("a", "h");
    assert.equal(await status(), "unlocked");
    assert.equal(await pay(100, "tx-r"), "duplicate");
  } finally {
    globalThis.fetch = real;
    for (const k of Object.keys(env)) delete process.env[k];
  }
});

test("el pago exacto abre una sola vez", async () => {
  await reserved();
  assert.equal(await pay(100), "unlocked");
  assert.equal(await pay(100), "duplicate");
  assert.deepEqual(await access.consumeOpenings("d"), ["a"]);
  assert.deepEqual(await access.consumeOpenings("d"), []);
  assert.equal(await status(), "locked");
});

test("la apertura vencida no se entrega", async () => {
  await reserved();
  await pay(100);
  await prisma.asset.update({ where: { id: "a" }, data: { stateExpiresAt: new Date(Date.now() - 1000) } });
  assert.deepEqual(await access.consumeOpenings("d"), []);
  assert.equal(await status(), "locked");
});

test("un pago sobre un cobro vencido no abre", async () => {
  await reserved("none", -1000);
  assert.equal(await pay(100), "not_active");
  assert.equal(await status(), "locked");
});

test("un casillero sensible queda esperando la cara", async () => {
  await reserved("identity");
  assert.equal(await pay(100), "awaiting_face");
  assert.deepEqual(await access.consumeOpenings("d"), []);
  assert.equal(await access.openAfterFace("a", "otro"), false);
  assert.equal(await access.openAfterFace("a", "c"), true);
});

test("si aplicar el pago falla, el reintento no se descarta como duplicado", async () => {
  await reserved();
  await prisma.charge.create({
    data: { id: "otro", assetId: "a", holderHash: "h", amount: 1, concept: "x", numRef: "1", transactionId: "t1" },
  });
  await assert.rejects(pay(100));
  assert.equal(await prisma.processedWebhook.count(), 0);
  assert.equal(await status(), "awaiting_payment");
});
