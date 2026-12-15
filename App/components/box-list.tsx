import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { prisma } from "@/lib/db/prisma";
import { expireStale } from "@/lib/access/unlock";
import { SIM_ASSET_ID } from "@/lib/access/simulator-ids";
import { BoxArt, DeliveryArt } from "@/components/ui/art";
import { Status } from "@/components/ui/status";
import { formatMxn, STATUS_LABEL, STATUS_TONE } from "@/lib/utils";

const tile = "flex h-full flex-col rounded-card border border-line bg-surface p-3 transition-transform active:scale-[0.98]";

/** Mosaicos para elegir: cada caja abre su pantalla de cobro; `delivery` agrega contra entrega. */
export async function BoxList({ delivery = false }: { delivery?: boolean }) {
  await expireStale();
  // La caja simulada tiene su propio panel en la página principal.
  const assets = await prisma.asset.findMany({ where: { kind: "locker", id: { not: SIM_ASSET_ID } }, orderBy: { name: "asc" } });
  return (
    <ul className="grid grid-cols-2 gap-3">
      {assets.map((a) => (
        <li key={a.id}>
          <Link href={`/kiosko/${a.id}`} className={tile}>
            <span className="block rounded-control bg-brand-soft px-2 pt-2">
              <BoxArt face={a.sensitivity !== "none"} className="w-full" />
            </span>
            <span className="mt-3 block font-bold leading-tight">{a.name}</span>
            <span className="mt-1 block text-sm text-muted">{a.sensitivity === "none" ? "Paga y se abre" : "Paga y muestra tu rostro"}</span>
            <span className="mt-auto flex flex-wrap items-center justify-between gap-1 pt-3">
              <span className="text-lg font-extrabold">{formatMxn(a.priceMxn)}</span>
              <Status tone={STATUS_TONE[a.status] ?? "idle"}>{STATUS_LABEL[a.status] ?? a.status}</Status>
            </span>
          </Link>
        </li>
      ))}
      {delivery ? (
        <li className="col-span-2">
          <Link href="/entregas" className="flex items-center gap-3 rounded-card border border-line bg-surface p-3 transition-transform active:scale-[0.98]">
            <span className="block w-24 shrink-0 rounded-control bg-brand p-1">
              <DeliveryArt className="w-full" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">Contra entrega</span>
              <span className="mt-0.5 block text-sm text-muted">Cobra en la puerta con CoDi</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
          </Link>
        </li>
      ) : null}
    </ul>
  );
}
