import { beforeAll } from "vitest";
import { prisma } from "../src/repositorios/prisma.js";

// Cada arquivo de teste começa com o banco vazio (os arquivos rodam um de cada vez).
beforeAll(async () => {
  await prisma.movimentacao.deleteMany({ where: { estornoDe: { not: null } } });
  await prisma.movimentacao.deleteMany();
  await prisma.fotoItem.deleteMany();
  await prisma.item.deleteMany();
  await prisma.estacao.deleteMany();
  await prisma.ordemServico.deleteMany();
  await prisma.usuario.deleteMany();
});
