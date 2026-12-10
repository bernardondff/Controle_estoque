import { prisma } from "./prisma.js";

export interface Almoxarifado {
  id: string;
  nome: string;
  ativo: boolean;
}

const CAMPOS = { id: true, nome: true, ativo: true } as const;

/** Todos, ativos primeiro; o central abre a lista. */
export async function listarAlmoxarifados(): Promise<Almoxarifado[]> {
  const todos = await prisma.almoxarifado.findMany({ select: CAMPOS, orderBy: [{ criadoEm: "asc" }, { nome: "asc" }] });
  return todos.sort((a, b) => Number(b.ativo) - Number(a.ativo) || Number(b.id === "central") - Number(a.id === "central"));
}

export async function buscarAlmoxarifado(id: string): Promise<Almoxarifado | null> {
  return prisma.almoxarifado.findUnique({ where: { id }, select: CAMPOS });
}

/** Cria; devolve false se o id (slug) já existe. */
export async function criarAlmoxarifado(id: string, nome: string): Promise<boolean> {
  try {
    await prisma.almoxarifado.create({ data: { id, nome } });
    return true;
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return false;
    throw e;
  }
}

export async function atualizarAlmoxarifado(id: string, dados: { nome?: string; ativo?: boolean }): Promise<void> {
  await prisma.almoxarifado.update({ where: { id }, data: dados });
}

/** Pedidos pendentes que saem deste almoxarifado ou chegam nele. */
export async function pendentesDoAlmoxarifado(id: string): Promise<number> {
  return prisma.movimentacao.count({
    where: { pendente: true, aprovacao: { is: null }, OR: [{ almoxarifadoId: id }, { almoxarifadoDestinoId: id }] },
  });
}
