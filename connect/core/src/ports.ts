/**
 * Puertos del núcleo: lo que un conector de pago o de casillero debe implementar.
 * Los tipos son el contrato en TypeScript; el contrato HTTP está en spec/openapi.yaml.
 */

import type { Capability } from "./manifest";

export const CONNECT_CURRENCY = "MXN" as const;

export type ChargeStatus = "pending" | "paid" | "unlocked";

export interface Charge {
  readonly id: string;
  readonly status: ChargeStatus;
  /** Pesos MXN, no centavos. */
  readonly amount: number;
  readonly currency: typeof CONNECT_CURRENCY;
  readonly qrString: string;
  /** true cuando el backend corre en modo demo (sin pago real). */
  readonly mock: boolean;
  readonly orderId?: string;
  readonly numRef?: string;
  readonly unlockCode?: string;
}

export interface CreateChargeInput {
  readonly orderId: string;
  readonly amount: number;
  readonly concept?: string;
  readonly shop?: string;
}

export interface PaymentProvider {
  readonly id: string;
  readonly capabilities: readonly Capability[];
  createCharge(input: CreateChargeInput): Promise<Charge>;
  getCharge(chargeId: string): Promise<Charge>;
  /** Solo presente si capabilities incluye "simulate-payment". */
  simulatePayment?(chargeId: string): Promise<Charge>;
}

export interface FulfillmentProvider {
  /** Emite (o devuelve, si ya existe) el código de casillero de un cobro pagado. */
  issueUnlock(chargeId: string): Promise<Charge>;
}
