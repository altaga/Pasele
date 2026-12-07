import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { Wordmark } from "@/components/ui/logo";
import { cn } from "@/lib/utils";

/** Cabecera turquesa igual en toda la app: marca (o volver + título) y, si hace falta, texto e ilustración. */
export function Hero({
  back,
  title,
  children,
}: {
  back?: { href: string; label: string };
  title?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="bg-brand pt-[env(safe-area-inset-top)] text-on-brand">
      <div className="mx-auto max-w-md px-5 pb-12 pt-3">
        <div className="flex min-h-11 items-center gap-3">
          {back ? (
            <>
              <Link href={back.href} aria-label={back.label} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface">
                <ChevronLeft className="h-6 w-6" aria-hidden="true" />
              </Link>
              <p className="truncate text-lg font-bold">{title}</p>
            </>
          ) : (
            <Link href="/" className="inline-flex min-h-11 items-center">
              <Wordmark />
            </Link>
          )}
        </div>
        {children}
      </div>
    </header>
  );
}

/** Texto grande de la cabecera con su ilustración al lado. */
export function HeroText({ title, children, art }: { title: string; children?: React.ReactNode; art?: React.ReactNode }) {
  return (
    <div className="mt-3 flex items-end gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="text-[1.75rem] font-extrabold leading-tight">{title}</h1>
        {children ? <p className="mt-1.5 text-sm font-medium leading-relaxed">{children}</p> : null}
      </div>
      {art ? <div className="w-32 shrink-0">{art}</div> : null}
    </div>
  );
}

/** Hoja clara montada sobre la cabecera: mismo ancho y márgenes en todas las pantallas. */
export function Page({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <main className={cn("relative -mt-7 flex flex-1 flex-col rounded-t-sheet bg-canvas", className)}>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-6">{children}</div>
    </main>
  );
}

export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5">
      <h1 className="text-2xl font-extrabold leading-tight">{title}</h1>
      {children ? <p className="mt-1.5 text-base leading-relaxed text-muted">{children}</p> : null}
    </div>
  );
}

export function SectionTitle({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="mb-3 text-lg font-bold">
      {children}
    </h2>
  );
}

/** Pares dato–valor en una tarjeta (referencia, monto, hora…). */
export function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="divide-y divide-line rounded-card border border-line bg-surface">
      {items.map(([term, value]) => (
        <div key={term} className="flex items-baseline justify-between gap-4 px-4 py-3">
          <dt className="text-sm text-muted">{term}</dt>
          <dd className="text-end text-sm font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const NOTICE = {
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
};

export function Notice({ tone = "danger", children }: { tone?: keyof typeof NOTICE; children: React.ReactNode }) {
  return <p role="alert" className={cn("rounded-control px-4 py-3 text-sm font-medium", NOTICE[tone])}>{children}</p>;
}

/** Acción principal fija abajo, en la zona del pulgar. */
export function ActionBar({ error, children }: { error?: string | null; children?: React.ReactNode }) {
  if (!error && !children) return null;
  return (
    <div className="sticky bottom-0 -mx-5 mt-auto space-y-3 bg-canvas px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
      {error ? <Notice>{error}</Notice> : null}
      {children}
    </div>
  );
}

/** Progreso del flujo: el texto dice el paso; la barra solo lo refuerza. */
export function Steps({ steps, current }: { steps: string[]; current: number }) {
  const done = current >= steps.length;
  return (
    <div className="mb-5">
      <p className="text-sm font-medium text-muted">
        {done ? "Completado" : `Paso ${current + 1} de ${steps.length} · ${steps[current]}`}
      </p>
      <div aria-hidden="true" className="mt-2 flex gap-1">
        {steps.map((step, i) => (
          <span key={step} className={cn("h-1.5 flex-1 rounded-full", i <= current ? "bg-brand" : "bg-line")} />
        ))}
      </div>
    </div>
  );
}

/** Lista agrupada: una tarjeta con filas separadas por líneas. */
export const list = "divide-y divide-line overflow-hidden rounded-card border border-line bg-surface";
