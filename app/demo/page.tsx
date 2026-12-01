import Link from "next/link";
import { prisma } from "@/lib/db/prisma";
import { Badge } from "@/components/ui/badge";
import { formatMxn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DemoPage() {
  const assets = await prisma.asset.findMany({
    include: { device: true },
    orderBy: { name: "asc" },
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="font-[family-name:var(--font-display)] text-4xl md:text-5xl">
        Demo en vivo
      </h1>
      <p className="mt-3 max-w-2xl text-[var(--muted)]">
        Dos casilleros. A abre solo con pago. B exige cara después del pago.
        Política: 1 pago = 1 unlock.
      </p>

      {assets.length === 0 ? (
        <p className="mt-10 rounded-xl border border-dashed border-[var(--border)] p-8 text-[var(--muted)]">
          No hay assets. Corre <code>npm run db:seed</code>.
        </p>
      ) : (
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          {assets.map((asset) => (
            <Link
              key={asset.id}
              href={`/demo/${asset.id}`}
              className="group rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 transition hover:-translate-y-0.5 hover:border-[var(--brand)]"
            >
              <div className="mb-3 flex flex-wrap gap-2">
                <Badge>status: {asset.status}</Badge>
                <Badge>sensitivity: {asset.sensitivity}</Badge>
              </div>
              <h2 className="font-[family-name:var(--font-display)] text-2xl group-hover:text-[var(--brand)]">
                {asset.name}
              </h2>
              <p className="mt-2 text-sm text-[var(--muted)]">{asset.description}</p>
              <p className="mt-4 text-sm font-medium">{formatMxn(asset.priceMxn)}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
