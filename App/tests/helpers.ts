import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";

/**
 * Esquema de PostgreSQL temporal: las pruebas nunca tocan los datos de la aplicación.
 * Requiere la base local (`docker compose up -d db`) o TEST_DATABASE_URL.
 * Debe llamarse antes de importar cualquier módulo que use Prisma.
 */
export function createTestSchema() {
  const schema = `test_${randomBytes(6).toString("hex")}`;
  const base = process.env.TEST_DATABASE_URL ?? "postgresql://pasele:pasele@127.0.0.1:5433/pasele";
  process.env.DATABASE_URL = `${base}${base.includes("?") ? "&" : "?"}schema=${schema}`;
  return {
    schema,
    push: () => execSync("npx prisma db push --skip-generate", { env: process.env, stdio: "ignore" }),
  };
}
