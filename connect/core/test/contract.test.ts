import { test } from "node:test";
import assert from "node:assert/strict";
import { ConnectError } from "../src/errors";
import { MAX_AMOUNT_MXN, parseCharge, validateCreateInput } from "../src/contract";

function expectValidation(fn: () => unknown): void {
  assert.throws(fn, (e: unknown) => e instanceof ConnectError && e.code === "VALIDATION");
}

test("validateCreateInput acepta una entrada correcta y normaliza vacíos", () => {
  const clean = validateCreateInput({ orderId: "ORD-1001", amount: 99.99, concept: "", shop: "tienda.myshopify.com" });
  assert.deepEqual(clean, { orderId: "ORD-1001", amount: 99.99, concept: undefined, shop: "tienda.myshopify.com" });
});

test("validateCreateInput rechaza montos inválidos", () => {
  expectValidation(() => validateCreateInput({ orderId: "1", amount: 0 }));
  expectValidation(() => validateCreateInput({ orderId: "1", amount: -5 }));
  expectValidation(() => validateCreateInput({ orderId: "1", amount: Number.NaN }));
  expectValidation(() => validateCreateInput({ orderId: "1", amount: "10" }));
  expectValidation(() => validateCreateInput({ orderId: "1", amount: 1.005 }));
  expectValidation(() => validateCreateInput({ orderId: "1", amount: MAX_AMOUNT_MXN + 1 }));
});

test("validateCreateInput rechaza orderId con caracteres peligrosos o demasiado largo", () => {
  expectValidation(() => validateCreateInput({ orderId: "1/../../x", amount: 1 }));
  expectValidation(() => validateCreateInput({ orderId: "", amount: 1 }));
  expectValidation(() => validateCreateInput({ orderId: "a".repeat(65), amount: 1 }));
});

test("parseCharge acepta alias históricos y campos extra (tolerant reader)", () => {
  const charge = parseCharge({
    chargeId: "ch_1",
    status: "unlocked",
    amount: "150.00",
    unlockToken: "ulk_abc",
    campoNuevoDelFuturo: true,
  });
  assert.equal(charge.id, "ch_1");
  assert.equal(charge.amount, 150);
  assert.equal(charge.currency, "MXN");
  assert.equal(charge.unlockCode, "ulk_abc");
  assert.equal(charge.mock, false);
  assert.equal(charge.qrString, "");
});

test("parseCharge rechaza respuestas fuera de contrato", () => {
  const mismatch = (fn: () => unknown) =>
    assert.throws(fn, (e: unknown) => e instanceof ConnectError && e.code === "CONTRACT_MISMATCH");
  mismatch(() => parseCharge("texto"));
  mismatch(() => parseCharge({ status: "pending", amount: 1 }));
  mismatch(() => parseCharge({ chargeId: "ch", status: "volando", amount: 1 }));
  mismatch(() => parseCharge({ chargeId: "ch", status: "pending", amount: "nan" }));
});
