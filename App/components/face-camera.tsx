"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { descriptorFromVideo, loadFaceModels } from "@/lib/face/browser";

/** Cámara en vivo que entrega un descriptor facial al pulsar el botón. */
export function FaceCamera({
  action,
  disabled,
  onDescriptor,
}: {
  action: string;
  disabled?: boolean;
  onDescriptor: (descriptor: number[]) => Promise<string>;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        const video = videoRef.current;
        if (cancelled || !video) return stream.getTracks().forEach((t) => t.stop());
        video.srcObject = stream;
        await video.play();
      } catch {
        if (!cancelled) setMessage("No se pudo abrir la cámara. Concede el permiso e inténtalo de nuevo.");
        return;
      }
      try {
        await loadFaceModels();
        if (!cancelled) setReady(true);
      } catch {
        if (!cancelled) setMessage("No se pudo cargar el reconocimiento facial. Recarga la página.");
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const capture = async () => {
    if (!videoRef.current) return;
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await onDescriptor(await descriptorFromVideo(videoRef.current)));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "No se pudo analizar el rostro");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl bg-black">
        <video ref={videoRef} playsInline muted className="aspect-[4/3] w-full scale-x-[-1] object-cover" />
      </div>
      <Button onClick={capture} disabled={disabled || busy || !ready}>
        {busy ? "Analizando…" : ready ? action : "Preparando cámara…"}
      </Button>
      <p role="status" className="min-h-5 text-sm">{message}</p>
    </div>
  );
}
