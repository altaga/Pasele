"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FaceGate } from "@/components/lockers/face-gate";
import { QrPanel } from "@/components/lockers/qr-panel";
import { Button, buttonVariants } from "@/components/ui/button";
import { BoxArt, DeliveryArt } from "@/components/ui/art";
import { CelebrateArt, CelebrateTitle } from "@/components/ui/celebrate";
import { ActionBar, Facts, Hero, Notice, Page, PageHeader, Steps } from "@/components/ui/shell";
import { Status } from "@/components/ui/status";
import type { AssetView } from "@/lib/server/assets";
import { QR_GRACE_SECONDS } from "@/lib/server/config";
import { formatMxn, send } from "@/lib/utils";

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });

/** Segundos que se muestra «Caja abierta» antes de volver al inicio. */
const THANKS_SECONDS = 10;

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

/** Flujo de cobro (quiosco y repartidor): arriba el paso, al centro el resumen, abajo una sola acción. */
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
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.asset) {
        setError(data?.error ?? "Sin conexión con la caja. Reintentando…");
        return;
      }
      setAsset(data.asset);
      setError(null);
    } catch {
      setError("Sin conexión con la caja. Reintentando…");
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

  const back =
    mode === "delivery"
      ? { href: "/entregas", label: "Regresar" }
      : { href: "/", label: "Regresar" };

  if (!asset) {
    return (
      <Screen back={back} title="Pasele">
        {error ? <Notice tone="warn">{error}</Notice> : <p role="status" className="text-muted">Cargando…</p>}
      </Screen>
    );
  }

  const { status, mine, charge, lastPaid } = asset;
  const price = formatMxn(asset.priceMxn);
  const sinceOpened = lastPaid?.openedAt ? (now - new Date(lastPaid.openedAt).getTime()) / 1000 : null;
  const needsFace = asset.sensitivity !== "none";
  const delivery = mode === "delivery";
  // Con verificación, primero el rostro y después el pago.
  const steps = [...(needsFace ? ["Rostro"] : []), "Pago", delivery ? "Entrega" : "Apertura"];
  const payStep = needsFace ? 1 : 0;
  const last = steps.length - 1;
  const screen = { back, title: asset.name };
  const receipt = (extra: [string, React.ReactNode][] = []): [string, React.ReactNode][] => [
    ["Monto", price],
    ...(lastPaid ? ([["Referencia", <span key="ref" className="font-mono tabular-nums">{lastPaid.numRef}</span>], ["Pagado", hhmm(lastPaid.paidAt)]] as [string, React.ReactNode][]) : []),
    ...extra,
  ];

  if (status === "awaiting_payment" && mine && charge?.qrString) {
    const secondsLeft = Math.max(0, Math.round((new Date(asset.stateExpiresAt!).getTime() - QR_GRACE_SECONDS * 1000 - now) / 1000));
    return (
      <Screen {...screen}>
        <Steps steps={steps} current={payStep} />
        <PageHeader title="Escanea con tu banco">Abre la app de tu banco, elige pagar con CoDi y apunta a este código.</PageHeader>
        {asset.verifiedName ? (
          <div role="status" className="mb-4">
            <Status tone="ok">Identidad confirmada: {asset.verifiedName}</Status>
          </div>
        ) : null}
        <QrPanel value={charge.qrString} />
        <div role="status" className="mt-4 flex items-center justify-between gap-3">
          <span className="text-2xl font-bold">{price}</span>
          <Status tone="wait">
            Esperando pago ·{" "}
            <span className="tabular-nums">{Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}</span>
          </Status>
        </div>
        <ActionBar error={error}>
          <Button variant="secondary" onClick={() => act("reset")} disabled={busy}>Cancelar</Button>
        </ActionBar>
      </Screen>
    );
  }

  if (status === "awaiting_face" && mine) {
    return (
      <Screen {...screen}>
        <Steps steps={steps} current={0} />
        <PageHeader title={delivery ? "Confirma quién recibe" : "Confirma que eres tú"}>
          {delivery
            ? "Primero tomamos la foto de la persona que recibe el pedido. Si coincide, aparece el QR de pago."
            : "Primero confirmamos tu rostro. Si coincide, aparece el QR de pago."}
        </PageHeader>
        <FaceGate assetId={asset.id} onDone={refresh} />
        <ActionBar error={error} />
      </Screen>
    );
  }

  if (delivery && status === "delivered") {
    return (
      <Screen {...screen} art={<CelebrateArt kind="delivery" />}>
        <Steps steps={steps} current={steps.length} />
        <CelebrateTitle>¡Entregado!</CelebrateTitle>
        <p role="status" className="mb-4 text-muted">El cobro quedó registrado. Uno menos en la ruta.</p>
        <Facts items={receipt()} />
        <ActionBar error={error}>
          <Link href="/entregas" className={buttonVariants({ variant: "secondary" })}>Volver a las entregas</Link>
        </ActionBar>
      </Screen>
    );
  }

  if (delivery && status === "unlocked" && mine) {
    return (
      <Screen {...screen} art={<DeliveryArt />}>
        <Steps steps={steps} current={last} />
        <PageHeader title="Pago recibido">
          {needsFace ? `Quien recibe quedó confirmado${asset.verifiedName ? `: ${asset.verifiedName}` : ""}. ` : ""}Entrega el pedido y márcalo como entregado.
        </PageHeader>
        <Facts items={receipt()} />
        <ActionBar error={error}>
          <Button onClick={() => act("deliver")} disabled={busy}>{busy ? "Guardando…" : "Marcar como entregado"}</Button>
        </ActionBar>
      </Screen>
    );
  }

  if (status === "unlocked" && mine) {
    return (
      <Screen {...screen} art={<BoxArt />}>
        <Steps steps={steps} current={last} />
        <PageHeader title="Pago recibido" />
        <div role="status" className="mb-4">
          <Status tone="wait">Abriendo la caja…</Status>
        </div>
        <Facts items={receipt()} />
      </Screen>
    );
  }

  if (status === "locked" && sinceOpened !== null && sinceOpened < THANKS_SECONDS) {
    return (
      <Screen {...screen} art={<CelebrateArt />}>
        <Steps steps={steps} current={steps.length} />
        <CelebrateTitle>¡Pásale!</CelebrateTitle>
        <p role="status" className="mb-4 text-muted">
          La caja ya está abierta. Cuando termines, ciérrala con el botón central de la caja.
        </p>
        <Facts items={receipt()} />
      </Screen>
    );
  }

  if (!delivery && status === "locked" && lastPaid && !lastPaid.openedAt) {
    return (
      <Screen {...screen} art={<BoxArt />}>
        <PageHeader title="Recibimos tu pago, pero la caja no abrió">
          No se perdió. Muestra esta referencia al responsable de la caja.
        </PageHeader>
        <Facts items={receipt()} />
        <ActionBar error={error}>
          <Button variant="secondary" onClick={() => act("charge")} disabled={busy}>Hacer un pago nuevo</Button>
        </ActionBar>
      </Screen>
    );
  }

  if (status !== "locked") {
    return (
      <Screen {...screen} art={delivery ? <DeliveryArt /> : <BoxArt />}>
        <PageHeader title={delivery ? "Cobro en curso" : "Caja en uso"}>
          {delivery ? "Este pedido se está cobrando desde otro teléfono." : "Alguien más está pagando. Espera unos minutos."}
        </PageHeader>
        <Status tone="wait">{delivery ? "Cobro en curso" : "En uso"}</Status>
      </Screen>
    );
  }

  const unavailable = needsFace && !asset.hasAuthorizedFace;
  return (
    <Screen {...screen} art={delivery ? <DeliveryArt /> : <BoxArt face={needsFace} />}>
      <Steps steps={steps} current={0} />
      <PageHeader title={delivery ? "Cobra el pedido" : needsFace ? "Confirma tu rostro y paga" : "Paga y la caja se abre"}>
        {delivery ? asset.description : "Se paga con CoDi desde la app de tu banco."}
      </PageHeader>
      <Facts
        items={[
          ...(needsFace
            ? ([["Primero", delivery ? "Rostro de quien recibe" : "Rostro autorizado"]] as [string, React.ReactNode][])
            : []),
          [needsFace ? "Después" : "Pago", "CoDi"],
          ["Total", <span key="total" className="text-xl font-bold">{price}</span>],
        ]}
      />
      {unavailable ? (
        <div className="mt-4">
          <Notice tone="warn">Esta caja aún no tiene una persona autorizada registrada. Avisa al responsable.</Notice>
        </div>
      ) : null}
      <ActionBar error={error}>
        {unavailable ? null : (
          <Button onClick={() => act("charge")} disabled={busy}>
            {busy ? (needsFace ? "Preparando…" : "Generando QR…") : needsFace ? "Verificar mi rostro" : delivery ? "Cobrar con CoDi" : "Pagar con CoDi"}
          </Button>
        )}
      </ActionBar>
    </Screen>
  );
}

/** Misma cabecera y hoja que el resto de la app, sin pestañas. La ilustración muestra el estado. */
function Screen({
  back,
  title,
  art,
  children,
}: {
  back: { href: string; label: string };
  title: string;
  art?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <Hero back={back} title={title}>
        {art ? <div className="mx-auto mt-1 h-[22dvh] max-h-48 [&>svg]:h-full [&>svg]:w-full">{art}</div> : null}
      </Hero>
      <Page>{children}</Page>
    </>
  );
}
