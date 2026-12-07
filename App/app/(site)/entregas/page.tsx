import { DeliveryConsole } from "@/components/deliveries/delivery-console";
import { OperatorLogin } from "@/components/ops/operator-console";
import { isOperator } from "@/lib/security/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pasele · Contra entrega" };

export default async function DeliveriesPage() {
  const operator = await isOperator();
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-[family-name:var(--font-display)] text-4xl md:text-5xl">Contra entrega</h1>
      <p className="mt-3 max-w-2xl text-[var(--muted)]">
        Registra un pedido, cóbralo con CoDi al entregarlo y, si el monto es alto, confirma que quien recibe es la
        persona del pedido.
      </p>
      <div className="mt-8">{operator ? <DeliveryConsole /> : <OperatorLogin />}</div>
    </div>
  );
}
