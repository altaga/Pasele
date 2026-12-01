import { test } from "node:test";
import assert from "node:assert/strict";
import { CONFORMANCE_CASE_NAMES, assertConformance, runConformance } from "../src/conformance";
import { PaseleHttpClient } from "../src/http-client";

/**
 * Conformidad solo contra un backend real (PASELE_CONNECT_URL).
 * Sin backend, la prueba se omite explícitamente; nunca se simula el backend.
 */

const LIVE_URL = process.env["PASELE_CONNECT_URL"];
const LIVE_SKIP = LIVE_URL ? false : "define PASELE_CONNECT_URL con un backend real";

const PAID_CHARGE_ID = process.env["PASELE_PAID_CHARGE_ID"];

test("la suite declara 8 casos con identificadores únicos", () => {
  assert.equal(CONFORMANCE_CASE_NAMES.length, 8);
  assert.equal(new Set(CONFORMANCE_CASE_NAMES).size, CONFORMANCE_CASE_NAMES.length);
});

test("conformidad Pasele Connect v1 contra el backend real", { skip: LIVE_SKIP, timeout: 120_000 }, async () => {
  const client = new PaseleHttpClient({ baseUrl: LIVE_URL ?? "", allowInsecureHttp: true });
  const results = await runConformance(
    { payment: client, fulfillment: client },
    { orderPrefix: "corelive", paidChargeId: PAID_CHARGE_ID },
  );
  for (const r of results) {
    console.log(`${r.status.toUpperCase().padEnd(5)} ${r.name}${r.detail ? ` — ${r.detail}` : ""}`);
  }
  assertConformance(results);
});
