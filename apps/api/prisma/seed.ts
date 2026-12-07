/*
 * Seed: importa /dados/itens.json e /dados/fotos/ (CLAUDE.md §11).
 * - Idempotente: pode rodar de novo sem duplicar.
 * - Não cria movimentações: o saldo inicial vem do inventário inicial.
 * - Não inventa descrição, mínimo nem local (pendências de cadastro).
 */
import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/repositorios/prisma.js";
import { PASTA_UPLOADS, RAIZ_PROJETO } from "../src/config.js";
import { USUARIOS_TESTE } from "../src/auth/usuarios-teste.js";

interface ItemSeed {
  codigo: string;
  numero: number;
  nome: string;
  categoria: "EST" | "MNT";
  fotos: { arquivo: string; ordem: number }[];
}

const PASTA_DADOS = path.join(RAIZ_PROJETO, "dados");
const PASTA_FOTOS_ITENS = path.join(PASTA_UPLOADS, "itens");

async function main() {
  const itens: ItemSeed[] = JSON.parse(await fs.readFile(path.join(PASTA_DADOS, "itens.json"), "utf8"));
  await fs.mkdir(PASTA_FOTOS_ITENS, { recursive: true });

  for (const u of USUARIOS_TESTE) {
    await prisma.usuario.upsert({ where: { id: u.id }, create: u, update: u });
  }

  let fotos = 0;
  for (const it of itens) {
    if (!/^ALM\d{6}$/.test(it.codigo)) throw new Error(`Código inválido no seed: ${it.codigo}`);
    await prisma.item.upsert({
      where: { codigo: it.codigo },
      create: { codigo: it.codigo, numero: it.numero, nome: it.nome, categoria: it.categoria },
      update: { nome: it.nome, categoria: it.categoria },
    });

    await prisma.fotoItem.deleteMany({ where: { itemCodigo: it.codigo } });
    for (const f of it.fotos) {
      await fs.copyFile(path.join(PASTA_DADOS, "fotos", f.arquivo), path.join(PASTA_FOTOS_ITENS, f.arquivo));
      await prisma.fotoItem.create({
        data: { itemCodigo: it.codigo, caminho: `itens/${f.arquivo}`, ordem: f.ordem },
      });
      fotos++;
    }
  }

  const porCategoria = itens.reduce<Record<string, number>>((a, i) => ((a[i.categoria] = (a[i.categoria] ?? 0) + 1), a), {});
  console.log(`Seed concluído: ${itens.length} itens (${JSON.stringify(porCategoria)}), ${fotos} fotos, ${USUARIOS_TESTE.length} usuários.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
