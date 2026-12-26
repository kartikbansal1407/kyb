import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

function assertSafeToSeed(): string {
  if (process.env.ALLOW_SEED !== "true") {
    throw new Error("Refusing to seed: set ALLOW_SEED=true to run the dev seed.");
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed: NODE_ENV must not be production.");
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Refusing to seed: DATABASE_URL is not set.");
  const databaseName = new URL(url).pathname.replace(/^\//, "");
  if (!databaseName || databaseName === "kyb") {
    throw new Error("Refusing to seed the production database.");
  }
  return url;
}

const connectionString = assertSafeToSeed();
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

async function main() {
  await prisma.settings.upsert({
    where: { id: 1 },
    create: {
      id: 1,
      businessName: "Dev Manufacturing Works",
      address: "Plot 12, MIDC, Pune, Maharashtra",
      gstin: "27ABCDE1234F1Z5",
      state: "Maharashtra",
      invoicePrefix: "KYB"
    },
    update: {}
  });

  const materials = [
    { name: "Steel Rod 10mm", unit: "KG" as const },
    { name: "Powder Coating", unit: "KG" as const },
    { name: "Plastic Cap", unit: "PIECE" as const }
  ];
  const materialIds: Record<string, string> = {};
  for (const material of materials) {
    const existing = await prisma.rawMaterial.findFirst({ where: { name: material.name } });
    const row = existing ?? await prisma.rawMaterial.create({ data: material });
    materialIds[material.name] = row.id;
  }

  const products = [
    { name: "Chair Frame", color: "Black", sellingPrice: "1250.00", pieceRate: "45.00", hsnCode: "9403", gstRate: "EIGHTEEN" as const },
    { name: "Stool", color: "Blue", sellingPrice: "650.00", pieceRate: "25.00", hsnCode: "9403", gstRate: "EIGHTEEN" as const }
  ];
  for (const product of products) {
    const existing = await prisma.product.findFirst({ where: { name: product.name, color: product.color } });
    if (!existing) await prisma.product.create({ data: product });
  }

  const parties = [
    { type: "SUPPLIER" as const, name: "Ganesh Steel Traders", state: "Maharashtra", gstin: "27AAAAA1111A1Z1" },
    { type: "CUSTOMER" as const, name: "Shree Furniture Mart", state: "Gujarat", gstin: "24BBBBB2222B1Z2" }
  ];
  for (const party of parties) {
    const nameNormalized = party.name.trim().replace(/\s+/g, " ").toLowerCase();
    const existing = await prisma.party.findUnique({ where: { type_nameNormalized: { type: party.type, nameNormalized } } });
    if (!existing) {
      await prisma.party.create({
        data: {
          type: party.type,
          name: party.name,
          nameNormalized,
          phone: "9876543210",
          gstin: party.gstin,
          address: "Sample address",
          state: party.state,
          openingBalanceGst: "0.00",
          openingBalanceNonGst: "0.00",
          openingBalanceSide: "THEY_OWE_ME",
          openingBalanceDate: new Date("2026-04-01T00:00:00.000Z")
        }
      });
    }
  }

  const workerExisting = await prisma.worker.findFirst({ where: { name: "Ramesh" } });
  if (!workerExisting) {
    await prisma.worker.create({ data: { name: "Ramesh" } });
  }

  console.log("Dev seed complete.");
  console.log("Materials:", Object.keys(materialIds).join(", "));
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
