import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b border-[var(--border)] bg-[var(--surface)]/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
        <Link href="/" className="font-[family-name:var(--font-display)] text-xl tracking-tight">
          Pasele
        </Link>
        <nav className="flex items-center gap-4 text-sm text-[var(--muted)]">
          <Link href="/casilleros" className="hover:text-[var(--foreground)]">
            Casilleros
          </Link>
          <Link href="/kiosko" className="hover:text-[var(--foreground)]">
            Quiosco
          </Link>
          <Link href="/entregas" className="hover:text-[var(--foreground)]">
            Entregas
          </Link>
          <Link href="/ops" className="hover:text-[var(--foreground)]">
            Operador
          </Link>
        </nav>
      </div>
    </header>
  );
}
