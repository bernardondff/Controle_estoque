import { listarItensAtivos, saldosAtuais, type ItemResumo } from "../repositorios/itens.js";
import { correspondeBusca } from "../regras/busca.js";
import { atendeFiltroSituacao, situacaoDoSaldo, type FiltroSituacao, type Situacao } from "../regras/situacao.js";

export interface ItemComSaldo extends Omit<ItemResumo, "fotoPrincipal"> {
  foto: string | null; // URL pública da foto principal
  saldo: number | null; // null para MNT (RN03)
  situacao: Situacao | null;
}

export interface FiltrosItens {
  busca?: string;
  categoria?: "EST" | "MNT";
  situacao?: FiltroSituacao;
}

export const urlFoto = (caminho: string) => `/api/fotos/${caminho}`;

export async function listarItensComSaldo(filtros: FiltrosItens = {}): Promise<ItemComSaldo[]> {
  const [itens, saldos] = await Promise.all([listarItensAtivos(), saldosAtuais()]);

  return itens
    .map(({ fotoPrincipal, ...item }): ItemComSaldo => {
      const ehMnt = item.categoria === "MNT";
      const saldo = ehMnt ? null : (saldos.get(item.codigo) ?? 0);
      return {
        ...item,
        foto: fotoPrincipal ? urlFoto(fotoPrincipal) : null,
        saldo,
        situacao: saldo === null ? null : situacaoDoSaldo(saldo, item.estoqueMinimo),
      };
    })
    .filter((i) => !filtros.categoria || i.categoria === filtros.categoria)
    .filter((i) => !filtros.situacao || (i.situacao !== null && atendeFiltroSituacao(i.situacao, filtros.situacao)))
    .filter((i) => !filtros.busca || correspondeBusca(filtros.busca, [i.nome, i.codigo, i.descricao, i.etiquetaMnt, i.local]));
}
