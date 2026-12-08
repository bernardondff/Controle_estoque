import { prisma } from "./prisma.js";

export interface MovimentacaoVista {
  id: string;
  itemCodigo: string;
  tipo: "ENTRADA" | "SAIDA" | "INVENTARIO" | "ESTORNO";
  quantidade: number;
  saldoAnterior: number;
  saldoPosterior: number;
  dataHora: Date;
  estacao: string | null;
  os: string | null;
  motivo: string;
  observacao: string | null;
  estornoDe: string | null;
  estornada: boolean;
  usuario: { id: string; nome: string };
}

/** Saldo atual de um item (0 se nunca movimentado). */
export async function saldoDoItem(codigo: string): Promise<number> {
  const ultima = await prisma.movimentacao.findFirst({
    where: { itemCodigo: codigo },
    orderBy: { dataHora: "desc" },
    select: { saldoPosterior: true },
  });
  return ultima?.saldoPosterior ?? 0;
}

export async function ultimasMovimentacoes(codigo: string, limite: number): Promise<MovimentacaoVista[]> {
  const movs = await prisma.movimentacao.findMany({
    where: { itemCodigo: codigo },
    orderBy: { dataHora: "desc" },
    take: limite,
    include: { usuario: { select: { id: true, nome: true } }, estorno: { select: { id: true } } },
  });
  return movs.map(({ usuarioId: _u, estorno, ...m }) => ({ ...m, estornada: !!estorno }));
}

/* ---------------- Gravação ---------------- */

export interface DadosLancamento {
  itemCodigo: string;
  tipo: "ENTRADA" | "SAIDA" | "INVENTARIO" | "ESTORNO";
  quantidade: number;
  usuarioId: string;
  estornoDe?: string; // só no ESTORNO: o lançamento original (único: um estorno por lançamento)
  estacao?: string;
  os?: string;
  motivo: string;
  observacao?: string;
}

export type ResultadoLancamento =
  | { ok: true; movimentacao: MovimentacaoVista }
  | { ok: false; saldoAtual: number };

/*
 * Trava por item dentro do processo: dois lançamentos do mesmo item nunca leem o mesmo
 * saldo ao mesmo tempo. Basta para o esboço (um único processo da API com SQLite).
 * Com PostgreSQL e mais de uma instância, trocar por `SELECT ... FOR UPDATE` na linha do
 * item dentro da transação abaixo.
 */
const filas = new Map<string, Promise<void>>();

async function comTravaDoItem<T>(codigo: string, tarefa: () => Promise<T>): Promise<T> {
  const anterior = filas.get(codigo) ?? Promise.resolve();
  let liberar!: () => void;
  const minha = anterior.then(() => new Promise<void>((r) => (liberar = r)));
  filas.set(codigo, minha);
  await anterior;
  try {
    return await tarefa();
  } finally {
    liberar();
    if (filas.get(codigo) === minha) filas.delete(codigo);
  }
}

/**
 * Lê o saldo atual, aplica `calcular` e grava o lançamento — tudo na mesma transação e sob a
 * trava do item. `calcular` devolve null para recusar (RN01). Só INSERT: movimentações são
 * imutáveis (RN05). A data/hora é do servidor e estritamente crescente por item, para que
 * "a mais recente" seja sempre única.
 */
export function registrarLancamento(
  dados: DadosLancamento,
  calcular: (saldoAnterior: number) => number | null,
): Promise<ResultadoLancamento> {
  return comTravaDoItem(dados.itemCodigo, () =>
    prisma.$transaction(async (tx) => {
      const ultima = await tx.movimentacao.findFirst({
        where: { itemCodigo: dados.itemCodigo },
        orderBy: { dataHora: "desc" },
        select: { saldoPosterior: true, dataHora: true },
      });
      const saldoAnterior = ultima?.saldoPosterior ?? 0;
      const posterior = calcular(saldoAnterior);
      if (posterior === null) return { ok: false as const, saldoAtual: saldoAnterior };

      const agora = Date.now();
      const dataHora = new Date(ultima ? Math.max(agora, ultima.dataHora.getTime() + 1) : agora);
      const criada = await tx.movimentacao.create({
        data: { ...dados, saldoAnterior, saldoPosterior: posterior, dataHora },
        include: { usuario: { select: { id: true, nome: true } } },
      });
      const { usuarioId: _u, ...m } = criada;
      return { ok: true as const, movimentacao: { ...m, estornada: false } };
    }),
  );
}

