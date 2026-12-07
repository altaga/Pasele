"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FaceGate } from "@/components/lockers/face-gate";
import { QrPanel } from "@/components/lockers/qr-panel";
import type { AssetView } from "@/lib/server/assets";
import { QR_GRACE_SECONDS } from "@/lib/server/config";
import { formatMxn, send } from "@/lib/utils";

/** Segundos que se muestra «Caja abierta» antes de volver al inicio. */
const THANKS_SECONDS = 8;

const POLL_MS = 1500;

function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const acquire = async () => {
      try {
        lock = (await navigator.wakeLock?.request("screen")) ?? null;
      } catch {
        // El navegador puede negarlo (batería baja); el quiosco sigue funcionando.
      }
    };
    const onVisible = () => document.visibilityState === "visible" && acquire();
    acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      lock?.release().catch(() => undefined);
    };
  }, []);
}

/** Pantalla de pago del quiosco: una acción por pantalla y letra legible a un metro. */
export function KioskFlow({ assetId, mode = "box" }: { assetId: string; mode?: "box" | "delivery" }) {
  const [asset, setAsset] = useState<AssetView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);

  useWakeLock();

  // Registro del service worker: solo da la pantalla de «sin conexión»; no guarda datos de pago.
  useEffect(() => {
    if (mode === "box") navigator.serviceWorker?.register("/sw.js", { scope: "/kiosko" }).catch(() => undefined);
  }, [mode]);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/assets/${assetId}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo cargar");
      setAsset(data.asset);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sin conexión");
    }
  }, [assetId]);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const poll = setInterval(refresh, POLL_MS);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const start = setTimeout(() => setNow(Date.now()), 0);
    return () => {
      clearTimeout(first);
      clearTimeout(start);
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [refresh]);

  const act = async (path: "charge" | "reset" | "deliver") => {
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
    return <Screen><p role="status" className="text-xl text-white/70">{error ?? "Cargando…"}</p></Screen>;
  }

  const { status, mine, charge, lastPaid } = asset;
  const price = formatMxn(asset.priceMxn);
  const sinceOpened = lastPaid?.openedAt ? (now - new Date(lastPaid.openedAt).getTime()) / 1000 : null;

  if (status === "awaiting_payment" && mine && charge?.qrString) {
    const secondsLeft = Math.max(0, Math.round((new Date(asset.stateExpiresAt!).getTime() - QR_GRACE_SECONDS * 1000 - now) / 1000));
    return (
      <Screen>
        <h1 className="sr-only">Pago con CoDi pendiente</h1>
        <p className="text-sm uppercase tracking-[0.2em] text-white/60">Escanea con la app de tu banco</p>
        <p className="font-[family-name:var(--font-display)] text-5xl tabular-nums">{price}</p>
        <QrPanel value={charge.qrString} large />
        <p role="status" className="text-lg tabular-nums text-white/80">
          Esperando tu pago · {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
        </p>
        <GhostButton onClick={() => act("reset")} disabled={busy}>Cancelar</GhostButton>
        <Notice error={error} />
      </Screen>
    );
  }

  if (status === "awaiting_face" && mine) {
    return (
      <Screen>
        <p className="text-sm uppercase tracking-[0.2em] text-white/60">Pago recibido</p>
        <h1 className="font-[family-name:var(--font-display)] text-4xl">Ahora confirma que eres tú</h1>
        <div className="w-full max-w-md rounded-2xl bg-[var(--paper)] p-4 text-[var(--ink)]">
          <FaceGate assetId={asset.id} onDone={refresh} />
        </div>
        <Notice error={error} />
      </Screen>
    );
  }

  if (mode === "delivery" && status === "delivered") {
    return (
      <Screen>
        <Check />
        <h1 className="font-[family-name:var(--font-display)] text-5xl">Entrega completada</h1>
        <p className="text-xl text-white/80">{asset.name} · {price} cobrados con CoDi.</p>
        <Link href="/entregas" className="min-h-12 rounded-xl border border-white/50 px-6 py-3 text-lg text-white/80">Volver a las entregas</Link>
      </Screen>
    );
  }

  if (mode === "delivery" && status === "unlocked" && mine) {
    return (
      <Screen>
        <Check />
        <h1 className="font-[family-name:var(--font-display)] text-5xl">Pago verificado</h1>
        <p role="status" className="max-w-md text-xl text-white/80">
          {asset.sensitivity !== "none" ? "La persona que recibe quedó confirmada. " : ""}Entrega el pedido {asset.name}.
        </p>
        <button
          type="button"
          onClick={() => act("deliver")}
          disabled={busy}
          className="min-h-16 w-full max-w-md rounded-2xl bg-[var(--brand)] px-8 text-2xl font-semibold text-[var(--brand-fg)] disabled:opacity-60"
        >
          {busy ? "Guardando…" : "Entregado"}
        </button>
        <Notice error={error} />
      </Screen>
    );
  }

  if (status === "unlocked" && mine) {
    return (
      <Screen>
        <Check />
        <h1 className="font-[family-name:var(--font-display)] text-5xl">Pago recibido</h1>
        <p role="status" className="text-xl text-white/80">Abriendo la caja…</p>
      </Screen>
    );
  }

  if (status === "locked" && sinceOpened !== null && sinceOpened < THANKS_SECONDS) {
    return (
      <Screen>
        <Check />
        <h1 className="font-[family-name:var(--font-display)] text-5xl">Caja abierta</h1>
        <p role="status" className="text-xl text-white/80">Gracias. Cierra la tapa al terminar.</p>
      </Screen>
    );
  }

  if (mode === "box" && status === "locked" && lastPaid && !lastPaid.openedAt) {
    return (
      <Screen>
        <h1 className="font-[family-name:var(--font-display)] text-4xl">Recibimos tu pago, pero la caja no abrió</h1>
        <p role="alert" className="max-w-md text-xl text-white/80">
          No se perdió: anota la referencia <span className="font-mono tabular-nums">{lastPaid.numRef}</span> y avisa al
          responsable.
        </p>
        <GhostButton onClick={() => act("charge")} disabled={busy}>Volver al inicio</GhostButton>
      </Screen>
    );
  }

  if (status !== "locked") {
    return (
      <Screen>
        <h1 className="font-[family-name:var(--font-display)] text-4xl">{mode === "delivery" ? "Cobro en curso" : "Caja en uso"}</h1>
        <p className="text-xl text-white/70">{mode === "delivery" ? "Este pedido se está cobrando desde otro teléfono." : "Espera unos minutos."}</p>
      </Screen>
    );
  }

  const needsFace = asset.sensitivity !== "none";
  return (
    <Screen>
      <p className="text-sm uppercase tracking-[0.2em] text-white/60">{asset.name}</p>
      <p className="font-[family-name:var(--font-display)] text-8xl tabular-nums">{price}</p>
      <p className="max-w-md text-xl text-white/80">
        {mode === "delivery"
          ? `${asset.description}. Paga con CoDi desde la app de tu banco.`
          : "Paga con CoDi desde la app de tu banco y la caja se abre."}
        {needsFace
          ? mode === "delivery"
            ? " Por el monto, después del pago se confirma la cara de quien recibe."
            : " Contiene algo valioso: después del pago confirmaremos tu cara."
          : ""}
      </p>
      {needsFace && !asset.hasAuthorizedFace ? (
        <p role="alert" className="max-w-md text-lg text-[var(--accent-on-ink)]">Aún no hay una persona autorizada registrada para esta caja.</p>
      ) : (
        <button
          type="button"
          onClick={() => act("charge")}
          disabled={busy}
          className="min-h-16 w-full max-w-md rounded-2xl bg-[var(--brand)] px-8 text-2xl font-semibold text-[var(--brand-fg)] transition-opacity disabled:opacity-60"
        >
          {busy ? "Generando QR…" : mode === "delivery" ? "Cobrar con CoDi" : "Pagar con CoDi"}
        </button>
      )}
      <Notice error={error} />
    </Screen>
  );
}

function Screen({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 on-ink bg-[var(--ink)] px-6 py-8 text-center text-white">
      {children}
    </div>
  );
}

function Notice({ error }: { error: string | null }) {
  return <p role="alert" className="min-h-6 text-base text-[var(--accent-on-ink)]">{error}</p>;
}

function GhostButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className="min-h-12 rounded-xl border border-white/50 px-6 text-lg text-white/80 disabled:opacity-60"
      {...props}
    >
      {children}
    </button>
  );
}

function Check() {
  return (
    <svg viewBox="0 0 64 64" className="h-28 w-28 text-[var(--brand)]" aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="currentColor" />
      <path d="M18 33l9 9 19-20" fill="none" stroke="var(--brand-fg)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
