/**
 * Registro de conectores: valida manifiesto, compatibilidad con el núcleo y configuración,
 * y crea instancias solo para conectores registrados.
 */

import Ajv2020 from "ajv/dist/2020";
import type { ValidateFunction } from "ajv";
import { ConnectError } from "./errors";
import { validateManifest, type ConnectorKind, type ConnectorManifest } from "./manifest";
import { CORE_VERSION } from "./version";

type Factory = (config: unknown) => unknown;

interface Entry {
  readonly manifest: ConnectorManifest;
  readonly factory: Factory;
  readonly configValidator: ValidateFunction | undefined;
}

export class ConnectorRegistry {
  private readonly entries = new Map<string, Entry>();
  private readonly ajv = new Ajv2020({ allErrors: true, strict: true });

  constructor(private readonly coreVersion: string = CORE_VERSION) {}

  register<T>(rawManifest: unknown, factory: (config: unknown) => T): ConnectorManifest {
    const manifest = validateManifest(rawManifest, { coreVersion: this.coreVersion });
    if (this.entries.has(manifest.id)) {
      throw new ConnectError("CONFIG", `Conector duplicado: ${manifest.id}`);
    }

    let configValidator: ValidateFunction | undefined;
    if (manifest.config !== undefined) {
      try {
        configValidator = this.ajv.compile(manifest.config);
      } catch (cause) {
        throw new ConnectError("CONFIG", `El config de ${manifest.id} no es un JSON Schema válido`, { cause });
      }
    }

    this.entries.set(manifest.id, { manifest, factory, configValidator });
    return manifest;
  }

  has(id: string): boolean {
    return this.entries.has(id);
  }

  list(kind?: ConnectorKind): ConnectorManifest[] {
    const all = [...this.entries.values()].map((entry) => entry.manifest);
    return kind === undefined ? all : all.filter((manifest) => manifest.kind === kind);
  }

  create<T = unknown>(id: string, config: unknown = {}): T {
    const entry = this.entries.get(id);
    if (!entry) {
      throw new ConnectError("NOT_FOUND", `Conector no registrado: ${id}`);
    }
    if (entry.configValidator && !entry.configValidator(config)) {
      const detail = (entry.configValidator.errors ?? [])
        .map((e) => `${e.instancePath || "/"} ${e.message ?? ""}`.trim())
        .join("; ");
      throw new ConnectError("VALIDATION", `Configuración inválida para ${id}: ${detail}`);
    }
    return entry.factory(config) as T;
  }
}
