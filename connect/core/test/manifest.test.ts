import { test } from "node:test";
import assert from "node:assert/strict";
import { CAPABILITIES, validateManifest, type ConnectorManifest } from "../src/manifest";
import { ConnectError } from "../src/errors";
import { readManifestSchema } from "../src/manifest";

function baseManifest(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "pasele-demo-conector",
    name: "Conector de demostración",
    version: "1.0.0",
    kind: "payment",
    connect: { range: "^1.0.0" },
    capabilities: ["create-charge", "get-charge"],
    ...overrides,
  };
}

function expectConfigError(raw: unknown, fragment: string, options?: { coreVersion?: string }): void {
  assert.throws(
    () => validateManifest(raw, options),
    (error: unknown) => error instanceof ConnectError && error.code === "CONFIG" && error.message.includes(fragment),
  );
}

test("acepta un manifiesto mínimo válido", () => {
  const m: ConnectorManifest = validateManifest(baseManifest(), { coreVersion: "1.0.0" });
  assert.equal(m.id, "pasele-demo-conector");
});

test("rechaza un id con mayúsculas o espacios", () => {
  expectConfigError(baseManifest({ id: "Mi Conector" }), "Manifiesto inválido");
});

test("rechaza claves desconocidas, salvo las de extensión x-", () => {
  expectConfigError(baseManifest({ kindd: "payment" }), "Manifiesto inválido");
  const ok = validateManifest(baseManifest({ "x-equipo": "pasele" }));
  assert.equal(ok["x-equipo"], "pasele");
});

test("exige capacidades mínimas por tipo", () => {
  expectConfigError(
    baseManifest({ kind: "order-source", capabilities: ["create-charge"] }),
    "verify-webhook",
  );
  expectConfigError(
    baseManifest({ kind: "fulfillment", capabilities: ["get-charge"] }),
    "issue-unlock",
  );
});

test("rechaza egress a destinos privados o de metadatos (SSRF)", () => {
  for (const host of ["localhost", "127.0.0.1", "10.0.0.5", "192.168.1.9", "172.20.1.1", "169.254.169.254"]) {
    expectConfigError(
      baseManifest({ permissions: { egress: [host] } }),
      "destino privado",
    );
  }
  const ok = validateManifest(baseManifest({ permissions: { egress: ["*.execute-api.us-east-1.amazonaws.com"] } }));
  assert.deepEqual(ok.permissions?.egress, ["*.execute-api.us-east-1.amazonaws.com"]);
});

test("rechaza un secreto con valor en lugar de nombre", () => {
  expectConfigError(
    baseManifest({ permissions: { secrets: ["sk_live_123"] } }),
    "Manifiesto inválido",
  );
});

test("detecta incompatibilidad con la versión del núcleo", () => {
  expectConfigError(baseManifest({ connect: { range: "^2.0.0" } }), "Incompatible", { coreVersion: "1.0.0" });
});

test("el schema JSON y las constantes TypeScript describen las mismas capacidades", () => {
  const schema = readManifestSchema() as {
    properties: { capabilities: { items: { enum: string[] } } };
  };
  assert.deepEqual([...schema.properties.capabilities.items.enum].sort(), [...CAPABILITIES].sort());
});
