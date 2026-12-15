/**
 * Pantalla de la caja (320x240) dibujada igual que Firmware/caja-core2/src/ui.cpp: mismas escenas, mismos textos,
 * mismas posiciones y colores. Solo cambian las tipografías (las del equipo son de la librería gráfica del M5Stack).
 */
export const W = 320;
export const H = 240;

const rgb = (r: number, g: number, b: number) => `rgb(${r} ${g} ${b})`;
const BRAND = rgb(20, 194, 195);
const INK = rgb(6, 42, 46);
const PAPER = rgb(246, 250, 251);
const WHITE = rgb(255, 255, 255);
const LINE = rgb(214, 228, 230);
const QUIET = rgb(86, 116, 122);
const SUN = rgb(255, 210, 63);
const GOOD = rgb(22, 134, 88);
const WARN = rgb(255, 186, 66);
const BAD = rgb(244, 124, 104);

type Rgb = [number, number, number];
const parse = (c: string): Rgb => (c.match(/\d+/g) ?? ["0", "0", "0"]).slice(0, 3).map(Number) as Rgb;
const mix = (a: string, b: string, t: number) => {
  const [x, y] = [parse(a), parse(b)];
  return rgb(...(x.map((v, i) => Math.round(v * (1 - t) + y[i] * t)) as Rgb));
};

const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const F_BIG = `700 32px ${SANS}`;
const F_MID = `700 24px ${SANS}`;
const F_H = `700 24px ${SANS}`;
const F_B = `700 16px ${SANS}`;
const F_T = `400 16px ${SANS}`;
const F_S = `400 12px ${SANS}`;

export type Scene = "boot" | "ready" | "degraded" | "opening" | "details";

export type Net = {
  wifi: boolean;
  ssid: string;
  timeOk: boolean;
  mqtt: boolean;
  /** Último código HTTP de la consulta firmada; 0 = aún sin consultar, negativo = sin respuesta. */
  lastHttp: number;
  /** ms desde que cargó la página en que respondió la última consulta; 0 = ninguna. */
  lastPollAt: number;
};

export type Frame = {
  scene: Scene;
  now: number;
  sceneSince: number;
  net: Net;
  manualOpen: boolean;
  openCount: number;
  lastOpenAt: Date | null;
  uptimeMs: number;
  calm: boolean; // sin movimiento (preferencia del sistema)
  fw: string;
  deviceId: string;
};

export const describePoll = (code: number) => {
  switch (code) {
    case 200: return "ok";
    case 401: return "firma rechazada";
    case 404: return "caja no registrada";
    case 409: return "petición repetida";
    case 429: return "demasiadas consultas";
    case 503: return "servicio no disponible";
    case -2: return "respuesta inválida";
    default: return code < 0 ? "sin respuesta" : `error ${code}`;
  }
};

type Ctx = CanvasRenderingContext2D;

function text(g: Ctx, s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = "left") {
  g.font = font;
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = "middle";
  g.fillText(s, x, y);
}

function rrect(g: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = fill;
  g.fill();
}

function circle(g: Ctx, x: number, y: number, r: number, fill: string) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
}

function ring(g: Ctx, x: number, y: number, r: number, stroke: string, width = 1) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.strokeStyle = stroke;
  g.lineWidth = width;
  g.stroke();
}

