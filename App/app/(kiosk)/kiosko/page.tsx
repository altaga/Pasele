import Link from "next/link";
import { prisma } from "@/lib/db/prisma";
import { formatMxn, SENSITIVITY_LABEL } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata = { title: "Pasele · Quiosco", robots: { index: false } };

/** Inicio de la PWA: elige qué caja atiende este celular. */
export default async function KioskIndex() {
  const assets = await prisma.asset.findMany({ where: { kind: "locker" }, orderBy: { name: "asc" } });
  return (
    <main className="flex-1 bg-[var(--ink)] px-6 py-10 text-white">
      <div className="mx-auto max-w-md">
        <h1 className="font-[family-name:var(--font-display)] text-4xl">Quiosco Pasele</h1>
        <p className="mt-3 text-white/70">Elige la caja que atiende este celular.</p>
        <ul className="mt-8 space-y-3">
          {assets.map((a) => (
            <li key={a.id}>
              <Link
                href={`/kiosko/${a.id}`}
                className="block min-h-16 rounded-2xl border border-white/20 px-5 py-4 transition-colors hover:border-[var(--brand)]"
              >
                <span className="block text-xl">{a.name}</span>
                <span className="text-sm text-white/60">
                  {formatMxn(a.priceMxn)} · {SENSITIVITY_LABEL[a.sensitivity] ?? a.sensitivity}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
