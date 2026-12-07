import {
  DeleteFacesCommand,
  IndexFacesCommand,
  InvalidParameterException,
  RekognitionClient,
  SearchFacesByImageCommand,
} from "@aws-sdk/client-rekognition";
import { faceMinSimilarity } from "@/lib/server/config";

/** Lo que Pasele necesita de un motor de reconocimiento facial. Rekognition es la única implementación real. */
export interface FaceEngine {
  /** Registra el rostro de la imagen y devuelve su id. Falla si no hay exactamente un rostro de buena calidad. */
  index(image: Buffer): Promise<string>;
  /** Ids de rostros registrados que coinciden con la imagen, de mayor a menor similitud. Vacío si no hay rostro. */
  search(image: Buffer): Promise<string[]>;
  remove(faceIds: string[]): Promise<void>;
}

export class FaceNotConfiguredError extends Error {}
export class FaceRejectedError extends Error {}

export function faceConfigured() {
  return !!(
    process.env.REKOGNITION_ACCESS_KEY_ID &&
    process.env.REKOGNITION_SECRET_ACCESS_KEY &&
    process.env.REKOGNITION_COLLECTION_ID
  );
}

let cached: FaceEngine | null = null;

/** Motor facial real. Sin credenciales no hay verificación: se falla en lugar de simularla. */
export function getFaceEngine(): FaceEngine {
  if (!faceConfigured()) throw new FaceNotConfiguredError("Faltan las credenciales de Rekognition");
  cached ??= rekognitionEngine();
  return cached;
}

function rekognitionEngine(): FaceEngine {
  const client = new RekognitionClient({
    region: process.env.REKOGNITION_REGION || "us-east-1",
    credentials: {
      accessKeyId: process.env.REKOGNITION_ACCESS_KEY_ID!,
      secretAccessKey: process.env.REKOGNITION_SECRET_ACCESS_KEY!,
    },
    maxAttempts: 2,
  });
  const CollectionId = process.env.REKOGNITION_COLLECTION_ID!;

  return {
    async index(image) {
      const out = await client.send(
        new IndexFacesCommand({ CollectionId, Image: { Bytes: image }, MaxFaces: 1, QualityFilter: "AUTO" }),
      );
      const record = out.FaceRecords?.[0]?.Face?.FaceId;
      if (out.FaceRecords?.length !== 1 || !record || out.UnindexedFaces?.length) {
        throw new FaceRejectedError("No se detectó un único rostro nítido. Mira de frente con buena luz.");
      }
      return record;
    },

    async search(image) {
      try {
        const out = await client.send(
          new SearchFacesByImageCommand({
            CollectionId,
            Image: { Bytes: image },
            FaceMatchThreshold: faceMinSimilarity(),
            MaxFaces: 5,
            QualityFilter: "AUTO",
          }),
        );
        return (out.FaceMatches ?? []).flatMap((m) => (m.Face?.FaceId ? [m.Face.FaceId] : []));
      } catch (err) {
        // Rekognition responde así cuando la imagen no tiene ningún rostro utilizable.
        if (err instanceof InvalidParameterException) return [];
        throw err;
      }
    },

    async remove(faceIds) {
      if (faceIds.length) await client.send(new DeleteFacesCommand({ CollectionId, FaceIds: faceIds }));
    },
  };
}
