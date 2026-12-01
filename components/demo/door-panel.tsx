"use client";

import { cn } from "@/lib/utils";

export function DoorPanel({
  open,
  label,
}: {
  open: boolean;
  label?: string;
}) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-[var(--muted)]">Chapa / relay (simulado)</p>
        <span
          className={cn(
            "h-4 w-4 rounded-full shadow-[0_0_16px_currentColor]",
            open ? "bg-[var(--success)] text-[var(--success)]" : "bg-[var(--danger)] text-[var(--danger)]",
          )}
          aria-hidden
        />
      </div>
      <div
        className={cn(
          "flex min-h-36 items-center justify-center rounded-xl border-2 text-3xl font-semibold tracking-[0.2em] transition-all duration-500",
          open
            ? "border-[var(--success)] bg-[color-mix(in_oklab,var(--success)_18%,transparent)] text-[var(--success)]"
            : "border-[var(--danger)] bg-[color-mix(in_oklab,var(--danger)_12%,transparent)] text-[var(--danger)]",
        )}
      >
        {open ? "ABIERTO" : "CERRADO"}
      </div>
      {label ? <p className="mt-3 text-sm text-[var(--muted)]">{label}</p> : null}
    </div>
  );
}
