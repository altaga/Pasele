import { EventsBoard } from "@/components/ops/events-board";

export default function OpsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="font-[family-name:var(--font-display)] text-4xl md:text-5xl">
        War room
      </h1>
      <p className="mt-3 max-w-2xl text-[var(--muted)]">
        Eventos en vivo: payment_received, face_required, face_matched,
        face_rejected, unlocked.
      </p>
      <div className="mt-8">
        <EventsBoard />
      </div>
    </div>
  );
}
