function positive(name: string, fallback: number) {
  const n = Number(process.env[name] || fallback);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const unlockTtlMinutes = () => positive("UNLOCK_TTL_MINUTES", 5);
export const faceWindowMinutes = () => positive("FACE_WINDOW_MINUTES", 30);
/** Similitud mínima (0-100) que Rekognition debe dar para aceptar un rostro. Mayor = más estricto. */
export const faceMinSimilarity = () => Math.min(100, positive("FACE_MIN_SIMILARITY", 95));

/** Monto (MXN) desde el cual una entrega contra pago exige verificar la cara de quien recibe. */
export const codIdentityThresholdMxn = () => positive("COD_IDENTITY_THRESHOLD_MXN", 1000);

export const QR_TTL_SECONDS = 600;
/** Margen para webhooks que llegan justo después de vencer el QR. */
export const QR_GRACE_SECONDS = 120;
export const MAX_FACE_ATTEMPTS = 5;
