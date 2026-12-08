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

export interface ItemDetalhe extends Omit<ItemResumo, "fotoPrincipal"> {
  ativo: boolean;
  fotos: { id: number; caminho: string; ordem: number }[];
}

export async function buscarItem(codigo: string): Promise<ItemDetalhe | null> {
  const item = await prisma.item.findUnique({
    where: { codigo },
    include: { fotos: { orderBy: { ordem: "asc" }, select: { id: true, caminho: true, ordem: true } } },
  });
  if (!item) return null;
  const { criadoEm: _c, atualizadoEm: _u, ...resto } = item;
  return resto;
}

/** Itens cuja etiqueta MNT, já normalizada pelo chamador, é igual a `etiqueta`. */
export async function buscarPorEtiquetaMnt(
  etiqueta: string,
  normalizar: (t: string) => string,
): Promise<{ codigo: string; ativo: boolean }[]> {
  // Até ~200 itens (CLAUDE.md §10): comparar em memória evita depender do collation do banco.
  const comEtiqueta = await prisma.item.findMany({
    where: { etiquetaMnt: { not: null } },
    select: { codigo: true, ativo: true, etiquetaMnt: true },
    orderBy: { numero: "asc" },
  });
  return comEtiqueta
    .filter((i) => normalizar(i.etiquetaMnt!) === etiqueta)
    .map(({ codigo, ativo }) => ({ codigo, ativo }));
}

/** Código e textos de identificação de todos os itens, inclusive fora de uso (histórico). */
export async function listarIdentificacaoItens(): Promise<
  { codigo: string; nome: string; descricao: string | null; etiquetaMnt: string | null }[]
> {
  return prisma.item.findMany({
    orderBy: { numero: "asc" },
    select: { codigo: true, nome: true, descricao: true, etiquetaMnt: true },
  });
}
