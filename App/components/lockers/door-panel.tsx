import { cn } from "@/lib/utils";

export function DoorPanel({ open, label }: { open: boolean; label: string }) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
      <p className="mb-4 text-sm text-[var(--muted)]">Estado del acceso</p>
      <div
        role="status"
        className={cn(
          "flex min-h-36 items-center justify-center rounded-xl border-2 text-3xl font-semibold tracking-[0.2em]",
          open
            ? "border-[var(--success)] bg-[color-mix(in_oklab,var(--success)_18%,transparent)] text-[var(--success)]"
            : "border-[var(--danger)] bg-[color-mix(in_oklab,var(--danger)_12%,transparent)] text-[var(--danger)]",
        )}
      >
        {open ? "LIBERADO" : "CERRADO"}
      </div>
      <p className="mt-3 text-sm text-[var(--muted)]">{label}</p>
    </div>
  );
}
