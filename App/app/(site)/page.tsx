import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <div className="relative overflow-hidden">
      <section className="relative mx-auto flex min-h-[calc(100vh-7rem)] max-w-6xl flex-col justify-center px-4 py-16">
        <p className="mb-4 text-sm uppercase tracking-[0.25em] text-[var(--muted)]">
          Hackatón México 2026
        </p>
        <h1 className="max-w-4xl font-[family-name:var(--font-display)] text-6xl leading-[0.95] tracking-tight md:text-8xl">
          Pasele
        </h1>
        <p className="mt-6 max-w-xl font-[family-name:var(--font-display)] text-2xl text-[var(--ink)] md:text-3xl">
          Pásale. Cara solo si importa.
        </p>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-[var(--muted)]">
          Pago CoDi para el derecho económico. Confirmación facial únicamente
          cuando el casillero guarda algo que lo merece.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link href="/casilleros">Ver casilleros</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/ops">Acceso de operador</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
