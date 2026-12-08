import { listarIdentificacaoItens } from "../repositorios/itens.js";
import {
  consultarMovimentacoes,
  type FiltroConsulta,
  type MovimentacaoComItem,
  type MovimentacaoVista,
} from "../repositorios/movimentacoes.js";
import { correspondeBusca } from "../regras/busca.js";
import { montarCsv } from "../regras/csv.js";
import { fimDoDia, formatarDataHora, inicioDoDia, type FiltrosHistorico } from "../regras/historico.js";
import { extrairCodigoAlm } from "../regras/leitura.js";
import { listarItensComSaldo, urlFoto } from "./estoque.js";

/** Limite de linhas de um CSV (10 mil movimentações/ano, CLAUDE.md §10: sobra folga). */
export const LIMITE_EXPORTACAO = 100_000;

export interface LinhaHistorico extends MovimentacaoVista {
  item: { codigo: string; nome: string; foto: string | null };
}

export interface PaginaHistorico {
  movimentacoes: LinhaHistorico[];
  total: number;
  pagina: number;
  porPagina: number;
}

/** O filtro "Item" aceita código ALM (exato) ou palavras do nome, descrição ou etiqueta MNT. */
async function codigosDoItem(texto: string): Promise<string[]> {
  const codigo = extrairCodigoAlm(texto);
  if (codigo) return [codigo];
  const itens = await listarIdentificacaoItens();
  return itens.filter((i) => correspondeBusca(texto, [i.nome, i.codigo, i.descricao, i.etiquetaMnt])).map((i) => i.codigo);
}

async function montarFiltro(f: FiltrosHistorico): Promise<FiltroConsulta> {
  return {
    itemCodigos: f.item ? await codigosDoItem(f.item) : undefined,
    desde: f.de ? inicioDoDia(f.de) : undefined,
    antes: f.ate ? fimDoDia(f.ate) : undefined,
    estacao: f.estacao,
    os: f.os,
    usuarioId: f.usuario,
    tipo: f.tipo,
  };
}

const comFoto = ({ item: { fotoPrincipal, ...item }, ...m }: MovimentacaoComItem): LinhaHistorico => ({
  ...m,
  item: { ...item, foto: fotoPrincipal ? urlFoto(fotoPrincipal) : null },
});

export async function consultarHistorico(f: FiltrosHistorico): Promise<PaginaHistorico> {
  const filtro = await montarFiltro(f);
  const { total, linhas } = await consultarMovimentacoes(filtro, (f.pagina - 1) * f.porPagina, f.porPagina);
  return { movimentacoes: linhas.map(comFoto), total, pagina: f.pagina, porPagina: f.porPagina };
}

const ROTULO_TIPO: Record<MovimentacaoVista["tipo"], string> = {
  ENTRADA: "Entrada",
  SAIDA: "Saída",
  INVENTARIO: "Inventário",
  ESTORNO: "Estorno",
};

/** CSV das movimentações do filtro (sem paginação), do mais recente ao mais antigo. */
export async function csvMovimentacoes(f: FiltrosHistorico): Promise<{ csv: string; truncado: boolean }> {
  const { total, linhas } = await consultarMovimentacoes(await montarFiltro(f), 0, LIMITE_EXPORTACAO);
  const csv = montarCsv(
    [
      "Data/hora", "Tipo", "Código", "Item", "Quantidade", "Variação", "Saldo anterior", "Saldo posterior",
      "Estação / origem", "OS / NF", "Motivo", "Observação", "Usuário", "Estornada", "Estorno de", "ID",
    ],
    linhas.map((m) => [
      formatarDataHora(m.dataHora),
      ROTULO_TIPO[m.tipo],
      m.item.codigo,
      m.item.nome,
      m.quantidade,
      m.saldoPosterior - m.saldoAnterior,
      m.saldoAnterior,
      m.saldoPosterior,
      m.estacao,
      m.os,
      m.motivo,
      m.observacao,
      m.usuario.nome,
      m.estornada ? "Sim" : "Não",
      m.estornoDe,
      m.id,
    ]),
  );
  return { csv, truncado: total > linhas.length };
}

const ROTULO_SITUACAO = { ok: "OK", critico: "Crítico", zerado: "Zerado" } as const;

/** CSV do saldo atual dos itens de estoque (EST). */
export async function csvSaldo(): Promise<string> {
  const itens = await listarItensComSaldo({ categoria: "EST" });
  return montarCsv(
    ["Código", "Item", "Descrição", "Local", "Estoque mínimo", "Saldo", "Situação"],
    itens.map((i) => [
      i.codigo, i.nome, i.descricao, i.local, i.estoqueMinimo, i.saldo, i.situacao ? ROTULO_SITUACAO[i.situacao] : null,
    ]),
  );
}
