import { listarItensAtivos, type ItemResumo } from "../repositorios/itens.js";
import { contarPendentes } from "../repositorios/movimentacoes.js";
import { correspondeBusca } from "../regras/busca.js";
import { atendeFiltroSituacao, situacaoDoSaldo, type FiltroSituacao, type Situacao } from "../regras/situacao.js";
import { listarAlmoxarifados, POSICAO_VAZIA, posicoes, reservadoTotal, saldosPorAlmoxarifado, saldoTotal, type SaldoLocal } from "./saldos.js";

export interface ItemComSaldo extends Omit<ItemResumo, "fotoPrincipal"> {
  foto: string | null; // URL pública da foto principal
  /** Saldo exibido: do almoxarifado filtrado ou, sem filtro, o total. null para MNT (RN03). */
  saldo: number | null;
  saldoTotal: number | null;
  reservadoTotal: number | null;
  saldosPorAlmoxarifado: SaldoLocal[];
  situacao: Situacao | null; // sempre pelo saldo total (RN07)
}

export interface FiltrosItens {
  busca?: string;
  categoria?: "EST" | "MNT";
  situacao?: FiltroSituacao;
  almoxarifado?: string;
}

export const urlFoto = (caminho: string) => `/api/fotos/${caminho}`;

export async function listarItensComSaldo(filtros: FiltrosItens = {}): Promise<ItemComSaldo[]> {
  const [itens, pos, almoxarifados] = await Promise.all([listarItensAtivos(), posicoes(), listarAlmoxarifados()]);

  return itens
    .map(({ fotoPrincipal, ...item }): ItemComSaldo => {
      const foto = fotoPrincipal ? urlFoto(fotoPrincipal) : null;
      if (item.categoria === "MNT") {
        return { ...item, foto, saldo: null, saldoTotal: null, reservadoTotal: null, saldosPorAlmoxarifado: [], situacao: null };
      }
      const p = pos.get(item.codigo) ?? POSICAO_VAZIA;
      const total = saldoTotal(p);
      return {
        ...item,
        foto,
        saldo: filtros.almoxarifado ? (p.saldos.get(filtros.almoxarifado) ?? 0) : total,
        saldoTotal: total,
        reservadoTotal: reservadoTotal(p),
        saldosPorAlmoxarifado: saldosPorAlmoxarifado(p, almoxarifados, false),
        situacao: situacaoDoSaldo(total, item),
      };
    })
    .filter((i) => !filtros.categoria || i.categoria === filtros.categoria)
    .filter((i) => !filtros.situacao || (i.situacao !== null && atendeFiltroSituacao(i.situacao, filtros.situacao)))
    .filter((i) => !filtros.busca || correspondeBusca(filtros.busca, [i.nome, i.codigo, i.descricao, i.etiquetaMnt, i.local]));
}

export interface Indicadores {
  itensEmControle: number;
  unidadesEmEstoque: number;
  noPontoReposicao: number;
  criticosOuZerados: number;
  aguardandoAprovacao: number;
}

/** Os 5 indicadores do topo (itens de estoque em uso). */
export async function indicadores(): Promise<Indicadores> {
  const [itens, aguardandoAprovacao] = await Promise.all([listarItensComSaldo({ categoria: "EST" }), contarPendentes()]);
  return {
    itensEmControle: itens.length,
    unidadesEmEstoque: itens.reduce((s, i) => s + (i.saldoTotal ?? 0), 0),
    noPontoReposicao: itens.filter((i) => i.situacao === "repor").length,
    criticosOuZerados: itens.filter((i) => i.situacao === "critico" || i.situacao === "zerado").length,
    aguardandoAprovacao,
  };
}
