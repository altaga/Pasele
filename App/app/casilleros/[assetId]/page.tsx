import Link from "next/link";
import { AssetFlow } from "@/components/lockers/asset-flow";

type Props = { params: Promise<{ assetId: string }> };

export default async function LockerPage({ params }: Props) {
  const { assetId } = await params;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Link href="/casilleros" className="text-sm text-[var(--muted)] hover:text-[var(--foreground)]">
        ← Volver a casilleros
      </Link>
      <div className="mt-6">
        <AssetFlow assetId={assetId} />
      </div>
    </div>
  );
}
