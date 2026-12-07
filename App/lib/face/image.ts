/** Foto máxima aceptada, ya decodificada. Una captura de cámara a 640 px pesa unos 60 KB. */
export const MAX_IMAGE_BYTES = 1_000_000;

/** Tamaño máximo del JSON que la lleva (base64 pesa 4/3 del original). */
export const MAX_IMAGE_JSON_BYTES = 1_400_000;

/** Decodifica una foto JPEG en base64. Devuelve null si no es un JPEG válido o es demasiado grande. */
export function parseJpeg(value: unknown): Buffer | null {
  if (typeof value !== "string") return null;
  const base64 = value.replace(/^data:image\/jpeg;base64,/, "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return null;
  const bytes = Buffer.from(base64, "base64");
  const isJpeg = bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return isJpeg && bytes.length <= MAX_IMAGE_BYTES ? bytes : null;
}