/* ---------------- Estações (autocompletar) ---------------- */

/** Estações cadastradas (tabela oficial, quando existir). */
export async function estacoesCadastradas(): Promise<{ id: string; nome: string; cidade: string | null }[]> {
  return prisma.estacao.findMany({ orderBy: { nome: "asc" } });
}

/** Valores já usados no campo estação, por tipo de lançamento, do mais usado ao menos usado. */
export async function estacoesUsadas(tipo: "SAIDA" | "ENTRADA"): Promise<string[]> {
  const grupos = await prisma.movimentacao.groupBy({
    by: ["estacao"],
    where: { tipo, estacao: { not: null } },
    _count: { estacao: true },
    orderBy: { _count: { estacao: "desc" } },
    take: 500,
  });
  return grupos.map((g) => g.estacao!).filter(Boolean);
}

/* ---------------- Histórico (consulta e exportação) ---------------- */

export interface FiltroConsulta {
  itemCodigos?: string[]; // já resolvidos pelo serviço (nome → códigos)
  desde?: Date; // inclusivo
  antes?: Date; // exclusivo
  estacao?: string; // contém
  os?: string; // contém
  usuarioId?: string;
  tipo?: MovimentacaoVista["tipo"];
}

export interface MovimentacaoComItem extends MovimentacaoVista {
  item: { codigo: string; nome: string; fotoPrincipal: string | null };
}

function ondeHistorico(f: FiltroConsulta) {
  return {
    ...(f.itemCodigos && { itemCodigo: { in: f.itemCodigos } }),
    ...((f.desde || f.antes) && { dataHora: { ...(f.desde && { gte: f.desde }), ...(f.antes && { lt: f.antes }) } }),
    ...(f.estacao && { estacao: { contains: f.estacao } }),
    ...(f.os && { os: { contains: f.os } }),
    ...(f.usuarioId && { usuarioId: f.usuarioId }),
    ...(f.tipo && { tipo: f.tipo }),
  };
}

/** Movimentações do filtro, da mais recente para a mais antiga, e o total sem paginação. */
export async function consultarMovimentacoes(
  filtro: FiltroConsulta,
  pular: number,
  limite: number,
): Promise<{ total: number; linhas: MovimentacaoComItem[] }> {
  const where = ondeHistorico(filtro);
  const [total, movs] = await Promise.all([
    prisma.movimentacao.count({ where }),
    prisma.movimentacao.findMany({
      where,
      orderBy: [{ dataHora: "desc" }, { id: "desc" }],
      skip: pular,
      take: limite,
      include: {
        usuario: { select: { id: true, nome: true } },
        estorno: { select: { id: true } },
        item: {
          select: { codigo: true, nome: true, fotos: { orderBy: { ordem: "asc" }, take: 1, select: { caminho: true } } },
        },
      },
    }),
  ]);
  return {
    total,
    linhas: movs.map(({ usuarioId: _u, estorno, item: { fotos, ...item }, ...m }) => ({
      ...m,
      estornada: !!estorno,
      item: { ...item, fotoPrincipal: fotos[0]?.caminho ?? null },
    })),
  };
}

/** Quem já registrou alguma movimentação (para o filtro "Usuário"). Só id e nome. */
export async function usuariosComMovimentacoes(): Promise<{ id: string; nome: string }[]> {
  return prisma.usuario.findMany({
    where: { movimentacoes: { some: {} } },
    select: { id: true, nome: true },
    orderBy: { nome: "asc" },
  });
}

/* ---------------- Estorno ---------------- */

/** Lançamento original de um estorno, com o que as regras precisam do item. */
export async function buscarParaEstorno(id: string) {
  return prisma.movimentacao.findUnique({
    where: { id },
    select: {
      id: true, itemCodigo: true, tipo: true, quantidade: true, saldoAnterior: true, saldoPosterior: true,
      dataHora: true, estacao: true, os: true,
      estorno: { select: { id: true } },
      item: { select: { categoria: true, ativo: true, estoqueMinimo: true } },
    },
  });
}
