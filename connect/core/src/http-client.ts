/**
 * Cliente HTTP de referencia para el contrato v1.
 * Implementa PaymentProvider y FulfillmentProvider contra cualquier backend compatible.
 *
 * Políticas: https obligatorio (http solo con allowInsecureHttp en desarrollo),
 * sin redirecciones, timeout, tope de tamaño de respuesta y errores traducidos.
 */

import { CONNECT_PROTOCOL_VERSION, CORE_VERSION } from "./version";
import { ConnectError, errorFromHttpStatus } from "./errors";
import { assertChargeId, isRecord, parseCharge, pickString, validateCreateInput } from "./contract";
import type { Capability } from "./manifest";
import type { Charge, CreateChargeInput, FulfillmentProvider, PaymentProvider } from "./ports";

export const MAX_RESPONSE_BYTES = 1_000_000;

export interface PaseleHttpClientOptions {
  readonly id?: string;
  readonly baseUrl: string;
  readonly timeoutMs?: number;
  /** Solo desarrollo local. En producción debe ser false. */
  readonly allowInsecureHttp?: boolean;
  readonly userAgent?: string;
}

function normalizeBaseUrl(raw: string, allowInsecureHttp: boolean): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch (cause) {
    throw new ConnectError("CONFIG", "La URL base no es válida", { cause });
  }
  if (url.search || url.hash || url.username || url.password) {
    throw new ConnectError("CONFIG", "La URL base no puede incluir query, fragmento ni credenciales");
  }
  if (url.protocol === "http:" && !allowInsecureHttp) {
    throw new ConnectError("CONFIG", "Se requiere https; http solo con allowInsecureHttp en desarrollo");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new ConnectError("CONFIG", "Protocolo no soportado en la URL base");
  }
  return url.toString().replace(/\/+$/, "");
}

export class PaseleHttpClient implements PaymentProvider, FulfillmentProvider {
  readonly id: string;
  readonly capabilities: readonly Capability[] = [
    "create-charge",
    "get-charge",
    "simulate-payment",
    "issue-unlock",
  ];

  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly userAgent: string;

  constructor(options: PaseleHttpClientOptions) {
    this.id = options.id ?? "pasele-http";
    this.baseUrl = normalizeBaseUrl(options.baseUrl, options.allowInsecureHttp === true);
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.userAgent = options.userAgent ?? `pasele-connect-core/${CORE_VERSION}`;
  }

  async createCharge(input: CreateChargeInput): Promise<Charge> {
    const clean = validateCreateInput(input);
    const raw = await this.request("POST", "/charges", {
      orderId: clean.orderId,
      amount: clean.amount,
      concept: clean.concept,
      shop: clean.shop,
    });
    const charge = parseCharge(raw);
    if (charge.qrString === "") {
      throw new ConnectError("CONTRACT_MISMATCH", "Respuesta fuera de contrato: el cobro no trae qrString");
    }
    return charge;
  }

  async getCharge(chargeId: string): Promise<Charge> {
    const id = assertChargeId(chargeId);
    return parseCharge(await this.request("GET", `/charges/${encodeURIComponent(id)}`));
  }

  async simulatePayment(chargeId: string): Promise<Charge> {
    const id = assertChargeId(chargeId);
    await this.request("POST", `/charges/${encodeURIComponent(id)}/mock-pay`, {});
    // La respuesta de mock-pay varía entre backends; el estado autoritativo se relee.
    return this.getCharge(id);
  }

  async issueUnlock(chargeId: string): Promise<Charge> {
    const id = assertChargeId(chargeId);
    const raw = await this.request("POST", `/charges/${encodeURIComponent(id)}/unlock`, {});
    const code = isRecord(raw) ? pickString(raw["unlockCode"], raw["unlockToken"]) : undefined;
    if (!code) {
      throw new ConnectError("CONTRACT_MISMATCH", "Respuesta fuera de contrato: falta unlockCode");
    }
    const charge = await this.getCharge(id);
    return { ...charge, unlockCode: code };
  }

  /**
   * Un único plazo cubre toda la operación (envío, cabeceras y cuerpo).
   * El plazo es una carrera explícita con su propio temporizador: no depende de que
   * fetch se rechace al abortar, comportamiento que no está garantizado en todos los runtimes.
   */
  private async request(method: "GET" | "POST", path: string, body?: unknown): Promise<unknown> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new ConnectError("TIMEOUT", `Tiempo agotado tras ${this.timeoutMs} ms`));
      }, this.timeoutMs);
    });
    try {
      return await Promise.race([this.execute(method, path, body, controller.signal), deadline]);
    } finally {
      clearTimeout(timer);
    }
  }

  private async execute(
    method: "GET" | "POST",
    path: string,
    body: unknown,
    signal: AbortSignal,
  ): Promise<unknown> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      "Pasele-Connect-Version": CONNECT_PROTOCOL_VERSION,
      "User-Agent": this.userAgent,
    };
    if (body !== undefined) headers["Content-Type"] = "application/json";

    const response = await this.send(method, path, headers, body, signal);
    const text = await this.readBody(response);
    const payload = this.parsePayload(text);

    if (!response.ok) {
      const message = isRecord(payload) && typeof payload["error"] === "string"
        ? payload["error"]
        : `HTTP ${response.status}`;
      throw errorFromHttpStatus(response.status, message);
    }
    return payload;
  }

  private async send(
    method: string,
    path: string,
    headers: Record<string, string>,
    body: unknown,
    signal: AbortSignal,
  ): Promise<Response> {
    try {
      return await fetch(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: "error",
        signal,
      });
    } catch (cause) {
      throw new ConnectError("UNAVAILABLE", "No se pudo contactar el backend Pasele Connect", { cause });
    }
  }

  private async readBody(response: Response): Promise<string> {
    let text: string;
    try {
      text = await response.text();
    } catch (cause) {
      throw new ConnectError("UNAVAILABLE", "Conexión interrumpida al leer la respuesta", { cause });
    }
    if (Buffer.byteLength(text, "utf8") > MAX_RESPONSE_BYTES) {
      throw new ConnectError("CONTRACT_MISMATCH", "Respuesta fuera de contrato: excede el tamaño máximo");
    }
    return text;
  }

  private parsePayload(text: string): unknown {
    if (text.length === 0) return {};
    try {
      return JSON.parse(text) as unknown;
    } catch (cause) {
      throw new ConnectError("CONTRACT_MISMATCH", "Respuesta fuera de contrato: no es JSON", { cause });
    }
  }
}
