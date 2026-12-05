"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QrPanel({
  value,
  caption,
}: {
  value: string;
  caption?: string;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(value, {
      width: 280,
      margin: 1,
      color: { dark: "#1a1510", light: "#f7f1e8" },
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
  }, [value]);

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
        <img src={dataUrl} alt="Código QR CoDi" className="h-64 w-64" />
      ) : (
        <div className="flex h-64 w-64 items-center justify-center text-sm text-[var(--muted)]">
          Generando QR…
        </div>
      )}
      {caption ? <p className="text-center text-sm text-[var(--muted)]">{caption}</p> : null}
    </div>
  );
}
