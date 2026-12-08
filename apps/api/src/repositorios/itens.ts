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

/* ---------------- Cadastro (Administrador) ---------------- */

export interface ItemCadastro {
  codigo: string;
  numero: number;
  nome: string;
  categoria: "EST" | "MNT";
  etiquetaMnt: string | null;
  ativo: boolean;
  fotoPrincipal: string | null;
  movimentacoes: number;
}

/** Todos os itens, em uso ou não, com a foto principal e quantas movimentações têm. */
export async function listarItensCadastro(): Promise<ItemCadastro[]> {
  const itens = await prisma.item.findMany({
    orderBy: { numero: "asc" },
    select: {
      codigo: true, numero: true, nome: true, categoria: true, etiquetaMnt: true, ativo: true,
      fotos: { orderBy: { ordem: "asc" }, take: 1, select: { caminho: true } },
      _count: { select: { movimentacoes: true } },
    },
  });
  return itens.map(({ fotos, _count, ...i }) => ({ ...i, fotoPrincipal: fotos[0]?.caminho ?? null, movimentacoes: _count.movimentacoes }));
}

export async function contarMovimentacoesDoItem(codigo: string): Promise<number> {
  return prisma.movimentacao.count({ where: { itemCodigo: codigo } });
}

/** RN04: o próximo número é o maior já usado + 1 (itens nunca são apagados, então nada se reutiliza). */
export async function proximoNumero(): Promise<number> {
  const r = await prisma.item.aggregate({ _max: { numero: true } });
  return (r._max.numero ?? 0) + 1;
}

export interface DadosItem {
  nome: string;
  descricao?: string | null;
  categoria: "EST" | "MNT";
  etiquetaMnt?: string | null;
  estoqueMinimo: number;
  local?: string | null;
}

/**
 * Cria o item com o próximo código, dentro de uma transação. Se dois cadastros simultâneos
 * pegarem o mesmo número, o índice único recusa o segundo e ele tenta de novo com o seguinte.
 */
export async function criarItem(dados: DadosItem, formatar: (numero: number) => string): Promise<string> {
  for (let tentativa = 0; tentativa < 5; tentativa++) {
    try {
      return await prisma.$transaction(async (tx) => {
        const r = await tx.item.aggregate({ _max: { numero: true } });
        const numero = (r._max.numero ?? 0) + 1;
        const codigo = formatar(numero);
        await tx.item.create({ data: { ...dados, codigo, numero } });
        return codigo;
      });
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002") throw e;
    }
  }
  throw new Error("Não foi possível gerar um código livre. Tente de novo.");
}

export async function atualizarItem(codigo: string, dados: Partial<DadosItem> & { ativo?: boolean }): Promise<void> {
  await prisma.item.update({ where: { codigo }, data: dados });
}

/* ---------------- Fotos ---------------- */

export async function contarFotos(codigo: string): Promise<number> {
  return prisma.fotoItem.count({ where: { itemCodigo: codigo } });
}

/** Acrescenta a foto no fim da galeria. */
export async function adicionarFoto(codigo: string, caminho: string): Promise<{ id: number; caminho: string; ordem: number }> {
  return prisma.$transaction(async (tx) => {
    const r = await tx.fotoItem.aggregate({ where: { itemCodigo: codigo }, _max: { ordem: true } });
    return tx.fotoItem.create({
      data: { itemCodigo: codigo, caminho, ordem: (r._max.ordem ?? 0) + 1 },
      select: { id: true, caminho: true, ordem: true },
    });
  });
}

/** Remove o registro da foto e devolve o caminho do arquivo (ou null se não for deste item). */
export async function removerFoto(codigo: string, id: number): Promise<string | null> {
  const foto = await prisma.fotoItem.findFirst({ where: { id, itemCodigo: codigo }, select: { caminho: true } });
  if (!foto) return null;
  await prisma.fotoItem.delete({ where: { id } });
  return foto.caminho;
}

/** Coloca a foto em primeiro lugar, mantendo a ordem das outras. */
export async function tornarPrincipal(codigo: string, id: number): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const fotos = await tx.fotoItem.findMany({ where: { itemCodigo: codigo }, orderBy: { ordem: "asc" }, select: { id: true } });
    if (!fotos.some((f) => f.id === id)) return false;
    const nova = [id, ...fotos.map((f) => f.id).filter((x) => x !== id)];
    for (const [i, fotoId] of nova.entries()) await tx.fotoItem.update({ where: { id: fotoId }, data: { ordem: i + 1 } });
    return true;
  });
}

/** Dados impressos na etiqueta (inclui itens fora de uso: reimpressão é decisão do Administrador). */
export async function itensParaEtiqueta(codigos: string[]) {
  return prisma.item.findMany({
    where: { codigo: { in: codigos } },
    select: { codigo: true, nome: true, categoria: true, etiquetaMnt: true },
  });
}
