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
import { listarAlmoxarifados } from "./saldos.js";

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
    almoxarifadoId: f.almoxarifado,
    situacao: f.situacao,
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
  TRANSFERENCIA: "Transferência",
};

const ROTULO_PEDIDO = { pendente: "Aguardando aprovação", aprovada: "Aprovada", rejeitada: "Rejeitada" } as const;

/** Variação no saldo total: transferência não muda; pedido pendente ou rejeitado não alterou nada. */
function variacaoTotal(m: MovimentacaoVista): number | null {
  if (m.situacao === "pendente" || m.situacao === "rejeitada") return null;
  if (m.tipo === "TRANSFERENCIA" || (m.tipo === "ESTORNO" && m.almoxarifadoDestino)) return 0;
  return m.saldoPosterior - m.saldoAnterior;
}

/** CSV das movimentações do filtro (sem paginação), do mais recente ao mais antigo. */
export async function csvMovimentacoes(f: FiltrosHistorico): Promise<{ csv: string; truncado: boolean }> {
  const { total, linhas } = await consultarMovimentacoes(await montarFiltro(f), 0, LIMITE_EXPORTACAO);
  const csv = montarCsv(
    [
      "Data/hora", "Tipo", "Código", "Item", "Almoxarifado", "Destino", "Quantidade", "Variação no total",
      "Saldo anterior (almox.)", "Saldo posterior (almox.)", "Estação / origem", "OS / NF", "Motivo", "Observação",
      "Usuário", "Situação", "Decidido por", "Decidido em", "Motivo da rejeição", "Estornada", "Estorno de", "ID",
    ],
    linhas.map((m) => [
      formatarDataHora(m.dataHora),
      ROTULO_TIPO[m.tipo],
      m.item.codigo,
      m.item.nome,
      m.almoxarifado.nome,
      m.almoxarifadoDestino?.nome,
      m.quantidade,
      variacaoTotal(m),
      m.situacao === "pendente" || m.situacao === "rejeitada" ? null : m.saldoAnterior,
      m.situacao === "pendente" || m.situacao === "rejeitada" ? null : m.saldoPosterior,
      m.estacao,
      m.os,
      m.motivo,
      m.observacao,
      m.usuario.nome,
      m.situacao ? ROTULO_PEDIDO[m.situacao] : "Sem aprovação",
      m.aprovacao?.usuario.nome,
      m.aprovacao ? formatarDataHora(m.aprovacao.dataHora) : null,
      m.aprovacao?.motivoRejeicao,
      m.estornada ? "Sim" : "Não",
      m.estornoDe,
      m.id,
    ]),
  );
  return { csv, truncado: total > linhas.length };
}

const ROTULO_SITUACAO = {
  ok: "Em estoque", critico: "Crítico", zerado: "Zerado", repor: "Repor", excesso: "Acima do máximo",
} as const;

/** CSV do saldo atual dos itens de estoque (EST), com uma coluna por almoxarifado. */
export async function csvSaldo(): Promise<string> {
  const [itens, almoxarifados] = await Promise.all([listarItensComSaldo({ categoria: "EST" }), listarAlmoxarifados()]);
  // Ativos sempre; desativados só se algum item ainda tiver saldo lá.
  const colunas = almoxarifados.filter((a) => a.ativo || itens.some((i) => i.saldosPorAlmoxarifado.some((l) => l.almoxarifadoId === a.id)));
  const nivel = (n: number) => (n > 0 ? n : null);
  return montarCsv(
    [
      "Código", "Item", "Descrição", "Local",
      ...colunas.map((a) => `Saldo — ${a.nome}${a.ativo ? "" : " (desativado)"}`),
      "Saldo total", "Reservado", "Mínimo", "Ponto de reposição", "Máximo", "Situação", "Exige aprovação",
    ],
    itens.map((i) => [
      i.codigo, i.nome, i.descricao, i.local,
      ...colunas.map((a) => i.saldosPorAlmoxarifado.find((l) => l.almoxarifadoId === a.id)?.saldo ?? 0),
      i.saldoTotal, i.reservadoTotal, nivel(i.estoqueMinimo), nivel(i.pontoReposicao), nivel(i.estoqueMaximo),
      i.situacao ? ROTULO_SITUACAO[i.situacao] : null, i.exigeAprovacao ? "Sim" : "Não",
    ]),
  );
}
