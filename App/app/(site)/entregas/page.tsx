import { DeliveryConsole } from "@/components/deliveries/delivery-console";
import { OperatorLogin } from "@/components/ops/operator-console";
import { DeliveryArt } from "@/components/ui/art";
import { Hero, HeroText, Page } from "@/components/ui/shell";
import { isOperator } from "@/lib/security/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pasele · Contra entrega" };

export default async function DeliveriesPage() {
  const operator = await isOperator();
  return (
    <>
      <Hero>
        <HeroText title="Contra entrega" art={<DeliveryArt />}>
          Cobra en la puerta. En montos altos se confirma quién recibe.
        </HeroText>
      </Hero>
      <Page className="pb-28">{operator ? <DeliveryConsole /> : <OperatorLogin />}</Page>
    </>
  );
}
