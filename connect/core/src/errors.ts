/**
 * Errores tipados del protocolo Pasele Connect.
 * Los conectores deben traducir sus fallos a estos códigos; nunca exponer trazas internas.
 */

export const CONNECT_ERROR_CODES = [
  "VALIDATION",
  "NOT_FOUND",
  "CONFLICT",
  "FORBIDDEN",
  "UNAVAILABLE",
  "TIMEOUT",
  "UPSTREAM",
  "CONTRACT_MISMATCH",
  "CONFIG",
] as const;

export type ConnectErrorCode = (typeof CONNECT_ERROR_CODES)[number];

const RETRYABLE: ReadonlySet<ConnectErrorCode> = new Set([
  "UNAVAILABLE",
  "TIMEOUT",
  "UPSTREAM",
]);

export interface ConnectErrorOptions {
  readonly httpStatus?: number;
  readonly cause?: unknown;
}

export class ConnectError extends Error {
  readonly code: ConnectErrorCode;
  readonly httpStatus: number | undefined;
  readonly retryable: boolean;

  constructor(code: ConnectErrorCode, message: string, options: ConnectErrorOptions = {}) {
    super(message, { cause: options.cause });
    this.name = "ConnectError";
    this.code = code;
    this.httpStatus = options.httpStatus;
    this.retryable = RETRYABLE.has(code);
  }
}

const STATUS_TO_CODE: Readonly<Record<number, ConnectErrorCode>> = {
  400: "VALIDATION",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
};

/** Traduce un estado HTTP del backend al código de error del protocolo. */
export function errorFromHttpStatus(status: number, message: string): ConnectError {
  const code = STATUS_TO_CODE[status] ?? (status >= 500 ? "UPSTREAM" : "CONTRACT_MISMATCH");
  return new ConnectError(code, message, { httpStatus: status });
}
