/**
 * Reconocimiento facial en el navegador con face-api (modelos servidos desde /models).
 * Solo sale del navegador un descriptor numérico de 128 dimensiones.
 */
type FaceApi = typeof import("@vladmandic/face-api");

let loading: Promise<FaceApi> | null = null;

export function loadFaceModels(): Promise<FaceApi> {
  loading ??= (async () => {
    const faceapi = await import("@vladmandic/face-api");
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri("/models"),
      faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
      faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
    ]);
    return faceapi;
  })().catch((err) => {
    loading = null;
    throw err;
  });
  return loading;
}

export async function descriptorFromVideo(video: HTMLVideoElement): Promise<number[]> {
  const faceapi = await loadFaceModels();
  const faces = await faceapi
    .detectAllFaces(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.6 }))
    .withFaceLandmarks()
    .withFaceDescriptors();
  if (faces.length === 0) {
    throw new Error("No se detectó ningún rostro. Mira de frente a la cámara con buena luz.");
  }
  if (faces.length > 1) {
    throw new Error("Hay más de un rostro frente a la cámara. Debe aparecer solo una persona.");
  }
  return Array.from(faces[0].descriptor);
}
