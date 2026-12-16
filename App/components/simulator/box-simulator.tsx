"use client";

import { ArrowUpRight, Check } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { QrPanel } from "@/components/lockers/qr-panel";
import { Button } from "@/components/ui/button";
import { SIM_ASSET_ID } from "@/lib/access/simulator-ids";
import type { AssetView } from "@/lib/server/assets";
import { QR_GRACE_SECONDS } from "@/lib/server/config";
import { formatMxn, send } from "@/lib/utils";
import { describePoll, drawFrame, H, W, type Net, type Scene } from "./core2-screen";

/**
 * Caja Pasele simulada: la misma lógica del firmware (Firmware/caja-core2) corriendo en la página.
 * Consulta a Pasele cada 3 s (la firma la pone el servidor, nunca el navegador) y se abre cuando se confirma un pago.
 */

// Mismos valores que Firmware/caja-core2/include/config.h.
const SERVO_OPEN_DEG = 12;
const SERVO_CLOSED_DEG = 35;
const SERVO_STEP_MS = 35;
const SERVO_SETTLE_MS = 300;
const POLL_MS = 3000;
const STALE_MS = 60_000;
const TAP_WINDOW_MS = 1500;
const MAINTENANCE_TAPS = 5;
const FRESH_OPENING_MS = 20_000;

type LockState = "closed" | "open" | "manual" | "closing";

type SimResponse = {
  http: number;
  serverTime: string;
  deviceId: string;
  fwVersion: string;
  status: string;
  lastOpenedAt: string | null;
};

type Device = {
  net: Net;
  lock: LockState;
  servo: number;
  target: number;
  lastStep: number;
  arrivedAt: number;
  everReady: boolean;
  readySince: number;
  details: boolean;
  detailsSince: number;
  taps: number;
  lastTap: number;
  openCount: number;
  lastOpenAt: Date | null;
  seenOpened: string | null | undefined;
  deviceId: string;
  fw: string;
  scene: Scene;
  sceneSince: number;
  lastDraw: number;
};

const newDevice = (): Device => ({
  net: { wifi: true, ssid: "tu conexión", timeOk: false, mqtt: false, lastHttp: 0, lastPollAt: 0 },
  lock: "closed",
  servo: SERVO_CLOSED_DEG,
  target: SERVO_CLOSED_DEG,
  lastStep: 0,
  arrivedAt: 0,
  everReady: false,
  readySince: 0,
  details: false,
  detailsSince: 0,
  taps: 0,
  lastTap: 0,
  openCount: 0,
  lastOpenAt: null,
  seenOpened: undefined,
  deviceId: "dev_simulador",
  fw: "0.2.16",
  scene: "boot",
  sceneSince: 0,
  lastDraw: 0,
});

const FRAME_EVERY: Record<Scene, number> = { opening: 33, details: 400, boot: 66, ready: 150, degraded: 150 };

const STATUS_NOTE: Record<string, string> = {
  locked: "Disponible",
  awaiting_payment: "Esperando pago",
  awaiting_face: "Esperando verificación",
  unlocked: "Pago recibido, la caja va a abrir",
};

const HOLDER_POLL_MS = 1500;

const STEPS = [
  ["01", "Pagas $0.01", "QR CoDi creado con la API de Pey"],
  ["02", "Pey confirma", "Webhook firmado y monto exacto"],
  ["03", "La caja se abre", "Una sola vez, tras una consulta firmada"],
] as const;

const stamp = () => new Date().toLocaleTimeString("es-MX", { hour12: false });

