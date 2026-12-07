"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { FaceCamera } from "@/components/face-camera";
import { Badge } from "@/components/ui/badge";
import { formatMxn, send } from "@/lib/utils";

type Delivery = { id: string; name: string; description: string; sensitivity: string; priceMxn: number; status: string };

const STATUS: Record<string, string> = {
  locked: "Por cobrar",
  awaiting_payment: "Esperando pago",
  awaiting_face: "Falta confirmar a quien recibe",
  unlocked: "Cobrado, falta entregar",
  delivered: "Entregado",
};

const field = "h-11 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-3";

export function DeliveryConsole() {
  const [list, setList] = useState<Delivery[]>([]);
  const [threshold, setThreshold] = useState<number | null>(null);
  const [reference, setReference] = useState("");
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [consent, setConsent] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  const load = useCallback(async () => {
    const res = await fetch("/api/deliveries", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setList(data.deliveries);
    setThreshold(data.thresholdMxn);
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const poll = setInterval(load, 4000);
    return () => {
      clearTimeout(first);
      clearInterval(poll);
    };
  }, [load]);

  const value = Number(amount);
  const valid = !!reference.trim() && !!recipient.trim() && Number.isFinite(value) && value >= 0.01;
  const needsFace = threshold !== null && valid && Math.round(value * 100) >= Math.round(threshold * 100);

  const create = async (image?: string) => {
    setBusy(true);
    try {
      const { id } = await send<{ id: string }>("/api/deliveries", "POST", {
        reference, recipient, amountMxn: value, consent, image,
      });
      setReference("");
      setRecipient("");
      setAmount("");
      setConsent(false);
      await load();
      router.push(`/entregas/${id}`);
      return "Entrega creada.";
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-10">
      <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-[family-name:var(--font-display)] text-2xl">Nueva entrega</h2>
        <label className="block text-sm">Pedido
          <input className={field} value={reference} maxLength={40} onChange={(e) => setReference(e.target.value)} />
        </label>
        <label className="block text-sm">Quién recibe
          <input className={field} value={recipient} maxLength={60} onChange={(e) => setRecipient(e.target.value)} />
        </label>
        <label className="block text-sm">Monto a cobrar (MXN)
          <input className={`${field} tabular-nums`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        {needsFace ? (
          <div className="space-y-3 rounded-xl border border-[var(--border)] p-4">
            <p className="text-sm">
              Desde {formatMxn(threshold!)} se confirma la cara de quien recibe. Toma ahora la foto de referencia.
            </p>
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>La persona está presente y consiente que su rostro se registre en Amazon Rekognition. La foto no se guarda.</span>
            </label>
            <FaceCamera action="Crear entrega con foto" disabled={!consent || busy} onPhoto={create} />
          </div>
        ) : (
          <button
            type="button"
            disabled={!valid || busy}
            onClick={() => create().catch((err) => setMessage(err instanceof Error ? err.message : "Error"))}
            className="min-h-11 rounded-md bg-[var(--brand)] px-5 font-medium text-[var(--brand-fg)] disabled:opacity-50"
          >
            Crear entrega
          </button>
        )}
        <p role="alert" className="min-h-5 text-sm text-[var(--danger)]">{message}</p>
      </section>

      <section>
        <h2 className="font-[family-name:var(--font-display)] text-2xl">Entregas</h2>
        {list.length === 0 ? (
          <p className="mt-3 text-[var(--muted)]">Todavía no hay entregas.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {list.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <div>
                  <p className="font-medium">{d.name} · <span className="tabular-nums">{formatMxn(d.priceMxn)}</span></p>
                  <p className="text-sm text-[var(--muted)]">{d.description}</p>
                  <div className="mt-2 flex gap-2">
                    <Badge>{STATUS[d.status] ?? d.status}</Badge>
                    {d.sensitivity !== "none" ? <Badge>Con verificación facial</Badge> : null}
                  </div>
                </div>
                {d.status !== "delivered" ? (
                  <Link href={`/entregas/${d.id}`} className="rounded-md border border-[var(--border)] px-4 py-2 text-sm hover:border-[var(--brand)]">
                    Cobrar
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