/** Arco grueso entre dos radios; ángulos en grados, 0 = derecha y crece en sentido horario (como la librería gráfica). */
function fillArc(g: Ctx, x: number, y: number, r0: number, r1: number, a0: number, a1: number, fill: string) {
  const rad = Math.PI / 180;
  g.beginPath();
  g.arc(x, y, r1, a0 * rad, a1 * rad);
  g.arc(x, y, r0, a1 * rad, a0 * rad, true);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

function tri(g: Ctx, p: number[], fill: string) {
  g.beginPath();
  g.moveTo(p[0], p[1]);
  g.lineTo(p[2], p[3]);
  g.lineTo(p[4], p[5]);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

/** Símbolo de Pasele (viewBox 64): una caja que se abre y deja salir luz. */
function logo(g: Ctx, x: number, y: number, size: number, inverse: boolean) {
  const k = size / 64;
  const T = (...v: number[]) => v.map((n, i) => n * k + (i % 2 ? y : x));
  const tile = inverse ? WHITE : BRAND;
  const face = inverse ? BRAND : WHITE;
  const side = inverse ? INK : rgb(214, 246, 246);
  rrect(g, x, y, size, size, 18 * k, tile);
  tri(g, T(12, 31, 31, 40, 31, 57), face);
  tri(g, T(12, 31, 31, 57, 14.5, 49.2), face);
  tri(g, T(52, 31, 33, 40, 33, 57), side);
  tri(g, T(52, 31, 33, 57, 49.5, 49.2), side);
  tri(g, T(12.5, 29, 32, 20, 51.5, 29), SUN);
  tri(g, T(12.5, 29, 51.5, 29, 32, 38), SUN);
  tri(g, T(13, 17.5, 32, 8.5, 51, 17.5), face);
  tri(g, T(13, 17.5, 51, 17.5, 32, 26.5), face);
}

function check(g: Ctx, cx: number, cy: number, c: string) {
  g.beginPath();
  g.moveTo(cx - 5, cy);
  g.lineTo(cx - 1, cy + 4);
  g.lineTo(cx + 6, cy - 4);
  g.strokeStyle = c;
  g.lineWidth = 1.6;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.stroke();
}

function wifiBars(g: Ctx, x: number, y: number, on: boolean, c: string) {
  const level = on ? 4 : 0;
  for (let i = 0; i < 4; i++) {
    const h = 5 + i * 4;
    rrect(g, x + i * 6, y + 16 - h, 4, h, 1, i < level ? c : LINE);
  }
}

function cloud(g: Ctx, x: number, y: number, c: string) {
  circle(g, x + 7, y + 11, 6, c);
  circle(g, x + 14, y + 7, 7, c);
  circle(g, x + 21, y + 11, 6, c);
  g.fillStyle = c;
  g.fillRect(x + 7, y + 11, 14, 6);
}

function server(g: Ctx, x: number, y: number, c: string, dot: string) {
  rrect(g, x + 2, y + 1, 22, 8, 3, c);
  rrect(g, x + 2, y + 11, 22, 8, 3, c);
  circle(g, x + 7, y + 5, 1, dot);
  circle(g, x + 7, y + 15, 1, dot);
}

function statusRow(g: Ctx, y: number, kind: 0 | 1 | 2, title: string, detail: string, level: 0 | 1 | 2) {
  const dot = level === 2 ? GOOD : level === 1 ? WARN : BAD;
  const ic = level === 0 ? QUIET : INK;
  if (kind === 0) wifiBars(g, 20, y + 7, level > 0, ic);
  if (kind === 1) cloud(g, 18, y + 6, ic);
  if (kind === 2) server(g, 17, y + 6, ic, level === 2 ? GOOD : BAD);
  text(g, title, 52, y + 14, F_B, INK);
  text(g, detail, 276, y + 14, F_T, QUIET, "right");
  circle(g, 298, y + 14, 5, dot);
}

const clockText = (ok: boolean) =>
  ok ? new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false }) : "--:--";

function drawBoot(g: Ctx, f: Frame) {
  const n = f.net;
  g.fillStyle = BRAND;
  g.fillRect(0, 0, W, H);
  logo(g, 20, 18, 40, true);
  text(g, "pasele", 70, 38, F_H, INK);

  const done = [n.wifi, n.timeOk, n.mqtt, n.lastHttp === 200];
  const names = ["Wi-Fi", "Hora", "AWS IoT", "Pasele"];
  const detail = [
    n.wifi ? n.ssid : "buscando red",
    n.timeOk ? "sincronizada" : "esperando",
    n.mqtt ? "en línea" : "conectando",
    n.lastHttp === 0 ? "sin consultar" : describePoll(n.lastHttp),
  ];
  let current = -1;
  let finished = 0;
  done.forEach((d, i) => {
    if (d) finished++;
    else if (current < 0) current = i;
  });
  for (let i = 0; i < 4; i++) {
    const y = 84 + i * 30;
    const cx = 34;
    const cy = y + 11;
    if (done[i]) {
      circle(g, cx, cy, 11, WHITE);
      check(g, cx, cy, GOOD);
    } else if (i === current) {
      circle(g, cx, cy, 11, mix(BRAND, WHITE, 0.35));
      const a = f.calm ? 0 : (f.now / 3) % 360;
      fillArc(g, cx, cy, 9, 11, a, a + 100, INK);
    } else {
      ring(g, cx, cy, 11, mix(BRAND, INK, 0.3));
    }
    text(g, names[i], 56, cy, F_B, INK);
    text(g, detail[i], 308, cy, F_T, mix(BRAND, INK, 0.78), "right");
  }
  rrect(g, 20, 214, 280, 8, 4, mix(BRAND, WHITE, 0.35));
  rrect(g, 20, 214, Math.max(8, finished * 70), 8, 4, WHITE);
}

