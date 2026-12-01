import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidRange, parseSemVer, satisfies } from "../src/semver";

test("parseSemVer acepta x.y.z y rechaza formas inválidas", () => {
  assert.deepEqual(parseSemVer("1.2.3"), { major: 1, minor: 2, patch: 3 });
  assert.throws(() => parseSemVer("1.2"), RangeError);
  assert.throws(() => parseSemVer("01.2.3"), RangeError);
  assert.throws(() => parseSemVer("1.2.3-beta"), RangeError);
});

test("^ permite cambios compatibles dentro de la versión mayor", () => {
  assert.equal(satisfies("1.0.0", "^1.0.0"), true);
  assert.equal(satisfies("1.9.4", "^1.0.0"), true);
  assert.equal(satisfies("2.0.0", "^1.0.0"), false);
  assert.equal(satisfies("0.9.9", "^1.0.0"), false);
});

test("^ con versión 0.x es estricto con la menor (semántica npm)", () => {
  assert.equal(satisfies("0.2.9", "^0.2.3"), true);
  assert.equal(satisfies("0.3.0", "^0.2.3"), false);
  assert.equal(satisfies("0.0.3", "^0.0.3"), true);
  assert.equal(satisfies("0.0.4", "^0.0.3"), false);
});

test("~ solo permite parches y >= es abierto hacia arriba", () => {
  assert.equal(satisfies("1.2.9", "~1.2.3"), true);
  assert.equal(satisfies("1.3.0", "~1.2.3"), false);
  assert.equal(satisfies("9.0.0", ">=1.0.0"), true);
  assert.equal(satisfies("0.9.0", ">=1.0.0"), false);
});

test("exacto y comodín", () => {
  assert.equal(satisfies("1.0.0", "1.0.0"), true);
  assert.equal(satisfies("1.0.1", "1.0.0"), false);
  assert.equal(satisfies("3.1.4", "*"), true);
});

test("rangos no soportados lanzan error en lugar de aceptar en silencio", () => {
  assert.equal(isValidRange("^1.0.0"), true);
  assert.equal(isValidRange("1.x"), false);
  assert.throws(() => satisfies("1.0.0", "||2.0.0"), RangeError);
});
