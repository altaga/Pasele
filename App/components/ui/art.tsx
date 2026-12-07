/** Ilustraciones planas del objeto que se cobra: caja cerrada, abierta, con rostro, y paquete. */
const INK = "var(--color-text)";
const WHITE = "var(--color-surface)";
const BRAND = "var(--color-brand)";
const MID = "var(--color-brand-mid)";
const SPARK = "var(--color-spark)";

function Shadow() {
  return <ellipse cx="80" cy="108" rx="52" ry="7" fill={INK} opacity="0.14" />;
}

export function BoxArt({ open = false, face = false, className }: { open?: boolean; face?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden="true">
      <Shadow />
      {open ? (
        <>
          <path d="M36 52L52 18h72l-14 34z" fill={MID} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
          <path d="M40 52h72l12-12H52z" fill={INK} />
          <path d="M20 30l8 5M30 14l4 9M138 40l-9 4" stroke={SPARK} strokeWidth="5" strokeLinecap="round" />
        </>
      ) : (
        <path d="M36 44l14-14h76l-14 14z" fill={MID} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      )}
      <path d={`M112 ${open ? 52 : 44}l14-14v52l-14 16z`} fill={BRAND} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <rect x="36" y={open ? 52 : 44} width="76" height={open ? 54 : 62} rx="4" fill={WHITE} stroke={INK} strokeWidth="3" />
      {face ? (
        <g stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round">
          <path d="M60 66v-7h8M88 59h8v7M96 86v7h-8M68 93h-8v-7" />
          <path d="M71 71v3M85 71v3M71 83q7 5 14 0" />
        </g>
      ) : open ? (
        <path d="M62 79l9 9 17-18" stroke={INK} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <>
          <rect x="62" y="70" width="24" height="20" rx="4" fill={BRAND} stroke={INK} strokeWidth="3" />
          <path d="M67 70v-5a7 7 0 0 1 14 0v5" fill="none" stroke={INK} strokeWidth="3" />
          <circle cx="74" cy="80" r="3" fill={INK} />
        </>
      )}
    </svg>
  );
}

export function DeliveryArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden="true">
      <Shadow />
      <path d="M8 56h20M2 72h22M12 88h14" stroke={WHITE} strokeWidth="5" strokeLinecap="round" />
      <path d="M40 40l40-18 44 18-42 18z" fill={MID} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M40 40l42 18v48l-42-18z" fill={WHITE} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M82 58l42-18v48l-42 18z" fill={BRAND} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M60 31l43 18v16l-9 4V52L51 35z" fill={SPARK} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
}
