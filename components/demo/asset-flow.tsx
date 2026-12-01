"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DoorPanel } from "@/components/demo/door-panel";
import { QrPanel } from "@/components/demo/qr-panel";
import { FaceGate } from "@/components/demo/face-gate";
import { formatMxn } from "@/lib/utils";

type Charge = {
  id: string;
  status: string;
  qrString: string | null;
  amount: number;
  numRef: string;
  transactionId: string | null;
};

type Asset = {
  id: string;
  name: string;
  description: string;
  sensitivity: string;
  priceMxn: number;
  status: string;
  deviceId: string;
  enrollments: { id: string; userLabel: string }[];
  charges: Charge[];
  device: { id: string; name: string; state: string };
};

export function AssetFlow({ assetId }: { assetId: string }) {
  const [asset, setAsset] = useState<Asset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/assets/${assetId}`, { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "No se pudo cargar");
    setAsset(data.asset);
  }, [assetId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        await refresh();
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Error");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    const id = setInterval(() => {
      refresh().catch(() => undefined);
    }, 2000);
    return () => clearInterval(id);
  }, [refresh]);

  const createCharge = async () => {
    setBusy(true);
    setInfo(null);
    try {
      const res = await fetch(`/api/assets/${assetId}/charge`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo crear cobro");
      setInfo(data.message);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  };

  const mockPay = async (chargeId: string) => {
    setBusy(true);
    setInfo(null);
    try {
      const res = await fetch(`/api/charges/${chargeId}/mock-pay`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Simulación falló");
      setInfo(
        data.needsFace
          ? "Pago recibido → se requiere cara"
          : "Pago recibido → casillero abierto",
      );
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setBusy(true);
    try {
      await fetch(`/api/assets/${assetId}/reset`, { method: "POST" });
      setInfo("Flujo reiniciado (1 pago = 1 unlock).");
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <p className="text-[var(--muted)]">Cargando casillero…</p>;
  }

  if (error && !asset) {
    return (
      <div className="rounded-xl border border-[var(--danger)] p-4 text-[var(--danger)]">
        {error}
      </div>
    );
  }

  if (!asset) return null;

  const latest = asset.charges[0];
  const open = asset.status === "unlocked";
  const awaitingFace = asset.status === "awaiting_face";
  const awaitingPayment = asset.status === "awaiting_payment";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex flex-wrap gap-2">
            <Badge>status: {asset.status}</Badge>
            <Badge>sensitivity: {asset.sensitivity}</Badge>
            <Badge>{formatMxn(asset.priceMxn)}</Badge>
          </div>
          <h1 className="font-[family-name:var(--font-display)] text-3xl md:text-4xl">
            {asset.name}
          </h1>
          <p className="mt-2 max-w-2xl text-[var(--muted)]">{asset.description}</p>
        </div>
        <Button variant="outline" onClick={reset} disabled={busy}>
          Reiniciar flujo
        </Button>
      </div>

      {info ? (
        <p className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-sm">
          {info}
        </p>
      ) : null}
      {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          {(asset.status === "locked" || asset.status === "expired") && (
            <Button size="lg" onClick={createCharge} disabled={busy}>
              Generar QR CoDi
            </Button>
          )}

          {awaitingPayment && latest?.qrString ? (
            <>
              <QrPanel
                value={latest.qrString}
                caption={`Ref ${latest.numRef} · esperando pago`}
              />
              <Button
                size="lg"
                variant="secondary"
                onClick={() => mockPay(latest.id)}
                disabled={busy}
              >
                Simular pago
              </Button>
            </>
          ) : null}

          {awaitingFace ? (
            <FaceGate
              assetId={asset.id}
              hasEnrollment={asset.enrollments.length > 0}
              chargeId={latest?.id}
              onDone={refresh}
            />
          ) : null}

          {open ? (
            <p className="text-sm text-[var(--success)]">
              Acceso liberado. Política: 1 pago = 1 unlock (expira en minutos
              configurados).
            </p>
          ) : null}
        </div>

        <DoorPanel
          open={open}
          label={`${asset.device.name} · device ${asset.deviceId}`}
        />
      </div>
    </div>
  );
}
