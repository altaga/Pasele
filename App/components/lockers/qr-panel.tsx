"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** QR grande, negro sobre blanco puro para que cualquier cámara lo lea. */
export function QrPanel({ value }: { value: string }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(value, { width: 720, margin: 2, color: { dark: "#000000", light: "#ffffff" } })
      .then((url) => {
        if (!cancelled) {
          setError(null);
          setDataUrl(url);
        }
      })
      .catch(() => {
        if (!cancelled) setError("No se pudo mostrar el QR. Cancela e inténtalo de nuevo.");
      });
    return () => {
      cancelled = true;
    };
  }, [value]);

  if (error) return <p role="alert" className="rounded-control bg-danger-soft px-4 py-3 text-sm font-medium text-danger">{error}</p>;

  return (
    <div className="mx-auto aspect-square w-full max-w-[44dvh] rounded-card border border-line bg-white p-3">
      {dataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={dataUrl} alt="Código QR CoDi" className="h-full w-full" />
      ) : null}
    </div>
  );
}
