import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { ConnectError } from "@pasele/connect-core";
import { verifyShopifyHmac, mapOrderCreateToCharge } from "../src/index";

const SECRET = "shpss_secreto_de_prueba";
const BODY = JSON.stringify({ id: 820982911946154500, name: "#1001", currency: "MXN", total_price: "150.00" });
const signature = (body: string) => createHmac("sha256", SECRET).update(body, "utf8").digest("base64");

test("verifyShopifyHmac acepta la firma correcta del cuerpo crudo", () => {
  assert.equal(verifyShopifyHmac(BODY, signature(BODY), SECRET), true);
});

test("verifyShopifyHmac rechaza cuerpo alterado, secreto distinto o firma ausente", () => {
  assert.equal(verifyShopifyHmac(BODY.replace("150.00", "1.00"), signature(BODY), SECRET), false);
  assert.equal(verifyShopifyHmac(BODY, signature(BODY), "otro-secreto"), false);
  assert.equal(verifyShopifyHmac(BODY, undefined, SECRET), false);
  assert.equal(verifyShopifyHmac(BODY, signature(BODY), ""), false);
});

test("mapOrderCreateToCharge produce el CreateChargeInput del contrato", () => {
  const input = mapOrderCreateToCharge(JSON.parse(BODY), "mi-tienda.myshopify.com");
  assert.deepEqual(input, {
    orderId: "820982911946154500",
    amount: 150,
    concept: "Pedido #1001",
    shop: "mi-tienda.myshopify.com",
  });
});

test("mapOrderCreateToCharge rechaza moneda distinta de MXN", () => {
  const usd = { id: 1, currency: "USD", total_price: "10.00" };
  assert.throws(() => mapOrderCreateToCharge(usd, "a.myshopify.com"), (e: unknown) => e instanceof ConnectError && e.code === "VALIDATION");
});

test("mapOrderCreateToCharge rechaza dominios que no son de Shopify", () => {
  const order = { id: 1, currency: "MXN", total_price: "10.00" };
  for (const bad of ["evil.com", "x.myshopify.com.evil.net", "", undefined, "-x.myshopify.com"]) {
    assert.throws(() => mapOrderCreateToCharge(order, bad), (e: unknown) => e instanceof ConnectError && e.code === "VALIDATION");
  }
});

test("mapOrderCreateToCharge rechaza montos con más de 2 decimales", () => {
  const order = { id: 1, currency: "MXN", total_price: "10.005" };
  assert.throws(() => mapOrderCreateToCharge(order, "a.myshopify.com"), (e: unknown) => e instanceof ConnectError && e.code === "VALIDATION");
});
