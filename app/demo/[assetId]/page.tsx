import Link from "next/link";
import { AssetFlow } from "@/components/demo/asset-flow";

type Props = { params: Promise<{ assetId: string }> };

export default async function DemoAssetPage({ params }: Props) {
  const { assetId } = await params;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Link href="/demo" className="text-sm text-[var(--muted)] hover:text-[var(--foreground)]">
        ← Volver a casilleros
      </Link>
      <div className="mt-6">
        <AssetFlow assetId={assetId} />
      </div>
    </div>
  );
}
