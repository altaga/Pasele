/**
 * Conector Shopify: recibe orders/create firmado, valida, y crea el cobro CoDi
 * a través de cualquier proveedor que cumpla Pasele Connect v1.
 */

import {
  ConnectError,
  PaseleHttpClient,
  type Charge,
  type FulfillmentProvider,
  type PaymentProvider,
} from "@pasele/connect-core";
import { verifyShopifyHmac } from "./hmac";
import { mapOrderCreateToCharge } from "./order-mapping";

export type ShopifyProvider = PaymentProvider & FulfillmentProvider;

export interface ShopifyConnectorOptions {
  readonly provider: ShopifyProvider;
  readonly webhookSecret: string;
}

export interface ShopifyWebhookRequest {
  /** Cuerpo sin parsear, tal cual llegó (la firma se calcula sobre estos bytes). */
  readonly rawBody: string;
  /** Encabezados en minúsculas o en cualquier capitalización. */
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
}

function header(headers: ShopifyWebhookRequest["headers"], name: string): string | undefined {
  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === wanted) {
      return Array.isArray(value) ? value[0] : value;
    }
  }
  return undefined;
}

export class ShopifyPaseleConnector {
  readonly id = "pasele-shopify";
  private readonly provider: ShopifyProvider;
  private readonly webhookSecret: string;

  constructor(options: ShopifyConnectorOptions) {
    if (!options.webhookSecret) {
      throw new ConnectError("CONFIG", "Falta el secreto del webhook de Shopify (SHOPIFY_WEBHOOK_SECRET)");
    }
    this.provider = options.provider;
    this.webhookSecret = options.webhookSecret;
  }

  /** Procesa orders/create: verifica firma, mapea la orden y crea el cobro. */
  async handleOrderCreate(request: ShopifyWebhookRequest): Promise<Charge> {
    const signature = header(request.headers, "x-shopify-hmac-sha256");
    if (!verifyShopifyHmac(request.rawBody, signature, this.webhookSecret)) {
      throw new ConnectError("FORBIDDEN", "Firma HMAC de Shopify inválida", { httpStatus: 401 });
    }

    const topic = header(request.headers, "x-shopify-topic");
    if (topic !== "orders/create") {
      throw new ConnectError("VALIDATION", `Tópico no soportado: ${topic ?? "(vacío)"}`, { httpStatus: 400 });
    }

    const payload = this.parseBody(request.rawBody);
    const input = mapOrderCreateToCharge(payload, header(request.headers, "x-shopify-shop-domain"));
    return this.provider.createCharge(input);
  }

  getCharge(chargeId: string): Promise<Charge> {
    return this.provider.getCharge(chargeId);
  }

  simulatePayment(chargeId: string): Promise<Charge> {
    if (!this.provider.simulatePayment) {
      throw new ConnectError("CONFIG", "El proveedor no soporta simulate-payment");
    }
    return this.provider.simulatePayment(chargeId);
  }

  issueUnlock(chargeId: string): Promise<Charge> {
    return this.provider.issueUnlock(chargeId);
  }

  private parseBody(rawBody: string): unknown {
    try {
      return JSON.parse(rawBody) as unknown;
    } catch (cause) {
      throw new ConnectError("VALIDATION", "El cuerpo del webhook no es JSON válido", { cause });
    }
  }
}

export interface ShopifyConnectorConfig {
  readonly baseUrl: string;
  readonly webhookSecret: string;
  /** Solo desarrollo local. */
  readonly allowInsecureHttp?: boolean;
}

/** Fábrica de conveniencia: cliente HTTP Pasele Connect + conector Shopify. */
export function createShopifyConnector(config: ShopifyConnectorConfig): ShopifyPaseleConnector {
  const provider = new PaseleHttpClient({
    id: "pasele-shopify",
    baseUrl: config.baseUrl,
    allowInsecureHttp: config.allowInsecureHttp === true,
  });
  return new ShopifyPaseleConnector({ provider, webhookSecret: config.webhookSecret });
}
