import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server, type Socket } from "node:net";
import type { AddressInfo } from "node:net";
import { ConnectError } from "../src/errors";
import { PaseleHttpClient } from "../src/http-client";

/**
 * Sin dobles de prueba: todo se ejecuta contra sockets reales.
 * - Puerto cerrado real -> UNAVAILABLE.
 * - Socket TCP real que acepta y nunca responde -> TIMEOUT.
 * - Backend real Pasele Connect (PASELE_CONNECT_URL) -> casos de contrato.
 */

const LIVE_URL = process.env["PASELE_CONNECT_URL"];
const LIVE_SKIP = LIVE_URL ? false : "define PASELE_CONNECT_URL con un backend real (p. ej. http://127.0.0.1:4101)";

test("rechaza http sin allowInsecureHttp y URLs con credenciales o query", () => {
  assert.throws(() => new PaseleHttpClient({ baseUrl: "http://x.mx" }), (e: unknown) => e instanceof ConnectError && e.code === "CONFIG");
  assert.throws(() => new PaseleHttpClient({ baseUrl: "https://u:p@x.mx" }), /credenciales/);
  assert.throws(() => new PaseleHttpClient({ baseUrl: "https://x.mx/?a=1" }), /query/);
});

test("valida la entrada antes de tocar la red (aunque el backend esté caído)", async () => {
  const dead = new PaseleHttpClient({ baseUrl: "http://127.0.0.1:9", allowInsecureHttp: true, timeoutMs: 1000 });
  await assert.rejects(
    dead.createCharge({ orderId: "x", amount: -1 }),
    (e: unknown) => e instanceof ConnectError && e.code === "VALIDATION",
  );
});

test("un puerto sin servicio es UNAVAILABLE y reintentable", async () => {
  const dead = new PaseleHttpClient({ baseUrl: "http://127.0.0.1:9", allowInsecureHttp: true, timeoutMs: 2000 });
  await assert.rejects(dead.getCharge("ch_1"), (e: unknown) => {
    return e instanceof ConnectError && e.code === "UNAVAILABLE" && e.retryable;
  });
});

test("un servicio real que acepta la conexión y nunca responde produce TIMEOUT", async () => {
  // Servidor TCP real: acepta, consume lo que llegue y jamás responde HTTP.
  const sockets = new Set<Socket>();
  const stall: Server = createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => undefined);
    socket.on("close", () => sockets.delete(socket));
    socket.resume();
  });
  await new Promise<void>((resolve) => stall.listen(0, "127.0.0.1", resolve));
  const { port } = stall.address() as AddressInfo;
  try {
    const client = new PaseleHttpClient({ baseUrl: `http://127.0.0.1:${port}`, allowInsecureHttp: true, timeoutMs: 300 });
    await assert.rejects(client.getCharge("ch_1"), (e: unknown) => e instanceof ConnectError && e.code === "TIMEOUT");
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve) => stall.close(() => resolve()));
  }
});

test("contrato real: crear cobro devuelve pending con QR", { skip: LIVE_SKIP, timeout: 30_000 }, async () => {
  const client = new PaseleHttpClient({ baseUrl: LIVE_URL ?? "", allowInsecureHttp: true });
  const charge = await client.createCharge({ orderId: `ORD-${Date.now()}`, amount: 10 });
  assert.equal(charge.status, "pending");
  assert.equal(charge.amount, 10);
  assert.equal(charge.currency, "MXN");
  assert.ok(charge.qrString.length > 0);
});

test("contrato real: cobro inexistente responde NOT_FOUND", { skip: LIVE_SKIP, timeout: 30_000 }, async () => {
  const client = new PaseleHttpClient({ baseUrl: LIVE_URL ?? "", allowInsecureHttp: true });
  await assert.rejects(
    client.getCharge("ch_no_existe_conformidad"),
    (e: unknown) => e instanceof ConnectError && e.code === "NOT_FOUND" && e.httpStatus === 404,
  );
});
