import type { Prisma } from "../generated/prisma/client.js";
import { situacaoDoPedido, type SituacaoPedido } from "../regras/aprovacao.js";
import type { Efeito, TipoMovimentacao } from "../regras/saldo.js";
import { prisma } from "./prisma.js";

/*
 * Repositório de movimentações. Só INSERT: movimentações são imutáveis (RN05); a decisão sobre
 * um pedido pendente vai para `aprovacoes` (RN13).
 */

export interface MovimentacaoVista {
  id: string;
  itemCodigo: string;
  tipo: TipoMovimentacao;
  quantidade: number;
  /** Saldo do almoxarifado (origem) antes e depois. Num pedido aprovado, os do momento da aprovação. */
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
  almoxarifado: { id: string; nome: string };
  almoxarifadoDestino: { id: string; nome: string } | null;
  /** null = valeu direto; senão a situação do pedido (RN11). */
  situacao: SituacaoPedido | null;
  aprovacao: {
    aprovada: boolean;
    motivoRejeicao: string | null;
    dataHora: Date;
    usuario: { id: string; nome: string };
  } | null;
}

const LOCAL = { select: { id: true, nome: true } } as const;

const INCLUIR_VISTA = {
  usuario: LOCAL,
  estorno: { select: { id: true } },
  almoxarifado: LOCAL,
  almoxarifadoDestino: LOCAL,
  aprovacao: {
    select: { aprovada: true, motivoRejeicao: true, dataHora: true, saldoAnterior: true, saldoPosterior: true, usuario: LOCAL },
  },
} satisfies Prisma.MovimentacaoInclude;

type LinhaVista = Prisma.MovimentacaoGetPayload<{ include: typeof INCLUIR_VISTA }>;

function paraVista(m: LinhaVista): MovimentacaoVista {
  const { usuarioId: _u, almoxarifadoId: _o, almoxarifadoDestinoId: _d, pendente, estorno, aprovacao, ...resto } = m;
  const aprovada = aprovacao?.aprovada === true;
  return {
    ...resto,
    saldoAnterior: aprovada ? (aprovacao.saldoAnterior ?? m.saldoAnterior) : m.saldoAnterior,
    saldoPosterior: aprovada ? (aprovacao.saldoPosterior ?? m.saldoPosterior) : m.saldoPosterior,
    estornada: !!estorno,
    situacao: situacaoDoPedido(pendente, aprovacao),
    aprovacao: aprovacao
      ? { aprovada: aprovacao.aprovada, motivoRejeicao: aprovacao.motivoRejeicao, dataHora: aprovacao.dataHora, usuario: aprovacao.usuario }
      : null,
  };
}

/** Filtro Prisma: movimentações que alteram o saldo (RN13). */
const QUE_VALEM = { OR: [{ pendente: false }, { aprovacao: { is: { aprovada: true } } }] } satisfies Prisma.MovimentacaoWhereInput;
/** Filtro Prisma: pedidos ainda sem decisão. */
const PENDENTES = { pendente: true, aprovacao: { is: null } } satisfies Prisma.MovimentacaoWhereInput;
/** Filtro Prisma: pedidos que reservam quantidade na origem (RN12). */
const RESERVAM = { ...PENDENTES, tipo: { in: ["SAIDA", "TRANSFERENCIA"] } } satisfies Prisma.MovimentacaoWhereInput;

export async function ultimasMovimentacoes(codigo: string, limite: number): Promise<MovimentacaoVista[]> {
  const movs = await prisma.movimentacao.findMany({
    where: { itemCodigo: codigo },
    orderBy: [{ dataHora: "desc" }, { id: "desc" }],
    take: limite,
    include: INCLUIR_VISTA,
  });
  return movs.map(paraVista);
}

/* ---------------- Saldo e reserva ---------------- */

const SELECAO_EFEITO = {
  id: true, itemCodigo: true, tipo: true, quantidade: true, almoxarifadoId: true, almoxarifadoDestinoId: true,
  saldoAnterior: true, saldoPosterior: true, dataHora: true, aprovacao: { select: { dataHora: true } },
} satisfies Prisma.MovimentacaoSelect;

