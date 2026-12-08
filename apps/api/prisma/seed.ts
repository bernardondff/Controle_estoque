/*
 * Seed: importa /dados/itens.json e /dados/fotos/ (CLAUDE.md §11).
 * - Só cria o que falta: itens que já existem não são tocados (nome, fotos e cadastro editados
 *   pelo Administrador ficam como estão). Pode rodar de novo sem duplicar.
 * - Não cria movimentações: o saldo inicial vem do inventário inicial.
 * - Não inventa descrição, mínimo nem local (pendências de cadastro).
 * - Não cria usuários: o primeiro administrador vem de "npm run criar-admin".
 */
import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/repositorios/prisma.js";
import { PASTA_UPLOADS, RAIZ_PROJETO } from "../src/config.js";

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

  let fotos = 0;
  let novos = 0;
  for (const it of itens) {
    if (!/^ALM\d{6}$/.test(it.codigo)) throw new Error(`Código inválido no seed: ${it.codigo}`);
    if (await prisma.item.findUnique({ where: { codigo: it.codigo }, select: { codigo: true } })) continue;
    await prisma.item.create({ data: { codigo: it.codigo, numero: it.numero, nome: it.nome, categoria: it.categoria } });
    novos++;

    for (const f of it.fotos) {
      await fs.copyFile(path.join(PASTA_DADOS, "fotos", f.arquivo), path.join(PASTA_FOTOS_ITENS, f.arquivo));
      await prisma.fotoItem.create({
        data: { itemCodigo: it.codigo, caminho: `itens/${f.arquivo}`, ordem: f.ordem },
      });
      fotos++;
    }
  }

  const porCategoria = itens.reduce<Record<string, number>>((a, i) => ((a[i.categoria] = (a[i.categoria] ?? 0) + 1), a), {});
  console.log(`Seed concluído: ${novos} itens novos de ${itens.length} no arquivo (${JSON.stringify(porCategoria)}), ${fotos} fotos. Usuários: crie o administrador com "npm run criar-admin".`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
