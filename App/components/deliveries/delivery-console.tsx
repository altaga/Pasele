"use client";

import { ChevronRight, ScanFace } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { FaceCamera } from "@/components/face-camera";
import { Button } from "@/components/ui/button";
import { Consent } from "@/components/ui/consent";
import { field, label } from "@/components/ui/field";
import { list, Notice, SectionTitle } from "@/components/ui/shell";
import { Status, type Tone } from "@/components/ui/status";
import { formatMxn, send } from "@/lib/utils";

type Delivery = { id: string; name: string; description: string; sensitivity: string; priceMxn: number; status: string };
type Person = { id: string; name: string };

const STATUS: Record<string, [string, Tone]> = {
  locked: ["Por cobrar", "wait"],
  awaiting_payment: ["Esperando pago", "wait"],
  awaiting_face: ["Falta confirmar a quien recibe", "wait"],
  unlocked: ["Cobrado, falta entregar", "wait"],
  delivered: ["Entregado", "ok"],
};

export function DeliveryConsole() {
  const [items, setItems] = useState<Delivery[]>([]);
  const [threshold, setThreshold] = useState<number | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [quickMxn, setQuickMxn] = useState<number | null>(null);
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
    setItems(data.deliveries);
    setThreshold(data.thresholdMxn);
    setPeople(data.people ?? []);
    setQuickMxn(data.quickMxn ?? null);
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

  const quick = async (person: Person) => {
    setBusy(true);
    setMessage(null);
    try {
      const { id } = await send<{ id: string }>("/api/deliveries", "POST", { quickFor: person.id });
      router.push(`/entregas/${id}`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "No se pudo crear la entrega.");
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {people.length > 0 && quickMxn !== null ? (
        <section aria-labelledby="quick-delivery" className="space-y-3">
          <SectionTitle id="quick-delivery">Entrega rápida</SectionTitle>
          <p className="text-sm text-muted">
            Con un rostro ya registrado: se cobra {formatMxn(quickMxn)} y se confirma su rostro, sin otra foto.
          </p>
          {people.map((person) => (
            <Button key={person.id} disabled={busy} onClick={() => quick(person)}>
              <ScanFace className="h-5 w-5" aria-hidden="true" />
              {busy ? "Creando…" : `Entrega para ${person.name}`}
            </Button>
          ))}
        </section>
      ) : null}

      <section aria-labelledby="new-delivery" className="space-y-4">
        <SectionTitle id="new-delivery">Nueva entrega</SectionTitle>
        <label className={label}>Pedido
          <input className={field} value={reference} maxLength={40} autoComplete="off" enterKeyHint="next" onChange={(e) => setReference(e.target.value)} />
        </label>
        <label className={label}>Quién recibe
          <input className={field} value={recipient} maxLength={60} autoComplete="off" enterKeyHint="next" onChange={(e) => setRecipient(e.target.value)} />
        </label>
        <label className={label}>Monto (MXN)
          <input className={field} inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        {needsFace ? (
          <div className="space-y-3">
            <Notice tone="warn">Desde {formatMxn(threshold!)} se confirma el rostro de quien recibe. Toma ahora la foto de referencia.</Notice>
            <Consent checked={consent} onChange={setConsent}>
              La persona está presente y consiente que su rostro se registre en Amazon Rekognition. La foto no se guarda.
            </Consent>
            <FaceCamera action="Crear entrega con foto" disabled={!consent || busy} onPhoto={create} />
          </div>
        ) : (
          <Button disabled={!valid || busy} onClick={() => create().catch((err) => setMessage(err instanceof Error ? err.message : "Error"))}>
            {busy ? "Creando…" : "Crear entrega"}
          </Button>
        )}
        {message ? <Notice>{message}</Notice> : null}
      </section>

      <section aria-labelledby="deliveries">
        <SectionTitle id="deliveries">Entregas</SectionTitle>
        {items.length === 0 ? (
          <p className="rounded-card border border-dashed border-control-line p-5 text-sm text-muted">Todavía no hay entregas.</p>
        ) : (
          <ul className={list}>
            {items.map((d) => {
              const [text, tone] = STATUS[d.status] ?? [d.status, "idle"];
              const row = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{d.name}</span>
                    <span className="mt-0.5 block truncate text-sm text-muted">{d.description}</span>
                    <span className="mt-2 block"><Status tone={tone}>{text}</Status></span>
                  </span>
                  <span className="text-base font-semibold">{formatMxn(d.priceMxn)}</span>
                </>
              );
              return (
                <li key={d.id}>
                  {d.status === "delivered" ? (
                    <div className="flex items-center gap-3 px-4 py-4">{row}<span className="w-5" /></div>
                  ) : (
                    <Link href={`/entregas/${d.id}`} aria-label={`Cobrar ${d.name}`} className="flex items-center gap-3 px-4 py-4 active:bg-sunken">
                      {row}
                      <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
