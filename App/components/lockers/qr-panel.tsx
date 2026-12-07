"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QrPanel({
  value,
  caption,
  large = false,
}: {
  value: string;
  caption?: string;
  /** Quiosco: QR grande, blanco puro sobre negro para que cualquier cámara lo lea. */
  large?: boolean;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(value, {
      width: large ? 640 : 280,
      margin: large ? 2 : 1,
      color: large ? { dark: "#000000", light: "#ffffff" } : { dark: "#1a1510", light: "#f7f1e8" },
    })
      .then((url) => {
        if (!cancelled) {
          setError(null);
          setDataUrl(url);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudo renderizar el QR");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [value, large]);

  if (error) {
    return (
      <div className="rounded-xl border border-[var(--danger)] p-4 text-sm text-[var(--danger)]">
        {error}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--paper)] p-5">
      {dataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={dataUrl}
          alt="Código QR CoDi"
          className={large ? "aspect-square w-[min(78vw,52vh)] rounded-lg" : "h-64 w-64"}
        />
      ) : (
        <div className={`flex items-center justify-center ${large ? "aspect-square w-[min(78vw,52vh)]" : "h-64 w-64"} text-sm text-[var(--muted)]`}>
          Generando QR…
        </div>
      )}
      {caption ? <p className="text-center text-sm text-[var(--muted)]">{caption}</p> : null}
    </div>
  );
}
