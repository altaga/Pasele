import { join } from "node:path";
import { readFileSync } from "node:fs";
import { validateManifest, CORE_VERSION, type ConnectorManifest } from "@pasele/connect-core";

export { verifyShopifyHmac } from "./hmac";
export { mapOrderCreateToCharge } from "./order-mapping";
export {
  ShopifyPaseleConnector,
  createShopifyConnector,
  type ShopifyConnectorConfig,
  type ShopifyConnectorOptions,
  type ShopifyProvider,
  type ShopifyWebhookRequest,
} from "./connector";

/** Carga y valida el manifiesto del conector contra el núcleo instalado. */
export function loadShopifyManifest(): ConnectorManifest {
  const raw: unknown = JSON.parse(readFileSync(join(__dirname, "..", "..", "connector.json"), "utf8"));
  return validateManifest(raw, { coreVersion: CORE_VERSION });
}
