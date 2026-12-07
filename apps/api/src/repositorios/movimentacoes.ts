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
