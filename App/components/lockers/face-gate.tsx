"use client";

import { useState } from "react";
import { FaceCamera } from "@/components/face-camera";
import { Consent } from "@/components/ui/consent";
import { send } from "@/lib/utils";

export function FaceGate({ assetId, onDone }: { assetId: string; onDone: () => void }) {
  const [consent, setConsent] = useState(false);

  const verify = async (image: string) => {
    const data = await send<{ matched: boolean; name?: string; attemptsLeft?: number }>(
      `/api/assets/${assetId}/face/verify`,
      "POST",
      { image },
    );
    onDone();
    return data.matched
      ? `Identidad confirmada: ${data.name}.`
      : `El rostro no coincide con una persona autorizada. Intentos restantes: ${data.attemptsLeft}.`;
  };

  if (consent) return <FaceCamera action="Verificar rostro" onPhoto={verify} />;

  return (
    <Consent checked={consent} onChange={setConsent}>
      Consiento que se tome una foto de mi rostro y se compare con Amazon Rekognition para verificar mi identidad. La
      foto no se guarda.
    </Consent>
  );
}
