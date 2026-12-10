/*
 * RN07 (atualização Storeroom, 10/12/2026) — situação do item pelo saldo TOTAL de todos os
 * almoxarifados e pelos três níveis (0 = não definido), nesta ordem:
 *   zerado → saldo ≤ 0 · critico → saldo ≤ mínimo · repor → saldo ≤ ponto de reposição
 *   excesso → saldo > máximo · ok → demais casos
 */
export type Situacao = "zerado" | "critico" | "repor" | "excesso" | "ok";

export interface Niveis {
  estoqueMinimo: number;
  pontoReposicao: number;
  estoqueMaximo: number;
}

export function situacaoDoSaldo(saldo: number, n: Niveis): Situacao {
  if (saldo <= 0) return "zerado";
  if (n.estoqueMinimo > 0 && saldo <= n.estoqueMinimo) return "critico";
  if (n.pontoReposicao > 0 && saldo <= n.pontoReposicao) return "repor";
  if (n.estoqueMaximo > 0 && saldo > n.estoqueMaximo) return "excesso";
  return "ok";
}

/** Situações que geram aviso depois de uma movimentação (RF09: inclui o ponto de reposição). */
export type Alerta = "zerado" | "critico" | "repor";
export const alertaDa = (s: Situacao): Alerta | undefined => (s === "zerado" || s === "critico" || s === "repor" ? s : undefined);

/*
 * Filtros de situação aceitos pela API:
 *   alerta  = crítico ou zerado (selo do cabeçalho)
 *   atencao = ponto de reposição, crítico ou zerado (filtro rápido da lista e sugestão de compra)
 */
export type FiltroSituacao = Situacao | "alerta" | "atencao";
export const FILTROS_SITUACAO = ["ok", "critico", "zerado", "repor", "excesso", "alerta", "atencao"] as const;

export function atendeFiltroSituacao(s: Situacao, filtro: FiltroSituacao): boolean {
  if (filtro === "alerta") return s === "critico" || s === "zerado";
  if (filtro === "atencao") return s === "critico" || s === "zerado" || s === "repor";
  return s === filtro;
}
