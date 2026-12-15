"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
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
  const state = !online ? "Sin conexión a internet" : manual ? "Caja abierta (llave de mantenimiento)" : open ? "Caja abierta" : "Caja cerrada";

  return (
    <section aria-labelledby="sim-title" className="rounded-card border border-line bg-surface p-4">
      <h2 id="sim-title" className="text-lg font-extrabold leading-tight">
        Prueba la caja
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        Una caja virtual con la misma lógica del firmware: consulta a Pasele con firma cada 3 s y se abre cuando se confirma un pago.
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Módulo M5Stack Core2 */}
        <div>
          <div className="rounded-[22px] bg-text p-3 shadow-[0_1px_0_0_var(--color-line)]">
            <canvas
              ref={canvasRef}
              role="img"
              aria-label="Pantalla de la caja Pasele simulada"
              className="block aspect-[4/3] w-full rounded-[10px] bg-brand"
              style={{ imageRendering: "auto" }}
            />
            <div className="mt-2 grid grid-cols-3 gap-2">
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
                  className="min-h-11 rounded-full bg-[color-mix(in_oklch,var(--color-surface)_14%,var(--color-text))] outline-offset-2 transition-colors hover:bg-[color-mix(in_oklch,var(--color-surface)_26%,var(--color-text))] focus-visible:outline-2 focus-visible:outline-spark active:scale-[0.97]"
                >
                  <span aria-hidden="true" className="mx-auto block h-1.5 w-6 rounded-full bg-surface/70" />
                </button>
              ))}
            </div>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Izquierdo o derecho: detalles. Central: un toque cierra una apertura por pago; cinco toques seguidos son la llave de mantenimiento.
          </p>
        </div>

        {/* Caja y servo */}
        <div className="flex flex-col">
          <p aria-live="polite" className="text-sm font-bold">
            {state}
          </p>
          <svg viewBox="0 0 240 170" className="mt-1 w-full" role="img" aria-label={`Caja ${open ? "abierta" : "cerrada"}, servo a ${servo} grados`}>
            <ellipse cx="120" cy="156" rx="86" ry="7" fill="var(--color-text)" opacity="0.14" />
            <rect x="46" y="40" width="148" height="110" rx="6" fill="var(--color-text)" />
            <rect x="52" y="46" width="136" height="98" rx="3" fill={open ? "var(--color-spark)" : "color-mix(in oklch, var(--color-text) 80%, var(--color-brand))"} opacity={open ? 0.9 : 1} />
            <g
              style={{ transform: `scaleX(${1 - 0.82 * t})`, transformBox: "fill-box", transformOrigin: "left center" }}
            >
              <rect x="52" y="46" width="136" height="98" rx="3" fill="var(--color-surface)" stroke="var(--color-text)" strokeWidth="3" />
              <rect x="150" y="84" width="24" height="22" rx="4" fill="var(--color-brand)" stroke="var(--color-text)" strokeWidth="3" />
              <path d="M155 84v-5a7 7 0 0 1 14 0v5" fill="none" stroke="var(--color-text)" strokeWidth="3" />
              <circle cx="162" cy="95" r="3" fill="var(--color-text)" />
            </g>
          </svg>

          <div className="mt-2 flex items-center gap-3">
            <svg viewBox="0 0 90 56" className="w-24 shrink-0" role="img" aria-label={`Servo a ${servo} grados`}>
              <path d="M10 48a35 35 0 0 1 70 0" fill="none" stroke="var(--color-line)" strokeWidth="3" strokeLinecap="round" />
              {[SERVO_OPEN_DEG, SERVO_CLOSED_DEG].map((deg) => (
                <line
                  key={deg}
                  x1={45 - Math.cos((deg * Math.PI) / 180) * 30}
                  y1={48 - Math.sin((deg * Math.PI) / 180) * 30}
                  x2={45 - Math.cos((deg * Math.PI) / 180) * 38}
                  y2={48 - Math.sin((deg * Math.PI) / 180) * 38}
                  stroke="var(--color-control-line)"
                  strokeWidth="2"
                />
              ))}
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
              <span className="block text-muted">abierta {SERVO_OPEN_DEG}° · cerrada {SERVO_CLOSED_DEG}°</span>
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-control bg-sunken p-3">
        <p className="text-xs font-bold uppercase tracking-wide text-muted">Salida serie</p>
        <pre role="log" aria-label="Salida serie de la caja simulada" className="mt-1 max-h-32 overflow-auto font-mono text-xs leading-relaxed whitespace-pre-wrap break-words">
          {log.join("\n")}
        </pre>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Casillero: <span className="font-bold text-text">{note ?? "…"}</span>
        </p>
        <Link
          href="/kiosko/asset_simulador"
          target="_blank"
          rel="noopener"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-brand px-5 text-sm font-bold text-on-brand transition-transform active:scale-[0.97]"
        >
          Pagar $0.01 y abrirla
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted">
        Caja simulada con identidad propia: no mueve la caja física. El pago CoDi de $0.01 es real. El aviso por AWS IoT no se simula; la caja
        consulta sola cada 3 s, como lo hace el equipo cuando no tiene MQTT.
      </p>
    </section>
  );
}
