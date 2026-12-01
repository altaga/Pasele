/**
 * Suite de conformidad Pasele Connect v1.
 *
 * Ejecuta casos contra cualquier implementación real (backend o conector). Un caso puede:
 * - pass: el contrato se cumple;
 * - fail: el contrato se incumple (con detalle);
 * - skip: no aplica con la capacidad o el modo del backend (con motivo explícito).
 * Nunca se marca pass un caso que no se ejecutó.
 */

import { ConnectError, type ConnectErrorCode } from "./errors";
import type { Charge, FulfillmentProvider, PaymentProvider } from "./ports";
import { CONNECT_CURRENCY } from "./ports";

export type CaseStatus = "pass" | "fail" | "skip";

export interface ConformanceResult {
  readonly name: string;
  readonly status: CaseStatus;
  readonly detail?: string;
}

export interface ConformanceTarget {
  readonly payment: PaymentProvider;
  readonly fulfillment?: FulfillmentProvider;
}

export interface ConformanceOptions {
  /** Prefijo para los orderId de prueba; evita colisiones entre ejecuciones. */
  readonly orderPrefix?: string;
}

class CheckFailure extends Error {}
class CaseSkipped extends Error {}

function check(condition: boolean, message: string): asserts condition {
  if (!condition) throw new CheckFailure(message);
}

async function expectRejects(run: () => Promise<unknown>, code: ConnectErrorCode): Promise<void> {
  let threw = false;
  let caught: unknown;
  try {
    await run();
  } catch (error) {
    threw = true;
    caught = error;
  }
  check(threw, `se esperaba el error ${code} y la operación tuvo éxito`);
  check(
    caught instanceof ConnectError && caught.code === code,
    `se esperaba ${code}, se obtuvo ${caught instanceof ConnectError ? caught.code : String(caught)}`,
  );
}

interface Context {
  readonly target: ConformanceTarget;
  readonly nextOrderId: () => string;
  paid?: Charge;
  unlocked?: Charge;
}

async function createPending(ctx: Context, amount = 1.5): Promise<Charge> {
  return ctx.target.payment.createCharge({ orderId: ctx.nextOrderId(), amount, concept: "Conformidad" });
}

async function simulateOrSkip(ctx: Context, chargeId: string): Promise<Charge> {
  const { payment } = ctx.target;
  if (!payment.capabilities.includes("simulate-payment") || !payment.simulatePayment) {
    throw new CaseSkipped("el proveedor no declara la capacidad simulate-payment");
  }
  try {
    return await payment.simulatePayment(chargeId);
  } catch (error) {
    if (error instanceof ConnectError && error.code === "FORBIDDEN") {
      throw new CaseSkipped("el backend no está en modo demo (MOCK_PAYMENTS=false)");
    }
    throw error;
  }
}

async function payCharge(ctx: Context): Promise<Charge> {
  const pending = await createPending(ctx);
  return simulateOrSkip(ctx, pending.id);
}

function requireFulfillment(ctx: Context): FulfillmentProvider {
  if (!ctx.target.fulfillment) throw new CaseSkipped("el proveedor no implementa FulfillmentProvider");
  return ctx.target.fulfillment;
}

interface ConformanceCase {
  readonly name: string;
  readonly run: (ctx: Context) => Promise<void>;
}