function drawReady(g: Ctx, f: Frame, degraded: boolean) {
  const n = f.net;
  const serverOk = n.lastHttp === 200;
  const hero = !degraded
    ? BRAND
    : n.wifi && n.lastHttp !== 0 && n.lastHttp !== 200 && n.lastHttp !== -1 && n.lastHttp !== -2
      ? BAD
      : WARN;
  g.fillStyle = hero;
  g.fillRect(0, 0, W, H);

  text(g, clockText(n.timeOk), 228, 22, F_B, INK, "right");

  const breath = f.calm ? 0.5 : (Math.sin(f.now / 520) + 1) * 0.5;
  if (!degraded) {
    const halo = mix(hero, WHITE, 0.22 + 0.28 * breath);
    ring(g, 62, 62, 46 + Math.floor(breath * 4), halo, 2);
  }
  logo(g, 22, 22, 80, true);

  let title: string;
  let sub: string;
  if (!degraded) {
    title = "Pasele";
    sub = "Esperando un pago";
  } else if (!n.wifi) {
    title = "Sin Wi-Fi";
    sub = "Buscando señal…";
  } else if (n.lastHttp === 401) {
    title = "Sin acceso";
    sub = "Clave rechazada";
  } else if (n.lastHttp === 404) {
    title = "Sin registro";
    sub = "Caja no registrada";
  } else {
    title = "Sin Pasele";
    sub = "Ahorita vuelvo…";
  }
  text(g, title, 118, 52, degraded ? F_MID : F_BIG, INK);
  text(g, sub, 118, 86, F_T, mix(hero, INK, 0.85));

  rrect(g, 0, 112, W, H - 112 + 28, 26, PAPER);
  statusRow(g, 124, 0, "Wi-Fi", n.wifi ? `${n.ssid} · excelente` : "buscando", n.wifi ? 2 : 0);
  statusRow(g, 156, 1, "Aviso en vivo", n.mqtt ? "AWS IoT" : "consulta cada 3 s", n.mqtt ? 2 : 1);
  statusRow(g, 188, 2, "Pasele", serverOk ? "conectada" : n.lastHttp === 0 ? "sin consultar" : describePoll(n.lastHttp), serverOk ? 2 : 0);

  const last = f.lastOpenAt
    ? `Última apertura ${f.lastOpenAt.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false })} · ${f.openCount} desde el arranque`
    : "Sin aperturas · botón izq. o der.: detalles";
  text(g, last, 160, 229, F_S, QUIET, "center");
}

function drawOpening(g: Ctx, f: Frame) {
  g.fillStyle = PAPER;
  g.fillRect(0, 0, W, H);
  const grow = f.calm ? 1 : Math.min(1, (f.now - f.sceneSince) / 260);
  circle(g, 160, 112, grow * 230, SUN);
  if (grow < 0.35) return;

  const cx = 160;
  const cy = 104;
  fillArc(g, cx, cy, 66, 78, 0, 360, mix(SUN, INK, 0.12));
  fillArc(g, cx, cy, 66, 78, 270, 629.9, INK);
  const sub = mix(SUN, INK, 0.8);
  if (f.manualOpen) {
    text(g, "Manual", cx, cy - 2, F_MID, INK, "center");
    text(g, "sin pago", cx, cy + 32, F_T, sub, "center");
  } else {
    text(g, "Pagada", cx, cy - 2, F_MID, INK, "center");
    text(g, "pago recibido", cx, cy + 32, F_T, sub, "center");
  }
  text(g, f.manualOpen ? "Caja abierta" : "¡Pásale!", 160, 206, F_H, INK, "center");
  text(g, f.manualOpen ? "5 toques al botón central para cerrar" : "Botón central: un toque para cerrar", 160, 228, F_T, sub, "center");

  const ray = f.calm ? 8 : 6 + 4 * Math.sin(f.now / 140);
  for (let i = 0; i < 8; i++) {
    const a = i * 0.785398 + (f.calm ? 0 : f.now / 2400);
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * 88, cy + Math.sin(a) * 88);
    g.lineTo(cx + Math.cos(a) * (88 + ray), cy + Math.sin(a) * (88 + ray));
    g.strokeStyle = INK;
    g.lineWidth = 1.5;
    g.stroke();
  }
}

function drawDetails(g: Ctx, f: Frame) {
  const n = f.net;
  g.fillStyle = PAPER;
  g.fillRect(0, 0, W, H);
  g.fillStyle = BRAND;
  g.fillRect(0, 0, W, 44);
  logo(g, 12, 8, 28, true);
  text(g, "Detalles de la caja", 50, 22, F_B, INK);
  text(g, "izq. o der. para cerrar", 160, 232, F_S, QUIET, "center");

  const d = new Date();
  const clock = n.timeOk
    ? `${d.toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit" })}  ${d.toLocaleTimeString("es-MX", { hour12: false })}`
    : "--";
  const up = Math.floor(f.uptimeMs / 1000);
  const age = n.lastPollAt ? Math.floor((f.uptimeMs - n.lastPollAt) / 1000) : 0;
  const rows: [string, string][] = [
    ["Red", n.wifi ? n.ssid : "sin conexión"],
    ["Hora", clock],
    ["AWS IoT", n.mqtt ? "en línea" : "consulta cada 3 s"],
    ["Pasele", n.lastPollAt ? `${describePoll(n.lastHttp)} · hace ${age} s` : "sin consultar"],
    ["Caja", f.deviceId],
    ["Versión", `v${f.fw} · ${Math.floor(up / 60)} min`],
    ["Último reinicio", "encendido"],
  ];
  rows.forEach(([k, v], i) => {
    const y = 62 + i * 24;
    text(g, k, 16, y, F_T, QUIET);
    text(g, v, 304, y, F_B, INK, "right");
    if (i < rows.length - 1) {
      g.fillStyle = LINE;
      g.fillRect(16, y + 12, 288, 1);
    }
  });
}

export function drawFrame(g: Ctx, f: Frame) {
  switch (f.scene) {
    case "boot": return drawBoot(g, f);
    case "ready": return drawReady(g, f, false);
    case "degraded": return drawReady(g, f, true);
    case "opening": return drawOpening(g, f);
    case "details": return drawDetails(g, f);
  }
}
