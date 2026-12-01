/**
 * MVP face embedding from a video/canvas frame.
 * Downsamples a center crop to a compact vector (no raw photo stored).
 * Good enough for demo cosine matching; swap for face-api descriptors later.
 */
export async function embeddingFromVideo(
  video: HTMLVideoElement,
  size = 32,
): Promise<number[]> {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas no disponible");

  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  const side = Math.min(vw, vh);
  const sx = (vw - side) / 2;
  const sy = (vh - side) / 2;
  ctx.drawImage(video, sx, sy, side, side, 0, 0, size, size);

  const { data } = ctx.getImageData(0, 0, size, size);
  const vec: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;
    // Luma + chroma hints → more discriminative than gray alone
    vec.push(0.299 * r + 0.587 * g + 0.114 * b);
    vec.push(r - g);
  }

  // L2 normalize
  let norm = 0;
  for (const v of vec) norm += v * v;
  norm = Math.sqrt(norm) || 1;
  return vec.map((v) => v / norm);
}
