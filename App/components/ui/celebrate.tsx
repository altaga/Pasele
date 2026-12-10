import { BoxArt, DeliveryArt } from "@/components/ui/art";

/** Colores del confeti: los de la marca (los tokens, nunca valores sueltos). */
const COLORS = ["var(--color-spark)", "var(--color-surface)", "var(--color-brand-mid)", "var(--color-on-brand)"];

/** Piezas fijas (sin azar): el servidor y el navegador dibujan lo mismo. */
const PIECES = Array.from({ length: 22 }, (_, i) => {
  const angle = (i / 22) * Math.PI * 2 + (i % 3) * 0.35;
  const reach = 70 + (i % 5) * 18;
  return {
    dx: `${Math.round(Math.cos(angle) * reach)}px`,
    dy: `${Math.round(Math.sin(angle) * reach * 0.8 - 30)}px`,
    rot: `${(i * 67) % 360}deg`,
    delay: `${(i % 4) * 40}ms`,
    color: COLORS[i % COLORS.length],
    wide: i % 2 === 0,
  };
});

/**
 * Ilustración de festejo para la cabecera: la caja (o el paquete) con confeti que sale disparado.
 * Solo anima transform y opacity; con «reducir movimiento» el confeti no aparece y la caja queda quieta.
 */
export function CelebrateArt({ kind = "box" }: { kind?: "box" | "delivery" }) {
  return (
    <div className="relative h-full w-full">
      <div className="pasele-pop h-full w-full [&>svg]:h-full [&>svg]:w-full">
        {kind === "delivery" ? <DeliveryArt /> : <BoxArt open />}
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
        {PIECES.map((p, i) => (
          <span
            key={i}
            className="pasele-confetti col-start-1 row-start-1 block rounded-[2px]"
            style={
              {
                "--dx": p.dx,
                "--dy": p.dy,
                "--rot": p.rot,
                animationDelay: p.delay,
                background: p.color,
                width: p.wide ? 10 : 6,
                height: p.wide ? 6 : 10,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}

/** Título grande con rebote: «¡Pásale!». */
export function CelebrateTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="pasele-pop mb-1 text-5xl font-extrabold tracking-tight text-text">{children}</h1>;
}
