"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";

type EventRow = {
  id: string;
  type: string;
  createdAt: string;
  payload: Record<string, unknown> | null;
  asset: { id: string; name: string; sensitivity: string };
  charge: {
    id: string;
    amount: number;
    status: string;
    transactionId: string | null;
  } | null;
};

const HIGHLIGHT = new Set([
  "payment_received",
  "face_required",
  "face_matched",
  "face_rejected",
  "unlocked",
]);

export function EventsBoard() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const pull = async () => {
      try {
        const res = await fetch("/api/events?limit=80", { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Error al cargar eventos");
        if (!cancelled) {
          setEvents(data.events);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Error");
        }
      }
    };
    pull();
    const id = setInterval(pull, 1500);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[...HIGHLIGHT].map((t) => (
          <Badge key={t} className="bg-[var(--surface-2)]">
            {t}
          </Badge>
        ))}
      </div>

      {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}

      {events.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--border)] p-8 text-center text-[var(--muted)]">
          Sin eventos aún. Corre la demo en /demo para llenar el war room.
        </p>
      ) : (
        <ul className="space-y-2">
          {events.map((e) => (
            <li
              key={e.id}
              className={`rounded-xl border px-4 py-3 ${
                HIGHLIGHT.has(e.type)
                  ? "border-[var(--brand)] bg-[color-mix(in_oklab,var(--brand)_10%,transparent)]"
                  : "border-[var(--border)] bg-[var(--surface)]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold">{e.type}</span>
                  <span className="text-sm text-[var(--muted)]">{e.asset.name}</span>
                </div>
                <time className="text-xs text-[var(--muted)]">
                  {new Date(e.createdAt).toLocaleTimeString("es-MX")}
                </time>
              </div>
              {e.payload ? (
                <pre className="mt-2 overflow-x-auto text-xs text-[var(--muted)]">
                  {JSON.stringify(e.payload, null, 0)}
                </pre>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
