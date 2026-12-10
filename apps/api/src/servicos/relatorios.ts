import { lancamentosParaRelatorio } from "../repositorios/movimentacoes.js";
import { movimentoMensal, quantidadeParaComprar, ranking, ultimosMeses, type MovimentoMes } from "../regras/relatorios.js";
import { inicioDoDia } from "../regras/historico.js";
import type { Situacao } from "../regras/situacao.js";
import { listarItensComSaldo } from "./estoque.js";

/*
 * Relatórios (RF24, RF25). Contam só movimentações que valem e não foram estornadas:
 * pedido pendente ou rejeitado não é consumo; saída estornada foi um engano.
 */

const DIA = 24 * 3600 * 1000;
export const DIAS_CONSUMO_SUGESTAO = 90;

const desdeDias = (dias: number, agora = new Date()) => new Date(agora.getTime() - dias * DIA);

export interface LinhaSugestao {
  codigo: string;
  nome: string;
  foto: string | null;
  saldo: number;
  estoqueMinimo: number;
  pontoReposicao: number;
  estoqueMaximo: number;
  situacao: Situacao;
  saidas90: number;
  /** RN18: máximo − saldo; null = máximo não definido. */
  comprar: number | null;
}

const GRAVIDADE: Partial<Record<Situacao, number>> = { zerado: 0, critico: 1, repor: 2 };

/** RF24/RN18: itens no ponto de reposição, críticos ou zerados, do mais grave ao menos grave. */
export async function sugestaoDeCompra(): Promise<LinhaSugestao[]> {
  const [itens, saidas] = await Promise.all([
    listarItensComSaldo({ categoria: "EST", situacao: "atencao" }),
    lancamentosParaRelatorio(desdeDias(DIAS_CONSUMO_SUGESTAO), ["SAIDA"]),
  ]);
  const porItem = new Map<string, number>();
  for (const s of saidas) porItem.set(s.itemCodigo, (porItem.get(s.itemCodigo) ?? 0) + s.quantidade);

  return itens
    .map((i) => ({
      codigo: i.codigo,
      nome: i.nome,
      foto: i.foto,
      saldo: i.saldoTotal!,
      estoqueMinimo: i.estoqueMinimo,
      pontoReposicao: i.pontoReposicao,
      estoqueMaximo: i.estoqueMaximo,
      situacao: i.situacao!,
      saidas90: porItem.get(i.codigo) ?? 0,
      comprar: quantidadeParaComprar(i.saldoTotal!, i.estoqueMaximo),
    }))
    .sort((a, b) => (GRAVIDADE[a.situacao] ?? 9) - (GRAVIDADE[b.situacao] ?? 9) || b.saidas90 - a.saidas90 || a.codigo.localeCompare(b.codigo));
}

/** RF25: entradas × saídas por mês (sem transferência e inventário). */
export async function movimentoPorMes(meses: number, agora = new Date()): Promise<MovimentoMes[]> {
  const primeiro = ultimosMeses(meses, agora)[0];
  const lancamentos = await lancamentosParaRelatorio(inicioDoDia(`${primeiro}-01`), ["ENTRADA", "SAIDA"]);
  return movimentoMensal(lancamentos, meses, agora);
}

export interface LinhaConsumo {
  chave: string; // código do item ou estação
  rotulo: string;
  detalhe: string | null; // código do item (por item)
  foto: string | null;
  quantidade: number;
}

/** RF25: ranking de consumo (saídas) por item ou por estação nos últimos `dias`. */
export async function consumo(dias: number, por: "item" | "estacao", limite: number): Promise<LinhaConsumo[]> {
  const saidas = await lancamentosParaRelatorio(desdeDias(dias), ["SAIDA"]);
  if (por === "estacao") {
    // Estação digitada livremente: agrupa sem diferença de maiúsculas e espaços, mostra a grafia mais usada.
    const grafias = new Map<string, Map<string, number>>();
    const linhas = saidas.map((s) => {
      const texto = (s.estacao ?? "").trim().replace(/\s+/g, " ") || "(sem estação)";
      const chave = texto.toUpperCase();
      const g = grafias.get(chave) ?? new Map<string, number>();
      g.set(texto, (g.get(texto) ?? 0) + s.quantidade);
      grafias.set(chave, g);
      return { chave, quantidade: s.quantidade };
    });
    return ranking(linhas, limite).map((r) => ({
      chave: r.chave,
      rotulo: [...grafias.get(r.chave)!.entries()].sort((a, b) => b[1] - a[1])[0][0],
      detalhe: null,
      foto: null,
      quantidade: r.quantidade,
    }));
  }
  const itens = new Map((await listarItensComSaldo({ categoria: "EST" })).map((i) => [i.codigo, i]));
  return ranking(saidas.map((s) => ({ chave: s.itemCodigo, quantidade: s.quantidade })), limite).map((r) => ({
    chave: r.chave,
    rotulo: itens.get(r.chave)?.nome ?? r.chave,
    detalhe: r.chave,
    foto: itens.get(r.chave)?.foto ?? null,
    quantidade: r.quantidade,
  }));
}
