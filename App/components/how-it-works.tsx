const STEPS = [
  ["Elige", "Toca la caja que quieres abrir."],
  ["Paga", "Escanea el QR CoDi con tu banco."],
  ["Pásale", "La caja se abre; si es valiosa, antes confirma tu rostro."],
];

export function HowItWorks() {
  return (
    <ol className="space-y-3 rounded-card border border-line bg-surface p-4">
      {STEPS.map(([title, text], i) => (
        <li key={title} className="flex gap-3">
          <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand text-sm font-extrabold">
            {i + 1}
          </span>
          <span className="text-sm">
            <span className="block font-bold">{title}</span>
            <span className="text-muted">{text}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
