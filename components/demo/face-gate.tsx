"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { embeddingFromVideo } from "@/lib/face/embedding";

type Props = {
  assetId: string;
  hasEnrollment: boolean;
  chargeId?: string | null;
  onDone: () => void;
};

export function FaceGate({ assetId, hasEnrollment, chargeId, onDone }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [consent, setConsent] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [enrolled, setEnrolled] = useState(hasEnrollment);

  useEffect(() => {
    setEnrolled(hasEnrollment);
  }, [hasEnrollment]);

  useEffect(() => {
    if (!consent) return;
    let stream: MediaStream | null = null;
    let cancelled = false;

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraReady(true);
        }
      } catch {
        setCameraError(
          "No se pudo abrir la cámara. Usa los botones de demo del jurado.",
        );
      }
    })();

    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [consent]);

  const enroll = useCallback(async () => {
    if (!videoRef.current || !cameraReady) return;
    setBusy(true);
    setMessage(null);
    try {
      const embedding = await embeddingFromVideo(videoRef.current);
      const res = await fetch(`/api/assets/${assetId}/face/enroll`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          embedding,
          userLabel: "Titular demo",
          consent: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Enrolamiento falló");
      setEnrolled(true);
      setMessage("Cara enrolada (solo embedding, sin foto). Ahora verifica.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Error al enrolar");
    } finally {
      setBusy(false);
    }
  }, [assetId, cameraReady]);

  const verifyLive = useCallback(async () => {
    if (!videoRef.current || !cameraReady) return;
    setBusy(true);
    setMessage(null);
    try {
      const embedding = await embeddingFromVideo(videoRef.current);
      const res = await fetch(`/api/assets/${assetId}/face/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ embedding, mode: "live", chargeId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Verificación falló");
      if (data.matched) {
        setMessage(`Match OK (score ${Number(data.score).toFixed(3)}). Abriendo…`);
        onDone();
      } else {
        setMessage(
          `No match (score ${Number(data.score).toFixed(3)} < ${data.threshold}). No abre.`,
        );
        onDone();
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Error al verificar");
    } finally {
      setBusy(false);
    }
  }, [assetId, cameraReady, chargeId, onDone]);

  const demoVerify = useCallback(
    async (mode: "demo_match" | "demo_reject") => {
      setBusy(true);
      setMessage(null);
      try {
        const res = await fetch(`/api/assets/${assetId}/face/verify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode, chargeId }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Demo falló");
        setMessage(
          mode === "demo_match"
            ? "Demo: match simulado → abre"
            : "Demo: reject simulado → no abre",
        );
        onDone();
      } catch (err) {
        setMessage(err instanceof Error ? err.message : "Error demo");
      } finally {
        setBusy(false);
      }
    },
    [assetId, chargeId, onDone],
  );

  return (
    <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div>
        <h3 className="font-[family-name:var(--font-display)] text-xl">
          Confirmación facial
        </h3>
        <p className="mt-1 text-sm text-[var(--muted)]">
          La cara nunca sustituye el pago. Solo refuerza el acceso cuando el
          contenido lo amerita. No guardamos fotos crudas — solo un embedding.
        </p>
      </div>

      {!consent ? (
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border)] p-4 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          <span>
            Consiento capturar mi rostro solo para esta demo de Pasele / Hackatón
            México 2026. Entiendo que se almacena un vector numérico, no la imagen.
          </span>
        </label>
      ) : (
        <>
          <div className="overflow-hidden rounded-xl bg-black">
            <video
              ref={videoRef}
              playsInline
              muted
              className="aspect-[4/3] w-full object-cover scale-x-[-1]"
            />
          </div>
          {cameraError ? (
            <p className="text-sm text-[var(--danger)]">{cameraError}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {!enrolled ? (
              <Button onClick={enroll} disabled={busy || !cameraReady}>
                Enrolar cara (primera vez)
              </Button>
            ) : (
              <Button onClick={verifyLive} disabled={busy || !cameraReady}>
                Verificar con cámara
              </Button>
            )}
            <Button
              variant="success"
              onClick={() => demoVerify("demo_match")}
              disabled={busy}
            >
              Simular match
            </Button>
            <Button
              variant="danger"
              onClick={() => demoVerify("demo_reject")}
              disabled={busy}
            >
              Simular reject
            </Button>
          </div>
        </>
      )}

      {message ? <p className="text-sm">{message}</p> : null}
      {busy ? <p className="text-sm text-[var(--muted)]">Procesando…</p> : null}
    </div>
  );
}
