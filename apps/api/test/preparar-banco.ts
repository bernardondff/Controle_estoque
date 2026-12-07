import { execSync } from "node:child_process";
import fs from "node:fs";

// Cria o banco de teste do zero aplicando as migrações; apaga ao final.
export default function preparar() {
  const url = process.env.DATABASE_URL ?? "";
  const arquivo = url.replace(/^file:/, "");
  if (!arquivo.includes("almox-teste-")) throw new Error(`Banco de teste inesperado: ${url}`);
  fs.rmSync(arquivo, { force: true });
  execSync("npx prisma migrate deploy", { stdio: "pipe", env: process.env });
  return () => fs.rmSync(arquivo, { force: true });
}