type LinhaEfeito = Prisma.MovimentacaoGetPayload<{ select: typeof SELECAO_EFEITO }>;

/** Momento em que a movimentação passou a valer: a aprovação, se houve; senão o registro. */
const momento = (m: LinhaEfeito) => (m.aprovacao?.dataHora ?? m.dataHora).getTime();

function ordenarEfeitos(linhas: LinhaEfeito[]): (Efeito & { itemCodigo: string })[] {
  return linhas
    .sort((a, b) => momento(a) - momento(b) || a.dataHora.getTime() - b.dataHora.getTime() || a.id.localeCompare(b.id))
    .map(({ id: _i, dataHora: _d, aprovacao: _a, ...e }) => e);
}

/** Movimentações que valem, em ordem de momento efetivo (de todos os itens ou só dos indicados). */
export async function efeitosQueValem(itemCodigos?: string[]): Promise<(Efeito & { itemCodigo: string })[]> {
  const linhas = await prisma.movimentacao.findMany({
    where: { ...QUE_VALEM, ...(itemCodigos && { itemCodigo: { in: itemCodigos } }) },
    select: SELECAO_EFEITO,
  });
  return ordenarEfeitos(linhas);
}

/** Reservado por item e almoxarifado de origem (RN12). */
export async function reservas(itemCodigos?: string[]): Promise<Map<string, Map<string, number>>> {
  const grupos = await prisma.movimentacao.groupBy({
    by: ["itemCodigo", "almoxarifadoId"],
    where: { ...RESERVAM, ...(itemCodigos && { itemCodigo: { in: itemCodigos } }) },
    _sum: { quantidade: true },
  });
  const r = new Map<string, Map<string, number>>();
  for (const g of grupos) {
    if (!r.has(g.itemCodigo)) r.set(g.itemCodigo, new Map());
    r.get(g.itemCodigo)!.set(g.almoxarifadoId, g._sum.quantidade ?? 0);
  }
  return r;
}

/* ---------------- Gravação (sob trava do item) ---------------- */

export interface DadosLancamento {
  itemCodigo: string;
  tipo: TipoMovimentacao;
  quantidade: number;
  usuarioId: string;
  almoxarifadoId: string;
  almoxarifadoDestinoId?: string;
  pendente: boolean;
  saldoAnterior: number; // do almoxarifado de origem
  saldoPosterior: number;
  estornoDe?: string; // só no ESTORNO: o lançamento original (único: um estorno por lançamento)
  estacao?: string;
  os?: string;
  motivo: string;
  observacao?: string;
}

export interface DadosDecisao {
  movimentacaoId: string;
  aprovada: boolean;
  usuarioId: string;
  motivoRejeicao?: string;
  saldoAnterior?: number;
  saldoPosterior?: number;
}

/** Operações disponíveis dentro da transação de um item. */
export interface TransacaoItem {
  /** Movimentações que valem deste item, em ordem. */
  efeitos(): Promise<Efeito[]>;
  /** Reservado do item num almoxarifado (pedidos pendentes de saída e transferência). */
  reservado(almoxarifadoId: string): Promise<number>;
  /** Este pedido já tem decisão? */
  decidido(movimentacaoId: string): Promise<boolean>;
  inserir(dados: DadosLancamento): Promise<MovimentacaoVista>;
  decidir(dados: DadosDecisao): Promise<MovimentacaoVista>;
}

/*
 * Trava por item dentro do processo: dois lançamentos ou decisões do mesmo item nunca leem o
 * mesmo saldo e reservado ao mesmo tempo. Travar o item inteiro cobre (item, almoxarifado) e a
 * transferência, que mexe em dois almoxarifados. Basta para o esboço (um processo com SQLite).
 * Com PostgreSQL e mais de uma instância, trocar por `SELECT ... FOR UPDATE` na linha do item.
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
 * Executa `tarefa` numa transação, sob a trava do item. Datas/horas são do servidor e
 * estritamente crescentes por item (registros e aprovações), para a ordem do saldo ser única.
 */
