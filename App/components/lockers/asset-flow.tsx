"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DoorPanel } from "@/components/lockers/door-panel";
import { QrPanel } from "@/components/lockers/qr-panel";
import { FaceGate } from "@/components/lockers/face-gate";
import type { AssetView } from "@/lib/server/assets";
import { formatMxn, send, SENSITIVITY_LABEL, STATUS_LABEL } from "@/lib/utils";

export function AssetFlow({ assetId }: { assetId: string }) {
  const [asset, setAsset] = useState<AssetView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/assets/${assetId}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo cargar");
      setAsset(data.asset);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "No se pudo cargar");
    }
  }, [assetId]);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const id = setInterval(refresh, 2000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [refresh]);

  const act = async (path: string) => {
    setBusy(true);
    setError(null);
    try {
      await send(`/api/assets/${assetId}/${path}`, "POST");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  };

  if (!asset) {
    return <p role="status" className="text-[var(--muted)]">{loadError ?? "Cargando casillero…"}</p>;
  }

  const { status, mine, charge } = asset;
  const needsAuthorized = asset.sensitivity !== "none" && !asset.hasAuthorizedFace;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex flex-wrap gap-2">
            <Badge>{STATUS_LABEL[status] ?? status}</Badge>
            <Badge>{SENSITIVITY_LABEL[asset.sensitivity] ?? asset.sensitivity}</Badge>
            <Badge>{formatMxn(asset.priceMxn)}</Badge>
          </div>
          <h1 className="font-[family-name:var(--font-display)] text-3xl md:text-4xl">{asset.name}</h1>
          <p className="mt-2 max-w-2xl text-[var(--muted)]">{asset.description}</p>
        </div>
        {mine ? (
          <Button variant="outline" onClick={() => act("reset")} disabled={busy}>
            {status === "awaiting_payment" ? "Cancelar cobro" : "Terminar y cerrar"}
          </Button>
        ) : null}
      </div>

      <p role="alert" className="text-sm text-[var(--danger)]">{error ?? loadError}</p>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          {status === "locked" && !needsAuthorized ? (
            <Button size="lg" onClick={() => act("charge")} disabled={busy}>
              Generar QR CoDi
            </Button>
          ) : null}
          {status === "locked" && needsAuthorized ? (
            <p className="text-sm">Este casillero aún no tiene una persona autorizada registrada. Acude con el operador.</p>
          ) : null}
          {status !== "locked" && !mine ? <p className="text-sm">Este casillero está ocupado.</p> : null}
          {mine && status === "awaiting_payment" && charge?.qrString ? (
            <QrPanel value={charge.qrString} caption={`Ref ${charge.numRef} · esperando pago CoDi`} />
          ) : null}
          {mine && status === "awaiting_face" ? <FaceGate assetId={asset.id} onDone={refresh} /> : null}
          {mine && status === "unlocked" ? (
            <p className="text-sm text-[var(--success)]">
              Acceso liberado hasta las {new Date(asset.stateExpiresAt!).toLocaleTimeString("es-MX")}. Un pago permite una
              apertura.
            </p>
          ) : null}
        </div>
        <DoorPanel open={status === "unlocked"} label={asset.device ?? ""} />
      </div>
    </div>
  );
}