export function BoxSimulator() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dev = useRef<Device>(newDevice());
  const [servo, setServo] = useState(SERVO_CLOSED_DEG);
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState(false);
  const [online, setOnline] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [view, setView] = useState<AssetView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clock, setClock] = useState(0);

  // Lo que ve quien paga: su QR, si Pey ya confirmó y si la caja llegó a abrirse.
  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/assets/${SIM_ASSET_ID}`, { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.asset) setView(data.asset as AssetView);
    } catch {
      // Sin red: la pantalla de la caja ya lo dice.
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const poll = setInterval(() => !document.hidden && refresh(), HOLDER_POLL_MS);
    const tick = setInterval(() => setClock(Date.now()), 1000);
    return () => {
      clearTimeout(first);
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [refresh]);

  const act = async (path: "charge" | "reset") => {
    setBusy(true);
    setError(null);
    try {
      await send(`/api/assets/${SIM_ASSET_ID}/${path}`, "POST");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo completar la operación");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const d = dev.current;
    const t0 = performance.now();
    const uptime = () => performance.now() - t0;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const say = (line: string) => setLog((l) => [...l.slice(-7), `${stamp()} ${line}`]);
    say(`Caja Pasele v${d.fw} (simulada)`);

    const lockOpen = () => {
      if (d.lock === "manual" || d.lock === "open") return;
      d.lock = "open";
      d.target = SERVO_OPEN_DEG;
      d.lastStep = uptime();
      d.arrivedAt = 0;
    };
    const goClosed = () => {
      d.lock = "closing";
      d.target = SERVO_CLOSED_DEG;
      d.lastStep = uptime();
      d.arrivedAt = 0;
    };

    // ---- Consulta firmada a Pasele (la firma la pone el servidor) ----
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      let http = -1;
      try {
        const res = await fetch("/api/simulador", { method: "POST", headers: { "x-pasele-csrf": "1" }, cache: "no-store" });
        if (res.ok) {
          const json = (await res.json()) as SimResponse;
          http = json.http;
          d.net.timeOk = true;
          d.deviceId = json.deviceId;
          d.fw = json.fwVersion;
          setNote(STATUS_NOTE[json.status] ?? null);
          const opened = json.lastOpenedAt;
          const fresh = opened && Date.parse(json.serverTime) - Date.parse(opened) < FRESH_OPENING_MS;
          if (d.seenOpened === undefined) {
            d.seenOpened = opened;
            if (fresh) {
              d.openCount++;
              d.lastOpenAt = new Date(opened);
              lockOpen();
              say("[caja] abriendo");
            }
          } else if (opened && opened !== d.seenOpened) {
            d.seenOpened = opened;
            d.openCount++;
            d.lastOpenAt = new Date(opened);
            lockOpen();
            say("[caja] abriendo");
          }
        } else {
          http = res.status === 429 || res.status === 503 ? res.status : -2;
        }
      } catch {
        http = -1;
      }
      if (http !== d.net.lastHttp) say(`[pasele] consulta firmada: ${describePoll(http)}`);
      d.net.lastHttp = http;
      d.net.lastPollAt = uptime();
    };
    const loop = async () => {
      if (stop) return;
      if (!document.hidden) await poll();
      if (!stop) timer = setTimeout(loop, POLL_MS);
    };
    void loop();
    const onVisible = () => {
      if (!document.hidden) {
        clearTimeout(timer);
        void loop();
      }
    };
    const setNet = () => {
      d.net.wifi = navigator.onLine;
      setOnline(navigator.onLine);
    };
    setNet();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", setNet);
    window.addEventListener("offline", setNet);

    // ---- Botones físicos (los dispara la interfaz) ----
    const press = (e: Event) => {
      const which = (e as CustomEvent<"left" | "center" | "right">).detail;
      const now = uptime();
      if (which === "left" || which === "right") {
        d.details = !d.details;
        d.detailsSince = now;
        return;
      }
      if (d.lock === "open") {
        goClosed();
        say("[caja] cerrada con el botón central");
        return;
      }
      if (d.taps && now - d.lastTap > TAP_WINDOW_MS) d.taps = 0;
      d.taps++;
      d.lastTap = now;
      if (d.taps < MAINTENANCE_TAPS) return;
      d.taps = 0;
      if (d.lock === "manual") goClosed();
      else {
        d.lock = "manual";
        d.target = SERVO_OPEN_DEG;
        d.lastStep = uptime();
        d.arrivedAt = 0;
      }
      say(`[caja] llave de mantenimiento: ${d.lock === "manual" ? "abierta" : "cerrando"}`);
    };
    window.addEventListener("pasele-sim-button", press);

    // ---- Pantalla y servo ----
    const canvas = canvasRef.current;
    const g = canvas?.getContext("2d");
    if (canvas && g) {
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      g.scale(dpr, dpr);
    }
    let raf = 0;
    const tick = () => {
      const now = uptime();
      // Servo: un grado cada SERVO_STEP_MS, nunca fuera del rango abierta–cerrada.
      // Si el navegador frena los cuadros (pestaña en segundo plano), se recuperan los pasos atrasados.
      while (d.servo !== d.target && now - d.lastStep >= SERVO_STEP_MS) {
        d.lastStep += SERVO_STEP_MS;
        d.servo += d.target > d.servo ? 1 : -1;
        setServo(d.servo);
        if (d.servo === d.target) d.arrivedAt = now || 1;
      }
      if (d.lock === "closing" && d.servo === d.target && d.arrivedAt && now - d.arrivedAt >= SERVO_SETTLE_MS) d.lock = "closed";
      setOpen((v) => (v !== (d.lock !== "closed") ? d.lock !== "closed" : v));
      setManual((v) => (v !== (d.lock === "manual") ? d.lock === "manual" : v));

      const n = d.net;
      if (!d.everReady && n.wifi && n.timeOk && n.lastHttp === 200) {
        d.everReady = true;
        d.readySince = now;
      }
      if (d.details && now - d.detailsSince > 25_000) d.details = false;
      const stale = d.everReady && n.lastPollAt > 0 && now - n.lastPollAt > STALE_MS;
      const bootHold = d.everReady && now - d.readySince < 700;
      const next: Scene =
        d.lock === "open" || d.lock === "manual"
          ? "opening"
          : d.details
            ? "details"
            : !d.everReady || bootHold
              ? "boot"
              : !n.wifi || n.lastHttp !== 200 || stale
                ? "degraded"
                : "ready";
      let force = false;
      if (next !== d.scene) {
        d.scene = next;
        d.sceneSince = now;
        force = true;
      }
      if (g && (force || now - d.lastDraw >= FRAME_EVERY[d.scene])) {
        d.lastDraw = now;
        drawFrame(g, {
          scene: d.scene,
          now,
          sceneSince: d.sceneSince,
          net: d.net,
          manualOpen: d.lock === "manual",
          openCount: d.openCount,
          lastOpenAt: d.lastOpenAt,
          uptimeMs: now,
          calm,
          fw: d.fw,
          deviceId: d.deviceId,
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      stop = true;
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", setNet);
      window.removeEventListener("offline", setNet);
      window.removeEventListener("pasele-sim-button", press);
    };
  }, []);

  const press = (which: "left" | "center" | "right") => window.dispatchEvent(new CustomEvent("pasele-sim-button", { detail: which }));
  const t = (SERVO_CLOSED_DEG - servo) / (SERVO_CLOSED_DEG - SERVO_OPEN_DEG); // 0 cerrada, 1 abierta

  // Paso del pago, siempre a partir de lo que dice el servidor.
  const status = view?.status ?? "locked";
  const qr = view?.mine && status === "awaiting_payment" ? view.charge?.qrString ?? null : null;
  const paidAt = view?.lastPaid?.paidAt ? Date.parse(view.lastPaid.paidAt) : 0;
  const justPaid = paidAt > 0 && clock - paidAt < 90_000;
  const phase: "idle" | "qr" | "paid" | "taken" = qr ? "qr" : justPaid ? "paid" : status !== "locked" ? "taken" : "idle";
  const paidOpen = open && !manual;
  const step = paidOpen ? 2 : phase === "paid" ? 1 : 0;
  const secondsLeft =
    qr && view?.stateExpiresAt ? Math.max(0, Math.round((Date.parse(view.stateExpiresAt) - QR_GRACE_SECONDS * 1000 - clock) / 1000)) : 0;
  const price = formatMxn(view?.priceMxn ?? 0.01);
  const badge = !online ? "Sin conexión" : manual ? "Abierta (mantenimiento)" : open ? "Abierta" : phase === "qr" ? "Esperando tu pago" : "Cerrada";

  return (
    <section aria-labelledby="sim-title" className="overflow-hidden rounded-card border border-line bg-surface">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 pb-4 pt-5">
        <div>
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-accent">
            <span aria-hidden="true" className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-accent opacity-60 motion-safe:animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
            </span>
            Caja de prueba · en vivo
          </p>
          <h2 id="sim-title" className="mt-1 text-2xl font-extrabold leading-tight">
            Paga {price} y mírala abrirse
          </h2>
        </div>
        <p aria-live="polite" className="rounded-full border border-line bg-sunken px-3 py-1 text-sm font-bold">
          {badge}
        </p>
      </header>

      <div>
        {/* Escenario: la caja transparente con su Core2 al frente, como la real */}
        <div className="relative border-b border-line bg-sunken px-4 pt-4">
          <div className="relative mx-auto aspect-[5/4] w-full max-w-lg">
            <svg viewBox="0 0 400 320" className="absolute inset-0 h-full w-full" role="img" aria-label={`Caja ${open ? "abierta" : "cerrada"}`}>
              <ellipse cx="200" cy="292" rx="168" ry="10" fill="var(--color-text)" opacity="0.1" />
              {/* Fondo y contenido */}
              <rect x="40" y="96" width="320" height="190" rx="6" fill="color-mix(in oklch, var(--color-brand) 10%, var(--color-surface))" stroke="var(--color-control-line)" strokeWidth="2" />
              <path d="M40 96l22-18h320l-22 18M360 96l22-18v190l-22 18" fill="color-mix(in oklch, var(--color-brand) 6%, var(--color-surface))" stroke="var(--color-control-line)" strokeWidth="2" strokeLinejoin="round" />
              <rect
                x="44"
                y="100"
                width="312"
                height="182"
                rx="4"
                fill="var(--color-spark)"
                className="transition-opacity duration-500"
                opacity={open ? 0.32 : 0}
              />
              <g opacity="0.9">
                <rect x="70" y="236" width="70" height="40" rx="4" fill="var(--color-text)" />
                <rect x="78" y="244" width="40" height="4" rx="2" fill="var(--color-surface)" opacity="0.5" />
                <rect x="150" y="250" width="56" height="26" rx="3" fill="var(--color-brand-mid)" stroke="var(--color-text)" strokeWidth="1.5" transform="rotate(-6 178 263)" />
                <rect x="160" y="246" width="56" height="26" rx="3" fill="var(--color-brand)" stroke="var(--color-text)" strokeWidth="1.5" transform="rotate(4 188 259)" />
              </g>
              {/* Frente transparente */}
              <rect x="40" y="96" width="320" height="190" rx="6" fill="var(--color-surface)" opacity="0.28" stroke="var(--color-text)" strokeWidth="3" />
              <path d="M58 112l40 40M58 136l20 20" stroke="var(--color-surface)" strokeWidth="5" strokeLinecap="round" opacity="0.8" />
              {/* Tapa con bisagra atrás a la izquierda */}
              <g
                className="motion-safe:transition-transform motion-safe:duration-700 motion-safe:ease-[cubic-bezier(.2,.9,.2,1)]"
                style={{ transform: `rotate(${-30 * t}deg)`, transformBox: "view-box", transformOrigin: "40px 94px" }}
              >
                <rect x="34" y="82" width="332" height="16" rx="5" fill="var(--color-surface)" stroke="var(--color-text)" strokeWidth="3" />
                <rect x="340" y="98" width="18" height="12" rx="3" fill="var(--color-text)" />
              </g>
            </svg>

            {/* Core2 montada al frente */}
            <div className="absolute start-[47%] top-[39%] w-[40%] rounded-[16px] bg-text p-2 shadow-[0_10px_24px_-12px_color-mix(in_oklch,var(--color-text)_60%,transparent)]">
              <canvas
                ref={canvasRef}
                role="img"
                aria-label="Pantalla de la caja simulada"
                className="block aspect-[4/3] w-full rounded-[10px] bg-brand"
              />
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {(
                  [
                    ["left", "Botón izquierdo: detalles"],
                    ["center", "Botón central: cierra la caja"],
                    ["right", "Botón derecho: detalles"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-label={label}
                    onClick={() => press(id)}
                    className="min-h-6 rounded-full bg-[color-mix(in_oklch,var(--color-surface)_14%,var(--color-text))] outline-offset-2 transition-colors hover:bg-[color-mix(in_oklch,var(--color-surface)_26%,var(--color-text))] focus-visible:outline-2 focus-visible:outline-spark"
                  >
                    <span aria-hidden="true" className="mx-auto block h-1 w-5 rounded-full bg-surface/70" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Pago */}
        <div className="flex flex-col p-5">
          <ol className="grid grid-cols-3 gap-3">
            {STEPS.map(([n, title, hint], i) => {
              const done = i < step || (i === 2 && paidOpen);
              const active = i === step && !done;
              return (
                <li key={n} className={`flex flex-col gap-1.5 border-t-2 pt-2.5 ${active ? "border-text" : done ? "border-accent" : "border-line"}`}>
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                      done ? "bg-accent text-surface" : active ? "bg-text text-surface" : "border border-control-line text-muted"
                    }`}
                  >
                    {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : n}
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-sm font-bold ${active || done ? "text-text" : "text-muted"}`}>{title}</span>
                    <span className="block text-xs text-muted">{hint}</span>
                  </span>
                </li>
              );
            })}
          </ol>

          <div className="mt-5 flex flex-col gap-3">
            {error ? (
              <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm font-medium text-danger">
                {error}
              </p>
            ) : null}

            {phase === "qr" && qr ? (
              <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-center">
                <div className="mx-auto w-40 sm:mx-0">
                  <QrPanel value={qr} />
                </div>
                <div>
                  <p className="font-bold">Escanéalo con la app de tu banco</p>
                  <p className="mt-0.5 text-sm text-muted">
                    Entra a CoDi y apunta a este código. Si estás en el celular, escanéalo desde otro teléfono.
                  </p>
                  <p className="mt-2 text-sm tabular-nums text-muted">
                    Vence en {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
                  </p>
                  <Button variant="quiet" width="auto" className="mt-1 min-h-11 px-0" onClick={() => act("reset")} disabled={busy}>
                    Cancelar
                  </Button>
                </div>
              </div>
            ) : phase === "paid" ? (
              <p role="status" className="rounded-control bg-brand-soft px-3 py-3 text-sm">
                <span className="block font-bold">{paidOpen ? "¡Pásale! La caja se abrió." : "Pago recibido. Abriendo la caja…"}</span>
                {view?.lastPaid ? (
                  <span className="block text-muted">
                    Referencia <span className="font-mono tabular-nums">{view.lastPaid.numRef}</span>
                  </span>
                ) : null}
              </p>
            ) : phase === "taken" ? (
              <p role="status" className="rounded-control bg-warn-soft px-3 py-3 text-sm font-medium">
                Alguien más está pagando esta caja. En cuanto termine, vuelve a estar disponible.
              </p>
            ) : (
              <Button onClick={() => act("charge")} disabled={busy || !online}>
                {busy ? "Creando el cobro…" : `Pagar ${price} con CoDi`}
              </Button>
            )}

            <p className="text-xs leading-relaxed text-muted">
              El cobro es real y lo procesa Pey. Esta caja es virtual y tiene identidad propia: no abre la caja física.{" "}
              <Link href={`/kiosko/${SIM_ASSET_ID}`} target="_blank" rel="noopener" className="inline-flex items-center gap-0.5 font-bold text-text underline-offset-2 hover:underline">
                Abrir como quiosco
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </p>
          </div>
        </div>
      </div>

      {/* Lo técnico, para quien lo quiera ver */}
      <details className="group border-t border-line px-5 py-3">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-bold">
          Qué pasa por dentro
          <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-45">
            +
          </span>
        </summary>
        <div className="grid gap-4 pb-2 pt-1 sm:grid-cols-[auto_minmax(0,1fr)]">
          <div className="flex items-center gap-3">
            <svg viewBox="0 0 90 56" className="w-20 shrink-0" role="img" aria-label={`Servo a ${servo} grados`}>
              <path d="M10 48a35 35 0 0 1 70 0" fill="none" stroke="var(--color-line)" strokeWidth="3" strokeLinecap="round" />
              <line
                x1="45"
                y1="48"
                x2={45 - Math.cos((servo * Math.PI) / 180) * 32}
                y2={48 - Math.sin((servo * Math.PI) / 180) * 32}
                stroke="var(--color-text)"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <circle cx="45" cy="48" r="5" fill="var(--color-brand)" stroke="var(--color-text)" strokeWidth="2" />
            </svg>
            <p className="text-sm leading-snug">
              <span className="block font-bold tabular-nums">Servo {servo}°</span>
              <span className="block text-muted">
                abierta {SERVO_OPEN_DEG}° · cerrada {SERVO_CLOSED_DEG}°
              </span>
            </p>
          </div>
          <ul className="grid gap-1 text-sm text-muted">
            <li>La caja consulta a Pasele cada 3 s con una firma Standard Webhooks; la firma la pone el servidor.</li>
            <li>Solo abre si Pey confirmó el pago; cada apertura se entrega una vez.</li>
            <li>Casillero: <span className="font-bold text-text">{note ?? "…"}</span></li>
          </ul>
        </div>
        <div className="mt-2 rounded-control bg-sunken p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-muted">Salida serie</p>
          <pre role="log" aria-label="Salida serie de la caja simulada" className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed">
            {log.join("\n")}
          </pre>
        </div>
      </details>
    </section>
  );
}
