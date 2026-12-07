import type { Metadata } from "next";
import { KioskFlow } from "@/components/kiosk/kiosk-flow";

export const metadata: Metadata = {
  title: "Pasele · Quiosco",
  robots: { index: false },
  appleWebApp: { capable: true, title: "Pasele", statusBarStyle: "default" },
};

type Props = { params: Promise<{ assetId: string }> };

export default async function KioskPage({ params }: Props) {
  const { assetId } = await params;
  return <KioskFlow assetId={assetId} />;
}
