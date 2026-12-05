import { OperatorConsole, OperatorLogin } from "@/components/ops/operator-console";
import { isOperator } from "@/lib/security/session";

export const dynamic = "force-dynamic";

export default async function OpsPage() {
  const operator = await isOperator();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="font-[family-name:var(--font-display)] text-4xl md:text-5xl">Operador</h1>
      <p className="mt-3 max-w-2xl text-[var(--muted)]">
        Personas autorizadas, cierre de casilleros y registro de eventos.
      </p>
      <div className="mt-8">{operator ? <OperatorConsole /> : <OperatorLogin />}</div>
    </div>
  );
}
