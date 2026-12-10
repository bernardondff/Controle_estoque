import {
  atualizarAlmoxarifado,
  buscarAlmoxarifado,
  criarAlmoxarifado,
  listarAlmoxarifados,
  pendentesDoAlmoxarifado,
  type Almoxarifado,
} from "../repositorios/almoxarifados.js";
import { slugDoNome } from "../regras/almoxarifados.js";
import { posicoes } from "./saldos.js";

export interface AlmoxarifadoComTotal extends Almoxarifado {
  unidades: number; // soma dos saldos de todos os itens neste almoxarifado
  reservado: number;
}

async function unidadesPorAlmoxarifado(): Promise<{ unidades: Map<string, number>; reservado: Map<string, number> }> {
  const unidades = new Map<string, number>();
  const reservado = new Map<string, number>();
  for (const p of (await posicoes()).values()) {
    for (const [id, s] of p.saldos) unidades.set(id, (unidades.get(id) ?? 0) + s);
    for (const [id, r] of p.reservados) reservado.set(id, (reservado.get(id) ?? 0) + r);
  }
  return { unidades, reservado };
}

export async function listarComTotais(): Promise<AlmoxarifadoComTotal[]> {
  const [lista, t] = await Promise.all([listarAlmoxarifados(), unidadesPorAlmoxarifado()]);
  return lista.map((a) => ({ ...a, unidades: t.unidades.get(a.id) ?? 0, reservado: t.reservado.get(a.id) ?? 0 }));
}

export type ResultadoCriacao = { tipo: "ok"; almoxarifado: Almoxarifado } | { tipo: "duplicado"; existente: Almoxarifado };

/** RF20: o id é o slug do nome; nomes que dão o mesmo slug são o mesmo almoxarifado. */
export async function cadastrarAlmoxarifado(nome: string): Promise<ResultadoCriacao> {
  const id = slugDoNome(nome);
  if (await criarAlmoxarifado(id, nome)) return { tipo: "ok", almoxarifado: { id, nome, ativo: true } };
  return { tipo: "duplicado", existente: (await buscarAlmoxarifado(id))! };
}

export type ResultadoEdicao =
  | { tipo: "ok"; almoxarifado: Almoxarifado }
  | { tipo: "nao-encontrado" }
  | { tipo: "com-saldo"; unidades: number }
  | { tipo: "com-pedidos"; pedidos: number };

/**
 * Renomeia ou desativa. Desativar exige o almoxarifado vazio e sem pedidos pendentes:
 * peças "presas" num local desativado não poderiam mais sair (transfira ou faça inventário antes).
 */
export async function editarAlmoxarifado(id: string, dados: { nome?: string; ativo?: boolean }): Promise<ResultadoEdicao> {
  const atual = await buscarAlmoxarifado(id);
  if (!atual) return { tipo: "nao-encontrado" };
  if (dados.ativo === false && atual.ativo) {
    const { unidades } = await unidadesPorAlmoxarifado();
    const n = unidades.get(id) ?? 0;
    if (n !== 0) return { tipo: "com-saldo", unidades: n };
    const pedidos = await pendentesDoAlmoxarifado(id);
    if (pedidos > 0) return { tipo: "com-pedidos", pedidos };
  }
  await atualizarAlmoxarifado(id, dados);
  return { tipo: "ok", almoxarifado: { ...atual, ...dados } };
}
