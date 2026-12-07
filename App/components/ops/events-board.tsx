"use client";

import { useEffect, useState } from "react";
import { list } from "@/components/ui/shell";

type EventRow = {
  id: string;
  type: string;
  createdAt: string;
  payload: Record<string, unknown> | null;
  asset: { id: string; name: string };
};

const LABEL: Record<string, string> = {
  charge_created: "Cobro generado",
  payment_received: "Pago recibido",
  payment_rejected: "Pago rechazado",
  face_required: "Falta confirmar el rostro",
  face_matched: "Rostro confirmado",
  face_rejected: "Rostro no coincide",
  face_enrolled: "Persona registrada",
  face_removed: "Rostros borrados",
  unlocked: "Acceso liberado",
  opened: "Caja abierta",
  expired: "Venció el plazo",
  lock_reset: "Cierre manual",
  delivery_created: "Entrega creada",
  delivered: "Entrega completada",
};

const ALERTS = new Set(["payment_rejected", "face_rejected"]);

export function EventsBoard() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const pull = async () => {
      try {
        const res = await fetch("/api/events?limit=80", { cache: "no-store" });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data) throw new Error("load");
        if (!cancelled) {
          setEvents(data.events);
          setError(null);
        }
      } catch {
        if (!cancelled) setError("No se pudo cargar la actividad. Reintentando…");
      }
    };
    pull();
    const id = setInterval(pull, 3000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  return (
    <div className="space-y-3">
      {error ? <p role="alert" className="rounded-control bg-danger-soft px-4 py-3 text-sm font-medium text-danger">{error}</p> : null}
      {events.length === 0 ? (
        <p className="rounded-card border border-dashed border-control-line p-5 text-sm text-muted">Sin actividad todavía.</p>
      ) : (
        <ul className={list}>
          {events.slice(0, 20).map((e) => (
            <li key={e.id} className="flex items-baseline justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className={`text-sm font-semibold ${ALERTS.has(e.type) ? "text-danger" : ""}`}>{LABEL[e.type] ?? e.type}</p>
                <p className="truncate text-sm text-muted">{e.asset.name}</p>
              </div>
              <time dateTime={e.createdAt} className="shrink-0 text-sm text-muted">
                {new Date(e.createdAt).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
              </time>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
