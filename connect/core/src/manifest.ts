import { readFileSync } from "node:fs";
import { join } from "node:path";
import Ajv2020 from "ajv/dist/2020";
import type { ValidateFunction } from "ajv";
import { ConnectError } from "./errors";
import { isValidRange, satisfies } from "./semver";

export const CONNECTOR_KINDS = ["payment", "fulfillment", "order-source", "event-sink"] as const;
export type ConnectorKind = (typeof CONNECTOR_KINDS)[number];

export const CAPABILITIES = [
  "create-charge",
  "get-charge",
  "simulate-payment",
  "issue-unlock",
  "verify-webhook",
  "publish-events",
] as const;
export type Capability = (typeof CAPABILITIES)[number];

/** Capacidades mínimas que exige cada tipo de conector. */
export const REQUIRED_CAPABILITIES_BY_KIND: Readonly<Record<ConnectorKind, readonly Capability[]>> = {
  payment: ["create-charge", "get-charge"],
  fulfillment: ["issue-unlock"],
  "order-source": ["verify-webhook", "create-charge"],
  "event-sink": ["publish-events"],
};

export interface ConnectorManifest {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly kind: ConnectorKind;
  readonly connect: { readonly range: string };
  readonly capabilities: readonly Capability[];
  readonly permissions?: {
    readonly egress?: readonly string[];
    readonly secrets?: readonly string[];
  };
  readonly config?: Record<string, unknown>;
  readonly license?: string;
  readonly homepage?: string;
  readonly [extension: `x-${string}`]: unknown;
}

/** Destinos que un conector nunca puede declarar (prevención de SSRF). */
const FORBIDDEN_EGRESS: readonly RegExp[] = [
  /^localhost$/,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^0\./,
  /^\[?::1\]?$/,
  /^metadata\.google\.internal$/,
];

const SCHEMA_PATH = join(__dirname, "..", "..", "..", "spec", "connector.manifest.schema.json");

let cachedValidator: ValidateFunction | undefined;

function getSchemaValidator(): ValidateFunction {
  if (!cachedValidator) {
    const schema: unknown = JSON.parse(readFileSync(SCHEMA_PATH, "utf8"));
    const ajv = new Ajv2020({ allErrors: true, strict: true });
    cachedValidator = ajv.compile(schema as object);
  }
  return cachedValidator;
}

function formatAjvErrors(validate: ValidateFunction): string {
  return (validate.errors ?? [])
    .map((e) => `${e.instancePath || "/"} ${e.message ?? "no válido"}`)
    .join("; ");
}

function isPrivateEgress(host: string): boolean {
  const bare = host.replace(/^\*\./, "");
  return FORBIDDEN_EGRESS.some((re) => re.test(bare));
}

export interface ManifestValidationOptions {
  /** Si se indica, se verifica que el núcleo cumpla connect.range. */
  readonly coreVersion?: string;
}

/**
 * Valida un manifiesto contra el JSON Schema, reglas por tipo y política de egress.
 * Lanza ConnectError("CONFIG") con todos los motivos legibles.
 */
export function validateManifest(raw: unknown, options: ManifestValidationOptions = {}): ConnectorManifest {
  const validate = getSchemaValidator();
  if (!validate(raw)) {
    throw new ConnectError("CONFIG", `Manifiesto inválido: ${formatAjvErrors(validate)}`);
  }
  const manifest = raw as ConnectorManifest;

  if (!isValidRange(manifest.connect.range)) {
    throw new ConnectError("CONFIG", `Rango connect.range no soportado: ${manifest.connect.range}`);
  }

  const missing = REQUIRED_CAPABILITIES_BY_KIND[manifest.kind].filter(
    (capability) => !manifest.capabilities.includes(capability),
  );
  if (missing.length > 0) {
    throw new ConnectError(
      "CONFIG",
      `El tipo "${manifest.kind}" requiere las capacidades: ${missing.join(", ")}`,
    );
  }

  for (const host of manifest.permissions?.egress ?? []) {
    if (isPrivateEgress(host)) {
      throw new ConnectError("CONFIG", `El egress "${host}" apunta a un destino privado o de metadatos`);
    }
  }

  if (options.coreVersion !== undefined && !satisfies(options.coreVersion, manifest.connect.range)) {
    throw new ConnectError(
      "CONFIG",
      `Incompatible con el núcleo ${options.coreVersion}: el conector requiere ${manifest.connect.range}`,
    );
  }

  return manifest;
}

/** Expuesto para pruebas de sincronía entre el schema JSON y las constantes TypeScript. */
export function readManifestSchema(): unknown {
  return JSON.parse(readFileSync(SCHEMA_PATH, "utf8"));
}
