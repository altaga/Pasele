import { IoTDataPlaneClient, PublishCommand } from "@aws-sdk/client-iot-data-plane";
import { prisma } from "@/lib/db/prisma";

/**
 * Aviso opcional a la caja por AWS IoT (MQTT): solo le dice "consulta ya".
 * No abre nada: la apertura la sigue entregando la consulta firmada, una sola vez por pago.
 * Sin configuración, o si AWS falla, no pasa nada: la caja consulta por su cuenta cada pocos segundos.
 */
const configured = () =>
  Boolean(process.env.IOT_ENDPOINT && process.env.IOT_PUBLISH_ACCESS_KEY_ID && process.env.IOT_PUBLISH_SECRET_ACCESS_KEY);

let cached: IoTDataPlaneClient | null = null;

function client() {
  cached ??= new IoTDataPlaneClient({
    region: process.env.IOT_REGION || "us-east-1",
    endpoint: `https://${process.env.IOT_ENDPOINT}`,
    credentials: {
      accessKeyId: process.env.IOT_PUBLISH_ACCESS_KEY_ID!,
      secretAccessKey: process.env.IOT_PUBLISH_SECRET_ACCESS_KEY!,
    },
    maxAttempts: 2,
    requestHandler: { requestTimeout: 2500, connectionTimeout: 1500 },
  });
  return cached;
}

export async function nudgeAssetDevice(assetId: string): Promise<void> {
  if (!configured()) return;
  try {
    const asset = await prisma.asset.findUnique({ where: { id: assetId }, select: { deviceId: true } });
    if (!asset?.deviceId) return;
    await client().send(
      new PublishCommand({
        topic: `pasele/devices/${asset.deviceId}/nudge`,
        payload: Buffer.from('{"nudge":true}'),
        qos: 0,
      }),
    );
  } catch (err) {
    console.warn(`[iot] aviso no enviado: ${err instanceof Error ? err.name : "error"}`);
  }
}