export function comTransacaoDoItem<T>(codigo: string, tarefa: (t: TransacaoItem) => Promise<T>): Promise<T> {
  return comTravaDoItem(codigo, () =>
    prisma.$transaction(async (tx) => {
      async function proximoMomento(): Promise<Date> {
        const [ultimaMov, ultimaDecisao] = await Promise.all([
          tx.movimentacao.findFirst({ where: { itemCodigo: codigo }, orderBy: { dataHora: "desc" }, select: { dataHora: true } }),
          tx.aprovacao.findFirst({ where: { movimentacao: { itemCodigo: codigo } }, orderBy: { dataHora: "desc" }, select: { dataHora: true } }),
        ]);
        const ultimo = Math.max(ultimaMov?.dataHora.getTime() ?? 0, ultimaDecisao?.dataHora.getTime() ?? 0);
        return new Date(Math.max(Date.now(), ultimo + 1));
      }

      const t: TransacaoItem = {
        async efeitos() {
          const linhas = await tx.movimentacao.findMany({ where: { ...QUE_VALEM, itemCodigo: codigo }, select: SELECAO_EFEITO });
          return ordenarEfeitos(linhas);
        },
        async reservado(almoxarifadoId) {
          const r = await tx.movimentacao.aggregate({ where: { ...RESERVAM, itemCodigo: codigo, almoxarifadoId }, _sum: { quantidade: true } });
          return r._sum.quantidade ?? 0;
        },
        async decidido(movimentacaoId) {
          return !!(await tx.aprovacao.findUnique({ where: { movimentacaoId }, select: { movimentacaoId: true } }));
        },
        async inserir(dados) {
          if (dados.itemCodigo !== codigo) throw new Error("Lançamento de outro item dentro da trava.");
          const criada = await tx.movimentacao.create({ data: { ...dados, dataHora: await proximoMomento() }, include: INCLUIR_VISTA });
          return paraVista(criada);
        },
        async decidir(dados) {
          await tx.aprovacao.create({ data: { ...dados, dataHora: await proximoMomento() } });
          return paraVista(await tx.movimentacao.findUniqueOrThrow({ where: { id: dados.movimentacaoId }, include: INCLUIR_VISTA }));
        },
      };
      return tarefa(t);
    }),
  );
}

/* ---------------- Pedidos (aprovação) ---------------- */

/** Movimentação com o que a aprovação e o estorno precisam saber. */
export async function buscarMovimentacao(id: string) {
  const m = await prisma.movimentacao.findUnique({
    where: { id },
    include: {
      ...INCLUIR_VISTA,
      item: { select: { codigo: true, nome: true, categoria: true, ativo: true, estoqueMinimo: true, pontoReposicao: true, estoqueMaximo: true } },
    },
  });
  if (!m) return null;
  const { item, ...linha } = m;
  return { ...paraVista(linha), pendente: m.pendente, almoxarifadoId: m.almoxarifadoId, almoxarifadoDestinoId: m.almoxarifadoDestinoId, item };
}

export interface PedidoPendente extends MovimentacaoVista {
  item: { codigo: string; nome: string; fotoPrincipal: string | null };
}

const INCLUIR_COM_ITEM = {
  ...INCLUIR_VISTA,
  item: {
    select: { codigo: true, nome: true, fotos: { orderBy: { ordem: "asc" }, take: 1, select: { caminho: true } } },
  },
} satisfies Prisma.MovimentacaoInclude;

type LinhaComItem = Prisma.MovimentacaoGetPayload<{ include: typeof INCLUIR_COM_ITEM }>;

function paraVistaComItem({ item: { fotos, ...item }, ...m }: LinhaComItem): MovimentacaoComItem {
  return { ...paraVista(m), item: { ...item, fotoPrincipal: fotos[0]?.caminho ?? null } };
}

/** Fila de pedidos sem decisão, do mais antigo para o mais novo. */
export async function listarPendentes(): Promise<PedidoPendente[]> {
  const movs = await prisma.movimentacao.findMany({
    where: PENDENTES,
    orderBy: [{ dataHora: "asc" }, { id: "asc" }],
    include: INCLUIR_COM_ITEM,
  });
  return movs.map(paraVistaComItem);
}

