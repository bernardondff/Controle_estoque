import { prisma } from "./prisma.js";
import type { NovaOS, PrioridadeOS, StatusOS } from "../regras/ordens.js";

export interface OSVista {
  numero: string;
  titulo: string;
  estacao: string;
  motivo: string;
  prioridade: PrioridadeOS;
  status: StatusOS;
  descricao: string | null;
  abertaEm: Date;
  concluidaEm: Date | null;
  responsavel: { id: string; nome: string } | null;
}

const SELECAO = {
  numero: true, titulo: true, estacao: true, motivo: true, prioridade: true, status: true,
  descricao: true, abertaEm: true, concluidaEm: true,
  responsavel: { select: { id: true, nome: true } },
} as const;

export async function listarOS(status?: StatusOS): Promise<OSVista[]> {
  return prisma.ordemServico.findMany({ where: status ? { status } : {}, select: SELECAO });
}

export async function buscarOS(numero: string): Promise<OSVista | null> {
  return prisma.ordemServico.findUnique({ where: { numero }, select: SELECAO });
}

export async function contarPorStatus(): Promise<Record<StatusOS, number>> {
  const grupos = await prisma.ordemServico.groupBy({ by: ["status"], _count: { _all: true } });
  const r: Record<StatusOS, number> = { ABERTA: 0, EM_ANDAMENTO: 0, CONCLUIDA: 0 };
  for (const g of grupos) r[g.status] = g._count._all;
  return r;
}

/** Cria a OS; null se o nº já existe. */
export async function criarOS(dados: NovaOS, responsavelId: string): Promise<OSVista | null> {
  if (await prisma.ordemServico.findUnique({ where: { numero: dados.numero }, select: { numero: true } })) return null;
  return prisma.ordemServico.create({ data: { ...dados, responsavelId }, select: SELECAO });
}

export async function gravarStatus(numero: string, status: StatusOS): Promise<OSVista> {
  return prisma.ordemServico.update({
    where: { numero },
    data: { status, concluidaEm: status === "CONCLUIDA" ? new Date() : null },
    select: SELECAO,
  });
}

/**
 * Peças retiradas por OS: soma das saídas com o mesmo nº, descontando as estornadas.
 * Comparação sem diferença de maiúsculas (o campo OS da saída é digitado livremente).
 */
export async function pecasPorOS(numeros: string[]): Promise<Map<string, number>> {
  const r = new Map<string, number>();
  if (!numeros.length) return r;
  const saidas = await prisma.movimentacao.findMany({
    where: { tipo: "SAIDA", os: { not: null }, estorno: { is: null } },
    select: { os: true, quantidade: true },
  });
  const procurados = new Set(numeros);
  for (const s of saidas) {
    const n = s.os!.trim().toUpperCase();
    if (procurados.has(n)) r.set(n, (r.get(n) ?? 0) + s.quantidade);
  }
  return r;
}

/** Movimentações (saídas e seus estornos) ligadas a uma OS, da mais recente para a mais antiga. */
export async function movimentacoesDaOS(numero: string) {
  const movs = await prisma.movimentacao.findMany({
    where: { os: { not: null } },
    orderBy: [{ dataHora: "desc" }, { id: "desc" }],
    include: {
      usuario: { select: { id: true, nome: true } },
      estorno: { select: { id: true } },
      item: {
        select: { codigo: true, nome: true, fotos: { orderBy: { ordem: "asc" }, take: 1, select: { caminho: true } } },
      },
    },
  });
  return movs
    .filter((m) => m.os!.trim().toUpperCase() === numero)
    .map(({ usuarioId: _u, estorno, item: { fotos, ...item }, ...m }) => ({
      ...m,
      estornada: !!estorno,
      item: { ...item, fotoPrincipal: fotos[0]?.caminho ?? null },
    }));
}
