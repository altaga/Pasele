import { OperatorConsole, OperatorLogin } from "@/components/ops/operator-console";
import { BoxArt } from "@/components/ui/art";
import { Hero, HeroText, Page } from "@/components/ui/shell";
import { isOperator } from "@/lib/security/session";

export const dynamic = "force-dynamic";

export default async function OpsPage() {
  const operator = await isOperator();
  return (
    <>
      <Hero>
        <HeroText title="Operador" art={<BoxArt face />}>
          Personas autorizadas, cierre de cajas y actividad.
        </HeroText>
      </Hero>
      <Page className="pb-28">{operator ? <OperatorConsole /> : <OperatorLogin />}</Page>
    </>
  );
}
