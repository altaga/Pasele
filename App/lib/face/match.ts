export const DESCRIPTOR_LENGTH = 128;

export function isDescriptor(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === DESCRIPTOR_LENGTH &&
    value.every((v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 2) &&
    value.some((v) => v !== 0)
  );
}

export function euclideanDistance(a: number[], b: number[]) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum);
}
