function positive(name: string, fallback: number) {
  const n = Number(process.env[name] || fallback);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const unlockTtlMinutes = () => positive("UNLOCK_TTL_MINUTES", 5);
export const faceWindowMinutes = () => positive("FACE_WINDOW_MINUTES", 30);
/** Distancia euclidiana máxima entre descriptores. Menor = más estricto. */
export const faceMaxDistance = () => positive("FACE_MAX_DISTANCE", 0.5);

export const QR_TTL_SECONDS = 600;
/** Margen para webhooks que llegan justo después de vencer el QR. */
export const QR_GRACE_SECONDS = 120;
export const MAX_FACE_ATTEMPTS = 5;
