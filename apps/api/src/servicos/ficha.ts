import { buscarItem } from "../repositorios/itens.js";
import { ultimasMovimentacoes, type MovimentacaoVista } from "../repositorios/movimentacoes.js";
import { situacaoDoSaldo, type Situacao } from "../regras/situacao.js";
import { urlFoto } from "./estoque.js";
import { listarAlmoxarifados, POSICAO_VAZIA, posicoes, reservadoTotal, saldosPorAlmoxarifado, saldoTotal, type SaldoLocal } from "./saldos.js";

export const LIMITE_ULTIMAS_MOVIMENTACOES = 12;

export interface FichaItem {
  item: {
    codigo: string;
    numero: number;
    nome: string;
    descricao: string | null;
    categoria: "EST" | "MNT";
    etiquetaMnt: string | null;
    estoqueMinimo: number;
    pontoReposicao: number;
    estoqueMaximo: number;
    exigeAprovacao: boolean;
    local: string | null;
    ativo: boolean;
    fotos: { id: number; url: string; ordem: number }[];
    /** Do almoxarifado pedido em ?almoxarifado=, ou o total. null para MNT (RN03). */
    saldo: number | null;
    saldoTotal: number | null;
    reservadoTotal: number | null;
    /** Todos os almoxarifados ativos (para escolher onde movimentar) e os desativados que ainda têm saldo. */
    saldosPorAlmoxarifado: SaldoLocal[];
    situacao: Situacao | null;
  };
  movimentacoes: MovimentacaoVista[];
}

export async function fichaDoItem(codigo: string, almoxarifado?: string): Promise<FichaItem | null> {
  const item = await buscarItem(codigo);
  if (!item) return null;
  const fotos = item.fotos.map(({ id, caminho, ordem }) => ({ id, url: urlFoto(caminho), ordem }));

  if (item.categoria === "MNT") {
    return {
      item: { ...item, fotos, saldo: null, saldoTotal: null, reservadoTotal: null, saldosPorAlmoxarifado: [], situacao: null },
      movimentacoes: [],
    };
  }

  const [pos, almoxarifados, movimentacoes] = await Promise.all([
    posicoes([codigo]),
    listarAlmoxarifados(),
    ultimasMovimentacoes(codigo, LIMITE_ULTIMAS_MOVIMENTACOES),
  ]);
  const p = pos.get(codigo) ?? POSICAO_VAZIA;
  const total = saldoTotal(p);
  return {
    item: {
      ...item,
      fotos,
      saldo: almoxarifado ? (p.saldos.get(almoxarifado) ?? 0) : total,
      saldoTotal: total,
      reservadoTotal: reservadoTotal(p),
      saldosPorAlmoxarifado: saldosPorAlmoxarifado(p, almoxarifados, true),
      situacao: situacaoDoSaldo(total, item),
    },
    movimentacoes,
  };
}
