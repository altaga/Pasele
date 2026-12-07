import type { Metadata, Viewport } from "next";
import { KioskFlow } from "@/components/kiosk/kiosk-flow";

export const metadata: Metadata = {
  title: "Pasele · Quiosco",
  robots: { index: false },
  appleWebApp: { capable: true, title: "Pasele", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#1c1712", colorScheme: "dark" };

type Props = { params: Promise<{ assetId: string }> };

export default async function KioskPage({ params }: Props) {
  const { assetId } = await params;
  return (
    <main className="flex-1">
      <KioskFlow assetId={assetId} />
    </main>
  );
}
