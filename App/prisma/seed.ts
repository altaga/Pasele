import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.accessEvent.deleteMany();
  await prisma.charge.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.device.deleteMany();
  await prisma.processedWebhook.deleteMany();
  await prisma.operatorSession.deleteMany();
  await prisma.deviceNonce.deleteMany();

  // Un celular junto a una caja con chapa: la caja es el dispositivo y cada demo es un casillero lógico.
  const device = await prisma.device.create({ data: { id: "dev_caja_01", name: "Caja Pasele" } });

  await prisma.asset.create({
    data: {
      id: "asset_caja",
      name: "Caja Pasele",
      description: "Demo 1. El pago CoDi de $0.01 abre la caja de inmediato.",
      sensitivity: "none",
      priceMxn: 0.01,
      deviceId: device.id,
    },
  });

  await prisma.asset.create({
    data: {
      id: "asset_caja_valiosa",
      name: "Caja Pasele · objeto valioso",
      description: "Demo 2. Tras el pago CoDi se confirma la cara de la persona autorizada antes de abrir.",
      sensitivity: "identity",
      priceMxn: 0.01,
      deviceId: device.id,
    },
  });

  console.log("Seed OK: 1 caja con 2 demos (solo pago / pago + cara)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
