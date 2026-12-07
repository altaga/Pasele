const DOT = {
  ok: "bg-accent",
  wait: "bg-warn",
  bad: "bg-danger",
  idle: "bg-control-line",
};

export type Tone = keyof typeof DOT;

/** Estado con punto de color: el texto siempre dice el estado; el color solo lo refuerza. */
export function Status({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium">
      <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${DOT[tone]}`} />
      {children}
    </span>
  );
}
