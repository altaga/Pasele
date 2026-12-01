/**
 * Traduce el payload de Shopify `orders/create` al contrato Pasele Connect (CreateChargeInput).
 * Shopify envía total_price como string decimal; aquí se valida moneda, tienda y monto.
 */

import {
  isRecord,
  validateCreateInput,
  ConnectError,
  type CreateChargeInput,
} from "@pasele/connect-core";

const SHOP_DOMAIN_RE = /^[a-z0-9][a-z0-9-]{0,60}\.myshopify\.com$/;

export function mapOrderCreateToCharge(payload: unknown, shopDomain: string | undefined): CreateChargeInput {
  if (!isRecord(payload)) {
    throw new ConnectError("VALIDATION", "El payload de la orden debe ser un objeto JSON");
  }

  const rawId = payload["id"];
  if (typeof rawId !== "number" && typeof rawId !== "string") {
    throw new ConnectError("VALIDATION", "La orden no trae id");
  }

  if (payload["currency"] !== "MXN") {
    throw new ConnectError(
      "VALIDATION",
      `Moneda ${String(payload["currency"])} no soportada: Pasele Connect v1 cobra MXN`,
    );
  }

  if (!shopDomain || !SHOP_DOMAIN_RE.test(shopDomain)) {
    throw new ConnectError("VALIDATION", "Dominio de tienda Shopify inválido");
  }

  const rawTotal = payload["total_price"];
  const amount = typeof rawTotal === "string" ? Number(rawTotal) : rawTotal;
  const name = typeof payload["name"] === "string" ? payload["name"] : `#${String(rawId)}`;

  return validateCreateInput({
    orderId: String(rawId),
    amount,
    concept: `Pedido ${name}`.slice(0, 40),
    shop: shopDomain,
  });
}
