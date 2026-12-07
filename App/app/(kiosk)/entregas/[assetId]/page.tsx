import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { KioskFlow } from "@/components/kiosk/kiosk-flow";
import { isOperator } from "@/lib/security/session";

export const metadata: Metadata = { title: "Pasele · Cobro contra entrega", robots: { index: false } };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ assetId: string }> };

/** Pantalla del repartidor: cobra el pedido y, si el monto lo exige, confirma a quien recibe. */
export default async function DeliveryPage({ params }: Props) {
  if (!(await isOperator())) redirect("/ops");
  const { assetId } = await params;
  return <KioskFlow assetId={assetId} mode="delivery" />;
}
