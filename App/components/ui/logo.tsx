/** Símbolo de Pasele: una caja que se abre y deja salir luz. `inverse` para usarlo sobre turquesa. */
export function Logo({ className = "h-9 w-9", inverse = false }: { className?: string; inverse?: boolean }) {
  const tile = inverse ? "var(--color-surface)" : "var(--color-brand)";
  const face = inverse ? "var(--color-brand)" : "var(--color-surface)";
  const side = inverse ? "var(--color-text)" : "var(--color-brand-soft)";
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="18" fill={tile} />
      <path fill={face} d="M12 31l19 9v17l-16.5-7.8a4 4 0 0 1-2.5-3.6z" />
      <path fill={side} d="M52 31l-19 9v17l16.5-7.8a4 4 0 0 0 2.5-3.6z" />
      <path fill="var(--color-spark)" d="M12.5 29L32 20l19.5 9L32 38z" />
      <path fill={face} stroke={face} strokeWidth="2.5" strokeLinejoin="round" d="M13 17.5L32 8.5l19 9-19 9z" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight">
      <Logo inverse />
      pasele
    </span>
  );
}
