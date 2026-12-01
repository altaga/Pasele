/**
 * Semver mínimo y estricto: versiones x.y.z y rangos ^, ~, >=, exacto o *.
 * Sin dependencias externas para que el contrato de compatibilidad sea auditable.
 */

export interface SemVer {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
}

const VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const RANGE_RE = /^(\^|~|>=)?(\d+\.\d+\.\d+)$/;

export function parseSemVer(input: string): SemVer {
  const match = VERSION_RE.exec(input);
  if (!match) {
    throw new RangeError(`Versión semver inválida: "${input}"`);
  }
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

export function isValidRange(range: string): boolean {
  const trimmed = range.trim();
  return trimmed === "*" || RANGE_RE.test(trimmed);
}

function compare(a: SemVer, b: SemVer): number {
  return a.major - b.major || a.minor - b.minor || a.patch - b.patch;
}

/** Límite superior implícito de ^x.y.z (semántica npm). */
function satisfiesCaretUpper(v: SemVer, base: SemVer): boolean {
  if (base.major > 0) return v.major === base.major;
  if (base.minor > 0) return v.major === 0 && v.minor === base.minor;
  return v.major === 0 && v.minor === 0 && v.patch === base.patch;
}

export function satisfies(version: string, range: string): boolean {
  const trimmed = range.trim();
  if (trimmed === "*") return true;

  const match = RANGE_RE.exec(trimmed);
  if (!match || match[2] === undefined) {
    throw new RangeError(`Rango semver no soportado: "${range}"`);
  }

  const v = parseSemVer(version);
  const base = parseSemVer(match[2]);
  const operator = match[1] ?? "";

  switch (operator) {
    case ">=":
      return compare(v, base) >= 0;
    case "~":
      return compare(v, base) >= 0 && v.major === base.major && v.minor === base.minor;
    case "^":
      return compare(v, base) >= 0 && satisfiesCaretUpper(v, base);
    default:
      return compare(v, base) === 0;
  }
}
