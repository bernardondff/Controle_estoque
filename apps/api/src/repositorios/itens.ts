import { prisma } from "./prisma.js";

/*
 * Repositório de itens. As rotas e regras falam só com estas funções,
 * nunca com o Prisma diretamente — trocar de banco/plataforma muda só esta pasta.
 */

export interface ItemResumo {
  codigo: string;
  numero: number;
  nome: string;
  descricao: string | null;
  categoria: "EST" | "MNT";
  etiquetaMnt: string | null;
  estoqueMinimo: number;
  local: string | null;
  fotoPrincipal: string | null; // caminho relativo à pasta de uploads
}

export async function listarItensAtivos(): Promise<ItemResumo[]> {
  const itens = await prisma.item.findMany({
    where: { ativo: true },
    orderBy: { numero: "asc" },
    include: { fotos: { orderBy: { ordem: "asc" }, take: 1, select: { caminho: true } } },
  });
  return itens.map(({ fotos, ativo: _a, criadoEm: _c, atualizadoEm: _u, ...item }) => ({
    ...item,
    fotoPrincipal: fotos[0]?.caminho ?? null,
  }));
}

/**
 * Saldo atual de cada item = saldo_posterior da movimentação mais recente.
 * Itens sem movimentação não aparecem no mapa (saldo 0).
 */
export async function saldosAtuais(): Promise<Map<string, number>> {
  const ultimas = await prisma.movimentacao.findMany({
    orderBy: { dataHora: "desc" },
    distinct: ["itemCodigo"],
    select: { itemCodigo: true, saldoPosterior: true },
  });
  return new Map(ultimas.map((m) => [m.itemCodigo, m.saldoPosterior]));
}
