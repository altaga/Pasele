"use client";

import { useState } from "react";
import { FaceCamera } from "@/components/face-camera";
import { send } from "@/lib/utils";

export function FaceGate({ assetId, onDone }: { assetId: string; onDone: () => void }) {
  const [consent, setConsent] = useState(false);

  const verify = async (descriptor: number[]) => {
    const data = await send<{ matched: boolean; attemptsLeft?: number }>(
      `/api/assets/${assetId}/face/verify`,
      "POST",
      { descriptor },
    );
    onDone();
    return data.matched
      ? "Identidad confirmada."
      : `El rostro no coincide con una persona autorizada. Intentos restantes: ${data.attemptsLeft}.`;
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div>
        <h2 className="font-[family-name:var(--font-display)] text-xl">Confirmación facial</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          El pago ya quedó confirmado. Este casillero solo se abre para una persona autorizada.
        </p>
      </div>
      {consent ? (
        <FaceCamera action="Verificar con cámara" onDescriptor={verify} />
      ) : (
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border)] p-4 text-sm">
          <input type="checkbox" className="mt-1" onChange={(e) => setConsent(e.target.checked)} />
          <span>
            Consiento que mi rostro se analice con la cámara para verificar mi identidad. La imagen no sale de este
            equipo; solo se envía un descriptor numérico.
          </span>
        </label>
      )}
    </div>
  );
}
