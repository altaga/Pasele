"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/** Ancho de la foto enviada: basta para reconocer un rostro y pesa unos 60 KB. */
const PHOTO_WIDTH = 640;

/** Cámara en vivo que entrega una foto JPEG (base64) al pulsar el botón. */
export function FaceCamera({
  action,
  disabled,
  onPhoto,
}: {
  action: string;
  disabled?: boolean;
  onPhoto: (image: string) => Promise<string>;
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
      if (!cancelled) setReady(true);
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
      setMessage(await onPhoto(photoFrom(videoRef.current)));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "No se pudo verificar el rostro");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="relative mx-auto aspect-[3/4] max-h-[42dvh] overflow-hidden rounded-card bg-text">
        <video ref={videoRef} playsInline muted className="h-full w-full scale-x-[-1] object-cover" />
        {/* Guía de encuadre. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-[18%] inset-y-[14%] rounded-[50%] border-2 border-white/70" />
      </div>
      <Button onClick={capture} disabled={disabled || busy || !ready}>
        {busy ? "Analizando…" : ready ? action : "Preparando cámara…"}
      </Button>
      <p role="status" className="text-sm empty:hidden">{message}</p>
    </div>
  );
}

function photoFrom(video: HTMLVideoElement) {
  const scale = PHOTO_WIDTH / (video.videoWidth || PHOTO_WIDTH);
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_WIDTH;
  canvas.height = Math.round((video.videoHeight || 480) * scale);
  canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}
