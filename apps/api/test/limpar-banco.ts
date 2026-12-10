import { beforeAll } from "vitest";
import { prisma } from "../src/repositorios/prisma.js";

// Cada arquivo de teste começa com o banco vazio (os arquivos rodam um de cada vez).
beforeAll(async () => {
  await prisma.aprovacao.deleteMany();
  await prisma.movimentacao.deleteMany({ where: { estornoDe: { not: null } } });
  await prisma.movimentacao.deleteMany();
  await prisma.fotoItem.deleteMany();
  await prisma.item.deleteMany();
  await prisma.estacao.deleteMany();
  await prisma.ordemServico.deleteMany();
  await prisma.usuario.deleteMany();
  await prisma.almoxarifado.deleteMany({ where: { id: { not: "central" } } }); // o central vem da migração
  await prisma.almoxarifado.update({ where: { id: "central" }, data: { ativo: true } });
});
