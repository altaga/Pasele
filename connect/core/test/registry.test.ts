import { test } from "node:test";
import assert from "node:assert/strict";
import { ConnectError } from "../src/errors";
import { ConnectorRegistry } from "../src/registry";

const manifest = {
  id: "conector-registro",
  name: "Conector de registro",
  version: "1.0.0",
  kind: "payment",
  connect: { range: "^1.0.0" },
  capabilities: ["create-charge", "get-charge"],
  config: {
    type: "object",
    required: ["baseUrl"],
    additionalProperties: false,
    properties: { baseUrl: { type: "string", pattern: "^https://" } },
  },
};

test("registra, lista y crea conectores con configuración validada", () => {
  const registry = new ConnectorRegistry("1.0.0");
  registry.register(manifest, (config) => ({ received: config }));
  assert.equal(registry.has("conector-registro"), true);
  assert.equal(registry.list("payment").length, 1);
  assert.deepEqual(registry.create("conector-registro", { baseUrl: "https://api.ejemplo.mx" }), {
    received: { baseUrl: "https://api.ejemplo.mx" },
  });
});

test("rechaza configuración que no cumple el JSON Schema del manifiesto", () => {
  const registry = new ConnectorRegistry("1.0.0");
  registry.register(manifest, () => ({}));
  assert.throws(
    () => registry.create("conector-registro", { baseUrl: "http://inseguro" }),
    (e: unknown) => e instanceof ConnectError && e.code === "VALIDATION",
  );
});

test("no permite registrar dos veces el mismo id ni crear conectores no registrados", () => {
  const registry = new ConnectorRegistry("1.0.0");
  registry.register(manifest, () => ({}));
  assert.throws(() => registry.register(manifest, () => ({})), /duplicado/);
  assert.throws(
    () => registry.create("no-existe"),
    (e: unknown) => e instanceof ConnectError && e.code === "NOT_FOUND",
  );
});

test("un conector incompatible con el núcleo no se registra", () => {
  const registry = new ConnectorRegistry("1.0.0");
  assert.throws(
    () => registry.register({ ...manifest, connect: { range: "^3.0.0" } }, () => ({})),
    /Incompatible/,
  );
  assert.equal(registry.has("conector-registro"), false);
});
