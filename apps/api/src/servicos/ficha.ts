import { buscarItem } from "../repositorios/itens.js";
import { saldoDoItem, ultimasMovimentacoes, type MovimentacaoVista } from "../repositorios/movimentacoes.js";
import { situacaoDoSaldo, type Situacao } from "../regras/situacao.js";
import { urlFoto } from "./estoque.js";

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
    local: string | null;
    ativo: boolean;
    fotos: { id: number; url: string; ordem: number }[];
    saldo: number | null; // null para MNT (RN03)
    situacao: Situacao | null;
  };
  movimentacoes: MovimentacaoVista[];
}

export async function fichaDoItem(codigo: string): Promise<FichaItem | null> {
  const item = await buscarItem(codigo);
  if (!item) return null;

  const ehMnt = item.categoria === "MNT";
  const [saldo, movimentacoes] = ehMnt
    ? [null, []]
    : await Promise.all([saldoDoItem(codigo), ultimasMovimentacoes(codigo, LIMITE_ULTIMAS_MOVIMENTACOES)]);

  return {
    item: {
      ...item,
      fotos: item.fotos.map(({ id, caminho, ordem }) => ({ id, url: urlFoto(caminho), ordem })),
      saldo,
      situacao: saldo === null ? null : situacaoDoSaldo(saldo, item.estoqueMinimo),
    },
    movimentacoes,
  };
}