export async function contarPendentes(): Promise<number> {
  return prisma.movimentacao.count({ where: PENDENTES });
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
  tipo?: TipoMovimentacao;
  almoxarifadoId?: string; // origem ou destino
  situacao?: SituacaoPedido;
}

export interface MovimentacaoComItem extends MovimentacaoVista {
  item: { codigo: string; nome: string; fotoPrincipal: string | null };
}

const ONDE_SITUACAO: Record<SituacaoPedido, Prisma.MovimentacaoWhereInput> = {
  pendente: PENDENTES,
  aprovada: { pendente: true, aprovacao: { is: { aprovada: true } } },
  rejeitada: { pendente: true, aprovacao: { is: { aprovada: false } } },
};

function ondeHistorico(f: FiltroConsulta): Prisma.MovimentacaoWhereInput {
  const e: Prisma.MovimentacaoWhereInput[] = [];
  if (f.itemCodigos) e.push({ itemCodigo: { in: f.itemCodigos } });
  if (f.desde || f.antes) e.push({ dataHora: { ...(f.desde && { gte: f.desde }), ...(f.antes && { lt: f.antes }) } });
  if (f.estacao) e.push({ estacao: { contains: f.estacao } });
  if (f.os) e.push({ os: { contains: f.os } });
  if (f.usuarioId) e.push({ usuarioId: f.usuarioId });
  if (f.tipo) e.push({ tipo: f.tipo });
  if (f.almoxarifadoId) e.push({ OR: [{ almoxarifadoId: f.almoxarifadoId }, { almoxarifadoDestinoId: f.almoxarifadoId }] });
  if (f.situacao) e.push(ONDE_SITUACAO[f.situacao]);
  return { AND: e };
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
      include: INCLUIR_COM_ITEM,
    }),
  ]);
  return { total, linhas: movs.map(paraVistaComItem) };
}

/** Quem já registrou alguma movimentação (para o filtro "Usuário"). Só id e nome. */
export async function usuariosComMovimentacoes(): Promise<{ id: string; nome: string }[]> {
  return prisma.usuario.findMany({
    where: { movimentacoes: { some: {} } },
    select: { id: true, nome: true },
    orderBy: { nome: "asc" },
  });
}

/* ---------------- Relatórios ---------------- */

/**
 * Entradas e saídas que valem e não foram estornadas, desde `desde`
 * (data do registro). Transferência e inventário não entram.
 */
export async function lancamentosParaRelatorio(desde: Date, tipos: ("ENTRADA" | "SAIDA")[]) {
  const linhas = await prisma.movimentacao.findMany({
    where: { ...QUE_VALEM, tipo: { in: tipos }, dataHora: { gte: desde }, estorno: { is: null } },
    select: { tipo: true, quantidade: true, dataHora: true, itemCodigo: true, estacao: true },
  });
  return linhas as { tipo: "ENTRADA" | "SAIDA"; quantidade: number; dataHora: Date; itemCodigo: string; estacao: string | null }[];
}

/* ---------------- Ordens de serviço ---------------- */

/** Movimentações com OS (saídas e seus estornos), com item e situação. */
export async function movimentacoesComOS(): Promise<MovimentacaoComItem[]> {
  const movs = await prisma.movimentacao.findMany({
    where: { os: { not: null } },
    orderBy: [{ dataHora: "desc" }, { id: "desc" }],
    include: INCLUIR_COM_ITEM,
  });
  return movs.map(paraVistaComItem);
}

/** Saídas que valem, não estornadas, com OS (para contar as peças de cada OS). */
export async function saidasComOS(): Promise<{ os: string; quantidade: number }[]> {
  const linhas = await prisma.movimentacao.findMany({
    where: { ...QUE_VALEM, tipo: "SAIDA", os: { not: null }, estorno: { is: null } },
    select: { os: true, quantidade: true },
  });
  return linhas.map((l) => ({ os: l.os!, quantidade: l.quantidade }));
}