const CASES: readonly ConformanceCase[] = [
  {
    name: "C01 crear cobro devuelve el contrato v1",
    run: async (ctx) => {
      const charge = await createPending(ctx, 1.5);
      check(charge.id.length > 0, "id vacío");
      check(charge.status === "pending", `estado ${charge.status}, se esperaba pending`);
      check(charge.amount === 1.5, `monto ${charge.amount}, se esperaba 1.5`);
      check(charge.currency === CONNECT_CURRENCY, `moneda ${charge.currency}, se esperaba MXN`);
      check(charge.qrString.length > 0, "qrString vacío");
      check(typeof charge.mock === "boolean", "mock no es booleano");
    },
  },
  {
    name: "C02 consultar cobro devuelve el mismo id y estado pending",
    run: async (ctx) => {
      const created = await createPending(ctx);
      const read = await ctx.target.payment.getCharge(created.id);
      check(read.id === created.id, "el id consultado no coincide");
      check(read.status === "pending", `estado ${read.status}, se esperaba pending`);
    },
  },
  {
    name: "C03 monto no positivo se rechaza con VALIDATION",
    run: async (ctx) => {
      await expectRejects(
        () => ctx.target.payment.createCharge({ orderId: ctx.nextOrderId(), amount: 0 }),
        "VALIDATION",
      );
    },
  },
  {
    name: "C04 cobro inexistente responde NOT_FOUND",
    run: async (ctx) => {
      await expectRejects(() => ctx.target.payment.getCharge("ch_conformidad_inexistente"), "NOT_FOUND");
    },
  },
  {
    name: "C05 desbloquear antes de pagar responde CONFLICT",
    run: async (ctx) => {
      const fulfillment = requireFulfillment(ctx);
      const pending = await createPending(ctx);
      await expectRejects(() => fulfillment.issueUnlock(pending.id), "CONFLICT");
    },
  },
  {
    name: "C06 simular pago deja el cobro en paid",
    run: async (ctx) => {
      const pending = await createPending(ctx);
      const paid = await simulateOrSkip(ctx, pending.id);
      check(paid.id === pending.id, "el id cambió al pagar");
      check(paid.status === "paid", `estado ${paid.status}, se esperaba paid`);
      ctx.paid = paid;
    },
  },
  {
    name: "C07 simular pago es idempotente",
    run: async (ctx) => {
      const paid = ctx.paid ?? (await payCharge(ctx));
      const again = await simulateOrSkip(ctx, paid.id);
      check(again.status === "paid", `estado ${again.status} tras repetir el pago`);
    },
  },
  {
    name: "C08 desbloquear un cobro pagado entrega unlockCode",
    run: async (ctx) => {
      const fulfillment = requireFulfillment(ctx);
      const paid = ctx.paid ?? (await payCharge(ctx));
      const unlocked = await fulfillment.issueUnlock(paid.id);
      check(unlocked.status === "unlocked", `estado ${unlocked.status}, se esperaba unlocked`);
      check((unlocked.unlockCode ?? "").length > 0, "unlockCode vacío");
      ctx.unlocked = unlocked;
    },
  },
  {
    name: "C09 desbloquear de nuevo devuelve el mismo código",
    run: async (ctx) => {
      const fulfillment = requireFulfillment(ctx);
      if (!ctx.unlocked) throw new CaseSkipped("requiere C08");
      const again = await fulfillment.issueUnlock(ctx.unlocked.id);
      check(again.unlockCode === ctx.unlocked.unlockCode, "el código cambió en un segundo desbloqueo");
    },
  },
  {
    name: "C10 un cobro desbloqueado se consulta como unlocked",
    run: async (ctx) => {
      if (!ctx.unlocked) throw new CaseSkipped("requiere C08");
      const read = await ctx.target.payment.getCharge(ctx.unlocked.id);
      check(read.status === "unlocked", `estado ${read.status}, se esperaba unlocked`);
    },
  },
];

export const CONFORMANCE_CASE_NAMES: readonly string[] = CASES.map((c) => c.name);

/** Ejecuta la suite completa. No lanza por fallos de casos; devuelve el reporte. */
export async function runConformance(
  target: ConformanceTarget,
  options: ConformanceOptions = {},
): Promise<ConformanceResult[]> {
  const prefix = (options.orderPrefix ?? "conf").replace(/[^A-Za-z0-9]/g, "").slice(0, 16) || "conf";
  const stamp = Date.now().toString(36);
  let counter = 0;
  const ctx: Context = {
    target,
    nextOrderId: () => `${prefix}${stamp}${(counter++).toString(36)}`,
  };

  const results: ConformanceResult[] = [];
  for (const testCase of CASES) {
    try {
      await testCase.run(ctx);
      results.push({ name: testCase.name, status: "pass" });
    } catch (error) {
      if (error instanceof CaseSkipped) {
        results.push({ name: testCase.name, status: "skip", detail: error.message });
      } else if (error instanceof CheckFailure) {
        results.push({ name: testCase.name, status: "fail", detail: error.message });
      } else {
        const message = error instanceof Error ? error.message : String(error);
        results.push({ name: testCase.name, status: "fail", detail: `error inesperado: ${message}` });
      }
    }
  }
  return results;
}

/** Lanza un error legible si algún caso falló. Los skips no cuentan como fallo, pero se reportan. */
export function assertConformance(results: readonly ConformanceResult[]): void {
  const failed = results.filter((r) => r.status === "fail");
  if (failed.length > 0) {
    const lines = failed.map((r) => `- ${r.name}: ${r.detail ?? "sin detalle"}`).join("\n");
    throw new Error(`Conformidad Pasele Connect v1 fallida:\n${lines}`);
  }
}
