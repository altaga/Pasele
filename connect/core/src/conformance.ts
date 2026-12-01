/**
 * Suite de conformidad Pasele Connect v1.
 *
 * Ejecuta casos contra implementaciones reales (backend o conector). Un caso puede:
 * - pass: el contrato se cumple;
 * - fail: el contrato se incumple (con detalle);
 * - skip: no se puede ejecutar sin un prerrequisito real (con motivo explícito).
 * Nunca se marca pass un caso que no se ejecutó. No existe ningún modo simulado de pago.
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
  /**
   * Cobro que el operador ya pagó con un QR CoDi real (escaneado con su banca).
   * Sin él, los casos que requieren un cobro pagado se marcan como skip con motivo.
   */
  readonly paidChargeId?: string;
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
  readonly paidChargeId?: string;
  unlocked?: Charge;
}

const NEEDS_PAID = "requiere paidChargeId: un cobro pagado con un QR CoDi real";

async function createPending(ctx: Context, amount = 1.5): Promise<Charge> {
  return ctx.target.payment.createCharge({ orderId: ctx.nextOrderId(), amount, concept: "Conformidad" });
}

/** Devuelve el cobro pagado aportado por el operador. Nunca lo paga por su cuenta. */
async function requirePaid(ctx: Context): Promise<Charge> {
  if (!ctx.paidChargeId) throw new CaseSkipped(NEEDS_PAID);
  const charge = await ctx.target.payment.getCharge(ctx.paidChargeId);
  check(
    charge.status === "paid" || charge.status === "unlocked",
    `paidChargeId está en estado ${charge.status}; se esperaba paid o unlocked`,
  );
  return charge;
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
    name: "C06 desbloquear un cobro pagado entrega unlockCode",
    run: async (ctx) => {
      const fulfillment = requireFulfillment(ctx);
      const paid = await requirePaid(ctx);
      const unlocked = await fulfillment.issueUnlock(paid.id);
      check(unlocked.status === "unlocked", `estado ${unlocked.status}, se esperaba unlocked`);
      check((unlocked.unlockCode ?? "").length > 0, "unlockCode vacío");
      ctx.unlocked = unlocked;
    },
  },
  {
    name: "C07 desbloquear de nuevo devuelve el mismo código",
    run: async (ctx) => {
      const fulfillment = requireFulfillment(ctx);
      if (!ctx.unlocked) throw new CaseSkipped("requiere C06");
      const again = await fulfillment.issueUnlock(ctx.unlocked.id);
      check(again.unlockCode === ctx.unlocked.unlockCode, "el código cambió en un segundo desbloqueo");
    },
  },
  {
    name: "C08 un cobro desbloqueado se consulta como unlocked",
    run: async (ctx) => {
      if (!ctx.unlocked) throw new CaseSkipped("requiere C06");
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
    paidChargeId: options.paidChargeId,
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
