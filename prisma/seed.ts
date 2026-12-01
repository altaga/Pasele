import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.accessEvent.deleteMany();
  await prisma.charge.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.device.deleteMany();
  await prisma.processedWebhook.deleteMany();

  const device = await prisma.device.create({
    data: {
      id: "dev_locker_01",
      name: "Chapa demo · Casilleros A/B",
      state: "locked",
      lastSeenAt: new Date(),
    },
  });

  await prisma.asset.create({
    data: {
      id: "asset_comida",
      name: "Casillero comida",
      description:
        "Entrega cotidiana de comida. El pago CoDi confirma el derecho económico y abre de inmediato.",
      sensitivity: "none",
      priceMxn: 1.0,
      status: "locked",
      deviceId: device.id,
    },
  });

  await prisma.asset.create({
    data: {
      id: "asset_documentos",
      name: "Casillero documentos",
      description:
        "Documentos sensibles. Tras el pago CoDi se exige confirmación facial antes de liberar el acceso.",
      sensitivity: "identity",
      priceMxn: 1.0,
      status: "locked",
      deviceId: device.id,
    },
  });

  console.log("Seed OK: device + 2 assets (comida / documentos)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
